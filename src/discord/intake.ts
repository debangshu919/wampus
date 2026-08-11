import type { Client, Message } from "discord.js";
import { log } from "../config/logger.js";
import {
  type ImageAttachment,
  ImageAttachmentSchema,
  type IntakeResult,
  IntakeResultSchema,
  type ReplyChainMessage,
  ReplyChainMessageSchema,
} from "../types/agents.js";

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

const MAX_IMAGES = 4;
const MAX_REPLY_CHAIN_DEPTH = 15;

/** Validates and extracts image attachments from a Discord message. */
export function collectImages(message: Message): ImageAttachment[] {
  const images: ImageAttachment[] = [];

  for (const attachment of message.attachments.values()) {
    if (images.length >= MAX_IMAGES) break;
    const contentType = attachment.contentType ?? "";
    if (!ALLOWED_IMAGE_CONTENT_TYPES.has(contentType)) continue;

    const parsed = ImageAttachmentSchema.safeParse({
      url: attachment.url,
      contentType,
      name: attachment.name,
    });
    if (parsed.success) images.push(parsed.data);
  }

  return images;
}

/** Walks the Discord reply chain upward, bounded by MAX_REPLY_CHAIN_DEPTH. */
async function walkReplyChain(
  message: Message,
  client: Client,
): Promise<ReplyChainMessage[]> {
  const chain: ReplyChainMessage[] = [];
  let current: Message | null = message;

  for (let depth = 0; depth < MAX_REPLY_CHAIN_DEPTH; depth++) {
    if (!current?.reference?.messageId) break;

    try {
      const channel = await client.channels.fetch(current.reference.channelId);
      if (!channel?.isTextBased()) break;

      const ref: Message = await channel.messages.fetch(
        current.reference.messageId,
      );
      const parsed = ReplyChainMessageSchema.safeParse({
        id: ref.id,
        author: ref.author.username,
        authorId: ref.author.id,
        content: ref.content,
        timestamp: ref.createdAt,
        images: collectImages(ref),
        isBotMessage: ref.author.bot,
      });

      if (parsed.success) chain.unshift(parsed.data); // oldest first
      current = ref;
    } catch {
      break; // message deleted / no access
    }
  }

  return chain;
}

/**
 * Phase 0 — Intake.
 * Detects the trigger, walks the reply chain, collects images.
 */
export async function intake(
  message: Message,
  client: Client,
): Promise<IntakeResult> {
  const replyChain = await walkReplyChain(message, client);
  const triggerImages = collectImages(message);

  const result = IntakeResultSchema.parse({
    triggerMessageId: message.id,
    userId: message.author.id,
    guildId: message.guildId,
    channelId: message.channelId,
    userQuery: message.content,
    replyChain,
    triggerImages,
  });

  log.debug(
    `[Phase 0 — Intake]\n` +
      `  replyChain : ${result.replyChain.length} message(s)` +
      (result.replyChain.length > 0
        ? ` → [${result.replyChain.map((m) => m.author).join(", ")}]`
        : "") +
      `\n  triggerImages: ${result.triggerImages.length}` +
      (result.triggerImages.length > 0
        ? ` → [${result.triggerImages.map((i) => i.name).join(", ")}]`
        : ""),
  );

  return result;
}
