import "dotenv/config";
import {
  ActivityType,
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  MessageFlags,
  WebhookClient,
} from "discord.js";
import { render } from "oh-my-logo";
import { botConfig } from "./config/bot.js";
import { env } from "./config/env.js";
import { log } from "./config/logger.js";
import { handleCommand, registerCommands } from "./discord/commands/index.js";
import { handleMessageCreate } from "./discord/events/messageCreate.js";

const isProduction = process.argv.includes("--prod");

const logo = await render("Wampus", {
  palette: "ocean",
  direction: "horizontal",
});
console.log(`\n${logo}\n`);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // privileged — must be enabled in Dev Portal
  ],
});

const guildJoinWebhook = env.GUILD_JOIN_WEBHOOK_URL
  ? new WebhookClient({ url: env.GUILD_JOIN_WEBHOOK_URL })
  : null;

let isShuttingDown = false;
const activeOperations = new Set<Promise<unknown>>();

function trackOperation(operation: Promise<unknown>): void {
  activeOperations.add(operation);
  void operation.finally(() => activeOperations.delete(operation));
}

client.once("clientReady", async (c) => {
  log.info(`[Discord] Logged in as ${c.user.tag}`);
  log.info(
    `[Runtime] Running in ${isProduction ? "production" : "development"} mode.`,
  );
  c.user.setPresence({
    status: botConfig.bot.status,
    activities: [
      {
        name: botConfig.bot.statusText,
        type: ActivityType.Playing,
      },
    ],
  });
  try {
    // Use application.commands.set(commands) without DEV_GUILD_ID for global production commands.
    await registerCommands(c);
  } catch (error) {
    log.error("[Commands] Registration failed.", error);
  }
});

client.on("guildCreate", (guild) => {
  if (!guildJoinWebhook) return;

  const embed = new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle("Joined a new server")
    .setDescription(`**${guild.name}**`)
    .addFields({
      name: "Members",
      value: guild.memberCount.toLocaleString(),
      inline: true,
    })
    .setTimestamp();

  const iconUrl = guild.iconURL({ size: 256 });
  if (iconUrl) embed.setThumbnail(iconUrl);

  void guildJoinWebhook.send({ embeds: [embed] }).catch((error: unknown) => {
    console.error("[Guild join] Failed to send webhook event:", error);
  });
});

const messageHandler = handleMessageCreate(client);
client.on("messageCreate", (message) => {
  if (isShuttingDown) return;
  trackOperation(messageHandler(message));
});

client.on("interactionCreate", (interaction) => {
  if (isShuttingDown) return;
  if (!interaction.isChatInputCommand()) return;
  trackOperation(
    (async () => {
      try {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await handleCommand(interaction);
      } catch (error) {
        log.error("[Commands] Handling failed.", error);
        const content = `Something went wrong while handling the ${botConfig.bot.name} command.`;
        try {
          if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content });
          } else {
            await interaction.reply({ content, flags: MessageFlags.Ephemeral });
          }
        } catch (replyError) {
          log.error("[Commands] Failed to send error response.", replyError);
        }
      }
    })(),
  );
});

client.on("error", (err) => {
  log.error("Discord client error:", err);
});

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log.info(`[Runtime] Received ${signal}; shutting down gracefully.`);

  client.destroy();

  const pending = [...activeOperations];
  if (pending.length > 0) {
    await Promise.race([
      Promise.allSettled(pending),
      new Promise<void>((resolve) => setTimeout(resolve, 10_000)),
    ]);
  }

  log.info("[Runtime] Shutdown complete.");
  process.exit(0);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

await client.login(env.DISCORD_TOKEN);
