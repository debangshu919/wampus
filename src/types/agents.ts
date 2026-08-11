import { z } from "zod";

// ── Intake ────────────────────────────────────────────────────────────────────

export const ImageAttachmentSchema = z.object({
  url: z.string().url(),
  contentType: z.string(),
  name: z.string(),
});
export type ImageAttachment = z.infer<typeof ImageAttachmentSchema>;

export const ReplyChainMessageSchema = z.object({
  id: z.string(),
  author: z.string(),
  authorId: z.string(),
  content: z.string(),
  timestamp: z.coerce.date(),
  images: z.array(ImageAttachmentSchema),
  isBotMessage: z.boolean(),
});
export type ReplyChainMessage = z.infer<typeof ReplyChainMessageSchema>;

export const IntakeResultSchema = z.object({
  triggerMessageId: z.string(),
  userId: z.string(),
  guildId: z.string().nullable(),
  channelId: z.string(),
  userQuery: z.string(),
  replyChain: z.array(ReplyChainMessageSchema),
  /** Images attached directly to the trigger message (≤4). */
  triggerImages: z.array(ImageAttachmentSchema),
});
export type IntakeResult = z.infer<typeof IntakeResultSchema>;

// ── Guardrail agent ──────────────────────────────────────────────────────────

export const GuardrailCategorySchema = z.enum([
  "injection",
  "harmful",
  "hate",
  "nsfw",
  "spam",
]);
export type GuardrailCategory = z.infer<typeof GuardrailCategorySchema>;

export const GuardrailOutputSchema = z.object({
  verdict: z.enum(["allow", "block"]),
  /** Null when verdict is "allow". */
  category: GuardrailCategorySchema.nullable(),
  /** One short line, for logs only — never shown to users. */
  reason: z.string(),
});
export type GuardrailOutput = z.infer<typeof GuardrailOutputSchema>;

// ── Router agent ─────────────────────────────────────────────────────────────

export const RouterOutputSchema = z.object({
  userIntent: z.enum(["question", "image_request", "chit_chat", "command"]),
  isSelfContained: z.boolean(),
  needsChannelContext: z.boolean(),
  contextQuery: z.string(),
  needsWebSearch: z.boolean(),
  /**
   * One focused search query per distinct subject. Split multi-subject
   * questions (e.g. "params in A vs B") into one query each so results
   * don't get diluted. Empty array when no web search is needed.
   */
  webSearchQueries: z.array(z.string()),
  needsImageGen: z.boolean(),
  clarificationNeeded: z.boolean(),
  clarificationQuestion: z.string().nullable(),
});
export type RouterOutput = z.infer<typeof RouterOutputSchema>;

// ── Context candidate (retrieval phase) ──────────────────────────────────────

export const ContextCandidateSchema = z.object({
  id: z.string(),
  author: z.string(),
  ts: z.coerce.date(),
  content: z.string(),
  hasImage: z.boolean(),
  images: z.array(ImageAttachmentSchema),
  isReplyChain: z.boolean(),
});
export type ContextCandidate = z.infer<typeof ContextCandidateSchema>;

// ── Selector agent ───────────────────────────────────────────────────────────

export const SelectorOutputSchema = z.object({
  /** Sequential indices from the candidate list (the bracket numbers like [3], [12]). NOT Discord snowflake IDs. */
  selectedIndices: z.array(z.number().int().nonnegative()),
  rationale: z.string(),
});
export type SelectorOutput = z.infer<typeof SelectorOutputSchema>;

// ── Image-Prompt agent ───────────────────────────────────────────────────────

export const ImageSizeSchema = z.enum(["1024x1024", "1536x1024", "1024x1536"]);
export type ImageSize = z.infer<typeof ImageSizeSchema>;

export const ImagePromptOutputSchema = z.object({
  prompt: z.string(),
  size: ImageSizeSchema,
});
export type ImagePromptOutput = z.infer<typeof ImagePromptOutputSchema>;

// ── ImageProvider interface ───────────────────────────────────────────────────

export interface ImageProvider {
  generate(
    prompt: string,
    opts: { size: ImageSize },
  ): Promise<{ url?: string; buffer?: Buffer }>;
}
