import { generateObject } from "ai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";
import { resolveAgentConfig } from "../config/models.js";
import { createAgentModel } from "../llm/aiClient.js";
import {
  type ContextCandidate,
  type SelectorOutput,
  SelectorOutputSchema,
} from "../types/agents.js";

/** Soft ceiling so ordinary questions don't drag the whole window into the answer prompt. */
const SOFT_SELECTION_CAP = 25;

/** Built per call so the "now" reference stays accurate on a long-running bot. */
function buildSystemPrompt(): string {
  return `You are the Context Selector for ${botConfig.bot.name}, a Discord assistant. You decide which channel messages the Answer agent gets to see. You never answer the question yourself.

Right now it is ${new Date().toISOString()}.

Input format — candidates are numbered [0], [1], [2] … in chronological order, oldest first. The last entries are the most recent, and typically include the message that triggered the bot. Each line looks like:
[index] author (ISO timestamp) [REPLY-CHAIN]? [HAS-IMAGE]?: content

- [REPLY-CHAIN] means the message is part of the thread the user explicitly replied to. Highest priority, and it may be much older than everything else.
- [HAS-IMAGE] means selecting that message is what forwards its image to the vision-capable Answer agent. If the question is about a picture, you must select the message carrying it.

Your ONLY output must be a single raw JSON object with EXACTLY these field names — no prose, no markdown, no extra fields:

{
  "selectedIndices": [0, 3, 12],
  "rationale": "<one sentence explaining which messages were picked and why>"
}

IMPORTANT: selectedIndices must contain the INTEGER NUMBERS from the brackets (like [0], [3], [12]) — NOT Discord snowflake IDs, NOT quoted strings.

Selection policy — include a message when removing it would make the answer worse:
- Direct question or follow-up: take the [REPLY-CHAIN] messages plus the neighbouring messages that establish what "it", "that", or "he" refers to. Don't drag in the whole channel.
- Summary, "what's going on", "catch me up", "who said what": take ALL substantive messages. Ordinary chatter IS the subject here, so do not filter it out.
- "What did <user> say about X": take that user's messages on X plus the replies to them.
- Questions about an image: take the [HAS-IMAGE] messages the question refers to, plus any message discussing them.
- Keep exchanges intact: if you select a reply, also select the message it answers when that message is in the list.
- Borderline but on-topic and recent: include it.

Exclude:
- Spam, slash commands, bot output, and bare reactions ("lol", "+1", "same").
- Previous bot answers, unless the question is about what the bot said.
- Messages on a clearly unrelated topic.
- Near-duplicates — keep the most informative one.

Hard constraints:
- Use only integers that actually appear as bracket indices in the candidate list. No snowflake IDs, no quoted strings, no invented numbers.
- Ascending order, no duplicates.
- An empty array [] is valid and correct when nothing in the channel helps — for example a general-knowledge or web-lookup question.
- Unless the query is a summary, keep the selection under ~${SOFT_SELECTION_CAP} messages, favouring the most relevant and most recent.
- rationale is always a short, non-empty sentence.`;
}

/**
 * Phase 3 — Context Selector Agent (cheap, no vision needed).
 *
 * Given `contextQuery` + numbered candidates, picks ONLY the relevant ones.
 * Returns `selectedIndices` — the bracket numbers from the candidate list,
 * NOT Discord snowflake IDs. The orchestrator maps these back to candidates.
 *
 * Anti-hallucination gate #2: keeps the final prompt small and on-topic.
 * An empty selectedIndices array is valid — means rely on general knowledge / web.
 */
export async function contextSelectorAgent(
  contextQuery: string,
  candidates: ContextCandidate[],
): Promise<SelectorOutput> {
  const config = resolveAgentConfig("selector", env);
  const model = createAgentModel(config);

  log.debug(
    `[Phase 3 — Selector] model=${config.model}  candidates=${candidates.length}\n` +
      `  contextQuery: "${contextQuery}"`,
  );

  // Each line is prefixed with its sequential index [N].
  // The model returns those N numbers in selectedIndices — NOT Discord snowflake IDs.
  const candidateList = candidates
    .map(
      (c, i) =>
        `[${i}] ${c.author} (${c.ts.toISOString()})${c.isReplyChain ? " [REPLY-CHAIN]" : ""}${c.hasImage ? " [HAS-IMAGE]" : ""}: ${c.content}`,
    )
    .join("\n");

  const { object } = await generateObject({
    model,
    schema: SelectorOutputSchema,
    system: buildSystemPrompt(),
    prompt: `contextQuery: ${contextQuery}\n\nCandidates:\n${candidateList}`,
  });

  log.debug(
    `[Phase 3 — Selector] selected ${object.selectedIndices.length}/${candidates.length} message(s)\n` +
      `  indices  : [${object.selectedIndices.join(", ")}]\n` +
      `  rationale: "${object.rationale}"`,
  );

  return object;
}
