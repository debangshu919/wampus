import { inspect } from "node:util";
import chalk from "chalk";
import { EmbedBuilder, WebhookClient } from "discord.js";
import winston from "winston";
import { env } from "./env.js";

type LogLevel = "debug" | "info" | "warn" | "error";

const levelColors: Record<LogLevel, (value: string) => string> = {
  debug: chalk.gray,
  info: chalk.cyan,
  warn: chalk.yellow,
  error: chalk.red,
};

const embedColors: Record<LogLevel, number> = {
  debug: 0x808080,
  info: 0x3498db,
  warn: 0xf1c40f,
  error: 0xe74c3c,
};

const logWebhook = env.LOG_WEBHOOK_URL
  ? new WebhookClient({ url: env.LOG_WEBHOOK_URL })
  : null;

const winstonLogger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.printf(({ level, message, timestamp }) => {
      const normalizedLevel = level as LogLevel;
      const label = level.toUpperCase().padEnd(5);
      return `${chalk.dim(timestamp)} ${levelColors[normalizedLevel](label)} ${message}`;
    }),
  ),
  transports: [new winston.transports.Console()],
});

function formatArg(value: unknown): string {
  if (value instanceof Error) return value.stack ?? value.message;
  if (typeof value === "string") return value;
  return inspect(value, { depth: 5, colors: false, breakLength: Infinity });
}

function write(level: LogLevel, args: unknown[]): void {
  const message = args.map(formatArg).join(" ");
  winstonLogger.log(level, message);

  if (
    level === "debug" ||
    !logWebhook ||
    !winstonLogger.isLevelEnabled(level)
  ) {
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(embedColors[level])
    .setTitle(level.toUpperCase())
    .setDescription(message.slice(0, 4_096))
    .setTimestamp();

  void logWebhook.send({ embeds: [embed] }).catch((error: unknown) => {
    // Keep webhook outages from affecting the bot or recursively logging.
    console.error("[Logging] Failed to send log webhook event:", error);
  });
}

export const log = {
  debug: (...args: unknown[]) => write("debug", args),
  info: (...args: unknown[]) => write("info", args),
  warn: (...args: unknown[]) => write("warn", args),
  error: (...args: unknown[]) => write("error", args),
};
