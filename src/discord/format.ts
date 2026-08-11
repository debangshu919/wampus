import type { Message } from "discord.js";

const MAX_DISCORD_LENGTH = 2000;

/**
 * Sends a single plain reply on the invoking message.
 * Falls back to chunked replies only if the model overruns 2000 chars.
 */
export async function sendReply(
  triggerMessage: Message,
  content: string,
): Promise<void> {
  if (content.length <= MAX_DISCORD_LENGTH) {
    await triggerMessage.reply({ content });
    return;
  }

  // Safety fallback: chunk into ≤2000-char pieces
  const chunks = chunkText(content, MAX_DISCORD_LENGTH);
  for (const chunk of chunks) {
    await triggerMessage.reply({ content: chunk });
  }
}

function chunkText(text: string, maxLength: number): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    // Prefer splitting at a newline or space boundary
    let end = Math.min(start + maxLength, text.length);
    if (end < text.length) {
      const lastNewline = text.lastIndexOf("\n", end);
      const lastSpace = text.lastIndexOf(" ", end);
      const boundary = Math.max(lastNewline, lastSpace);
      if (boundary > start) end = boundary + 1;
    }
    chunks.push(text.slice(start, end).trim());
    start = end;
  }
  return chunks;
}
