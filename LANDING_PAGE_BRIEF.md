# Wampus Landing Page Brief

## Document Purpose

This document is the product and messaging reference for building a landing page for Wampus. It translates the current Discord bot implementation into clear marketing language without presenting planned features as already shipped.

Use this document for:

- Landing page copy
- Product positioning
- Feature sections
- Demo scenarios
- FAQ content
- Trust and transparency messaging
- Calls to action

## Product At A Glance

**Product:** Wampus

**Category:** Context-aware AI assistant for Discord

**Primary experience:** Mention Wampus or reply to one of its messages, and it answers directly in the conversation.

**Core promise:** Wampus understands the conversation before it answers. It finds the relevant messages, ignores unrelated chatter, checks the web when a question needs current information, and responds in a concise, human tone.

**Primary audience:** Discord communities that want an AI assistant inside the conversations where questions already happen.

**Secondary audience:** Server owners and administrators who want an AI bot they can control at the channel and persona level.

**Premium value:** Premium users can generate images from natural-language requests directly in Discord.

## Proposed Pricing Comparison

The following is a recommended pricing draft based on the proposed tiers. Message quotas should be described publicly as **AI replies** or **Wampus answers**, not simply "messages," so users know what consumes their allowance.

| Feature | Free | Go - $3/month | Pro - $10/month | Ultra - $25/month |
| --- | --- | --- | --- | --- |
| AI answers | 3,000/month | 10,000/month | 30,000/month | 100,000/month |
| Reply-chain context | Yes | Yes | Yes | Yes |
| Recent channel context | Last 10 messages | Last 25 messages | Last 50 messages | Last 80 messages |
| Image understanding | Included | Included | Included | Included |
| Image generation | Not included | 30 generations/month | 100 generations/month | 300 generations/month, premium quality |
| PDF/document analysis | Not included | Not included | Included | Included |
| Web search | Basic | Advanced | Advanced | Advanced, higher fair-use limit |
| LLM quality | Basic model | Better models | Better models with priority | Custom model options |
| Server persona | Not included | Not included | Included | Included |
| Channel restrictions | Not included | Included | Included | Included |
| Custom bot identity | Not included | Not included | Recommended as a limited branding feature | Included with custom hosting |
| Custom hosted bot | Not included | Not included | Not included | Included |
| Usage analytics | Not included | Not included | Basic usage visibility | Included |
| Response priority | Standard | Standard | Faster response | Highest priority |
| Support | Community | Priority | Direct | Direct, dedicated |
| Early feature access | Not included | Not included | Included | Included |

### Recommended Clarifications

- Define the 3k, 10k, 30k, and 100k limits as completed Wampus answers per billing month. Do not count every Discord message in the channel.
- Keep image understanding included in every tier. The paid image quota should refer only to generated images, not uploaded-image questions.
- Treat image understanding, image generation, and document analysis as separate capabilities. A user asking about an attached screenshot should not spend an image-generation credit.
- Keep reply-chain awareness free. It is Wampus's central product experience and should be demonstrated before a user pays.
- Keep basic web search free, but cap the number of searches and use simpler result limits. The current implementation always uses Tavily advanced search, so basic and advanced tiers require separate search settings.
- The current implementation retrieves a fixed 50-message window. Tiered 10/25/50/80 windows require making the retrieval limit plan-aware.
- The current image client uses medium quality. Ultra's high-quality image entitlement requires exposing image quality as a configurable option and enforcing it by plan.
- The current database has usage events, but no customer-facing analytics dashboard. Ultra analytics should be described as planned until the dashboard exists.
- The current model configuration is environment-based and global/per-agent. Per-customer custom models require tenant-level model settings, validation, and cost controls.

### Pricing Adjustments I Recommend

- Move full custom bot identity to Ultra. A single shared Discord bot cannot safely have a different global name, avatar, and status per Pro customer. Pro can receive a custom persona and limited server branding instead.
- Keep Pro custom persona and channel restrictions. Both already match the current server configuration model and have existing slash commands.
- Keep custom hosted bot exclusively in Ultra. It is the clearest reason to pay $25/month and should not be diluted across lower tiers.
- Label the paid image quota as "30 image generations/month," "100 image generations/month," and "300 image generations/month." Avoid calling these image analyses.
- Introduce PDF, document, and other file-format analysis in Pro and Ultra. Keep Free and Go focused on Discord text plus image understanding.
- Consider replacing "high quality image" with "premium image quality" in public copy until the image provider and quality parameter are fully implemented.
- Add fair-use and daily burst limits to every large quota. 100,000 answers can be expensive if users send long prompts or trigger web searches on every request.

