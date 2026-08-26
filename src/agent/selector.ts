import { ChatOpenAI } from "@langchain/openai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { loadSystemPrompt } from "../tools/prompt.js";
import {
  type ContextCandidate,
  type SelectorOutput,
  SelectorOutputSchema,
} from "../types/agents.js";

const SOFT_SELECTION_CAP = 25;

/** Selects only the candidates relevant to the routed question. */
export async function contextSelectorAgent(
  contextQuery: string,
  candidates: ContextCandidate[],
): Promise<SelectorOutput> {
  if (candidates.length === 0) {
    return { selectedIndices: [], rationale: "no candidates" };
  }

  const config = resolveAgentConfig("selector", env);
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseURL },
  }).withStructuredOutput(SelectorOutputSchema);
  const systemPrompt = loadSystemPrompt("selector", {
    botname: botConfig.bot.name,
    time: new Date().toISOString(),
    cap: SOFT_SELECTION_CAP.toString(),
  });
  const candidateList = candidates
    .map(
      (candidate, index) =>
        `[${index}] ${candidate.author} (${candidate.ts.toISOString()})${candidate.isReplyChain ? " [REPLY-CHAIN]" : ""}${candidate.hasImage ? " [HAS-IMAGE]" : ""}: ${candidate.content}`,
    )
    .join("\n");

  const result = await model.invoke([
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `contextQuery: ${contextQuery}\n\nCandidates:\n${candidateList}`,
    },
  ]);
  const parsed = SelectorOutputSchema.parse(result);
  const validIndices = new Set(
    parsed.selectedIndices.filter((index) => index < candidates.length),
  );

  return {
    selectedIndices: [...validIndices].sort((a, b) => a - b),
    rationale: parsed.rationale,
  };
}
