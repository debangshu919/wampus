import {
  type ChatInputCommandInteraction,
  type Client,
  PermissionFlagsBits,
} from "discord.js";
import { env } from "../../config/env.js";
import { log } from "../../config/logger.js";
import { aboutCommand, aboutMetadata, handleAboutCommand } from "./about.js";
import {
  configCommand,
  configMetadata,
  handleConfigCommand,
} from "./config.js";
import { handleHelpCommand, helpCommand, helpMetadata } from "./help.js";
import {
  handlePremiumCommand,
  premiumCommand,
  premiumMetadata,
} from "./premium.js";

const commands = [premiumCommand, configCommand, helpCommand, aboutCommand].map(
  (command) => command.toJSON(),
);
const commandMetadata = [
  premiumMetadata,
  configMetadata,
  helpMetadata,
  aboutMetadata,
];

const isProduction = process.argv.includes("--prod");

const ownerIds = new Set(
  env.OWNER_IDS.split(",")
    .map((id) => id.trim())
    .filter(Boolean),
);

function isAdmin(interaction: ChatInputCommandInteraction): boolean {
  return (
    ownerIds.has(interaction.user.id) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ===
      true
  );
}

function isDeveloper(interaction: ChatInputCommandInteraction): boolean {
  return ownerIds.has(interaction.user.id);
}

export async function registerCommands(client: Client): Promise<void> {
  if (!client.application)
    throw new Error("Discord application is unavailable.");
  if (!isProduction && !env.DEV_GUILD_ID) {
    throw new Error("DEV_GUILD_ID is required outside production mode.");
  }

  if (isProduction) {
    await client.application.commands.set(commands);
  } else {
    await client.application.commands.set(commands, env.DEV_GUILD_ID!);
  }
  log.info(
    `[Commands] Registered ${commands.length} ${isProduction ? "global" : "development guild"} command(s).`,
  );
}

export async function handleCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (interaction.commandName === "help") {
    await handleHelpCommand(
      interaction,
      commandMetadata.filter((command) => command.name !== "/help"),
    );
    return;
  }

  if (interaction.commandName === "about") {
    await handleAboutCommand(interaction);
    return;
  }

  if (!interaction.guildId) {
    await interaction.editReply({
      content: "These commands can only be used in a server.",
    });
    return;
  }
  if (
    interaction.commandName === "premium" &&
    interaction.options.getSubcommand() === "set" &&
    !isDeveloper(interaction)
  ) {
    await interaction.editReply({
      content: "Only the bot developer can use this command.",
    });
    return;
  }
  if (!isAdmin(interaction)) {
    await interaction.editReply({
      content: "You need the Administrator permission to do that.",
    });
    return;
  }

  if (interaction.commandName === "premium") {
    await handlePremiumCommand(interaction);
    return;
  }

  if (interaction.commandName === "config") {
    await handleConfigCommand(interaction);
  }
}
