# MANO

A local WhatsApp AI assistant using `whatsapp-web.js`, `LocalAuth`, MongoDB, Fastify, and OpenRouter. It is an unofficial WhatsApp Web integration; use it only with an account you control and be mindful of WhatsApp's terms.

## Setup

1. Install Node.js 22+ and pnpm.
2. Start MongoDB, then copy `.env.example` to `.env` and set `OPENROUTER_API_KEY`. To let another WhatsApp number invoke MANO in groups, set `ALLOWED_USERS` to a comma-separated list of international numbers (for example `2348037077238`); optionally restrict them to specific groups with `ALLOWED_GROUPS`.
3. Install and run:

   ```sh
   pnpm install
   pnpm dev
   ```

4. Scan the terminal QR code from WhatsApp's **Linked devices** screen. Authentication is persisted in `WHATSAPP_SESSION_DIR`, so future starts restore the session automatically.

The default OpenRouter model is `nvidia/nemotron-3.5-super-vl:free` (NVIDIA Nemotron 3.5 Super VL free endpoint). Change `OPENROUTER_MODEL` if needed. The local health check is available at `http://127.0.0.1:3000/health`.

## Commands

All commands use the configurable prefix (default `.`), except `!menu`, which is always available as the quick-start command. Run `!menu` to see the branded full command and namespace catalogue. System: `.help`, `.status`, `.mode`, `.pause`, `.resume`, `.prefix`, `.wake`, `.tz`, `.whoami`. Self-chat: `.chats`, `.summary <target> [last 2d]`, `.contact`, `.loops`, `.watch <target> on|off`. Current chat: `.summary [last 2d]`, `.watch on|off`, `.group mode quiet|on_mention|assist`. Drafting: `.draft <target> | <instruction>`, `.revise <id> <instruction>`, `.send <id>`, `.cancel <id>`. Memory: `.remember`, `.forget`, `.mem inbox`, `.mem accept|reject`, `.mem search`, `.mem correct`, `.mem pin|unpin`, `.mem export`, `.mem wipe CONFIRM WIPE MEMORY`. Reply agent: `.reply confirm|off|pause|resume <DM name or chat ID>`, `.reply pending`, `.reply approve|reject`. Tasks: `.task list`, `.task add`, `.task done`, `.task cancel`, `.task snooze`, `.remind <time> | <text>`. Research: `.research <question> | <public URL>[, URL...]`, `.job list|cancel`. Autonomous public web search uses Tavily when `TAVILY_API_KEY` is configured; otherwise supply one to five public URLs after `|`. Actions: `.capabilities`, `.search`, `.group info/members/admins`.

MANO is owner-controlled by default: the linked account is always allowed. To let another WhatsApp number invoke MANO in groups, add it to `ALLOWED_USERS` as a comma-separated international number (for example `2348037077238`); only add people you trust with the command surface, because replies are still sent from the linked account. Additional numbers are group-only; DMs remain owner-only. To restrict them to specific groups, set `ALLOWED_GROUPS` to a comma-separated list of group IDs (run `.group info` in the group to see its ID); leave it empty to allow any group the linked account is in. In **Message yourself**, natural-language requests work directly. In DMs and groups, use a command such as `.ask ...`, an @mention, a reply to a MANO message, or a configured wake word such as `mano, ...`; owner-issued command results are routed to self-chat; explicit group mentions from trusted allowlisted users may receive a group reply. Plain messages from other people, the bot's generated replies, and duplicate events are ignored.

Group administration commands still require the sending account to be a WhatsApp group administrator. The linked MANO account must also be a group administrator for WhatsApp to accept changes such as renaming the group or removing a participant.

Use `.help <namespace>` for a namespace-specific list, `.capabilities [namespace]` for registered action IDs, and `.search <terms>` to find commands. Current namespaces include `group`, `chat`, `msg`, `media`, `poll`, `contact`, `label`, `status`, `presence`, `settings`, `call`, and `event`. Sensitive/destructive command actions and all AI-initiated writes queue a unique confirmation token; send `.confirm <token>` in the same control chat within two minutes. `.pause` cancels pending confirmations and blocks outbound actions and notifications; `.resume` re-enables outbound delivery. `.mode quiet` and `.mode offline` suppress assistant replies and external writes; `.mode assistant` restores normal operation. Approval-first DM replies are off by default: enable one with `.reply confirm <exact-dm-chat-id>`, inspect `.reply pending`, then `.reply approve <draft-id>` or `.reply reject <draft-id>`. `.reply pause <chat-id>`, `.reply resume <chat-id>`, and `.reply off <chat-id>` manage a conversation. MANO never auto-sends replies.

### Administrator diagnostics

