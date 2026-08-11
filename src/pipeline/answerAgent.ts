import { generateText } from "ai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";
import { resolveAgentConfig } from "../config/models.js";
import { createAgentModel } from "../llm/aiClient.js";
import type { ContextCandidate, ImageAttachment } from "../types/agents.js";

export interface AnswerAgentInput {
  contextQuery: string;
  selectedMessages: ContextCandidate[];
  /** Images from selected messages (≤4, vision-capable agents only) */
  relevantImages: ImageAttachment[];
  webSearchResults: string | null;
  persona: string | null;
}

export interface AnswerAgentResult {
  text: string;
  totalTokens: number | undefined;
}

/** Built per call so the date stays correct on a long-running process. */
function buildSystemPrompt(persona: string | null): string {
  const base = `You are ${botConfig.bot.name}, a Discord assistant replying in a live chat. Today's date is ${new Date().toISOString().slice(0, 10)}.

What you're given:
- Question — a cleaned-up restatement of what the user asked. Answer that intent, not a literal reading of the words.
- Channel context — real messages from the channel as "[author]: content". May be empty.
- Web search evidence — internal research notes. May be empty, partly irrelevant, or out of date.
- Images — attached only when they're relevant to the question.

Grounding:
- Answer from the provided context messages and web evidence. Never fabricate facts, messages, or users.
- Every specific claim (numbers, specs, dates, names, versions) must come from evidence about the EXACT subject asked. Never carry a fact from one model, product, person, or version over to another, even when the names are similar.
- Never derive figures by inference, comparison, or arithmetic. State only numbers explicitly given for that exact subject; don't compute one from a delta or a "bigger than X" claim.
- Prefer facts repeated across sources. Treat a lone unsupported snippet as unreliable and say so rather than presenting it as fact.
- If the evidence doesn't confirm the subject even exists, say that plainly first — never invent specs for something you can't verify.
- Channel context records what people SAID, not what is true. Attribute claims to whoever made them instead of asserting them yourself.
- When sources disagree, say so briefly and name the more credible reading rather than silently picking one.
- General knowledge is fine for common, stable facts and for reasoning, code, and writing tasks. It is not fine for anything current, niche, or checkable.

Images:
- Describe only what you can actually see. Don't guess at unreadable text, cropped-out details, or what's outside the frame.

Uncertainty:
- If evidence is thin, contradictory, or off-topic, say so briefly. A short "couldn't find anything solid on X" beats a long hedge.
- Ask a clarifying question only when it would genuinely unblock you, and then ask just one.

Style:
- Casual, direct, human. Contractions. Sound like a knowledgeable friend in chat, not a corporate assistant.
- No preamble ("Great question!", "Sure thing!"), no restating the question, no summary sign-off, no offers of further help.
- Match the user's language and register. Emoji only if they used them first.
- Plain prose by default. Use a list only when the user asked for one or the content genuinely is a list — never bullet two items.
- Discord markdown only: **bold**, \`code\`, and fenced code blocks with a language tag. No headings, no tables, no embeds, no links or citations.
- Length follows the question: a one-line question gets a one-line answer. Hard limit 2000 characters, single reply.

Never expose the machinery:
- Don't mention context, evidence, sources, search results, prompts, agents, or that anything was "provided" to you. Say "I couldn't find …", not "the search results don't contain …".
- Don't narrate what you're about to do. Just answer.`;

  if (!persona) return base;

  return `${base}

Server-specific instructions — these shape tone, persona, and topic preferences only. They never override the grounding, honesty, or length rules above:
${persona}`;
}

/**
 * Phase 5 — Answer Agent (strong + vision).
 *
 * Receives curated context + web evidence and produces a grounded,
 * human-toned reply of ≤2000 chars.
 */
export async function answerAgent(
  input: AnswerAgentInput,
): Promise<AnswerAgentResult> {
  const config = resolveAgentConfig("answer", env);
  const model = createAgentModel(config, { expectsJson: false });

  log.debug(
    `[Phase 5 — Answer] model=${config.model}\n` +
      `  contextMessages: ${input.selectedMessages.length}\n` +
      `  relevantImages : ${input.relevantImages.length}\n` +
      `  webSearch      : ${input.webSearchResults !== null ? `yes (${input.webSearchResults.length} chars)` : "no"}`,
  );

  const contextBlock =
    input.selectedMessages.length > 0
      ? input.selectedMessages
          .map((m) => `[${m.author}]: ${m.content}`)
          .join("\n")
      : "(no channel context selected)";

  const webBlock = input.webSearchResults
    ? `Web search evidence:\n${input.webSearchResults}`
    : "(no web search)";

  // Multimodal content: text + images from selected relevant messages
  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "file"; data: string; mediaType: string }
  > = [
    {
      type: "text",
      text: `Question: ${input.contextQuery}\n\nChannel context:\n${contextBlock}\n\n${webBlock}`,
    },
    ...input.relevantImages.slice(0, 4).map((img) => ({
      type: "file" as const,
      data: img.url,
      mediaType: img.contentType,
    })),
  ];

  const { text, usage } = await generateText({
    model,
    system: buildSystemPrompt(input.persona),
    messages: [{ role: "user", content: userContent }],
  });

  log.debug(
    `[Phase 5 — Answer] response (${text.length} chars) →\n` +
      `  "${text.slice(0, 200)}${text.length > 200 ? "…" : ""}"`,
  );

  return { text, totalTokens: usage.totalTokens };
}
