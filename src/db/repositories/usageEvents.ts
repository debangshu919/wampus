import { db } from "../client.js";
import { usage_events } from "../schema.js";

type UsageEventType = "answer" | "image" | "search";

interface UsageEventInput {
  userId: string;
  guildId: string | null;
  type: UsageEventType;
  tokens?: number;
}

/** Records an event without exposing database details to the pipeline. */
export async function logUsageEvent(input: UsageEventInput): Promise<void> {
  await db.insert(usage_events).values({
    user_id: input.userId,
    guild_id: input.guildId,
    type: input.type,
    tokens: input.tokens,
  });
}
