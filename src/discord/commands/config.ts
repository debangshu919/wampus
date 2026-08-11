import {
  ChannelType,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { botConfig, getSubcommandDescription } from "../../config/bot.js";
import {
  getGuildConfig,
  invalidateGuildConfigCache,
  upsertGuildConfig,
} from "../../db/repositories/guildConfig.js";
import { toCommandMetadata } from "./metadata.js";

export const configMetadata = toCommandMetadata(
  "/config",
  botConfig.commands.config,
);

export const configCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription(botConfig.commands.config.description)
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((subcommand) =>
    subcommand
      .setName("show")
      .setDescription(getSubcommandDescription("config", "show")),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("enable")
      .setDescription(getSubcommandDescription("config", "enable")),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("disable")
      .setDescription(getSubcommandDescription("config", "disable")),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("channel-add")
      .setDescription(getSubcommandDescription("config", "channel-add"))
      .addChannelOption((option) =>
        option
          .setName("channel")
          .setDescription("Channel to allow")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("channel-remove")
      .setDescription(getSubcommandDescription("config", "channel-remove"))
      .addChannelOption((option) =>
        option
          .setName("channel")
          .setDescription("Channel to remove")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("persona-set")
      .setDescription(getSubcommandDescription("config", "persona-set"))
      .addStringOption((option) =>
        option
          .setName("text")
          .setDescription(`Additional instructions for ${botConfig.bot.name}`)
          .setRequired(true)
          .setMaxLength(1_000),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("persona-clear")
      .setDescription(getSubcommandDescription("config", "persona-clear")),
  );

export async function handleConfigCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const guildId = interaction.guildId;
  if (!guildId) throw new Error("Config command requires a guild.");

  const subcommand = interaction.options.getSubcommand();
  if (subcommand === "show") {
    const config = await getGuildConfig(guildId);
    const channels = config
      ? (JSON.parse(config.allowed_channels) as string[])
      : [];
    const channelText = channels.length
      ? channels.map((id) => `<#${id}>`).join(", ")
      : "all channels";
    await interaction.editReply({
      content: `${botConfig.bot.name} is ${config?.enabled === false ? "disabled" : "enabled"}. Allowed channels: ${channelText}. Persona: ${config?.persona ?? "none"}`,
    });
    return;
  }

  if (subcommand === "enable" || subcommand === "disable") {
    await upsertGuildConfig(guildId, {
      enabled: subcommand === "enable",
    });
    invalidateGuildConfigCache(guildId);
    await interaction.editReply({
      content: `${botConfig.bot.name} is now ${subcommand === "enable" ? "enabled" : "disabled"}.`,
    });
    return;
  }

  if (subcommand === "persona-set" || subcommand === "persona-clear") {
    await upsertGuildConfig(guildId, {
      persona:
        subcommand === "persona-set"
          ? interaction.options.getString("text", true)
          : null,
    });
    invalidateGuildConfigCache(guildId);
    await interaction.editReply({
      content:
        subcommand === "persona-set" ? "Persona updated." : "Persona cleared.",
    });
    return;
  }

  const channel = interaction.options.getChannel("channel", true);
  const config = await getGuildConfig(guildId);
  const channels = new Set(
    config ? (JSON.parse(config.allowed_channels) as string[]) : [],
  );
  if (subcommand === "channel-add") channels.add(channel.id);
  if (subcommand === "channel-remove") channels.delete(channel.id);
  await upsertGuildConfig(guildId, {
    allowed_channels: JSON.stringify([...channels]),
  });
  invalidateGuildConfigCache(guildId);
  await interaction.editReply({
    content:
      subcommand === "channel-add"
        ? `${channel} is now allowed.`
        : `${channel} was removed. An empty list allows all channels.`,
  });
}
