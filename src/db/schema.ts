import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// ── Users ─────────────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  discord_id: text("discord_id").primaryKey(),
  is_premium: boolean("is_premium").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  notes: text("notes"),
});

// ── Usage events (analytics / cost tracking) ───────────────────────────────────

export const usage_events = pgTable("usage_events", {
  id: serial("id").primaryKey(),
  user_id: text("user_id")
    .notNull()
    .references(() => users.discord_id, { onDelete: "cascade" }),
  guild_id: text("guild_id"),
  type: text("type", { enum: ["answer", "image", "search"] }).notNull(),
  tokens: integer("tokens"),
  cost_usd: integer("cost_usd"), // stored as micro-cents to avoid floats
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Guild config ──────────────────────────────────────────────────────────────

export const guild_config = pgTable("guild_config", {
  guild_id: text("guild_id").primaryKey(),
  is_premium: boolean("is_premium").notNull().default(false),
  enabled: boolean("enabled").notNull().default(true),
  /** JSON array of allowed channel IDs. Empty = all channels allowed. */
  allowed_channels: text("allowed_channels").notNull().default("[]"),
  /** Custom persona / system prompt prefix. */
  persona: text("persona"),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