### Feature Verification Against Current Code

| Proposed feature | Current status | Notes |
| --- | --- | --- |
| Mention and reply interaction | Implemented | Triggered by a mention or reply to the bot. |
| Reply-chain context | Implemented | Walks up to approximately 15 referenced messages. |
| Image understanding | Implemented | Vision-capable router and answer stages; up to four images are forwarded. |
| Basic web search | Partially implemented | Tavily search is wired, but there is currently one advanced search configuration rather than tiered search modes. |
| Basic and better LLM models | Partially implemented | Models are configurable by environment and agent, not yet by subscriber plan. |
| 10/25/50/80 context limits | Partially implemented | Current recent channel retrieval is fixed at 50 messages. |
| Image generation | Implemented | Premium branch exists and sends generated files to Discord. Current quality is medium. |
| Monthly quotas | Not implemented | Usage events are recorded, but plan-aware monthly quota enforcement is still needed. |
| Channel restrictions | Implemented | `/config channel-add` and `/config channel-remove` are available to administrators. |
| Custom persona | Implemented | `/config persona-set` and `/config persona-clear` are available to administrators. |
| Custom bot identity | Not implemented | Requires Discord identity strategy and likely belongs in Ultra. |
| Custom hosted bot | Not implemented | Requires provisioning, deployment, isolation, and billing workflows. |
| Usage analytics | Data foundation exists | Usage events are stored, but customer-facing analytics do not yet exist. |
| Priority response speed | Not implemented | Requires queueing, concurrency, or model-routing priority. |
| Priority/direct support | Product operation | Can be offered immediately as a service promise, but needs a support process. |
| Early access | Product operation | Does not require major code work, but should be managed as a release policy. |

## Short Positioning Statement

Wampus is a Discord-native AI assistant that answers questions in context. Mention it in a conversation, and it reads the relevant reply chain and nearby discussion instead of treating every message like an isolated prompt. It can understand attached images, search for current information when needed, and reply with a short, grounded answer right where the question was asked.

## One-Line Descriptions

Use these as page subtitles, metadata, social cards, or compact product descriptions:

- An AI assistant that actually follows the conversation.
- Ask in Discord. Get an answer in Discord.
- Context-aware answers without the channel-wide noise.
- Your server's conversational AI, built into the thread.
- Wampus reads the room before it replies.

## Recommended Hero Copy

### Option A: Direct

**Headline:** Ask Wampus. It already knows the conversation.

**Subheadline:** Mention Wampus in any Discord conversation and get a context-aware answer based on the relevant thread, attached images, and current web information when the question needs it.

**Primary CTA:** Invite Wampus to Discord

**Secondary CTA:** See how it works

### Option B: Problem-led

**Headline:** Stop repeating the context.

**Subheadline:** Wampus follows reply chains, filters the surrounding chatter, and answers in the same Discord conversation so your community can keep moving.

**Primary CTA:** Add Wampus to your server

**Secondary CTA:** Explore features

### Option C: Bold

**Headline:** Wampus reads the room.

**Subheadline:** A Discord assistant for questions, images, current information, and quick answers that feel native to the conversation.

**Primary CTA:** Invite Wampus

**Secondary CTA:** Learn more

## The Problem

Most AI bots make users do the work of providing context. They require long prompts, copied messages, screenshots, or repeated explanations. In a busy Discord server, that creates friction and often produces answers based on the wrong part of the conversation.

Wampus is designed for the opposite workflow:

1. Ask the question where the conversation is already happening.
2. Mention Wampus or reply to it.
3. Let Wampus identify the relevant discussion.
4. Receive the answer in the same reply flow.

The user does not need to manually assemble a transcript or explain which message they mean.

## The Product Promise

Wampus is built around five product principles:

### Context before answers

Wampus can walk up the Discord reply chain and inspect the recent channel window when the question depends on surrounding discussion.

### Relevance over volume

