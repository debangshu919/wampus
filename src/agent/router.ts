import { ChatOpenAI } from "@langchain/openai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { loadSystemPrompt } from "../tools/prompt.js";
import {
  type IntakeResult,
  type RouterOutput,
  RouterOutputSchema,
} from "../types/agents.js";

const MAX_IMAGES = 4;

/** Classifies intent and decides which downstream pipeline phases are needed. */
export async function routerAgent(intake: IntakeResult): Promise<RouterOutput> {
  const config = resolveAgentConfig("router", env);
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseURL },
  }).withStructuredOutput(RouterOutputSchema);
  const now = new Date();
  const systemPrompt = loadSystemPrompt("router", {
    botname: botConfig.bot.name,
    today: now.toISOString().slice(0, 10),
    year: now.getUTCFullYear().toString(),
  });
  const replyChain = intake.replyChain.length
    ? intake.replyChain
        .map((message) => `[${message.author}]: ${message.content}`)
        .join("\n")
    : "(no reply chain)";
  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `Reply chain:\n${replyChain}\n\nUser message: ${intake.userQuery}`,
    },
    ...intake.triggerImages.slice(0, MAX_IMAGES).map((image) => ({
      type: "image_url" as const,
      image_url: { url: image.url },
    })),
  ];

  const result = await model.invoke([
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent },
  ]);

  return RouterOutputSchema.parse(result);
}
