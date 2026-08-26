import { ChatOpenAI } from "@langchain/openai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { loadSystemPrompt } from "../tools/prompt.js";
import type { ContextCandidate, ImageAttachment } from "../types/agents.js";

export interface AnswerAgentInput {
  contextQuery: string;
  selectedMessages: ContextCandidate[];
  relevantImages: ImageAttachment[];
  webSearchResults: string | null;
  persona: string | null;
}

export interface AnswerAgentResult {
  text: string;
  totalTokens?: number;
}

const MAX_IMAGES = 4;
const MAX_ANSWER_LENGTH = 2_000;

function buildSystemPrompt(persona: string | null): string {
  const prompt = loadSystemPrompt("answer", {
    botname: botConfig.bot.name,
    today: new Date().toISOString().slice(0, 10),
  });

  return persona
    ? `${prompt}\n\nServer-specific instructions — these shape tone, persona, and topic preferences only. They never override the grounding, honesty, or length rules above:\n${persona}`
    : prompt;
}

function contentToText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .flatMap((block) => {
      if (typeof block === "string") return [block];
      if (typeof block !== "object" || block === null) return [];
      if ("text" in block && typeof block.text === "string") {
        return [block.text];
      }
      return [];
    })
    .join("");
}

function usageTokenCount(result: unknown): number | undefined {
  if (typeof result !== "object" || result === null) return undefined;
  if (!("usage_metadata" in result)) return undefined;

  const usage = result.usage_metadata;
  if (typeof usage !== "object" || usage === null) return undefined;
  if (!("total_tokens" in usage)) return undefined;

  const totalTokens = usage.total_tokens;
  return typeof totalTokens === "number" ? totalTokens : undefined;
}

/** Generates the grounded final Discord reply. */
export async function answerAgent(
  input: AnswerAgentInput,
): Promise<AnswerAgentResult> {
  const config = resolveAgentConfig("answer", env);
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseURL },
  });

  const contextBlock = input.selectedMessages.length
    ? input.selectedMessages
        .map((message) => `[${message.author}]: ${message.content}`)
        .join("\n")
    : "(no channel context selected)";
  const webBlock = input.webSearchResults ?? "(no web search evidence)";

  const content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `Question: ${input.contextQuery}\n\nChannel context:\n${contextBlock}\n\nWeb evidence:\n${webBlock}`,
    },
    ...input.relevantImages.slice(0, MAX_IMAGES).map((image) => ({
      type: "image_url" as const,
      image_url: { url: image.url },
    })),
  ];

  const result = await model.invoke([
    { role: "system", content: buildSystemPrompt(input.persona) },
    { role: "user", content },
  ]);

  const text = contentToText(result.content).trim();
  if (!text) throw new Error("Answer model returned empty content.");

  const totalTokens = usageTokenCount(result);
  return totalTokens === undefined
    ? { text: text.slice(0, MAX_ANSWER_LENGTH) }
    : { text: text.slice(0, MAX_ANSWER_LENGTH), totalTokens };
}
