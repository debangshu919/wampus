import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { guild_config } from "../schema.js";

export type GuildConfig = typeof guild_config.$inferSelect;

const CACHE_TTL_MS = 60_000;
const cache = new Map<
  string,
  { config: GuildConfig | undefined; expiresAt: number }
>();

/** Returns guild config, or undefined if not configured yet. */
export async function getGuildConfig(
  guildId: string,
): Promise<GuildConfig | undefined> {
  const rows = await db
    .select()
    .from(guild_config)
    .where(eq(guild_config.guild_id, guildId))
    .limit(1);
  return rows[0];
}

/** Reads guild config with a short TTL to avoid a DB request for every message. */
export async function getCachedGuildConfig(
  guildId: string,
): Promise<GuildConfig | undefined> {
  const cached = cache.get(guildId);
  if (cached && cached.expiresAt > Date.now()) return cached.config;

  const config = await getGuildConfig(guildId);
  cache.set(guildId, { config, expiresAt: Date.now() + CACHE_TTL_MS });
  return config;
}

export function invalidateGuildConfigCache(guildId: string): void {
  cache.delete(guildId);
}

/** Returns the set of allowed channel IDs (empty set = all channels allowed). */
export async function getAllowedChannels(
  guildId: string,
): Promise<Set<string>> {
  const config = await getGuildConfig(guildId);
  if (!config) return new Set();
  try {
    const arr = JSON.parse(config.allowed_channels) as string[];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

/** Checks if a channel is allowed. Returns true if no restrictions are set. */
export async function isChannelAllowed(
  guildId: string,
  channelId: string,
): Promise<boolean> {
  const allowed = await getAllowedChannels(guildId);
  if (allowed.size === 0) return true; // no restrictions
  return allowed.has(channelId);
}

/** Upserts guild config with updated fields. */
export async function upsertGuildConfig(
  guildId: string,
  patch: Partial<Omit<GuildConfig, "guild_id" | "created_at">>,
): Promise<void> {
  const existing = await getGuildConfig(guildId);
  if (existing) {
    await db
      .update(guild_config)
      .set({ ...patch, updated_at: new Date() })
      .where(eq(guild_config.guild_id, guildId));
  } else {
    await db.insert(guild_config).values({ guild_id: guildId, ...patch });
  }
  invalidateGuildConfigCache(guildId);
}