It does not pass every recent message directly to the final answer model. A dedicated selector identifies the messages that matter and drops unrelated chatter.

### Search only when useful

For current, niche, or easily outdated facts, Wampus can run focused web searches. Search evidence is used to improve the answer rather than displayed as a noisy source dump.

### Honest uncertainty

When the request is genuinely ambiguous or the available information is insufficient, Wampus asks for clarification or says that it could not verify the answer instead of confidently making something up.

### Native Discord behavior

Wampus replies directly to the invoking message, uses Discord formatting, supports attachments, and keeps answers within Discord's normal message limits.

## Current Features

### 1. Mention-to-ask interaction

Users can mention Wampus in a message to ask a question, request an explanation, summarize a discussion, ask for an opinion, get help with code, or start a general conversation.

**Marketing copy:**

> No new app, dashboard, or prompt window. Just mention Wampus where you need it.

### 2. Reply-to-Wampus interaction

Users can reply to a Wampus message to continue the conversation. This makes follow-up questions feel natural and preserves the Discord reply chain.

**Marketing copy:**

> Ask a follow-up by replying. Wampus stays in the thread.

### 3. Reply-chain awareness

When a user replies to a message, Wampus walks upward through the referenced Discord messages, with a bounded chain depth of approximately 15 messages. This helps resolve references such as:

- "What does this mean?"
- "Is that actually true?"
- "Summarize what they said."
- "Which option should we use?"

The reply chain is prioritized because it is the clearest signal of what the user means.

### 4. Relevant channel context

If a question depends on more than the direct reply chain, Wampus can inspect the latest 50 messages in the channel. It then selects the relevant messages instead of forwarding the entire window to the final answer stage.

**Marketing copy:**

> It can look around, but it does not drag the whole channel into every answer.

### 5. Context selection

A dedicated context-selection step filters candidate messages using the user's actual question. It favors reply-chain messages, keeps supporting exchanges together, includes image-bearing messages when relevant, and excludes unrelated conversations, spam, bare reactions, and most bot output.

This is one of Wampus's core differentiators. The bot is not simply given more context; it is given more relevant context.

### 6. Image understanding

Users can attach images to questions. Wampus can use relevant images when responding to requests such as:

- Describing a picture
- Reading or explaining visible content
- Understanding a screenshot
- Reviewing a visual reference
- Answering a question about an image shared in the thread

The router can inspect images attached to the trigger message, and the final answer stage receives selected relevant images. The implementation validates image content types and caps image forwarding at four images per request.

**Important positioning:** Image understanding is different from image generation. Users can ask about attached images as part of the normal assistant experience. Image generation is a premium feature.

### 7. Current-information web search

When a question depends on current, niche, or checkable online information, Wampus can generate focused search queries and use Tavily to retrieve web evidence.

Good examples include:

- Current releases and versions
- Product or service details
- Documentation questions
- Current events
- Prices, schedules, scores, and availability
- Named companies, products, repositories, or people

Searches are split by subject when needed, with up to three focused queries. The evidence is used internally to ground the response, while the user receives a clean Discord reply without a long citation block.

### 8. Clarifying questions

Wampus can stop and ask one short clarifying question when a request is too underspecified to answer usefully. It does not guess simply to produce a confident-sounding reply.

**Marketing copy:**

> If the question is unclear, Wampus asks. It does not fill the gaps with fiction.

### 9. Human-style concise answers

Answers are designed for live chat rather than reports. The current answer behavior is:

- Casual and direct
- Written with contractions where natural
- Matched to the user's language and register
- Free of unnecessary preambles
- Plain prose by default
- Under 2,000 characters
- Sent as one plain Discord reply
- No embeds, headings, citations, or source-link dumps in the answer itself

### 10. Input safety guardrail

Before the main answer flow, Wampus screens the trigger message and reply chain for clear-cut prompt injection, harmful instructions, hate, explicit sexual content, and spam.

The guardrail is intentionally conservative about normal Discord conversation. Profanity, dark humor, banter, heated arguments, and complaints are not automatically treated as violations. Unclear cases are allowed through to reduce false positives.

### 11. Per-server controls

Server administrators can control how Wampus operates in their server:

- Enable Wampus
- Disable Wampus
- View current settings
- Allow Wampus in specific channels
- Remove channel restrictions
- Set a server-specific persona
- Clear the server persona

