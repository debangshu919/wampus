import type { Message } from "discord.js";
import { log } from "../config/logger.js";
import { collectImages } from "../discord/intake.js";
import {
  type ContextCandidate,
  ContextCandidateSchema,
  type ReplyChainMessage,
} from "../types/agents.js";

const RECENT_WINDOW = 50;

/**
 * Phase 2 — Context Retrieval (deterministic, no LLM).
 *
 * Gathers candidate messages from:
 *   1. The reply chain (already collected in Intake — high priority).
 *   2. The recent channel window (last 50 messages).
 *
 * Returns a de-duplicated, normalised list of candidates.
 */
export async function contextRetrieval(
  message: Message,
  replyChain: ReplyChainMessage[],
): Promise<ContextCandidate[]> {
  const replyChainIds = new Set(replyChain.map((entry) => entry.id));
  const candidateMap = new Map<string, ContextCandidate>();

  // Reply-chain messages can be older than the recent window, so seed them first.
  for (const entry of replyChain) {
    const parsed = ContextCandidateSchema.safeParse({
      id: entry.id,
      author: entry.author,
      ts: entry.timestamp,
      content: entry.content,
      hasImage: entry.images.length > 0,
      images: entry.images,
      isReplyChain: true,
    });
    if (parsed.success) candidateMap.set(entry.id, parsed.data);
  }

  // Fetch recent channel messages
  const fetched = await message.channel.messages.fetch({
    limit: RECENT_WINDOW,
  });

  for (const msg of fetched.values()) {
    if (msg.author.bot && !replyChainIds.has(msg.id)) continue; // skip unrelated bot msgs

    const hasImage = msg.attachments.some((a) =>
      a.contentType?.startsWith("image/"),
    );

    const parsed = ContextCandidateSchema.safeParse({
      id: msg.id,
      author: msg.author.username,
      ts: msg.createdAt,
      content: msg.content,
      hasImage,
      images: collectImages(msg),
      isReplyChain: replyChainIds.has(msg.id),
    });

    if (parsed.success) candidateMap.set(msg.id, parsed.data);
  }

  // Sort oldest-first for readability by the Selector
  const candidates = [...candidateMap.values()].sort(
    (a, b) => a.ts.getTime() - b.ts.getTime(),
  );

  const replyChainCount = candidates.filter((c) => c.isReplyChain).length;
  const withImages = candidates.filter((c) => c.hasImage).length;
  log.debug(
    `[Phase 2 — Retrieval] fetched=${fetched.size}  candidates=${candidates.length}` +
      `  (replyChain=${replyChainCount}, withImages=${withImages})`,
  );
  if (candidates.length > 0) {
    log.debug(
      `[Phase 2 — Retrieval] sample →\n` +
        candidates
          .slice(-3)
          .map(
            (c) =>
              `  [${c.isReplyChain ? "R" : " "}${c.hasImage ? "I" : " "}] ` +
              `${c.author}: "${c.content.slice(0, 80)}${c.content.length > 80 ? "…" : ""}"`,
          )
          .join("\n"),
    );
  }

  return candidates;
}
