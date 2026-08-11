import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";
import { botConfig, getSubcommandDescription } from "../../config/bot.js";
import { getGuildConfig } from "../../db/repositories/guildConfig.js";
import {
  getUserByDiscordId,
  setUserPremium,
} from "../../db/repositories/users.js";
import { toCommandMetadata } from "./metadata.js";

export const premiumMetadata = toCommandMetadata(
  "/premium",
  botConfig.commands.premium,
);

export const premiumCommand = new SlashCommandBuilder()
  .setName("premium")
  .setDescription(botConfig.commands.premium.description)
  .addSubcommand((subcommand) =>
    subcommand
      .setName("status")
      .setDescription(getSubcommandDescription("premium", "status")),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("set")
      .setDescription(getSubcommandDescription("premium", "set"))
      .addUserOption((option) =>
        option
          .setName("user")
          .setDescription("User to update")
          .setRequired(true),
      )
      .addBooleanOption((option) =>
        option
          .setName("enabled")
          .setDescription("Whether image generation is enabled")
          .setRequired(true),
      ),
  );

export async function handlePremiumCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (interaction.options.getSubcommand() === "status") {
    const user = await getUserByDiscordId(interaction.user.id);
    const guild = interaction.guildId
      ? await getGuildConfig(interaction.guildId)
      : undefined;

    await interaction.editReply({
      content: [
        `Your premium: **${user?.is_premium ? "enabled" : "disabled"}**`,
        `Server premium: **${guild?.is_premium ? "enabled" : "disabled"}**`,
      ].join("\n"),
    });
    return;
  }

  const user = interaction.options.getUser("user", true);
  const enabled = interaction.options.getBoolean("enabled", true);

  await setUserPremium(user.id, enabled);
  await interaction.editReply({
    content: `${user.username} is now ${enabled ? "premium" : "not premium"}.`,
  });
}