Channel restrictions allow a server to keep Wampus focused in places such as `#questions`, `#help`, or `#ai-lab`.

### 12. Server-specific persona

Administrators can add extra persona instructions for their server, such as asking Wampus to be concise, technical, friendly, or aligned with a community's preferred tone.

These instructions shape tone and topic preferences. They do not override Wampus's grounding, honesty, safety, or response-length rules.

### 13. Premium image generation

Premium users can ask Wampus to create an image from a natural-language request. The image branch:

1. Checks whether the user has premium access.
2. Rewrites the request into a detailed image prompt.
3. Chooses a square, landscape, or portrait aspect ratio based on the request.
4. Generates the image using `gpt-image-1` at medium quality.
5. Sends the generated image back to Discord as a file attachment.

Supported output sizes are:

- `1024x1024` for square images and unspecified requests
- `1536x1024` for landscapes, banners, wallpapers, and wide scenes
- `1024x1536` for posters, phone wallpapers, and tall compositions

Image generation is rate-limited separately from normal questions.

## How Wampus Works

The full processing flow is intentionally divided into specialized stages:

```text
User message
  -> Intake
  -> Safety guardrail
  -> Intent router
  -> Context retrieval
  -> Relevant-message selector
  -> Web search when needed
  -> Grounded answer
  -> Discord reply
```

### Stage 1: Intake

Wampus identifies the trigger, collects the user's message, walks the reply chain, and gathers supported image attachments.

### Stage 2: Safety screening

The guardrail screens the trigger and reply chain before downstream model work or paid web-search calls. Clear-cut blocked requests receive a short refusal.

### Stage 3: Intent routing

The router determines whether the user is asking a question, requesting an image, chatting, or asking the bot to perform an operational command. It also decides whether the request needs channel context, web search, vision, or clarification.

### Stage 4: Context retrieval

When needed, Wampus gathers the reply chain and recent channel candidates. The recent channel window is capped at 50 messages.

### Stage 5: Relevance selection

The selector chooses only the messages needed for the answer. An empty selection is valid for standalone questions that can be answered from general knowledge or web evidence.

### Stage 6: Tool use

If the router flags a need for current information, Wampus runs focused Tavily searches. Search failures do not prevent the rest of the system from attempting an answer.

### Stage 7: Answer generation

The answer stage receives the rewritten question, selected channel context, selected images, web evidence, and optional server persona. It must stay grounded in that information and follow the concise Discord response style.

### Stage 8: Delivery

Wampus sends one plain reply directly to the original message. If an answer exceeds Discord's message limit, chunking is retained as a safety fallback.

## User Experience Examples

### Conversation question

**User:** `@Wampus what did we decide about the launch date?`

**Wampus behavior:** Looks through the relevant conversation, selects the messages discussing the launch date, and summarizes the decision.

### Follow-up reference

**User:** Replies to a message: `@Wampus is that still the best option?`

**Wampus behavior:** Uses the reply chain to resolve what "that" refers to before answering.

### Current fact

**User:** `@Wampus what's the latest version of [named library]?`

**Wampus behavior:** Routes the request to a focused web search, then returns a concise answer based on current evidence.

### Image question

**User:** Attaches a screenshot and asks: `@Wampus what's wrong with this code?`

**Wampus behavior:** Routes the image to the vision-capable stages and explains what can be read from the screenshot without inventing unreadable details.

### Image generation

**Premium user:** `@Wampus create a cinematic desert landscape at sunset`

**Wampus behavior:** Converts the request into an image prompt, selects a landscape format, generates the image, and attaches it to the Discord reply.

### Ambiguous request

**User:** `@Wampus fix it`

**Wampus behavior:** If the reply chain and available context do not identify what "it" means, asks one clarifying question rather than guessing.

## Slash Commands

### `/help`

Shows available commands and usage examples in a paginated command guide.

### `/about`

Shows information about Wampus, including live bot statistics such as server count, user count, latency, version, uptime, and memory usage. It also provides invite, community server, and website links.

### `/premium status`

Shows the invoking user's premium status and the server's premium status.

### `/premium set <user> <enabled>`

Sets a user's premium access. This is a restricted management action.

### `/config show`

