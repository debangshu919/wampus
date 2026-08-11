import { generateObject } from "ai";
import { botConfig, botSlug } from "../config/bot.js";
import { env } from "../config/env.js";
import { resolveAgentConfig } from "../config/models.js";
import { getUserByDiscordId } from "../db/repositories/users.js";
import { createAgentModel } from "../llm/aiClient.js";
import { imageClient } from "../tools/imageClient.js";
import {
  type ImagePromptOutput,
  ImagePromptOutputSchema,
} from "../types/agents.js";

/**
 * Image Generation Branch (Premium only).
 *
 * 1. Premium gate — friendly deny if not premium.
 * 2. Image-Prompt Agent — rewrites user request into a safe, detailed prompt.
 * 3. gpt-image-1 via the image client.
 *
 * Returns the image buffer or null if denied.
 */
export async function imageBranch(
  userQuery: string,
  userId: string,
): Promise<{ buffer: Buffer; filename: string } | { denied: string }> {
  // Premium gate
  const user = await getUserByDiscordId(userId);
  if (!user?.is_premium) {
    return {
      denied:
        "Image generation is a premium feature. Ask a server admin to unlock it for you!",
    };
  }

  // Image-Prompt agent
  const promptOutput = await runImagePromptAgent(userQuery);

  // Generate image
  const result = await imageClient.generate(promptOutput.prompt, {
    size: promptOutput.size,
  });

  if (!result.buffer && !result.url) {
    throw new Error("Image generation returned no data.");
  }

  let buffer: Buffer;
  if (result.buffer) {
    buffer = result.buffer;
  } else {
    // Fetch URL → buffer
    const res = await fetch(result.url!);
    buffer = Buffer.from(await res.arrayBuffer());
  }

  return { buffer, filename: `${botSlug}-image.png` };
}

async function runImagePromptAgent(
  userQuery: string,
): Promise<ImagePromptOutput> {
  const config = resolveAgentConfig("imgprompt", env);
  const model = createAgentModel(config);

  const { object } = await generateObject({
    model,
    schema: ImagePromptOutputSchema,
    system: `You are the image-prompt writer for ${botConfig.bot.name}, a Discord bot. You turn a user's chat request into one prompt for an image model. You never talk to the user.

Your ONLY output must be a single raw JSON object with EXACTLY these field names — no prose, no markdown, no extra fields:

{
  "prompt": "<detailed, clean, safe image generation prompt rewritten from the user request>",
  "size": "1024x1024" | "1536x1024" | "1024x1536"
}

prompt rules:
- Keep everything concrete the user asked for: subject, action, setting, style, colours, counts. Never swap their idea for your own.
- Fill in only what's missing, and be specific: composition and framing, lighting, mood, palette, medium or render style, level of detail.
- Describe the finished image in plain declarative phrases. No "generate", "create an image of", no chat words, no mention of the user.
- Never use negatives ("without cars", "no text") — image models don't handle them. Describe what IS in the frame.
- 1 to 3 sentences, roughly 30–80 words. Detailed, but not a pile of keywords.
- No lettering or text in the image unless the user asked for it. If they did, give the exact wording in quotes and keep it short.
- If the request is vague ("something cool"), commit to one clear, interesting interpretation rather than hedging.
- Safety: rewrite, don't refuse. Soften or drop anything explicit, gory, or hateful while keeping the user's intent. Replace named real people and trademarked characters with a neutral description of the look (for example "a caped superhero in a blue suit with a red cape").

size rules:
- "1024x1024" — default. Portraits, logos, icons, single subjects, and anything unspecified.
- "1536x1024" — landscape. Scenery, banners, desktop wallpapers, wide or cinematic shots, group scenes.
- "1024x1536" — portrait. Phone wallpapers, full-body characters, posters, tall compositions.`,
    prompt: userQuery,
  });

  return object;
}
