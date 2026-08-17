# AGENTS.md

## Status
**Core Agent Pipeline Operational** — Milestones 1 through 7 done. The full multi-agent pipeline is active:
1. **Intake** walks reply chains and gathers images.
2. **Guardrail** (Phase 0.5) screens trigger + reply chain before any paid downstream call; fail-open, blocks only clear-cut injection/harmful/hate/nsfw/spam.
3. **Router** correctly classifies user intent and splits queries.
4. **Retrieval & Selector** use index-based candidate filtering (resolved ID-vs-index mismatch).
5. **Tavily** executes web searches.
6. **Answer** responds in casual human tone.
7. **LangGraph** runs the complete pipeline with conditional clarification and image branches.

**`PLAN.md` is the source of truth** for architecture and decisions; read it before
writing code, and keep it in sync when decisions change.

## What Wampus is
Discord bot (discord.js v14) inspired by `@grok`. On `@mention` or reply, it runs a
fixed multi-agent pipeline: Intake → Guardrail → Router → Retrieval → Selector
→ Tools(Tavily) → Answer → Send. Premium users get `gpt-image-1` image generation.

## What exists (post-scaffold)

```
src/
  index.ts                        # client bootstrap, event wiring
  config/
    env.ts                        # zod-validated env loader (fails fast)
    models.ts                     # per-agent model/base_url/api_key resolver
  discord/
    events/messageCreate.ts       # trigger detection + pipeline entry point
    intake.ts                     # Phase 0 — reply-chain walker, image collect
    format.ts                     # plain reply sender + chunking fallback
  agent/
    graph.ts                      # LangGraph orchestration and branches
    guardrail.ts                  # Phase 0.5 — input safety screen (fail-open)
    router.ts                     # Phase 1 — intent + flags + vision
    contextRetrieval.ts           # Phase 2 — deterministic 50-msg window
    selector.ts                   # Phase 3 — LLM relevance filter
    answer.ts                     # Phase 5 — grounded answer + vision
    image.ts                      # premium image gen branch
    imagePrompt.ts                # image prompt agent
  tools/
    tavily.ts                     # Tavily web search wrapper
    imageClient.ts                # gpt-image-1 client + ImageProvider
  db/
    schema.ts                     # users, usage_events, guild_config tables
    client.ts                     # Neon HTTP + Drizzle instance
    repositories/
      users.ts                    # get, upsert, setUserPremium
      guildConfig.ts              # get, isChannelAllowed, upsert
  types/
    agents.ts                     # all Zod schemas for agent I/O
```

## Locked decisions (do NOT silently change)
- **TypeScript, ESM, Node 20+.**
- **LLM access is OpenAI-compatible only.** Never hardcode a provider. Every agent
  reads `MODEL` / `BASE_URL` / `API_KEY` from env (per-agent, falling back to
  global `LLM_*`) so providers swap by env alone.
- **Orchestration:** LangChain (`@langchain/openai`) + LangGraph
  (`@langchain/langgraph`). No CrewAI/Autogen.
- **DB:** Neon Postgres + Drizzle (`drizzle-orm/neon-http`). No other ORM/driver.
- **Relevance = LLM Selector agent.** No vector DB / embeddings.
- **Memory = Discord reply-chain only.** No persistent conversation store.
- **Image gen** uses a separate OpenAI-compatible `/images` client (`gpt-image-1`,
  quality `medium`), distinct from the chat client.
- **Recent-context window = 50 messages** (Phase 2).
- Validate every agent input/output with **zod**.

## Key versions (as of July 2026 scaffold)
| Package | Version |
|---|---|
| discord.js | ^14.27.0 |
| @langchain/openai | ^1.5.8 |
| @langchain/langgraph | ^1.4.10 |
| drizzle-orm | ^0.45.2 |
| @neondatabase/serverless | ^1.1.0 |
| zod | ^4.4.3 |
| typescript | ^7.0.2 |

> ⚠️ **Zod 4** is a breaking change from Zod 3 — all schemas use the Zod 4 API.
> ⚠️ LangChain structured outputs use `withStructuredOutput` and the shared Zod schemas.
> ⚠️ **TypeScript 7** uses the new Go compiler — `tsx` 4.23.1 handles runtime execution correctly.

## Answer style (enforced in Answer agent prompt)
Single Discord reply, **under 2000 chars**, no embeds, **no source links**, casual
human tone (contractions, no "Great question!" preamble, no AI slop). Answer only
from provided context/evidence; ask a clarifying question when unsure; never
fabricate messages/users/facts.

## Gotchas
- discord.js needs the **`MessageContent`** privileged intent.
- Vision models get images as `image_url` content parts; cap at **≤4 images** and
  validate content-type.
- Reasoning-only OSS models (e.g. DeepSeek-R1) can't see images — don't use them on
  the Router/Answer agents.
- `openai` package is used directly in `imageClient.ts` for the `/images/generations`
  endpoint — add it to `package.json` if it's not pulled in as a transitive dep.

## Next milestones
1. **Neon + Drizzle migrations** — verify deployment against the target database.
2. **Hardening** — retries, timeouts, output guardrails, and richer cost logging.
3. **Operational testing** — exercise text, vision, web-search, clarification, and image branches in Discord.