Displays whether Wampus is enabled, which channels are allowed, and whether a persona is configured.

### `/config enable` and `/config disable`

Turns Wampus on or off for the server.

### `/config channel-add <channel>`

Allows Wampus to respond in a specific text channel. When one or more channels are configured, Wampus ignores triggers elsewhere in the server.

### `/config channel-remove <channel>`

Removes a channel restriction. If the allowed-channel list becomes empty, Wampus can operate in all channels subject to the server's enabled state.

### `/config persona-set <text>` and `/config persona-clear`

Adds or removes server-specific persona instructions.

## Trust And Technical Differentiators

These details can support a technical credibility section, FAQ, or product page for server owners.

### Specialized pipeline instead of one oversized prompt

Wampus separates intake, routing, context selection, tool use, and answering. Small, narrow tasks are handled before the stronger final answer model. This reduces irrelevant context and makes the answer stage easier to constrain.

### Reply-chain memory instead of a hidden conversation database

Wampus's conversational memory comes from Discord's reply chain and relevant channel messages. It does not require a separate persistent conversation store for ordinary replies.

### Provider-flexible model layer

The LLM layer uses OpenAI-compatible endpoints and supports global defaults plus per-agent model, base URL, and API-key configuration. This allows the deployment to switch model providers through configuration rather than rewriting the pipeline.

### Structured agent outputs

Router, selector, guardrail, and image-prompt stages use validated structured outputs. Agent input and output schemas are validated with Zod.

### Bounded context and image handling

The reply chain is bounded to approximately 15 messages, the recent channel retrieval window is 50 messages, and no more than four validated images are forwarded to vision-capable stages for one request.

### Usage tracking

The database schema supports user records, premium state, answer/search/image usage events, and per-server configuration. Usage recording is designed to support analytics, cost visibility, and future quota controls.

### Operational resilience

Wampus sends a typing indicator while processing, refreshes the indicator for longer-running requests, applies request and image-generation rate limits, and returns a friendly fallback when the pipeline encounters an error.

## Privacy And Data Positioning

Use precise language rather than broad claims. Based on the current architecture:

- Wampus uses Discord messages and attachments needed to process a triggered request.
- Normal conversational memory is based on the Discord reply chain and relevant recent channel candidates.
- Wampus does not use a vector database or embeddings for relevance selection.
- The system has database records for users, premium state, usage events, and server configuration.
- Web search evidence is used internally to answer the request and is not shown as source links in the final reply.

Do not claim that Wampus stores no data at all. The current implementation includes user, usage, and guild configuration persistence.

## Audience Segments

### Everyday Discord members

They want quick answers without leaving the conversation or writing a long context prompt.

**Message:** Ask naturally. Wampus follows along.

### Gaming and hobby communities

They need answers about shared discussions, screenshots, current game information, builds, events, and community decisions.

**Message:** Turn your server's conversations into a usable source of context.

### Developer communities

They ask about code, screenshots, libraries, releases, documentation, and technical decisions.

**Message:** Get context-aware technical help where the code discussion is already happening.

### Server owners

They need control over where the bot responds and how it sounds.

**Message:** Add an assistant without giving up control of your channels or community tone.

## Feature Grid Copy

This can be used as a six-card feature section:

| Feature | Short description |
| --- | --- |
| Conversation-aware | Follows reply chains and understands what users are referring to. |
| Relevant context | Filters the recent channel discussion before answering. |
| Web-aware | Searches for current information when a question needs it. |
| Vision capable | Understands supported images and screenshots attached in Discord. |
| Naturally concise | Replies in a direct, human tone within Discord's message limit. |
| Server configurable | Lets admins control channels, availability, and persona. |

Optional seventh card:

| Premium image generation | Creates and attaches generated images from natural-language requests. |

## Suggested Landing Page Structure

### 1. Hero

Lead with the mention-and-reply interaction and the context-aware promise.

### 2. Product demo

Show a Discord-style conversation before and after Wampus responds. The visual should make clear that the user does not need to paste the conversation into a separate prompt.

### 3. Why Wampus is different

Explain that Wampus selects relevant context instead of blindly reading or repeating the whole channel.

### 4. Feature grid

Use conversation awareness, relevant context, web search, vision, concise answers, server controls, and premium image generation.

### 5. How it works

