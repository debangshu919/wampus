import { ChatOpenAI } from "@langchain/openai";
import { botConfig } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { loadSystemPrompt } from "../tools/prompt.js";
import {
  type ImagePromptOutput,
  ImagePromptOutputSchema,
} from "../types/agents.js";

/** Rewrites a user's request into a safe, detailed image-model prompt. */
export async function imagePromptAgent(
  userQuery: string,
): Promise<ImagePromptOutput> {
  const config = resolveAgentConfig("imgprompt", env);
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseURL },
  }).withStructuredOutput(ImagePromptOutputSchema);
  const systemPrompt = loadSystemPrompt("image-prompt", {
    botname: botConfig.bot.name,
  });

  const result = await model.invoke([
    { role: "system", content: systemPrompt },
    { role: "user", content: userQuery },
  ]);

  return ImagePromptOutputSchema.parse(result);
}
