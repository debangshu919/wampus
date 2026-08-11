import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { users } from "../schema.js";

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

/** Returns the user record or undefined if not found. */
export async function getUserByDiscordId(
  discordId: string,
): Promise<User | undefined> {
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.discord_id, discordId))
    .limit(1);
  return rows[0];
}

/** Upserts a user — creates if not found, returns the record. */
export async function upsertUser(discordId: string): Promise<User> {
  await db
    .insert(users)
    .values({ discord_id: discordId })
    .onConflictDoNothing();
  const user = await getUserByDiscordId(discordId);
  if (!user) throw new Error(`Could not create user ${discordId}.`);
  return user;
}

/** Toggles or sets the premium flag for a user. Admin-only operation. */
export async function setUserPremium(
  discordId: string,
  isPremium: boolean,
): Promise<void> {
  await upsertUser(discordId);
  await db
    .update(users)
    .set({ is_premium: isPremium })
    .where(eq(users.discord_id, discordId));
}