Run this from the linked account in the affected group:

```text
.debug permissions
```

It reports identity resolution, current participant/admin status, group-owner status, linked-account permissions, and the safe reason for any denial. Sensitive and destructive registry actions require `.confirm` in the same chat within two minutes.

## Operations

`pnpm typecheck`, `pnpm test`, and `pnpm build` validate the project. For a server, use `pnpm build && pnpm start`. This installation skips Puppeteer's bundled browser download; install Google Chrome and set `PUPPETEER_EXECUTABLE_PATH` when it is not discovered automatically. `whatsapp-web.js` drives WhatsApp Web through Puppeteer.
## Personal AI context

MANO's self-chat is the private control plane. The AI integration uses an OpenRouter tool-calling loop with a bounded number of tool rounds. It currently exposes:

- Scoped memory search, explicit remember, forget, and a conservative proposed-memory queue. The model can queue high-confidence facts for review; only approval writes them to durable memory.
- Private contact dossiers automatically seeded from observed WhatsApp contact names/numbers and last-interaction timestamps, with owner-managed aliases, relationship context, preferences, open loops, and notes.
- Cached-chat navigation, private DM/group summaries, contact dossier lookup, open-loop lookup, and per-chat watch alerts.
- Per-group modes: quiet, on-mention (short owner-invoked group replies only), and assist (periodic private activity digests to self-chat).
- Owner-reviewed cross-chat message drafts with revise, send, and cancel commands; exact cached target resolution and a 24-hour expiry.
- Per-DM approval-first reply policies, off by default. Inbound messages for an explicitly enabled DM create a draft in self-chat; sending requires a separate owner approval command. Drafts expire after 24 hours and are deduplicated by source message. Draft-generation prompts are not written into the DM's stored conversation history, and stale generations are discarded when a newer message arrives. Contact lookup and edits are restricted to self-chat.
- A private audit trail for owner-directed WhatsApp actions, including target and arguments summary.
- Private task creation, listing, completion, cancellation, snoozing, and daily/weekly/weekday recurrence.
- Durable background research jobs over one to five owner-supplied public URLs or Tavily search results, with queued/running/completed/failed/cancelled states, stale-worker recovery, and retryable self-chat result delivery. URL fetching pins the outbound connection to the DNS addresses that passed public-address validation.
- The existing WhatsApp action registry, available to the owner in self-chat. Targeted actions resolve an exact cached chat ID; all AI-initiated write actions require an explicit token-bound confirmation; sensitive and destructive command actions also show a target/argument preview and use the same two-minute confirmation flow.
- Bounded public URL fetching for HTML, plain text, JSON, and XML. It blocks local/private hosts, non-standard ports, redirects, unsupported schemes, and responses over 1 MB.
- Multimodal image understanding for images sent directly to the owner’s self-chat. Images are sent to the vision model for the current turn and are not stored as binary files. View-once media is never processed.
- Optional voice-note transcription in self-chat via OpenRouter's audio transcription endpoint. Set `OPENROUTER_TRANSCRIBE_MODEL=nvidia/nemotron-3.5-transcribe` to enable it; this endpoint is paid, so it is opt-in.
- PDF file parts to OpenRouter and bounded local extraction for plain text, Markdown, CSV, HTML, JSON, and XML. Office document formats and ordinary video understanding remain unsupported.
- Owner-local time context for interpreting relative dates.

Memories are stored as structured MongoDB records with source chat/message provenance. Self-chat can search all owner memories; a DM or group can only retrieve memories scoped to that exact chat. Candidate memories remain pending until reviewed and approved in self-chat. Private contact dossiers, task tools, action audit, and the WhatsApp action tool are not exposed in shared chats. MANO does not silently turn every conversation into durable memory.

Set `OWNER_TIMEZONE` to an IANA timezone such as `Africa/Lagos`. Set optional `TAVILY_API_KEY` to enable autonomous source-grounded public web search; without it, research jobs require owner-supplied URLs. The reminder worker checks due tasks every 30 seconds and delivers them to self-chat when WhatsApp is connected. If delivery fails, the reminder remains pending for a later retry.

Memory retrieval is request-aware and combines lexical relevance, phrase match, confidence, recency, and semantic vector similarity. Embeddings use `OPENROUTER_EMBEDDING_MODEL` (default `openai/text-embedding-3-small`); if the embedding endpoint is unavailable, MANO falls back to lexical retrieval. Semantic embeddings and durable source-based research jobs are supported. Office-document parsing and video understanding remain follow-on implementation work; the current bot does not claim those capabilities. Background research currently works from URLs the owner supplies; it is not autonomous web search. URL fetching is a bounded page reader, not a full web-search engine.


# mano-bot
