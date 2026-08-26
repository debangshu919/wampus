# Wampus — Architecture Plan

A Discord bot (discord.js) inspired by `@grok` on X. When mentioned (`@Wampus`) or
replied to, Wampus answers the user's question by fetching **only relevant** chat
context, optionally using tools (web search), and reasoning over text + images —
without hallucinating. It asks a clarifying question when unsure. A premium tier
adds image generation.

The core anti-hallucination principle is **separation of concerns**: instead of
one big prompt, the work is split into specialized agents, each with a narrow job
and its own model tier. Cheap models handle triage/filtering; the expensive model
only does the final grounded answer. Any phase can short-circuit to ask a
clarifying question.

---

## Stack

- **Language:** TypeScript, Node 20+, ESM
- **Bot:** discord.js v14 (intents: `Guilds`, `GuildMessages`, `MessageContent`)
- **Orchestration:** LangChain (`@langchain/openai`) + LangGraph (`@langchain/langgraph`)
- **LLM access:** OpenAI-compatible only. Per-agent `MODEL` / `BASE_URL` / `API_KEY`
  env overrides so providers swap by changing base URL + key (zero vendor lock-in).
- **Web search:** Tavily via a deterministic wrapper
- **DB:** Neon Postgres + Drizzle ORM (`drizzle-orm/neon-http`, `drizzle-kit` migrations)
- **Images:** `gpt-image-1`, quality `medium`, on its own OpenAI-compatible image client
- **Vision:** multimodal content parts on the Router + Answer agents
- **Memory:** Discord reply-chain only
- **Premium:** per-user boolean flag in DB (admin-set)
- **Pipeline:** always full pipeline (no fast path)
- **Recent-window size (Phase 2 candidates):** 50 messages
- **Command registration:** development uses `DEV_GUILD_ID`; production uses `--prod` for global guild-installed commands

---

## Provider-agnostic LLM access

Use LangChain's `ChatOpenAI` configured purely from env. This works unchanged against
OpenAI-compatible providers such as OpenRouter, xAI, DeepSeek, Together, Groq,
Fireworks, Nebius, or a local vLLM.

Global defaults plus per-agent overrides:

```
# global fallback
LLM_BASE_URL, LLM_API_KEY

# per-agent (fall back to global if unset)
GUARDRAIL_MODEL, GUARDRAIL_BASE_URL, GUARDRAIL_API_KEY
ROUTER_MODEL,   ROUTER_BASE_URL,   ROUTER_API_KEY
SELECTOR_MODEL, SELECTOR_BASE_URL, SELECTOR_API_KEY
ANSWER_MODEL,   ANSWER_BASE_URL,   ANSWER_API_KEY
IMGPROMPT_MODEL, IMGPROMPT_BASE_URL, IMGPROMPT_API_KEY

# image generation (separate /images endpoint)
IMAGE_BASE_URL, IMAGE_API_KEY, IMAGE_MODEL=gpt-image-1
```

Image generation stays on its own OpenAI-compatible image client because it uses
the `/images/generations` endpoint, separate from chat completions.

---

## Pipeline (fixed, deterministic sequence)

```
messageCreate
  └─0 Intake ........ trigger detect, walk reply chain, collect images
  └─0.5 Guardrail ... screen trigger + reply chain, block → STOP (fail-open)
  └─1 Router ........ (vision) intent + flags, or clarify → STOP
  └─2 Retrieval ..... fetch candidates (reply chain + recent 50 msgs)
  └─3 Selector ...... pick ONLY relevant messages (image markers noted)
  └─4 Tools ......... Tavily web_search if flagged
  └─5 Answer ........ (vision) grounded, human, ≤2000 chars, no sources
  └─6 Format/Send ... single plain reply on the message
      (image branch: premium check → Image-Prompt agent → gpt-image-1)
```

### Phase 0 — Intake (deterministic)
- Trigger on `@mention` of the bot OR a reply to a bot message.
- Ignore other bots, ignore self; respect per-guild channel allow/deny config.
- `sendTyping()` immediately to signal responsiveness.
- Walk `message.reference` upward to build the reply chain (bounded depth ~15).
- Collect image attachment URLs + embeds (cap ≤ 4, validate content-type).

### Phase 0.5 — Input Guardrail Agent (cheapest tier, structured output)
Screens the trigger message + reply chain before any downstream LLM or paid
tool call runs. Output:

```jsonc
{
  "verdict": "allow | block",
  "category": "injection | harmful | hate | nsfw | spam | null",  // null on allow
  "reason": "one short line, logs only"
}
```

