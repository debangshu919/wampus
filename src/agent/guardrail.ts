import { ChatOpenAI } from "@langchain/openai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { loadSystemPrompt } from "../tools/prompt.js";
import {
  type GuardrailOutput,
  GuardrailOutputSchema,
  type IntakeResult,
} from "../types/agents.js";

const MAX_SCAN_CHARS = 8_000;

function buildScanText(intake: IntakeResult): string {
  const lines = [
    ...intake.replyChain.map(
      (message) => `[reply chain] ${message.author}: ${message.content}`,
    ),
    `[trigger message] ${intake.userQuery}`,
  ];

  return lines.join("\n").slice(0, MAX_SCAN_CHARS);
}

/** Screens the trigger and reply chain. Callers should fail open on errors. */
export async function guardrailAgent(
  intake: IntakeResult,
): Promise<GuardrailOutput> {
  if (intake.userQuery.trim().length === 0) {
    return { verdict: "block", category: "spam", reason: "empty message" };
  }

  const config = resolveAgentConfig("guardrail", env);
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseURL },
  }).withStructuredOutput(GuardrailOutputSchema);
  const systemPrompt = loadSystemPrompt("guardrail", {
    botname: botConfig.bot.name,
  });

  const result = await model.invoke([
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `<<<CONTENT>>>\n${buildScanText(intake)}\n<<<END>>>`,
    },
  ]);

  return GuardrailOutputSchema.parse(result);
}
