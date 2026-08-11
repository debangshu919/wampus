import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  ComponentType,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import { botConfig } from "../../config/bot.js";
import type { CommandMetadata, SubcommandMetadata } from "./metadata.js";

const premiumEmoji = "<:wampus_premium:1536646637664075867>";
const administratorEmoji = "<:wampus_admin:1536648017166336140>";
const developerEmoji = "<:wampus_dev:1536648057192448040>";
const commandArrowEmoji = "<:arrow:1536650857217527818>";

export const helpMetadata = {
  name: "/help",
  description: botConfig.commands.help.description,
  subcommands: [],
  premium: false,
  administrator: false,
  developer: false,
};

export const helpCommand = new SlashCommandBuilder()
  .setName("help")
  .setDescription(helpMetadata.description);

export async function handleHelpCommand(
  interaction: ChatInputCommandInteraction,
  commandMetadata: CommandMetadata[],
): Promise<void> {
  if (commandMetadata.length === 0) {
    await interaction.editReply({
      content: "No commands are available right now.",
    });
    return;
  }

  let page = 0;
  const firstCommand = commandMetadata[page];
  if (!firstCommand) return;

  const reply = await interaction.editReply({
    embeds: [
      buildHelpEmbed(
        firstCommand,
        page,
        commandMetadata.length,
        interaction.client.user.displayAvatarURL(),
      ),
    ],
    components: [buildNavigation(page, commandMetadata.length)],
  });

  const collector = reply.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 120_000,
  });

  collector.on("collect", async (buttonInteraction) => {
    if (buttonInteraction.user.id !== interaction.user.id) {
      await buttonInteraction.reply({
        content: "Only the person who opened this guide can use its controls.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    page += buttonInteraction.customId === "help-next" ? 1 : -1;
    const selectedCommand = commandMetadata[page];
    if (!selectedCommand) return;

    await buttonInteraction.update({
      embeds: [
        buildHelpEmbed(
          selectedCommand,
          page,
          commandMetadata.length,
          interaction.client.user.displayAvatarURL(),
        ),
      ],
      components: [buildNavigation(page, commandMetadata.length)],
    });
  });

  collector.on("end", async () => {
    await interaction.editReply({
      components: [buildNavigation(page, commandMetadata.length, true)],
    });
  });
}

function buildHelpEmbed(
  command: CommandMetadata,
  page: number,
  pageCount: number,
  botIconUrl: string,
): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(Number.parseInt(botConfig.bot.color.slice(1), 16))
    .setAuthor({
      name: `${botConfig.bot.name.toUpperCase()}  /  COMMAND GUIDE`,
    })
    .setTitle(
      `${commandArrowEmoji} ${command.name}${command.premium ? ` ${premiumEmoji}` : ""}${
        command.administrator ? ` ${administratorEmoji}` : ""
      }${command.developer ? ` ${developerEmoji}` : ""}`,
    )
    .setDescription(
      [
        command.description,
        command.administrator
          ? "> Note: This command requires `Administrator` permissions."
          : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    )
    .setFooter({
      text: `${botConfig.bot.name}  •  Page ${page + 1} of ${pageCount}`,
      iconURL: botIconUrl,
    });

  for (const subcommand of command.subcommands) {
    embed.addFields({
      name: `${formatCommandName(command, subcommand)}`,
      value: formatSubcommand(subcommand),
      inline: false,
    });
  }

  if (command.subcommands.length === 0) {
    embed.addFields({
      name: "Usage",
      value: `Run \`${command.name}\` to use this command.`,
      inline: false,
    });
  }

  return embed;
}

function formatSubcommand(subcommand: SubcommandMetadata): string {
  const examples = subcommand.usageExamples
    .map((example) => `- \`${example}\``)
    .join("\n");

  return [
    subcommand.description,
    `**Usage**  \`${subcommand.syntax}\``,
    `**Example${subcommand.usageExamples.length === 1 ? "" : "s"}**\n${examples}`,
  ].join("\n");
}

function formatCommandName(
  command: CommandMetadata,
  subcommand: SubcommandMetadata,
): string {
  const badges = [
    subcommand.premium ? premiumEmoji : "",
    subcommand.administrator ? administratorEmoji : "",
    subcommand.developer ? developerEmoji : "",
  ].join("");
  return `${commandArrowEmoji} /${command.name.slice(1)} ${subcommand.name}${badges ? ` ${badges}` : ""}`;
}

function buildNavigation(
  page: number,
  pageCount: number,
  disabled = false,
): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("help-previous")
      .setLabel("Previous")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || page === 0),
    new ButtonBuilder()
      .setCustomId("help-next")
      .setLabel("Next")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled || page === pageCount - 1),
  );
}