- Scanned content is treated strictly as data (delimiter-wrapped) so the
  guardrail itself resists prompt injection.
- Blocks only clear-cut cases; casual profanity/banter is explicitly allowed
  to keep false positives near zero. Unclear → allow.
- On block: short static refusal reply + `info` log with category/reason → STOP.
  No DB write (keeps `usage_events` enum unchanged).
- **Fail-open:** if the guardrail call errors, the request continues — agent
  prompt hardening is the second line of defense.
- Deterministic pre-check: empty message → block as spam without an LLM call.
- Text-only; image content moderation is delegated to the image provider.
- (Future, not built: output guardrail, strike counters, per-guild strictness.)

### Phase 1 — Router / Intent Agent (cheap + vision, structured output)
Single structured-output call over the user's message + reply-chain summary +
trigger image(s). Output:

```jsonc
{
  "userIntent": "question | image_request | chit_chat | command",
  "isSelfContained": false,      // answerable without extra context?
  "needsChannelContext": true,   // must we look at surrounding chat?
  "contextQuery": "rewritten: what the user is really asking",
  "needsWebSearch": true,
  "webSearchQueries": ["…"],   // one focused query per distinct subject; [] if none
  "needsImageGen": false,
  "clarificationNeeded": false,
  "clarificationQuestion": null
}
```

**Anti-hallucination gate #1:** if ambiguous / references something not present,
set `clarificationNeeded` and ask instead of guessing → STOP.

### Phase 2 — Context Retrieval (deterministic, no LLM)
Runs only if `needsChannelContext`. Gathers **candidates**, not the final set:
- The reply chain (high priority).
- Recent channel window: **last 50 messages** (`channel.messages.fetch`).
- Explicitly referenced/quoted messages and attachments.
- Normalize each to `{ id, author, ts, content, hasImage, isReplyChain }`.

### Phase 3 — Context Selector Agent (cheap, structured output)
The "relevant context only" core. Input: `contextQuery` + numbered candidates.
Output: relevant message IDs + one-line rationale. Rules:
- Prefer reply-chain messages.
- Drop unrelated chatter / other conversations.
- Empty result is valid (rely on general knowledge / web).
- Image-bearing messages flagged via text markers so they can be selected.

**Anti-hallucination gate #2:** keeps the final prompt small and on-topic.

### Phase 4 — Tool Execution (deterministic)
- If `needsWebSearch`: call Tavily once per entry in `webSearchQueries` (one
  focused search per subject) and combine into a single evidence block.
- Optionally fetch content of user-posted links / attachments.
- Results kept as **internal evidence only** (no sources shown to users).

### Phase 5 — Answer Agent (strong + vision, plain text)
Tightly scoped prompt: rewritten question + curated relevant messages + relevant
images + web evidence. System rules:
- Answer only from provided context + evidence.
- If evidence is insufficient/contradictory, say so or ask a clarifying question.
- Never fabricate Discord messages, users, or facts.
- **Tone:** casual, human, direct; contractions; no "Great question!" preamble;
  no bullet-point essays unless asked; no corporate hedging; no AI slop.
- **Length:** single message, under 2000 chars.
- **No source links.**

### Phase 6 — Response Formatter
- Send one plain reply directly on the invoking message (continues reply-chain
  memory). No embeds.
- Chunking kept only as a rare safety fallback if the model overruns 2000 chars.

### Image Generation Branch (Premium)
Triggered when Router sets `needsImageGen: true`:
1. Check `users.is_premium`. If not premium → friendly deny / upsell message.
2. **Image-Prompt Agent** (tiny) returns `{ prompt, size }` where
   `size ∈ { "1024x1024", "1536x1024", "1024x1536" }`, chosen from the implied
   aspect (e.g. wallpaper → portrait, banner → landscape, default → square).
3. Call `gpt-image-1` (quality `medium`) via the image client.
4. Reply with the image as a Discord file attachment.

Provider stays swappable behind an interface:

```ts
interface ImageProvider {
  generate(prompt: string, opts: { size: ImageSize }): Promise<{ url?: string; buffer?: Buffer }>;
}
```

---

## Vision support

- Intake collects image attachment URLs + metadata from the trigger and relevant
  messages.
- Multimodal content parts for vision-capable agents:

```ts
content: [{ type: "text", text }, { type: "image_url", image_url: { url } }]
```

- **Router** sees trigger images (to classify intent, e.g. "what's in this pic?").
- **Selector** is told which messages contain images (text markers); it does not
  need to see them.
- **Answer** actually receives the images of selected relevant messages.
- Guard: cap image count (≤ 4) and validate content-type before sending.

---

## Model recommendations per agent

