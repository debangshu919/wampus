import type { Message } from "discord.js";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";
import { getCachedGuildConfig } from "../db/repositories/guildConfig.js";
import { logUsageEvent } from "../db/repositories/usageEvents.js";
import { sendReply } from "../discord/format.js";
import { RateLimiter } from "../discord/rateLimit.js";
import { tavilySearch } from "../tools/tavily.js";
import type { IntakeResult } from "../types/agents.js";
import { answerAgent } from "./answerAgent.js";
import { contextRetrieval } from "./contextRetrieval.js";
import { contextSelectorAgent } from "./contextSelector.js";
import { guardrailAgent } from "./guardrailAgent.js";
import { imageBranch } from "./imageBranch.js";
import { routerAgent } from "./routerAgent.js";

const imageRateLimiter = new RateLimiter(
  env.IMAGE_RATE_LIMIT_MAX,
  env.RATE_LIMIT_WINDOW_SEC * 1_000,
);

function recordUsage(
  userId: string,
  guildId: string | null,
  type: "answer" | "image" | "search",
  tokens?: number,
): void {
  const event =
    tokens === undefined
      ? { userId, guildId, type }
      : { userId, guildId, type, tokens };
  void logUsageEvent(event).catch((error: unknown) =>
    log.warn(`[Usage] Failed to record ${type} usage event.`, error),
  );
}

/**
 * The fixed deterministic pipeline: phases 0 → 6.
 * Phase 0 (Intake) runs before this — its result is passed in as `intake`.
 */
export async function runPipeline(
  message: Message,
  intake: IntakeResult,
): Promise<void> {
  const t0 = Date.now();

  // ── Phase 0.5: Input Guardrail ─────────────────────────────────────────────
  // Fail-open: if the guardrail call itself errors, the request continues —
  // downstream prompt hardening is the second line of defense.
  const guardrail = await guardrailAgent(intake).catch((error: unknown) => {
    log.warn("[Guardrail] Call failed; failing open.", error);
    return null;
  });
  if (guardrail?.verdict === "block") {
    log.info(
      `[Guardrail] Blocked user=${intake.userId} guild=${intake.guildId ?? "dm"}` +
        ` category=${guardrail.category ?? "?"} reason="${guardrail.reason}"`,
    );
    await sendReply(message, "can't help with that one.");
    return;
  }

  // ── Phase 1: Router ────────────────────────────────────────────────────────
  const router = await routerAgent(intake);

  // Anti-hallucination gate #1: clarification short-circuit
  if (router.clarificationNeeded && router.clarificationQuestion) {
    log.debug("[Orchestrator] Clarification needed; stopping pipeline.");
    await sendReply(message, router.clarificationQuestion);
    return;
  }

  // ── Image generation branch ────────────────────────────────────────────────
  if (router.needsImageGen) {
    const imageRateLimitKey = `${intake.guildId ?? "dm"}:${intake.userId}`;
    if (!imageRateLimiter.tryConsume(imageRateLimitKey)) {
      if (imageRateLimiter.shouldNotify(imageRateLimitKey)) {
        await sendReply(
          message,
          "You've reached the image generation limit. Try again later.",
        );
      }
      return;
    }

    log.debug("[Orchestrator] Image branch triggered.");
    const result = await imageBranch(intake.userQuery, intake.userId);
    if ("denied" in result) {
      log.debug("[Orchestrator] Image branch denied (not premium).");
      await sendReply(message, result.denied);
    } else {
      await message.reply({
        files: [{ attachment: result.buffer, name: result.filename }],
      });
      recordUsage(intake.userId, intake.guildId, "image");
      log.debug(`[Orchestrator] Image sent (${result.buffer.length} bytes).`);
    }
    return;
  }

  // ── Phase 2: Context Retrieval ─────────────────────────────────────────────
  log.debug(
    `[Orchestrator] Phase 2 — needsChannelContext=${router.needsChannelContext}`,
  );
  const candidates = router.needsChannelContext
    ? await contextRetrieval(message, intake.replyChain)
    : [];

  // ── Phase 3: Context Selector ──────────────────────────────────────────────
  log.debug(
    `[Orchestrator] Phase 3 — ${candidates.length > 0 ? "running selector" : "skipping (no candidates)"}`,
  );
  const selector =
    candidates.length > 0
      ? await contextSelectorAgent(router.contextQuery, candidates)
      : { selectedIndices: [], rationale: "no candidates" };

  // Map the returned indices back to actual candidate objects.
  // The Selector returns bracket numbers like [3, 12] — NOT Discord snowflake IDs.
  const selectedMessages = selector.selectedIndices
    .map((i) => candidates[i])
    .filter((c) => c !== undefined);

  // Candidates retain image URLs, including images from the recent channel window.
  const relevantImages = selectedMessages
    .flatMap((message) => message.images)
    .slice(0, 4);

  // ── Phase 4: Tool Execution ────────────────────────────────────────────────
  log.debug(
    `[Orchestrator] Phase 4 — needsWebSearch=${router.needsWebSearch}` +
      (router.needsWebSearch && router.webSearchQueries.length > 0
        ? `  queries=[${router.webSearchQueries.map((q) => `"${q}"`).join(", ")}]`
        : ""),
  );
  let webSearchResults: string | null = null;
  if (router.needsWebSearch && router.webSearchQueries.length > 0) {
    const results = await Promise.allSettled(
      router.webSearchQueries.map(async (query) => {
        const result = await tavilySearch(query);
        recordUsage(intake.userId, intake.guildId, "search");
        return result;
      }),
    );
    const successfulResults = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    for (const result of results) {
      if (result.status === "rejected") {
        log.warn(
          "[Tavily] Search failed; continuing without its evidence.",
          result.reason,
        );
      }
    }
    webSearchResults = successfulResults.join("\n\n---\n\n") || null;
  }

  // ── Phase 5: Answer ────────────────────────────────────────────────────────
  log.debug(
    `[Orchestrator] Phase 5 — answering  selectedMsgs=${selectedMessages.length}` +
      `  images=${relevantImages.length}  webSearch=${webSearchResults !== null}`,
  );
  const guildConfig = intake.guildId
    ? await getCachedGuildConfig(intake.guildId).catch((error: unknown) => {
        log.warn("[Guild config] Failed to load persona.", error);
        return undefined;
      })
    : undefined;
  const answer = await answerAgent({
    contextQuery: router.contextQuery,
    selectedMessages,
    relevantImages,
    webSearchResults,
    persona: guildConfig?.persona ?? null,
  });

  // ── Phase 6: Send ──────────────────────────────────────────────────────────
  await sendReply(message, answer.text);
  recordUsage(intake.userId, intake.guildId, "answer", answer.totalTokens);

  log.debug(
    `[Orchestrator] Done total=${Date.now() - t0}ms answerLen=${answer.text.length}`,
  );
}
