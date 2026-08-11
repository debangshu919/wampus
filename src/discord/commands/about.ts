import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  EmbedBuilder,
  SlashCommandBuilder,
} from "discord.js";
import { botConfig } from "../../config/bot.js";
import { toCommandMetadata } from "./metadata.js";

export const aboutMetadata = toCommandMetadata(
  "/about",
  botConfig.commands.about,
);

export const aboutCommand = new SlashCommandBuilder()
  .setName("about")
  .setDescription(aboutMetadata.description);

export async function handleAboutCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  const client = interaction.client;
  const userCount = client.guilds.cache.reduce(
    (total, guild) => total + guild.memberCount,
    0,
  );
  const botUser = client.user;
  const developers = botConfig.bot.developer
    .map(
      ({ username, userid }) =>
        `[${username}](https://discord.com/users/${userid})`,
    )
    .join("\n");
  const embed = new EmbedBuilder()
    .setColor(Number.parseInt(botConfig.bot.color.slice(1), 16))
    .setTitle(botConfig.bot.name)
    .setDescription(botConfig.bot.description)
    .addFields(
      { name: "Developer", value: developers, inline: false },
      {
        name: "Servers",
        value: formatNumber(client.guilds.cache.size),
        inline: true,
      },
      { name: "Users", value: formatNumber(userCount), inline: true },
      { name: "Ping", value: `${Math.max(0, client.ws.ping)}ms`, inline: true },
      { name: "Version", value: `v${botConfig.bot.version}`, inline: true },
      { name: "Uptime", value: formatDuration(process.uptime()), inline: true },
      {
        name: "Memory",
        value: formatMemory(process.memoryUsage().rss),
        inline: true,
      },
    )
    .setFooter({ text: botConfig.bot.footer });

  if (botUser) {
    embed.setThumbnail(
      botUser.displayAvatarURL({ extension: "png", size: 256 }),
    );
  }

  const links = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setLabel("Invite")
      .setEmoji(botConfig.bot.links.invite.emoji)
      .setURL(botConfig.bot.links.invite.url)
      .setStyle(ButtonStyle.Link),
    new ButtonBuilder()
      .setLabel("Server")
      .setEmoji(botConfig.bot.links.server.emoji)
      .setURL(botConfig.bot.links.server.url)
      .setStyle(ButtonStyle.Link),
    new ButtonBuilder()
      .setLabel("Website")
      .setEmoji(botConfig.bot.links.website.emoji)
      .setURL(botConfig.bot.links.website.url)
      .setStyle(ButtonStyle.Link),
  );

  await interaction.editReply({ embeds: [embed], components: [links] });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatMemory(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}