Show the simple user flow: mention, understand, answer. Keep the multi-agent pipeline as a supporting credibility detail rather than the main consumer-facing explanation.

### 6. Server admin section

Explain channel restrictions, enable/disable controls, and server persona settings.

### 7. Premium section

Present image generation as the premium capability. Avoid implying that normal question answering requires premium.

### 8. Trust section

Highlight grounded answers, clarification instead of guessing, bounded context, safety screening, and provider flexibility.

### 9. FAQ

Answer the practical questions below.

### 10. Final CTA

Invite users to add Wampus to their server and ask their first question.

## FAQ Copy

### How do I use Wampus?

Mention Wampus in a message or reply to one of its messages. It will process the request and answer directly in Discord.

### Does Wampus understand previous messages?

Yes. When a request depends on the conversation, Wampus follows the reply chain and can inspect the recent channel discussion before selecting the relevant messages.

### Does Wampus read the entire channel?

No. It uses the reply chain and a bounded recent message window when needed, then filters that candidate context down to the messages relevant to the question.

### Can Wampus look at images?

Yes. Attach supported images or screenshots and ask a question about them. Wampus can use relevant images in its response.

### Can Wampus search the web?

Yes. Wampus can run focused web searches for current, niche, or checkable information when the request needs it.

### Does Wampus show sources?

The current Discord answer format does not include source links or citation blocks. Web evidence is used internally to ground the response.

### What happens when Wampus is unsure?

It may ask one clarifying question or state that it could not verify enough information. It is designed not to invent context, users, messages, or specific facts.

### Can admins control where Wampus responds?

Yes. Administrators can enable or disable Wampus and restrict it to selected text channels.

### Can our server customize Wampus's tone?

Yes. Administrators can set a server-specific persona. The persona affects tone and preferences but cannot override grounding, safety, or length rules.

### Is image generation included?

Image understanding is part of normal question answering. Image generation is a separate premium capability and is available only to users with premium access.

### How long are Wampus's answers?

Answers are designed to be concise and stay under Discord's 2,000-character message limit.

## CTA Variations

- Add Wampus to your server
- Ask your first question
- Bring context-aware AI to Discord
- Invite Wampus and start chatting
- Let Wampus read the room

## Copy To Avoid

Avoid claims that are broader than the implementation or that turn technical goals into guarantees:

- Do not say Wampus is always accurate.
- Do not say Wampus has perfect memory.
- Do not say Wampus reads every message ever sent.
- Do not say Wampus stores no data.
- Do not say every answer includes citations.
- Do not say image generation is available to every user.
- Do not promise zero latency or instant answers.
- Do not describe the safety guardrail as absolute moderation.
- Do not claim a specific model vendor is permanently used for every feature.
- Do not market roadmap items as live functionality.

## Current Status And Roadmap Notes

The core multi-agent pipeline is operational, including intake, safety screening, routing, context retrieval and selection, Tavily search, grounded answering, and the model factory. Premium image generation code is present in the current project.

The project also identifies additional hardening work. Treat these as roadmap or deployment notes unless verified in the target production environment:

- Further intake hardening and per-guild configuration verification
- Verified Neon and Drizzle migration rollout
- Image branch production verification
- More complete rate-limit, error-handling, cost-logging, and per-guild hardening

For a public landing page, lead with the user-visible behavior and avoid exposing milestone language unless the page includes a transparent technical roadmap.

## Recommended Metadata

**Meta title:** Wampus - Context-Aware AI for Discord

**Meta description:** Mention Wampus in Discord and get concise, context-aware answers based on the relevant conversation, attached images, and current web information when needed.

**Open Graph title:** Wampus reads the room.

**Open Graph description:** A Discord-native AI assistant that follows the conversation, filters the noise, understands images, and answers where you ask.

**Suggested keywords:** Discord AI bot, context-aware Discord bot, AI assistant for Discord, Discord image AI, Discord web search bot, server AI assistant, conversational AI bot

## Final Brand Summary

Wampus is not positioned as another chatbot users have to manage. It is a conversational layer inside Discord: mention it when you need an answer, reply when you want to continue, attach an image when the question is visual, and let it handle the context gathering behind the scenes.

Its strongest landing-page message is simple:

> Wampus reads the conversation before it replies.
