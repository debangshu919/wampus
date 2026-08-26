import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { Message } from "discord.js";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";
import { getCachedGuildConfig } from "../db/repositories/guildConfig.js";
import { logUsageEvent } from "../db/repositories/usageEvents.js";
import { sendReply } from "../discord/format.js";
import { RateLimiter } from "../discord/rateLimit.js";
import { tavilySearch } from "../tools/tavily.js";
import type {
  ContextCandidate,
  GuardrailOutput,
  IntakeResult,
  RouterOutput,
  SelectorOutput,
} from "../types/agents.js";
import { answerAgent } from "./answer.js";
import { contextRetrieval } from "./contextRetrieval.js";
import { guardrailAgent } from "./guardrail.js";
import { imageAgent } from "./image.js";
import { routerAgent } from "./router.js";
import { contextSelectorAgent } from "./selector.js";

type GraphOutcome =
  | "blocked"
  | "clarification"
  | "rate_limited"
  | "image_denied"
  | "image_sent"
  | "answered";

const imageRateLimiter = new RateLimiter(
  env.IMAGE_RATE_LIMIT_MAX,
  env.RATE_LIMIT_WINDOW_SEC * 1_000,
);

function replaceChannel<T>(defaultValue: T) {
  return Annotation<T>({
    reducer: (_previous, next) => next,
    default: () => defaultValue,
  });
}

function recordUsage(
  intake: IntakeResult,
  type: "answer" | "image" | "search",
  tokens?: number,
): void {
  const event =
    tokens === undefined
      ? { userId: intake.userId, guildId: intake.guildId, type }
      : { userId: intake.userId, guildId: intake.guildId, type, tokens };

  void logUsageEvent(event).catch((error: unknown) =>
    log.warn(`[Usage] Failed to record ${type} usage event.`, error),
  );
}

const GraphState = Annotation.Root({
  message: Annotation<Message>(),
  intake: Annotation<IntakeResult>(),
  guardrail: replaceChannel<GuardrailOutput | null>(null),
  router: replaceChannel<RouterOutput | null>(null),
  candidates: replaceChannel<ContextCandidate[]>([]),
  selector: replaceChannel<SelectorOutput | null>(null),
  selectedMessages: replaceChannel<ContextCandidate[]>([]),
  relevantImages: replaceChannel<IntakeResult["triggerImages"]>([]),
  webSearchResults: replaceChannel<string | null>(null),
  answer: replaceChannel<string | null>(null),
  outcome: replaceChannel<GraphOutcome | null>(null),
});

export type AgentGraphState = typeof GraphState.State;

async function guardrailNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  if (env.DISABLE_GUARDRAIL) {
    log.warn("[Guardrail] Disabled by DISABLE_GUARDRAIL.");
    return { guardrail: null };
  }

  const result = await guardrailAgent(state.intake).catch((error: unknown) => {
    log.warn("[Guardrail] Call failed; failing open.", error);
    return null;
  });

  if (result?.verdict === "block") {
    log.info(
      `[Guardrail] Blocked user=${state.intake.userId} guild=${state.intake.guildId ?? "dm"}` +
        ` category=${result.category ?? "?"} reason="${result.reason}"`,
    );
    await sendReply(state.message, "can't help with that one.");
    return { guardrail: result, outcome: "blocked" };
  }

  return { guardrail: result };
}

async function routerNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  const result = await routerAgent(state.intake);

  if (result.clarificationNeeded && result.clarificationQuestion) {
    await sendReply(state.message, result.clarificationQuestion);
    return { router: result, outcome: "clarification" };
  }

  return { router: result };
}

async function imageNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  const key = `${state.intake.guildId ?? "dm"}:${state.intake.userId}`;
  if (!imageRateLimiter.tryConsume(key)) {
    if (imageRateLimiter.shouldNotify(key)) {
      await sendReply(
        state.message,
        "You've reached the image generation limit. Try again later.",
      );
    }
    return { outcome: "rate_limited" };
  }

  let generatingMessage: Message | undefined;
  const result = await imageAgent({
    userQuery: state.intake.userQuery,
    userId: state.intake.userId,
    onStarted: async () => {
      try {
        generatingMessage = await state.message.reply(
          "<a:loading:1465343205720461405> Generating image... It might take some time",
        );
      } catch (error) {
        log.warn("[Image] Failed to send generation status reply.", error);
      }
    },
  });

  if ("denied" in result) {
    await sendReply(state.message, result.denied);
    return { outcome: "image_denied" };
  }

  await state.message.reply({
    files: [{ attachment: result.buffer, name: result.filename }],
  });
  if (generatingMessage) {
    await generatingMessage.delete().catch((error: unknown) => {
      log.warn("[Image] Failed to delete generation status reply.", error);
    });
  }
  recordUsage(state.intake, "image");
  return { outcome: "image_sent" };
}

