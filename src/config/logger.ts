import { inspect } from "node:util";
import chalk from "chalk";
import winston from "winston";
import { env } from "./env.js";

type LogLevel = "debug" | "info" | "warn" | "error";

const levelColors: Record<LogLevel, (value: string) => string> = {
  debug: chalk.gray,
  info: chalk.cyan,
  warn: chalk.yellow,
  error: chalk.red,
};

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
  winstonLogger.log(level, args.map(formatArg).join(" "));
}

export const log = {
  debug: (...args: unknown[]) => write("debug", args),
  info: (...args: unknown[]) => write("info", args),
  warn: (...args: unknown[]) => write("warn", args),
  error: (...args: unknown[]) => write("error", args),
};
