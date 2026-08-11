import OpenAI from "openai";
import { env } from "../config/env.js";
import type { ImageProvider, ImageSize } from "../types/agents.js";

/**
 * OpenAI-compatible image client.
 *
 * Kept entirely separate from the chat completion client — it targets
 * the /images/generations endpoint, which is distinct from /chat/completions.
 * Provider and model stay swappable via IMAGE_BASE_URL, IMAGE_API_KEY, and
 * IMAGE_MODEL env vars.
 */
class GptImageClient implements ImageProvider {
  private client: OpenAI;
  private model: string;

  constructor() {
    this.client = new OpenAI({
      baseURL: env.IMAGE_BASE_URL,
      apiKey: env.IMAGE_API_KEY,
    });
    this.model = env.IMAGE_MODEL;
  }

  async generate(
    prompt: string,
    opts: { size: ImageSize },
  ): Promise<{ url?: string; buffer?: Buffer }> {
    const response = await this.client.images.generate({
      model: this.model,
      prompt,
      size: opts.size,
      quality: "medium",
      n: 1,
    });

    const imageData = response.data?.[0];

    // OpenAI's gpt-image models return base64 payloads by default.
    if (imageData?.b64_json) {
      return { buffer: Buffer.from(imageData.b64_json, "base64") };
    }

    // Compatible providers may return a hosted URL instead.
    if (imageData?.url) {
      return { url: imageData.url };
    }

    throw new Error("Image API returned no image data.");
  }
}

export const imageClient: ImageProvider = new GptImageClient();
