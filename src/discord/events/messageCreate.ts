import type { Client, Message } from "discord.js";
import { botConfig } from "../../config/bot.js";
import { env } from "../../config/env.js";
import { log } from "../../config/logger.js";
import { getCachedGuildConfig } from "../../db/repositories/guildConfig.js";
import { upsertUser } from "../../db/repositories/users.js";
import { runPipeline } from "../../pipeline/orchestrator.js";
import { intake } from "../intake.js";
import { RateLimiter } from "../rateLimit.js";

const requestRateLimiter = new RateLimiter(
  env.RATE_LIMIT_MAX,
  env.RATE_LIMIT_WINDOW_SEC * 1_000,
);

/**
 * Returns the `messageCreate` event handler.
 * Uses a closure so the discord Client is available without a global.
 */
export function handleMessageCreate(client: Client) {
  return async (message: Message): Promise<void> => {
    // Ignore self and other bots
    if (message.author.bot) return;
    if (!client.user) return;

    const isMention = message.mentions.has(client.user);
    const isReplyToBot =
      message.reference != null &&
      message.mentions.repliedUser?.id === client.user.id;

    if (!isMention && !isReplyToBot) return;

    if (message.guildId) {
      try {
        const config = await getCachedGuildConfig(message.guildId);
        if (config?.enabled === false) return;
        const allowedChannels = JSON.parse(
          config?.allowed_channels ?? "[]",
        ) as string[];
        if (
          allowedChannels.length > 0 &&
          !allowedChannels.includes(message.channelId)
        ) {
          return;
        }
      } catch (error) {
        // The bot remains usable if config storage is temporarily unavailable.
        log.warn(
          "[Guild config] Failed to read config; allowing request.",
          error,
        );
      }
    }

    const rateLimitKey = `${message.guildId ?? "dm"}:${message.author.id}`;
    if (!requestRateLimiter.tryConsume(rateLimitKey)) {
      if (requestRateLimiter.shouldNotify(rateLimitKey)) {
        await message.reply(
          "You're sending requests too quickly. Try again in a minute.",
        );
      }
      return;
    }

    log.debug(
      `[Trigger] user=${message.author.id} type=${isMention ? "mention" : "reply-to-bot"} channel=${message.channelId}`,
    );

    // Signal responsiveness — refresh every 8 s because Discord drops the
    // typing indicator after ~10 s and the pipeline can take longer.
    const typingChannel =
      "sendTyping" in message.channel
        ? (message.channel as { sendTyping: () => Promise<void> })
        : null;
    if (typingChannel) await typingChannel.sendTyping();
    const typingInterval = typingChannel
      ? setInterval(() => void typingChannel.sendTyping(), 8_000)
      : null;

    try {
      try {
        await upsertUser(message.author.id);
      } catch (error) {
        log.warn(
          "[Users] Failed to upsert user; usage tracking will be skipped.",
          error,
        );
      }
      const intakeResult = await intake(message, client);
      await runPipeline(message, intakeResult);
    } catch (err) {
      log.error("Pipeline error:", err);
      await message.reply(
        `${botConfig.bot.name} ran into a problem — try again in a moment.`,
      );
    } finally {
      if (typingInterval) clearInterval(typingInterval);
    }
  };
}