async function retrievalNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  if (!state.router?.needsChannelContext) return { candidates: [] };

  const candidates = await contextRetrieval(
    state.message,
    state.intake.replyChain,
  );
  return { candidates };
}

async function selectorNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  if (!state.router || state.candidates.length === 0) {
    return {
      selector: { selectedIndices: [], rationale: "no candidates" },
      selectedMessages: [],
      relevantImages: [],
    };
  }

  const selector = await contextSelectorAgent(
    state.router.contextQuery,
    state.candidates,
  );
  const selectedMessages = selector.selectedIndices
    .map((index) => state.candidates[index])
    .filter(
      (candidate): candidate is ContextCandidate => candidate !== undefined,
    );

  return {
    selector,
    selectedMessages,
    relevantImages: selectedMessages
      .flatMap((message) => message.images)
      .slice(0, 4),
  };
}

async function searchNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  const router = state.router;
  if (!router?.needsWebSearch || router.webSearchQueries.length === 0) {
    return { webSearchResults: null };
  }

  const results = await Promise.allSettled(
    router.webSearchQueries.map(async (query) => {
      const result = await tavilySearch(query);
      recordUsage(state.intake, "search");
      return result;
    }),
  );
  const successfulResults: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") successfulResults.push(result.value);
    else
      log.warn(
        "[Tavily] Search failed; continuing without its evidence.",
        result.reason,
      );
  }

  return { webSearchResults: successfulResults.join("\n\n---\n\n") || null };
}

async function answerNode(
  state: AgentGraphState,
): Promise<Partial<AgentGraphState>> {
  const guildConfig = state.intake.guildId
    ? await getCachedGuildConfig(state.intake.guildId).catch(
        (error: unknown) => {
          log.warn("[Guild config] Failed to load persona.", error);
          return undefined;
        },
      )
    : undefined;
  const result = await answerAgent({
    contextQuery: state.router?.contextQuery ?? state.intake.userQuery,
    selectedMessages: state.selectedMessages,
    relevantImages: state.relevantImages,
    webSearchResults: state.webSearchResults,
    persona: guildConfig?.persona ?? null,
  });

  await sendReply(state.message, result.text);
  recordUsage(state.intake, "answer", result.totalTokens);
  return { answer: result.text, outcome: "answered" };
}

function afterGuardrail(state: AgentGraphState): string {
  return state.outcome === "blocked" ? END : "runRouter";
}

function afterRouter(state: AgentGraphState): string {
  if (state.outcome === "clarification") return END;
  return state.router?.needsImageGen ? "runImageGeneration" : "retrieveContext";
}

export const agentGraph = new StateGraph(GraphState)
  .addNode("runGuardrail", guardrailNode)
  .addNode("runRouter", routerNode)
  .addNode("runImageGeneration", imageNode)
  .addNode("retrieveContext", retrievalNode)
  .addNode("runSelector", selectorNode)
  .addNode("searchWeb", searchNode)
  .addNode("runAnswer", answerNode)
  .addEdge(START, "runGuardrail")
  .addConditionalEdges("runGuardrail", afterGuardrail, ["runRouter", END])
  .addConditionalEdges("runRouter", afterRouter, [
    "runImageGeneration",
    "retrieveContext",
    END,
  ])
  .addEdge("runImageGeneration", END)
  .addEdge("retrieveContext", "runSelector")
  .addEdge("runSelector", "searchWeb")
  .addEdge("searchWeb", "runAnswer")
  .addEdge("runAnswer", END)
  .compile();

export async function runAgentGraph(
  message: Message,
  intake: IntakeResult,
): Promise<AgentGraphState> {
  return agentGraph.invoke({ message, intake });
}