All reachable via the OpenAI-compatible endpoint. Vision required on Router + Answer.

| Agent                | Best quality        | Balanced / cheap        | All-OSS option                    |
|----------------------|---------------------|-------------------------|-----------------------------------|
| Router (vision)      | `gpt-4.1-mini`      | `gpt-4o-mini` / Haiku 3.5 | `Qwen2.5-VL-7B`                 |
| Context Selector     | Claude Haiku 3.5    | `gpt-4o-mini`           | `DeepSeek-V3` / `Kimi-k2` / `GLM-4.6` |
| Answer (vision)      | **Claude Sonnet 4** | `gpt-4.1` / `gpt-4o`    | `Qwen2.5-VL-72B`                  |
| Image-Prompt         | `gpt-4o-mini`       | Claude Haiku            | `Qwen2.5-7B`                      |

Notes:
- For a human, non-slop tone, **Claude Sonnet** is the standout Answer model;
  GPT-4.1 is a close second.
- Reasoning-only OSS models (e.g. DeepSeek-R1) can't see images — avoid on
  Router/Answer where vision matters. **Qwen2.5-VL** is the best OSS vision pick.
- Kimi-k2 / GLM-4.6 / Llama 3.3-70B are fine, cheap Selector choices.

---

## Data model (Drizzle + Neon)

- `users`: `discord_id PK`, `is_premium`, `created_at`, `notes`
- `usage_events`: `id`, `user_id`, `guild_id`, `type (answer|image|search)`,
  `tokens`, `cost`, `created_at` (analytics / cost tracking / future quotas)
- `guild_config`: `guild_id PK`, `allowed_channels[]`, `enabled`,
  per-agent model overrides, custom persona
- (Optional) `interactions`: audit log of trigger → decision → answer for
  debugging hallucination cases

---

## Project structure

```
src/
  index.ts                 # client bootstrap, event wiring
  config/                  # env loader, per-agent model config, constants
  discord/
    events/messageCreate.ts
    intake.ts              # trigger detection, reply-chain walker, image collection
    format.ts              # single-reply send, overrun fallback
  agent/
    graph.ts               # LangGraph phases 0.5 → 6 and branches
    guardrail.ts           # Phase 0.5 — input safety screen
    router.ts              # Phase 1
    contextRetrieval.ts    # Phase 2 deterministic retrieval
    selector.ts             # Phase 3 relevance selector
    answer.ts              # Phase 5 grounded answer
    image.ts               # premium image generation
    imagePrompt.ts         # image prompt agent
  tools/
    tavily.ts
    imageClient.ts         # gpt-image-1 client + ImageProvider interface
  db/
    schema.ts, client.ts, repositories/
  types/                   # zod schemas for every agent I/O
```

All agent inputs/outputs validated with **zod**.

---

## Implementation milestones

1. Scaffold — TS/ESM project, discord.js login, `.env`, `@mention → echo`.
2. Intake — trigger detection, reply-chain walker, image collection, typing.
3. LangChain model factory (per-agent env config) + zod schemas.
4. Router agent — intent classification + clarification short-circuit + vision.
5. Context retrieval (50-msg window) + selector agent (relevance core).
6. Answer agent + human-tone prompt + formatter.
7. Tavily tool integration.
8. Neon + Drizzle schema/migrations + users repo.
9. Image branch — premium gate + gpt-image-1.
10. LangGraph migration — graph orchestration and Discord integration.
11. Hardening — rate limits, error handling, cost logging in `usage_events`,
    per-guild config.

---

## Design tradeoffs (recorded)

- **Full pipeline, no fast path:** consistent accuracy over minimal latency. The
  5-call pipeline is ~2–5s; acceptable for correctness.
- **Guardrail fails open:** a guardrail outage must not take the bot down.
  Blocks are therefore heuristic, not absolute; defense-in-depth comes from
  hardened downstream prompts + the image provider's own moderation.
- **LLM-based relevance (no vector DB):** simpler infra; the Selector agent scopes
  context. Revisit embeddings only if channel history recall becomes a problem.
- **Reply-chain-only memory:** natural, privacy-friendly, no extra storage.
- **Env-driven provider swap:** every LLM call reads base URL + key from env, so
  switching providers never requires code changes.
- **Discord operational webhooks:** info, warn, and error logs can be sent as
  colored embeds through `LOG_WEBHOOK_URL`; debug logs remain console-only.
  Server joins can be sent through `GUILD_JOIN_WEBHOOK_URL` with the server icon,
  member count, name, and timestamp. Both webhooks are optional and delivery
  failures must not affect bot operation.
