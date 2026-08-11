import "dotenv/config";
import {
  ActivityType,
  Client,
  GatewayIntentBits,
  MessageFlags,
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

client.on("messageCreate", handleMessageCreate(client));

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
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
});

client.on("error", (err) => {
  log.error("Discord client error:", err);
});

await client.login(env.DISCORD_TOKEN);
