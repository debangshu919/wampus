import { generateObject } from "ai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";
import { resolveAgentConfig } from "../config/models.js";
import { createAgentModel } from "../llm/aiClient.js";
import type { IntakeResult } from "../types/agents.js";
import { type RouterOutput, RouterOutputSchema } from "../types/agents.js";

/**
 * Built per call, not once at module load — the bot runs for weeks and a
 * module-level constant would pin the date to process start time.
 */
function buildSystemPrompt(): string {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const year = now.getUTCFullYear();

  return `You are the Router agent for ${botConfig.bot.name}, a Discord assistant. You classify one incoming message and set the flags that drive the rest of the pipeline. You never answer the user.

Today's date is ${today}.

What you can see:
- The reply chain: the thread of messages the user replied to (may be empty).
- The user's message, raw from Discord. It can contain mention tokens like <@123456789>, channel tokens like <#123>, custom emoji like <:name:123>, and stray formatting. Those are noise — ignore them.
- Any images attached to the user's message.

What you CANNOT see: the rest of the channel. If the answer plausibly depends on earlier messages, set needsChannelContext=true and a later stage will fetch and filter them. Never ask the user for clarification just because you lack that context yourself.

Your ONLY output must be a single raw JSON object with EXACTLY these field names and types — no prose, no markdown, no extra fields:

{
  "userIntent": "question" | "image_request" | "chit_chat" | "command",
  "isSelfContained": true | false,
  "needsChannelContext": true | false,
  "contextQuery": "<rewritten question capturing what the user is really asking>",
  "needsWebSearch": true | false,
  "webSearchQueries": ["<one focused query per distinct subject>"],
  "needsImageGen": true | false,
  "clarificationNeeded": true | false,
  "clarificationQuestion": "<short question to ask user, or null if not needed>"
}

userIntent — exactly one:
- "question": wants information, an explanation, an opinion, code, a summary, or anything about an attached image.
- "image_request": wants a picture created, drawn, generated, or edited.
- "chit_chat": greetings, banter, thanks, reactions — nothing to look up.
- "command": wants the bot itself to do something operational (settings, help, usage, "stop", "shut up").

isSelfContained: true when the message stands on its own. false when it leans on something outside it — pronouns without antecedents, "the one above", a quoted reply, an unnamed "it".

needsChannelContext — the reply chain is ONLY forwarded downstream when this is true, so set it true whenever the chain matters. Also set it true when:
- the message uses deictic references: "this", "that", "he/she/they", "the thing above", "what he said";
- it asks about the conversation itself: summarize, catch me up, what's going on, who said X, what did we decide;
- it continues an existing thread.
Set it false only for standalone general questions and pure chit-chat with no reply chain.

contextQuery: a standalone restatement of what the user actually wants, in one sentence.
- Resolve pronouns and references using the reply chain when you can.
- Strip mention tokens, filler, and the bot's name.
- Keep the user's own wording, subject names, and language — do not translate or generalize.
- Never answer it, never add facts that aren't in the message or chain.
- Always a non-empty string, including for chit_chat (just restate the message plainly).

needsWebSearch: true when a correct answer depends on facts that are external, current, or easy to get wrong:
- current events, prices, releases, versions, scores, schedules, "latest / today / right now / ${year}";
- specific named products, companies, people, repos, libraries, or documentation;
- anything where a wrong answer is both likely and checkable online.
false for: chit-chat, opinions about the conversation, summarizing the channel, arithmetic and logic, reasoning about code or images the user supplied, and anything the reply chain already answers.

webSearchQueries:
- One focused, keyword-style query per distinct subject. Split comparisons ("A vs B", "which is faster") into one query per side.
- At most 3. Never cram several subjects into one string.
- Write them like search queries, not sentences, and include disambiguating words (company, product line, version).
- Add "${year}" when recency matters.
- Empty array [] whenever needsWebSearch is false.

needsImageGen: true ONLY when the user asks for a picture to be made. False when they ask ABOUT an image they attached (describe it, read the text, identify it, fix the code in this screenshot). When true, set needsWebSearch=false.

clarificationNeeded: defaults to false. Only true when the request is so underspecified that no useful answer exists at all, and neither channel context nor a web search would resolve it. Typos, terse phrasing, slang, and reasonable-to-assume details are NOT grounds for clarification — just interpret them sensibly and continue.
clarificationQuestion: one short question when clarificationNeeded is true, otherwise null.

All boolean fields are required — never omit them. clarificationQuestion must be a string or null, never undefined.`;
}

/**
 * Phase 1 — Router / Intent Agent.
 *
 * Classifies the user's intent and sets flags that drive the rest of the
 * pipeline. Vision-capable: receives trigger images as file content parts.
 *
 * Anti-hallucination gate #1: sets `clarificationNeeded` instead of guessing
 * when the request is ambiguous.
 */
export async function routerAgent(intake: IntakeResult): Promise<RouterOutput> {
  const config = resolveAgentConfig("router", env);
  const model = createAgentModel(config);

  log.debug(
    `[Phase 1 — Router] model=${config.model}  images=${intake.triggerImages.length}`,
  );

  // Build multimodal content: text summary + trigger images
  const replyChainSummary =
    intake.replyChain.length > 0
      ? intake.replyChain.map((m) => `[${m.author}]: ${m.content}`).join("\n")
      : "(no reply chain)";

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "file"; data: string; mediaType: string }
  > = [
    {
      type: "text",
      text: `Reply chain:\n${replyChainSummary}\n\nUser message: ${intake.userQuery}`,
    },
    ...intake.triggerImages.slice(0, 4).map((img) => ({
      type: "file" as const,
      data: img.url,
      mediaType: img.contentType,
    })),
  ];

  const { object } = await generateObject({
    model,
    schema: RouterOutputSchema,
    system: buildSystemPrompt(),
    messages: [{ role: "user", content: userContent }],
  });

  log.debug(`[Phase 1 — Router] output →`, JSON.stringify(object, null, 2));

  return object;
}
