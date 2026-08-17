import { botSlug } from "../config/bot.js";
import { getUserByDiscordId } from "../db/repositories/users.js";
import { imageClient } from "../tools/imageClient.js";
import { imagePromptAgent } from "./imagePrompt.js";

export interface ImageAgentInput {
  userQuery: string;
  userId: string;
  onStarted?: () => Promise<void>;
}

export type ImageAgentResult =
  | { buffer: Buffer; filename: string }
  | { denied: string };

/** Runs the premium image branch using LangChain for prompt generation. */
export async function imageAgent(
  input: ImageAgentInput,
): Promise<ImageAgentResult> {
  const user = await getUserByDiscordId(input.userId);
  if (!user?.is_premium) {
    return {
      denied:
        "Image generation is a premium feature. Ask a server admin to unlock it for you!",
    };
  }

  await input.onStarted?.();

  const promptOutput = await imagePromptAgent(input.userQuery);
  const result = await imageClient.generate(promptOutput.prompt, {
    size: promptOutput.size,
  });

  if (result.buffer) {
    return { buffer: result.buffer, filename: `${botSlug}-image.png` };
  }

  if (!result.url) throw new Error("Image generation returned no data.");

  const response = await fetch(result.url);
  if (!response.ok) {
    throw new Error(`Failed to download generated image (${response.status}).`);
  }

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    filename: `${botSlug}-image.png`,
  };
}
