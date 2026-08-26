import chalk from "chalk";
import { z } from "zod";

const EnvSchema = z.object({
  // Discord
  DISCORD_TOKEN: z.string().min(1),
  LOG_WEBHOOK_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().url().optional(),
  ),
  GUILD_JOIN_WEBHOOK_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().url().optional(),
  ),
  /** Test guild where slash commands are registered immediately in development. */
  DEV_GUILD_ID: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  /** Comma-separated Discord IDs that may run admin commands without a guild role. */
  OWNER_IDS: z.string().default(""),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(60),
  IMAGE_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(2),
  DISABLE_GUARDRAIL: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Global LLM fallback
  LLM_BASE_URL: z.string().url(),
  LLM_API_KEY: z.string().min(1),
  LLM_MODEL: z.string().min(1),

  // Per-agent overrides — optional; fall back to LLM_* at runtime
  GUARDRAIL_MODEL: z.string().optional(),
  GUARDRAIL_BASE_URL: z.string().url().optional(),
  GUARDRAIL_API_KEY: z.string().optional(),

  ROUTER_MODEL: z.string().optional(),
  ROUTER_BASE_URL: z.string().url().optional(),
  ROUTER_API_KEY: z.string().optional(),

  SELECTOR_MODEL: z.string().optional(),
  SELECTOR_BASE_URL: z.string().url().optional(),
  SELECTOR_API_KEY: z.string().optional(),

  ANSWER_MODEL: z.string().optional(),
  ANSWER_BASE_URL: z.string().url().optional(),
  ANSWER_API_KEY: z.string().optional(),

  IMGPROMPT_MODEL: z.string().optional(),
  IMGPROMPT_BASE_URL: z.string().url().optional(),
  IMGPROMPT_API_KEY: z.string().optional(),

  // Image generation (separate client)
  IMAGE_BASE_URL: z.string().url(),
  IMAGE_API_KEY: z.string().min(1),
  IMAGE_MODEL: z.string().default("gpt-image-1"),

  // Database
  DATABASE_URL: z.string().min(1),

  // Tavily
  TAVILY_API_KEY: z.string().min(1),
});

export type Env = z.infer<typeof EnvSchema>;

const result = EnvSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    chalk.red("Invalid environment variables:\n"),
    result.error.format(),
  );
  process.exit(1);
}

export const env: Env = result.data;
