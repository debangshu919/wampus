import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";

const SubcommandConfigSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  syntax: z.string().min(1),
  usageExamples: z.array(z.string().min(1)).min(1),
  premium: z.boolean().default(false),
  administrator: z.boolean().default(false),
  developer: z.boolean().default(false),
});

const CommandConfigSchema = z.object({
  description: z.string().min(1),
  subcommands: z.array(SubcommandConfigSchema),
  premium: z.boolean().default(false),
  administrator: z.boolean().default(false),
  developer: z.boolean().default(false),
});

const DeveloperConfigSchema = z.object({
  username: z.string().min(1),
  userid: z.union([z.string(), z.number(), z.bigint()]).transform(String),
});

const LinkConfigSchema = z.object({
  url: z.string().url(),
  emoji: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    animated: z.boolean().default(false),
  }),
});

const BotConfigSchema = z.object({
  bot: z.object({
    name: z.string().min(1),
    description: z.string().min(1),
    developer: z.array(DeveloperConfigSchema).min(1),
    version: z.string().min(1),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, "Expected a six-digit hex color."),
    footer: z.string().min(1),
    status: z.enum(["online", "idle", "dnd", "invisible"]),
    statusText: z.string().min(1).max(128),
    links: z.object({
      invite: LinkConfigSchema,
      server: LinkConfigSchema,
      website: LinkConfigSchema,
    }),
  }),
  commands: z.object({
    about: CommandConfigSchema,
    help: CommandConfigSchema,
    premium: CommandConfigSchema,
    config: CommandConfigSchema,
  }),
});

const rawConfig = parse(
  readFileSync(new URL("../../config.yml", import.meta.url), "utf8"),
  { intAsBigInt: true },
);
const result = BotConfigSchema.safeParse(rawConfig);

if (!result.success) {
  throw new Error(`Invalid config.yml:\n${result.error.message}`);
}

export const botConfig = result.data;
export const botSlug = botConfig.bot.name
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
export type CommandName = keyof typeof botConfig.commands;
export type CommandConfig =
  (typeof botConfig.commands)[keyof typeof botConfig.commands];

export function getSubcommandDescription(
  commandName: CommandName,
  subcommandName: string,
): string {
  const subcommand = botConfig.commands[commandName].subcommands.find(
    (entry) => entry.name === subcommandName,
  );

  if (!subcommand) {
    throw new Error(
      `Missing ${commandName} subcommand metadata for ${subcommandName}.`,
    );
  }

  return subcommand.description;
}
