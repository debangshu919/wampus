import type { CommandConfig } from "../../config/bot.js";

export type SubcommandMetadata = {
  name: string;
  description: string;
  syntax: string;
  usageExamples: string[];
  premium: boolean;
  administrator: boolean;
  developer: boolean;
};

export type CommandMetadata = {
  name: string;
  description: string;
  subcommands: SubcommandMetadata[];
  premium: boolean;
  administrator: boolean;
  developer: boolean;
};

export function toCommandMetadata(
  name: string,
  config: CommandConfig,
): CommandMetadata {
  return {
    name,
    description: config.description,
    subcommands: config.subcommands,
    premium: config.premium,
    administrator: config.administrator,
    developer: config.developer,
  };
}
