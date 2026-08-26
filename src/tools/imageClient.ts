import OpenAI from "openai";
import { env } from "../config/env.js";
import type { ImageProvider, ImageSize } from "../types/agents.js";

/** Provider and model stay swappable via IMAGE_BASE_URL, IMAGE_API_KEY, and
 * IMAGE_MODEL env vars. OpenRouter uses its dedicated /images endpoint,
 * while OpenAI-compatible providers use /images/generations.
 */
class ImageApiClient implements ImageProvider {
  private client: OpenAI;
  private model: string;
  private isOpenRouter: boolean;

  constructor() {
    const baseURL = new URL(env.IMAGE_BASE_URL);
    this.client = new OpenAI({
      baseURL: env.IMAGE_BASE_URL,
      apiKey: env.IMAGE_API_KEY,
    });
    this.model = env.IMAGE_MODEL;
    this.isOpenRouter = baseURL.hostname === "openrouter.ai";
  }

  async generate(
    prompt: string,
    opts: { size: ImageSize },
  ): Promise<{ url?: string; buffer?: Buffer }> {
    if (this.isOpenRouter) {
      return this.generateWithOpenRouter(prompt, opts.size);
    }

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

  private async generateWithOpenRouter(
    prompt: string,
    size: ImageSize,
  ): Promise<{ url?: string; buffer?: Buffer }> {
    const { resolution, aspect_ratio } = toQwenImageOptions(size);
    const response = await fetch(
      `${env.IMAGE_BASE_URL.replace(/\/$/, "")}/images`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.IMAGE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          prompt,
          resolution,
          aspect_ratio,
          n: 1,
        }),
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `OpenRouter image generation failed (${response.status}): ${detail}`,
      );
    }

    const payload = (await response.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const imageData = payload.data?.[0];

    if (imageData?.b64_json) {
      return { buffer: Buffer.from(imageData.b64_json, "base64") };
    }
    if (imageData?.url) return { url: imageData.url };

    throw new Error("OpenRouter image API returned no image data.");
  }
}

function toQwenImageOptions(size: ImageSize): {
  resolution: "1K" | "2K";
  aspect_ratio: "1:1" | "3:2" | "2:3";
} {
  switch (size) {
    case "1024x1024":
      return { resolution: "1K", aspect_ratio: "1:1" };
    case "1536x1024":
      return { resolution: "2K", aspect_ratio: "3:2" };
    case "1024x1536":
      return { resolution: "2K", aspect_ratio: "2:3" };
  }
}

export const imageClient: ImageProvider = new ImageApiClient();
