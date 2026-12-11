# MANO Product Requirements Document

**Product:** MANO  
**Type:** Personal AI operating system, delivered through WhatsApp  
**Document status:** Discovery complete — ready for architecture and implementation planning  
**Audience:** Product, engineering, and the single operator (owner)  
**Date:** 22 November 2026  
**Version:** 1.0

This document is a product discovery artifact. It does not specify application code, schemas, or implementation.

---

## 1. Product vision

MANO is a personal AI operating system that lives inside the owner’s existing WhatsApp account. It is not a separate chatbot number, not a customer-support widget, and not a multi-tenant SaaS. It is the owner’s private intelligence layer over real conversations, contacts, files, memory, and work.

The owner already lives in WhatsApp. Relationships, coordination, media, and informal work already happen there. MANO’s job is to make that existing surface smarter: remember what matters, draft and optionally send the right message, administer groups, research, process files, run work in the background, and stay out of the way when the owner is simply being a person.

**North star:** The owner can run their personal and operational life from WhatsApp with an assistant that knows their people, history, preferences, and constraints — without leaving the app they already use.

**Working definition:** MANO is an always-on agent attached to one WhatsApp identity. It observes authorized context, stores durable memory, executes commands, and acts only with the owner’s policy and, where required, explicit authorization.

---

## 2. Problem statement

WhatsApp is the owner’s primary communication OS, but it is a message pipe, not an operating system.

Today the owner must:

- Keep mental models of dozens of people, threads, and group dynamics.
- Draft replies under time pressure, often with incomplete recall of prior context.
- Administer groups with clumsy native tools and no intelligent assistance.
- Park tasks, reminders, research, and documents in other apps, then lose the connection to the conversation that created them.
- Repeat the same explanations to an AI that has no durable, contact-aware memory of their life.
- Switch to ChatGPT, notes apps, calendars, and browsers to do work that started as a WhatsApp message.

The result is fragmented attention, dropped follow-ups, weak group hygiene, and an assistant that cannot see the actual social graph.

Existing “WhatsApp bots” fail this problem because they typically:

- Use a second business number, which is not how the owner actually talks to people.
- Treat every chat as a ticket, not a relationship.
- Auto-reply indiscriminately, damaging trust.
- Have no long-term personal memory, or store it as an undifferentiated blob.
- Ignore groups, admin work, Status, Channels, and media.
- Offer a thin command list instead of an operating system.

**MANO exists to close that gap:** a private, owner-controlled intelligence layer on the owner’s own WhatsApp identity, with strict defaults against unsolicited action.

---

## 3. Product principles

These principles are binding. Features that violate them are out of scope until the principle is explicitly revised.

1. **Owner sovereignty.** One human owns MANO. The WhatsApp account is theirs. MANO never becomes a public bot for other people unless the owner later authorizes a specific, bounded behavior.
2. **WhatsApp is the UI.** Primary interaction is WhatsApp itself: self-chat, DMs, groups, and supported Status/Channel surfaces. A web console is not required for MVP.
3. **Default silent in other people’s chats.** In DMs and groups, MANO does not speak unless invoked, mentioned, commanded, or explicitly authorized to auto-reply. Silence is the correct default.
4. **Authorization before action that leaves the owner’s private space.** Drafts are cheap. Sends, admin mutations, Status posts, Channel posts, and auto-replies require policy plus, where risk is high, explicit confirmation.
5. **Contact-aware, not contact-creepy.** Intelligence uses names, relationship notes, history, and preferences to help the owner. It does not impersonate intimacy the owner did not authorize, and it does not leak one contact’s private context into another chat.
6. **Memory is a product, not a log.** MANO stores durable, structured, retrievable memory with provenance, recency, and confidence — not an infinite unread transcript dump.
7. **Commands and natural language are both first-class.** Power users get a comprehensive, stable command grammar. Everyone else can speak normally in self-chat and via explicit invocation elsewhere.
8. **Context isolation.** Self-chat, DM, group, Channel, and Status are different trust boundaries. Behavior, memory write rules, and reply policy differ by context.
9. **Degrade honestly.** If WhatsApp, the model, search, or a file type is unsupported, MANO says so. It does not fake Capabilities (especially Communities, live video generation, or official Business API features it does not have).
10. **Personal-grade reliability over theatrical autonomy.** A correct reminder and a withheld auto-reply beat a clever message sent to the wrong person.
11. **Least privilege on data.** Media, documents, and transcripts are processed because they are useful, not because they can be hoarded. Sensitive memories are owner-visible and erasable.
12. **Unofficial connector, official caution.** `whatsapp-web.js` is an unofficial WhatsApp Web client. Product promises must assume session drops, ToS risk, and incomplete API coverage.

---

## 4. Target user definition

### 4.1 Primary user (MVP)

**The Owner** — a single technically capable adult who wants a personal AI OS on their existing WhatsApp account.

Assumed traits:

- High WhatsApp usage across DMs, groups, media, and possibly Channels/Status.
- Comfortable with commands, but unwilling to live in a terminal for daily life.
- Needs memory across people, projects, and timezones of contacts.
- Wants drafting help and *optional* auto-reply, not a bot that talks for them by default.
- Accepts self-hosting or a private server they control.
- Understands that this is not Meta-official and accepts operational risk.

**Jobs to be done:**

- “Help me remember who people are and what we last agreed.”
- “Draft (and sometimes send) the message I would have written if I had time.”
- “Run my groups without babysitting every admin action.”
- “Turn a chat into a task, reminder, or research job without leaving WhatsApp.”
- “Read this document / image / voice note / video and tell me what to do.”
- “Work in the background and report back.”

### 4.2 Secondary users (not customers)

These people interact with MANO only as a consequence of the owner’s WhatsApp life. They are not target customers in MVP.

| Actor | Relationship to MANO | Product stance |
| --- | --- | --- |
| DM counterpart | May receive owner-authored or authorized messages | Never know they are talking to an AI unless the owner chooses to disclose |
| Group member | May see MANO replies when invoked or when auto-reply is on for that group | MANO is the owner’s assistant, not a group mascot, unless configured |
| Group admin (not owner) | May be affected by admin commands the owner runs | Owner remains accountable for admin actions |
| Channel follower | May see Channel posts the owner publishes via MANO | Same as owner posting natively |
| Status audience | May see Status the owner publishes via MANO | Same as owner posting natively |

### 4.3 Explicit non-goals for the user

- Small businesses wanting a shared WhatsApp Business inbox.
- Multi-operator teams.
- Public “chat with my AI on this number” experiences.
- Children or supervised accounts.
- Users unwilling to run a persistent WhatsApp Web session.

> **Implementation exception (2026-12-10):** the owner may add explicitly trusted WhatsApp numbers to `ALLOWED_USERS`. Those numbers can invoke MANO in groups and use its command surface, but every reply is still sent from the linked owner account. This is an owner-authorized trust grant, not a general multi-operator or multi-tenant mode.

### 4.4 Inferred product stance (defaults)

Unless later revised:

- **Single-tenant, single-owner.**
- **Self-chat is the control plane.**
- **Natural language in self-chat; mention/command invocation elsewhere.**
- **Auto-reply is opt-in per contact or group, off by default.**
- **Timezone, language, and persona are owner-configurable; English is the default command language.**
- **Primary model:** NVIDIA Nemotron via OpenRouter, specifically **Nemotron 3.5 Super VL** as the default reasoning/multimodal model, with Nemotron embedding/rerank/transcribe models used where they fit.

---

## 5. Operating contexts

MANO must behave correctly in every WhatsApp context it can technically see.

| Context | WhatsApp identity | Trust boundary | Default MANO behavior |
| --- | --- | --- | --- |
| Self-chat | Chat with the owner’s own number / “Message yourself” | Full trust. Control plane. | Always-on assistant. Commands and NL. Can confirm dangerous actions here. |
| Individual DM | 1:1 chat with a contact | High. Counterpart did not invite an AI. | Silent unless invoked by owner from another surface, or auto-reply is authorized for that contact. Owner may also instruct MANO *from self-chat* about a DM. |
| Group chat | `...@g.us` | Shared. Many readers. | Silent unless mentioned, command-prefixed, replied-to as invocation, or group auto-reply/assist mode is on. |
| Group admin | Same group, owner has admin rights | Privileged. Mutations are visible and irreversible-ish. | Admin commands only from owner (or later, delegated policy). Confirm high-impact actions. |
| Status (Stories) | `status@broadcast` | Broadcast to chosen audience | Owner-initiated compose/post/revoke only. No auto-posting of incoming Status unless asked. |
| Profile status text | About / status message | Public-ish profile field | Owner-initiated set/update only. Distinct from Stories. |
| Channel | `...@newsletter` | Broadcast / follow | Read, summarize, draft, and post if owner is admin. Limited message types. |
| Community | WhatsApp Communities | Nested groups + announcements | **Not supported** by `whatsapp-web.js` as of library status `Communities: 🔜`. Honest refusal. |

**Invocation model (inferred default):**

- **Self-chat:** every inbound owner message is a MANO request unless it is a passthrough/no-op command.
- **DM (owner typing in the DM):** MANO does not intercept the owner’s ordinary typing. The owner talks to people normally. MANO assists that DM when asked from self-chat, via a command in the DM that the owner types, or via authorized auto-draft that is *not sent* until approved — see features.
- **DM (counterpart typing):** ignored unless auto-reply policy for that contact is enabled.
- **Group:** respond only on `/` command from owner, explicit mention of a configured wake word (e.g. `mano`), or authorized group mode.
- **Channel:** owner commands from self-chat or Channel admin surface; do not reply to Channel comments unless later supported and authorized.

---

## 6. Functional requirements

Requirements are numbered for traceability. Priority: **P0** MVP, **P1** first expansion, **P2** later.

### 6.1 Identity, session, and control plane

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ID-1 | MANO attaches to exactly one WhatsApp account via `whatsapp-web.js` (WhatsApp Web / multi-device). | P0 |
| FR-ID-2 | Owner authenticates the session (QR / pairing as the library supports) and can see session health in self-chat. | P0 |
| FR-ID-3 | Owner can pause, resume, and shut down MANO from self-chat. | P0 |
| FR-ID-4 | Owner can set a wake word / mention token and a command prefix (default `/`). | P0 |
| FR-ID-5 | MANO identifies the owner reliably and rejects command-like messages from non-owners except where a group policy explicitly allows limited member commands (none in MVP). | P0 |
| FR-ID-6 | Session disconnect, ban risk signals, and reconnect state are reported to the owner in self-chat. | P0 |

### 6.2 Self-chat assistant

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-SC-1 | Self-chat is the private AI assistant and system console. | P0 |
| FR-SC-2 | Owner can ask questions, give instructions, inspect memory, manage tasks, and operate other chats from self-chat. | P0 |
| FR-SC-3 | MANO can list recent DMs/groups, summarize a named chat, and propose next actions. | P0 |
| FR-SC-4 | MANO can draft a reply for a specified chat and, on confirmation, send it. | P0 |
| FR-SC-5 | Long-running jobs report progress and completion in self-chat. | P0 |
| FR-SC-6 | Owner can switch modes: Assistant, Command-only, Quiet (observe/memory only), Offline. | P0 |

### 6.3 Individual conversations (DMs)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-DM-1 | MANO maintains a contact profile and conversation memory per DM, isolated from other contacts. | P0 |
| FR-DM-2 | Owner can request: summary, open loops, suggested reply, tone-matched draft, translation, and “what did we agree.” | P0 |
| FR-DM-3 | Owner can send a command *in the DM* that only MANO executes (ephemeral / delete-if-possible, or a prefix the counterpart should not rely on). Prefer executing DM-assist from self-chat in MVP if in-DM stealth is unreliable. | P0 |
| FR-DM-4 | Auto-reply for a contact is off until the owner enables it with a policy (always / business hours / keyword / first-message-only / never send without confirm). | P0 |
| FR-DM-5 | When auto-reply is in “confirm” mode, MANO drafts in self-chat and sends only after owner approval (with timeout policy). | P0 |
| FR-DM-6 | MANO never reveals another contact’s private messages, notes, or memories in a DM. | P0 |
| FR-DM-7 | Owner can star/pin relationship facts (“calls me by nickname X”, “prefers voice notes”, “do not discuss Y”). | P0 |

### 6.4 Group chats

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-GR-1 | MANO tracks group identity, members, roles (where known), description, and recent history. | P0 |
| FR-GR-2 | Default: no unsolicited MANO messages in groups. | P0 |
| FR-GR-3 | Owner can invoke MANO in-group via command prefix or wake word. | P0 |
| FR-GR-4 | Group assist from self-chat: summarize, extract decisions, list action items, draft announcement. | P0 |
| FR-GR-5 | Optional group modes: Quiet, On-mention, Owner-only commands, Assist (summarize periodically to self-chat, not the group), Auto-reply (rare, explicit). | P0 |
| FR-GR-6 | MANO can @mention participants when sending owner-authorized messages. | P0 |
| FR-GR-7 | Per-group memory is isolated from other groups except owner-visible cross-links the owner created. | P0 |

### 6.5 Group administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-GA-1 | If the owner is a group admin, MANO can execute admin actions via commands: subject, description, announce/restrict settings, add, remove, promote, demote, invite link get/revoke, leave, create group. | P0 |
| FR-GA-2 | Destructive actions (kick, demote, revoke link, leave) require explicit confirmation in self-chat or a typed confirm token. | P0 |
| FR-GA-3 | MANO refuses admin actions when the owner lacks permission and explains why. | P0 |
| FR-GA-4 | Optional: propose admin hygiene (inactive members, duplicate description, missing rules) to self-chat, not the group. | P1 |
| FR-GA-5 | Bulk add/kick from a list with dry-run then confirm. | P1 |

### 6.6 Contact-aware conversation intelligence

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CI-1 | Each contact has a dossier: identity, aliases, relationship, preferences, open loops, last interaction, relevant groups, notes. | P0 |
| FR-CI-2 | Dossier is compiled from WhatsApp contact info, owner notes, and extracted memories with provenance. | P0 |
| FR-CI-3 | When drafting, MANO uses dossier + recent thread + relevant memories, not the global brain dump. | P0 |
| FR-CI-4 | Owner can ask “who is X”, “what do I owe X”, “how should I talk to X”. | P0 |
| FR-CI-5 | Cross-contact reasoning is owner-only (self-chat), never leaked into a counterpart-facing message. | P0 |
| FR-CI-6 | Common-groups awareness when the library provides it. | P1 |

### 6.7 Drafting and authorized auto-replies

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-DR-1 | Drafts match owner voice using stored style samples and explicit style notes. | P0 |
| FR-DR-2 | Draft types: reply, new message, announcement, apology, decline, follow-up, translation, shorten, make warmer/colder/more formal. | P0 |
| FR-DR-3 | Every outbound send that MANO performs is attributable in an audit log (chat, content, policy, confirmations). | P0 |
| FR-DR-4 | Auto-reply policies are per contact and per group, with global kill switch. | P0 |
| FR-DR-5 | Auto-reply must support: off, draft-only, send-after-confirm, send-within-policy (P1 for fully automatic send). | P0 (confirm); P1 (unattended send) |
| FR-DR-6 | Automatic send in MVP is **out of default recommendation**. If implemented at all in MVP, restrict to a small owner-allowlist and business-hours templates. Preferred MVP: draft + confirm. | P0 |
| FR-DR-7 | MANO will not auto-reply to unknown numbers unless owner policy explicitly allows. | P0 |
| FR-DR-8 | Voice-note drafts: transcribe inbound, draft text reply; optional TTS outbound is P2. | P0 transcribe/draft; P2 TTS |

### 6.8 Long-term personal memory

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ME-1 | Memory types: profile, preference, relationship, episode (event), decision, task-link, media insight, owner instruction (standing order). | P0 |
| FR-ME-2 | Memories have source (chat id, message refs), timestamp, confidence, and owner visibility. | P0 |
| FR-ME-3 | Owner can remember, forget, correct, pin, and search memories in self-chat. | P0 |
| FR-ME-4 | Automatic extraction from conversations is conservative and reviewable (“proposed memories”). | P0 |
| FR-ME-5 | Retrieval is contact- and task-scoped first, then global owner memory. | P0 |
| FR-ME-6 | Embeddings via NVIDIA Nemotron embedding models on OpenRouter; rerank when result sets are large. | P0 |
| FR-ME-7 | Owner can export and wipe memory. | P1 |

### 6.9 Tasks, reminders, and scheduling

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-TK-1 | Create, list, complete, snooze, cancel tasks from any invocation surface, stored in MongoDB. | P0 |
| FR-TK-2 | Reminders fire in self-chat by default; optional reminder into a specified group/DM requires confirmation. | P0 |
| FR-TK-3 | Tasks can link to a chat, contact, message, or file. | P0 |
| FR-TK-4 | Recurring reminders (daily/weekly/cron-like natural language). | P0 |
| FR-TK-5 | Timezone is owner-configured; contact local time may be stored as a hint. | P0 |
| FR-TK-6 | “Extract action items from this group since yesterday.” | P0 |
| FR-TK-7 | Calendar provider sync (Google/Apple) is not required for MVP. | P2 |

### 6.10 Research and web intelligence

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-RS-1 | Owner can ask MANO to research a question with web sources and return a cited brief in self-chat. | P0 |
| FR-RS-2 | Research jobs can run in the background and notify on completion. | P0 |
| FR-RS-3 | MANO can fetch a URL the owner sends and summarize. | P0 |
| FR-RS-4 | Research used in a draft must not invent citations; unsupported claims are labeled. | P0 |
| FR-RS-5 | Optional: watch a topic or URL and report changes. | P1 |

### 6.11 Documents and files

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-FL-1 | Accept inbound WhatsApp documents (PDF, common office, text, images-as-docs) and process them. | P0 |
| FR-FL-2 | Capabilities: summarize, extract, Q&A, action items, compare to prior version if stored. | P0 |
| FR-FL-3 | Owner can ask MANO to send a processed result back as a message or file. | P0 |
| FR-FL-4 | Store file metadata and derived text/embeddings in MongoDB; binary storage policy is implementation, but owner must be able to delete. | P0 |
| FR-FL-5 | Size and type limits are disclosed when exceeded. | P0 |
| FR-FL-6 | Spreadsheet-level analysis beyond preview/extract is P1. | P1 |

### 6.12 Images, audio, and ordinary video

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-MX-1 | Images: describe, extract text (OCR/document), answer questions, use as draft context. | P0 |
| FR-MX-2 | Audio / voice notes: transcribe (Nemotron transcribe via OpenRouter where available), summarize, extract tasks. | P0 |
| FR-MX-3 | Ordinary video (typical WhatsApp clips, not studio-length): understand visually via Nemotron 3.5 Super VL, plus transcript if audio present. | P0 for short clips; limits disclosed |
| FR-MX-4 | Stickers, GIFs, view-once: handle best-effort; view-once may be unavailable or ethically skipped — default skip view-once unless owner is the sender and library exposes it. | P1 |
| FR-MX-5 | Generate images/video for sending: out of core OS; P2 if a model route exists. MANO is understanding-first. | P2 |
| FR-MX-6 | Video send from MANO requires Chrome per `whatsapp-web.js` notes; product should not promise video send on Chromium-less hosts. | P0 constraint |

### 6.13 WhatsApp Status

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ST-1 | Distinguish **profile About/status text** (`setStatus`) from **Status stories** (`status@broadcast`). | P0 |
| FR-ST-2 | Owner can compose and post Status stories: text, image, GIF, audio, video — the types the connector supports. | P1 (P0 if low-cost after DM/group) |
| FR-ST-3 | Owner can revoke own Status by id. | P1 |
| FR-ST-4 | Owner can ask MANO to draft a Status from a prompt or from the day’s events. Auto-post off by default. | P1 |
| FR-ST-5 | Reading others’ Status for intelligence is best-effort and may be incomplete on WhatsApp Web; do not promise a full Status inbox. | P2 |
| FR-ST-6 | Unsupported Status types (documents, stickers, polls, view-once, contacts, location per library warnings) are refused clearly. | P1 |

### 6.14 Channels and Communities

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CH-1 | List subscribed/cached Channels; search Channels; subscribe/unsubscribe. | P1 |
| FR-CH-2 | Fetch and summarize Channel posts. | P1 |
| FR-CH-3 | If owner can post, send supported types: text, image, sticker, GIF, video, voice, poll. | P1 |
| FR-CH-4 | Create Channel if library create succeeds; treat failures as environmental. | P2 |
| FR-CH-5 | Communities: detect if a chat is community-related if possible; otherwise refuse with “not supported by connector.” | P0 (honest refusal) |
| FR-CH-6 | No Community admin, announcement-group bridging, or membership graph until the library supports it. | P2 / blocked |

### 6.15 Command system

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CM-1 | Comprehensive command grammar with help, aliases, and stable names. | P0 |
| FR-CM-2 | `/help` context-sensitive: self-chat shows full catalog; groups show a short owner-only subset. | P0 |
| FR-CM-3 | Commands are parseable and also available as natural language in self-chat. | P0 |
| FR-CM-4 | Dangerous commands require `--confirm` or a follow-up confirmation message. | P0 |
| FR-CM-5 | Command output is formatted for WhatsApp (length limits, chunking, monospace for lists). | P0 |
| FR-CM-6 | Owner can define custom shortcuts / macros. | P1 |

### 6.16 Background agents

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-BG-1 | Owner can spawn a job: research, watch chat, summarize overnight, process a large file, prepare a briefing. | P0 |
| FR-BG-2 | Jobs have id, status, cancel, and result delivery (self-chat default). | P0 |
| FR-BG-3 | Jobs cannot send to other people unless the job was created with send authorization. | P0 |
| FR-BG-4 | Concurrent job limits and heartbeats so the owner knows MANO is alive. | P0 |
| FR-BG-5 | Scheduled agents (cron) and event agents (on message matching rule). | P1 |
| FR-BG-6 | Multi-agent collaboration beyond a single job queue is P2. | P2 |

---

## 7. Non-functional requirements

| ID | Requirement | Notes |
| --- | --- | --- |
| NFR-1 | **Privacy.** All conversational data stays in owner-controlled MongoDB and owner-controlled process memory. No training-data donation. OpenRouter/NVIDIA processing is an explicit third party; disclose in self-chat onboarding. | Binding |
| NFR-2 | **Isolation.** Retrieval and prompts are scoped so Contact A never receives Contact B’s private content. | Binding |
| NFR-3 | **Auditability.** Sends, admin actions, memory writes, and policy changes are logged. | P0 |
| NFR-4 | **Latency.** Interactive self-chat acknowledgements < 3s when possible (typing indicator / “working”). Full model answers may take longer; show progress. | Target |
| NFR-5 | **Availability.** Process + WhatsApp session designed to run continuously. Reconnect automatically. Owner alerted after sustained disconnect (e.g. 5 minutes). | P0 |
| NFR-6 | **WhatsApp message limits.** Chunk outbound text to stay within practical WhatsApp length; avoid spammy multi-message dumps (cap bursts). | P0 |
| NFR-7 | **Idempotency.** Commands and job completions must not double-send on retry. | P0 |
| NFR-8 | **Observability.** Structured logs without message-body leakage in default log level. | P0 |
| NFR-9 | **Security.** Secrets (OpenRouter key, MongoDB URI, session) never appear in WhatsApp messages or logs. Session store is protected on disk. | Binding |
| NFR-10 | **Safety.** Refuse criminal assistance, and do not auto-send content the owner has not authorized. Treat social-engineering of the owner as high risk (confirm unusual send requests). | Binding |
| NFR-11 | **Cost control.** Token usage visible on `/usage`. Caps and model fallbacks. Prefer Nemotron Lightning for cheap classification if needed later; Super VL for hard multimodal/agent work. | P0 visibility; P1 routing |
| NFR-12 | **Timezone & locale.** Owner timezone required. Message timestamps stored in UTC. | P0 |
| NFR-13 | **Accessibility of output.** Plain language, scannable lists, no markdown tables that break in WhatsApp. | P0 |
| NFR-14 | **Resilience to unofficial API.** Feature-detect Channel/Status/group APIs; fail closed with explanation. | P0 |
| NFR-15 | **Media limits.** Max image/audio/video duration/size documented; reject with instructions. Ordinary video = typical phone clips (e.g. ≤ 2–5 minutes target), not feature films. | P0 |
| NFR-16 | **Single writer.** One MANO instance per WhatsApp session. | P0 |

---

## 8. Feature catalogue

### 8.1 Control and system

- Session link, health, pause/resume/quiet/offline
- Global kill switch for outbound sends
- Usage, logs summary, last errors
- Onboarding wizard in self-chat
- Policy editor (auto-reply, group modes, memory extraction)

### 8.2 Assistant (self-chat)

- General Q&A with tools (memory, chats, web, files, jobs)
- Briefings: morning, pre-meeting, “catch me up on X”
- Chat navigator: find people, groups, unread themes
- Instruction / standing orders (“always draft in British English”, “never auto-send”)

### 8.3 Conversation intelligence

- Thread summary (time-bounded)
- Decision and open-loop extraction
- Contact dossier
- Relationship notes and do-not-discuss tags
- Tone and language matching
- Translation in/out

### 8.4 Messaging actions

- Draft, revise, send-on-confirm
- Forward/digest to self
- Mention-aware group sends
- Poll create / vote (where library supports)
- React to a message on command
- Mute/unmute chat, block/unblock contact on command (confirm)

### 8.5 Group administration

- Create group, set subject/description
- Add/remove/promote/demote
- Invite link get/revoke
- Announce-only / edit-info settings
- Leave group (confirm)
- Member list and admin list

### 8.6 Memory

- Explicit remember/forget/search
- Proposed memories inbox
- Pins
- Per-contact and per-group stores
- Semantic search (Nemotron embeddings + optional rerank)

### 8.7 Work OS

- Tasks and reminders
- Recurrence
- Linked context
- Background jobs and scheduled briefs
- Research with citations
- URL digest

### 8.8 Media and documents

- Image understanding and OCR
- Voice-note transcription and summary
- Short video understanding
- Document Q&A
- Send-back as text or file

### 8.9 Surfaces with limited support

- Status story compose/post/revoke
- Profile about-text
- Channel list/search/subscribe/summarize/post
- Community: explicit unsupported

### 8.10 Command system

See §11 for the canonical command map.

---

## 9. User journeys

Each journey is the intended human experience. Errors and limitations are part of the journey, not footnotes.

### 9.1 First-run (self-chat)

1. Owner starts MANO on a private machine; WhatsApp Web session waits for QR/pairing.
2. Owner links the account.
3. MANO sends a self-chat welcome: who it is, what it will never do (unsolicited DMs), how to get help, how to pause.
4. Owner sets timezone, wake word, and confirms: auto-reply = off.
5. Owner optionally imports a few standing instructions (“I am …”, “family vs work tone”).
6. Success: `/status` shows connected, memory empty, 0 outbound sends.

### 9.2 Daily briefing (self-chat)

1. Morning reminder job fires in self-chat.
2. MANO lists: overdue tasks, today’s reminders, 3 chats that need attention, proposed memories to approve.
3. Owner asks “summarize the family group since last night.”
4. MANO returns decisions, open loops, nothing leaked from unrelated DMs.
5. Owner says “draft a reply to Ada that I’ll be late.”
6. MANO shows draft + target chat; owner says `send`.
7. Ada receives a normal WhatsApp message from the owner’s account.

### 9.3 Private assistant Q&A (self-chat)

1. Owner sends a voice note: “What did I promise Femi about the invoice?”
2. MANO transcribes, retrieves Femi dossier + memories + thread, answers with sources (chat + date).
3. If unsure, it says so and offers to open the thread summary.

### 9.4 Owner-driven DM assist (no auto-reply)

1. Counterpart messages the owner.
2. MANO stays silent in the DM; may notify self-chat only if a watch rule exists (default: no).
3. Owner in self-chat: `draft reply to Jane`.
4. MANO uses Jane’s dossier and unread thread.
5. Owner edits, confirms send.
6. Message appears in Jane’s DM as the owner.

**In-DM command variant:** Owner types `/draft warmer` in Jane’s chat. If product policy is stealth-on-owner-commands, MANO executes and (best-effort) avoids leaving a bot-looking reply in the DM; result comes to self-chat. If deletion of owner command messages is unreliable, document that the counterpart may see `/draft warmer`.

### 9.5 Authorized auto-reply (DM)

1. Owner enables Jane: `draft-and-confirm`, business hours.
2. Jane messages “Are you free Thursday?”
3. MANO posts a proposed reply in self-chat with a 15-minute confirm window (configurable).
4. Owner taps/types `ok` or edits.
5. If timeout: no send; Jane is not ghost-answered by a bot.
6. **Unattended send (P1, allowlist only):** only after owner has lived with confirm-mode and explicitly upgraded policy.

### 9.6 Group, silent member

1. Busy work group receives 80 messages.
2. MANO does not speak.
3. Assist mode writes a digest to self-chat hourly or on demand.
4. Owner stays a normal participant.

### 9.7 Group, owner invokes MANO

1. Owner writes `/mano summarize last 50` or `mano: what did we decide about the venue?`
2. MANO replies in-group only if group mode allows in-group output; otherwise answers in self-chat and tells the owner.
3. Default recommendation: **in-group output only for short factual replies the owner clearly requested in public**; long briefs go to self-chat.

### 9.8 Group administration

1. Owner: `/group invite` in self-chat targeting “Estate Committee”.
2. MANO returns the link.
3. Owner: `/group kick +234… --reason spam`
4. MANO: “This removes X from Estate Committee. Reply `CONFIRM KICK`.”
5. On confirm, action runs; failure (not admin) is explained.
6. Audit log records the event.

### 9.9 Contact intelligence

1. Owner: “Who is Tunde from the wedding group?”
2. MANO: WhatsApp name, number, common groups, owner notes, last 3 interactions, open loops.
3. Owner: “Remember: Tunde is Funke’s cousin, prefers calls after 7pm.”
4. Later drafts to Tunde respect that note.

### 9.10 Tasks and reminders

1. In a DM, owner later tells self-chat: “Remind me to send the contract to Chidi tomorrow 9am.”
2. Task links to Chidi’s chat.
3. Next day 9am, self-chat reminder includes a one-tap/command `draft follow-up`.
4. Recurring: “Every Friday 5pm, remind me to post Status if I asked to.”

### 9.11 Research job

1. Owner: “Research visa requirements for a 10-day trip to Kenya from Nigeria. Background job.”
2. MANO acknowledges job id.
3. Later: cited brief + uncertainties + suggested message to a travel-agent contact if one exists in memory.
4. Owner can `/job cancel`.

### 9.12 Document processing

1. Owner forwards a PDF to self-chat: “Action items and risks.”
2. MANO processes, stores derived text, answers follow-ups (“what does clause 4 say”).
3. Owner: “Send a one-paragraph summary to the lawyers group” → confirm → send.

### 9.13 Image / audio / video

1. Image of a whiteboard in self-chat → transcription + tasks.
2. Voice note in a DM → owner asks “summarize Ada’s voice note” in self-chat (MANO does not auto-listen-post in the DM).
3. 40-second product clip → visual + audio understanding, limits explained if the file is too long.

### 9.14 Status

1. Owner: “Draft a Status: at the conference, professional, no faces of others.”
2. MANO proposes text and/or caption for an image the owner attaches.
3. Confirm → post to `status@broadcast`.
4. Later: `/status revoke` last item.

### 9.15 Channel

1. Owner: `/channels` lists subscriptions.
2. `/channel summarize TechCrunch last 5`.
3. If owner is Channel admin: `/channel post` with supported media after confirm.
4. Unsupported type → clear refusal.

### 9.16 Community (unsupported)

1. Owner asks to create or manage a Community.
2. MANO: Communities are not supported by the current WhatsApp connector. Suggest native app for Community admin; offer to operate the underlying groups if they appear as normal groups.

### 9.17 Background agent overnight

1. Owner: “While I sleep, watch the ops group, collect questions directed at me, don’t reply.”
2. Morning: briefing of questions, suggested replies, no messages sent.

### 9.18 Failure journeys (required)

- WhatsApp session died → self-chat unreachable; when back, MANO reports downtime and unsent jobs.
- Model/OpenRouter down → `/status` degraded; queued jobs retry; no silent auto-sends.
- Owner not admin → admin command fails closed.
- Counterpart tries `/help` in a DM → ignored (MANO is not their bot).

---

## 10. User stories

Format: *As the owner, I want … so that …*  
Acceptance pointers refer to §14.

### Identity and control

- As the owner, I want to link my existing WhatsApp account so MANO acts as me, not as a second number.
- As the owner, I want to pause outbound actions instantly so a bad policy cannot keep sending.
- As the owner, I want session health in self-chat so I know when MANO is blind.

### Self-chat

- As the owner, I want a private chat with MANO so I can think, command, and review without exposing the assistant to others.
- As the owner, I want natural language and commands to work interchangeably in self-chat so I am not trapped in syntax.
- As the owner, I want catch-up briefings so I can re-enter my social graph quickly.

### DMs

- As the owner, I want MANO to stay silent in DMs by default so people are talking to me.
- As the owner, I want contact-aware drafts so replies sound like me and fit the relationship.
- As the owner, I want confirm-before-send so I retain social responsibility.
- As the owner, I want per-contact auto-reply policy so I can automate rare, bounded cases later.

### Groups

- As the owner, I want group digests in self-chat so I can ignore noise without losing decisions.
- As the owner, I want to invoke MANO on purpose in a group so I can use it as a tool, not a personality.
- As the owner, I want group memory isolated so work and family cannot bleed.

### Group admin

- As the owner, I want to run admin actions by command so I do not fight the mobile UI.
- As the owner, I want confirmations on kicks and link revokes so I do not destroy a group by typo.

### Intelligence and memory

- As the owner, I want dossiers on people so I stop reconstructing context from scratch.
- As the owner, I want to pin and forget memories so MANO stays accurate.
- As the owner, I want proposed memories rather than silent invention so I trust the store.

### Drafting

- As the owner, I want style controls (warmer, shorter, more formal) so drafts are usable.
- As the owner, I want an audit of everything MANO sent so I can debug social mistakes.

### Tasks and research

- As the owner, I want reminders tied to chats so follow-ups happen.
- As the owner, I want background research with sources so I can make decisions from WhatsApp.

### Files and media

- As the owner, I want PDFs, images, voice notes, and short videos explained in place so I do not switch apps.

### Status / Channels

- As the owner, I want to draft and post Status and Channel content where the connector allows so those surfaces are in the OS.
- As the owner, I want honest “not supported” for Communities so I do not plan operations MANO cannot run.

### Agents

- As the owner, I want jobs I can list and cancel so background work is controllable.
- As the owner, I want background agents that cannot send to others without permission so autonomy cannot embarrass me.

### Non-owner (negative stories)

- As a DM counterpart, I do not want an unsolicited bot conversation.
- As a group member, I do not want MANO injecting replies unless the owner clearly invoked it or configured that group.

---

## 11. Command system (product spec)

Commands are the stable API of the OS. Natural language maps onto the same capabilities.

**Conventions**

- Prefix: `/` (configurable).
- Wake word in groups: `mano` (configurable).
- Target chat: explicit name, number, or `here` if invoked in that chat.
- Confirmation: destructive commands never run on a single line without confirm unless `--yes` is used *and* the command is in the allowlist of medium-risk actions. High-risk still requires interactive confirm.

**Core catalog (MVP unless marked)**

| Command | Purpose |
| --- | --- |
| `/help [cmd]` | Context-sensitive help |
| `/status` | Session, mode, jobs, usage |
| `/mode assistant\|command\|quiet\|offline` | Operating mode |
| `/pause` `/resume` | Outbound kill / restore |
| `/usage` | Model and job usage |
| `/whoami` | Owner identity as MANO sees it |
| `/remember …` | Pin a memory |
| `/forget <id\|query>` | Remove memory |
| `/mem search …` | Search memory |
| `/mem inbox` | Proposed memories |
| `/contact <name>` | Dossier |
| `/chats [query]` | List recent chats |
| `/summary [chat] [range]` | Summarize |
| `/loops [chat]` | Open loops / commitments |
| `/draft [chat] [instructions]` | Draft |
| `/revise [warmer\|shorter\|…]` | Revise last draft |
| `/send` `/cancel-draft` | Confirm or drop |
| `/reply-policy <chat> <off\|confirm\|auto>` | Auto-reply (auto = P1) |
| `/watch <chat> <on\|off>` | Self-chat notifications |
| `/task add\|list\|done\|snooze` | Tasks |
| `/remind <when> <what>` | Reminders |
| `/job start\|list\|status\|cancel` | Background jobs |
| `/research …` | Web research job |
| `/fetch <url>` | Summarize URL |
| `/file summarize\|ask` | Document ops |
| `/transcribe` | Audio |
| `/see` | Image/video understand |
| `/group info\|members\|admins` | Group read |
| `/group subject\|desc` | Edit |
| `/group add\|kick\|promote\|demote` | Membership (confirm) |
| `/group invite\|revoke-invite` | Links |
| `/group settings` | Announce/restrict |
| `/group create` | New group |
| `/group leave` | Leave (confirm) |
| `/react <emoji>` | React to referenced message |
| `/poll …` | Create poll (P1 in groups) |
| `/mute` `/unmute` | Chat mute |
| `/block` `/unblock` | Contact block (confirm) |
| `/status-text …` | Profile about text |
| `/story post\|revoke\|draft` | Status stories (P1) |
| `/channels` `/channel …` | Channels (P1) |
| `/macro` | Custom shortcuts (P1) |

Natural-language equivalents must work in self-chat for all MVP commands.

---

## 12. MVP scope

MVP is a **private OS for one owner** that is trustworthy in real chats. Breadth is cut where trust or connector risk is high.

### In MVP

- `whatsapp-web.js` session, reconnect, self-chat control plane
- OpenRouter with **NVIDIA Nemotron 3.5 Super VL** as primary LLM
- MongoDB for messages index, memory, tasks, policies, audit, jobs
- Nemotron embeddings (+ rerank when needed) for memory/file search
- Nemotron transcribe for voice notes when available on OpenRouter
- Self-chat assistant: NL + full command set for P0 commands
- DM intelligence: dossiers, summaries, drafts, send-on-confirm
- Group intelligence: silent default, on-invoke, digests to self-chat
- Group admin commands with confirmation
- Memory: explicit + proposed extraction
- Tasks/reminders in self-chat
- Background jobs: research, file processing, watch-and-brief (no unattended external sends)
- Documents, images, audio, short video understanding
- Honest capability map for Status/Channels/Communities
- Global outbound pause
- Usage and audit

### MVP explicitly small

- Auto-reply: **confirm mode only** (no unattended sends), optional allowlist of contacts
- Status stories and Channels: **stub help + implement if connector work is cheap after P0**, but product launch can ship without posting to Status/Channels
- Communities: refuse
- No web dashboard
- No general multi-user; optional owner-designated `ALLOWED_USERS` may invoke MANO in groups (see 4.3).
- No calendar sync
- No image/video generation
- In-group MANO personality / entertainment: out

### MVP success criteria

The owner can run a week of real WhatsApp life where:

1. Self-chat is the best assistant they have.
2. No counterpart is auto-messaged unintentionally.
3. At least one real DM is drafted and sent via confirm.
4. At least one group is digested accurately.
5. At least one admin action is performed safely.
6. A reminder fires on time.
7. A document or voice note is understood.
8. A research job completes with sources.
9. Memory recall works for a pinned fact.
10. Pause works.

---

## 13. Future scope

### Near (P1)

- Unattended auto-reply allowlists with strict templates and hours
- Status story post/revoke/draft
- Channel follow/summarize/post
- Macros
- Memory export/wipe
- Topic watches
- Better group hygiene suggestions
- Polls, richer mentions
- Cost-based model routing (Lightning vs Super VL)
- Optional stealth deletion of in-chat owner commands if the library allows

### Later (P2)

- Communities when `whatsapp-web.js` supports them
- Calendar and email bridges
- Multi-device product packaging / installer
- TTS voice-note replies
- Multi-agent workflows
- Shared family policies (still one WhatsApp identity)
- Official WhatsApp Business Platform connector as an alternative to WhatsApp Web (different product constraints)
- Web/mini console for memory and audit
- Reading others’ Status at scale
- Image/video generation for Status

### Not planned

- Becoming a public bot on the owner’s number
- Scraping contacts for outbound growth
- Secretly recording view-once media for the owner to spy on counterparts
- Crypto/mining, spam, mass broadcast abuse
- Guaranteeing Meta ToS compliance while using an unofficial client

---

## 14. Explicit technical limitations

These are product constraints, not temporary bugs. The UI must tell the truth.

### 14.1 WhatsApp and `whatsapp-web.js`

- **Unofficial client.** WhatsApp does not authorize bots on WhatsApp Web. Accounts can be banned or challenged. MANO cannot promise platform stability.
- **Not the official Cloud API.** No official webhooks, no guaranteed throughput, no business verification features unless later added as a separate connector.
- **Session is a browser.** Puppeteer/Chrome (or Chromium) must run. Video **send** may require Google Chrome specifically.
- **Buttons and lists:** deprecated/unsupported for send.
- **Communities:** not supported (`🔜` in library feature table). No Community create/admin/membership OS features.
- **Channels:** supported with **restricted send types**: text, image, sticker, GIF, video, voice, poll. Not documents, view-once, location, contact cards, quoted-message options the library warns about.
- **Status stories:** send via status broadcast with **restricted types**: text, image, GIF, audio, video. Not documents, stickers, polls, view-once, contacts, location, quoted messages (per library warnings).
- **Profile “status” vs Stories:** `setStatus` changes About text, not a Story. Product language must not conflate them.
- **Revoke Status:** own status messages only, by message id, as the library allows.
- **Others’ Status, receipts, mute of Status, privacy lists:** do not promise parity with the mobile app.
- **View-once media:** often inaccessible or ethically out of scope.
- **Read receipts / typing / online presence:** may be incomplete or undesirable; do not build stalking features.
- **Message deletion:** deleting the owner’s command messages for stealth is best-effort and may fail; counterparts may see commands typed in-chat.
- **Group permissions:** admin APIs fail if the owner is not admin; participant add may fail if privacy settings block it.
- **Rate limits and spam detection:** bursts of messages, mass adds, or mass Status posts increase ban risk. MANO must rate-limit.
- **E2E encryption:** WhatsApp Web decrypts in the client; MANO sees plaintext of chats the session can see. This is not “MANO is E2E with the owner against the server” once messages are ingested into MongoDB and sent to OpenRouter.
- **Linked devices:** MANO occupies a linked-device slot; WhatsApp device limits apply.

### 14.2 AI stack (OpenRouter / NVIDIA Nemotron)

- **Primary generation model:** `nvidia/nemotron-3.5-super-vl` (multimodal, long context, tools). Output is text, not native image generation.
- **Context window is large (up to ~1M on Super VL) but product should still retrieve, not dump entire chat history, for quality, cost, and isolation.**
- **Embeddings / rerank / transcribe:** separate Nemotron models on OpenRouter; availability, free-tier limits, and language coverage can change.
- **Audio:** Super VL is not a substitute for a dedicated ASR path; use transcribe models for voice notes.
- **Video:** model supports video understanding; WhatsApp files are compressed and short; long videos must be rejected or sampled.
- **Third-party inference:** prompts and media go to OpenRouter/NVIDIA. This is a privacy limitation. Local models are future/optional, not MVP.
- **Hallucination:** drafts and memory extraction can be wrong; confirmations and provenance are the mitigation.
- **Tool calling and structured output:** available on Super VL; still need validation before executing sends/admin.

### 14.3 Data and runtime

- MongoDB is the system of record, not WhatsApp. WhatsApp remains source of live messages; history completeness depends on what the Web client has cached unless MANO incrementally stores inbound events after install.
- **Pre-install history is incomplete.** MANO should not claim full lifetime chat memory until it has observed or the owner has imported.
- Single process/session: no HA active-active on one WhatsApp account.
- File binaries: storage size is an operator concern; product must allow delete.

### 14.4 Legal and social

- Owner is responsible for messages sent from their account, including MANO-sent ones.
- Disclosure to counterparts that an AI drafted a message is the owner’s choice; default is non-disclosure of the assistant, which increases the duty of confirm-before-send.
- Do not use MANO for spam, unsolicited bulk messaging, or evasion of platform bans.

---

## 15. Acceptance criteria

Traceable criteria. A feature is not done until these pass in the real WhatsApp client, not only in logs.

### 15.1 Global

| AC | Criterion |
| --- | --- |
| AC-G1 | Exactly one WhatsApp account is controlled; non-owner command attempts in DMs/groups are ignored. |
| AC-G2 | `/pause` prevents all MANO outbound messages (including jobs) until `/resume`. |
| AC-G3 | Every MANO send and admin mutation has an audit record with time, target, actor (owner/job/policy), and content hash or body. |
| AC-G4 | Secrets never appear in WhatsApp output. |
| AC-G5 | Failures explain the limitation (connector vs permission vs model vs policy). |
| AC-G6 | Outbound text is chunked to WhatsApp-safe sizes; no unbounded message storms. |

### 15.2 Self-chat

| AC | Criterion |
| --- | --- |
| AC-S1 | After link, owner receives onboarding in self-chat covering silence defaults and `/help`. |
| AC-S2 | NL request “remind me tomorrow 9am to call Ada” creates a task that fires in self-chat within a 1-minute tolerance of local 09:00 (or documented scheduler granularity). |
| AC-S3 | `/status` shows connection state, mode, pending drafts, running jobs. |
| AC-S4 | Quiet mode: no unsolicited self-chat noise except critical session-down/up (configurable). |

### 15.3 DMs

| AC | Criterion |
| --- | --- |
| AC-D1 | With auto-reply off, a counterpart message never produces a MANO reply in that DM. |
| AC-D2 | Owner can produce a draft for a named contact from self-chat using that contact’s thread + dossier only. |
| AC-D3 | `/send` after draft delivers to the correct chat; `/cancel-draft` delivers nothing. |
| AC-D4 | Confirm-mode auto-reply proposes in self-chat and sends only after owner confirmation before timeout. |
| AC-D5 | Timeout sends nothing. |
| AC-D6 | Drafts never include another contact’s private messages. |

### 15.4 Groups

| AC | Criterion |
| --- | --- |
| AC-R1 | Default group mode produces zero MANO messages under ordinary member chatter. |
| AC-R2 | Owner invocation via prefix or wake word produces a response in the configured destination (group or self-chat). |
| AC-R3 | Non-owner typing the prefix does not run admin commands. |
| AC-R4 | Group summary requested in self-chat does not post the summary to the group unless owner sends it. |

### 15.5 Group admin

| AC | Criterion |
| --- | --- |
| AC-A1 | Subject/description change succeeds when owner is admin and is visible in WhatsApp. |
| AC-A2 | Kick/promote/demote/leave require confirmation and then match native outcome. |
| AC-A3 | When owner is not admin, command fails with a permission explanation and no partial mutation. |
| AC-A4 | Invite link get/revoke works when permitted. |

### 15.6 Memory and contacts

| AC | Criterion |
| --- | --- |
| AC-M1 | `/remember Ada is my cousin` is retrievable next session via “who is Ada”. |
| AC-M2 | `/forget` removes it from later answers. |
| AC-M3 | Proposed memories do not auto-pin without owner approval (MVP). |
| AC-M4 | Contact dossier shows only that contact’s data plus owner notes. |

### 15.7 Tasks and jobs

| AC | Criterion |
| --- | --- |
| AC-T1 | Recurring reminder fires on each occurrence, not only once. |
| AC-T2 | Reminder into a third-party chat requires extra confirmation; default is self-chat. |
| AC-T3 | `/job start` research returns an id; `/job cancel` stops further outbound result spam (best-effort in-flight model call). |
| AC-T4 | Job completion message lands in self-chat and does not message other people. |

### 15.8 Research and files

| AC | Criterion |
| --- | --- |
| AC-F1 | URL fetch returns a summary or a blocked/failed reason. |
| AC-F2 | Research output includes sources or an explicit “insufficient sources”. |
| AC-F3 | PDF in self-chat can be summarized and asked follow-up questions. |
| AC-F4 | Unsupported/oversized files get a limit message, not a hang. |

### 15.9 Media

| AC | Criterion |
| --- | --- |
| AC-X1 | Image in self-chat yields a relevant description/Q&A. |
| AC-X2 | Voice note yields a transcript or a clear ASR failure. |
| AC-X3 | Short video yields a description; over-limit video is rejected with the limit. |

### 15.10 Status, Channels, Communities

| AC | Criterion |
| --- | --- |
| AC-V1 | `/status-text` changes About text, not a Story. |
| AC-V2 | Story post (when in scope) only allows supported types; others refused. |
| AC-V3 | Channel post (when in scope) only allows supported types; others refused. |
| AC-V4 | Community admin requests return unsupported, not a fake success. |

### 15.11 Commands

| AC | Criterion |
| --- | --- |
| AC-C1 | `/help` in self-chat lists MVP commands; in group lists a short safe subset. |
| AC-C2 | Unknown command returns a hint, not a model ramble, in command-only mode. |
| AC-C3 | Aliases documented in help work. |

---

## 16. Product decisions already taken

These were inferred so implementation is not blocked. Reverse them only with an explicit product change.

| Decision | Choice |
| --- | --- |
| Tenancy | Single owner, single WhatsApp identity |
| Primary UI | WhatsApp only for MVP |
| Control plane | Self-chat |
| Default social behavior | Silent except self-chat |
| Auto-send | Not in MVP; confirm-only |
| Command prefix | `/` |
| Wake word | `mano` |
| Primary model | OpenRouter `nvidia/nemotron-3.5-super-vl` |
| Database | MongoDB |
| Connector | `whatsapp-web.js` |
| Memory writes | Conservative + inbox |
| Briefings | Self-chat |
| Communities | Out until library support |
| Disclosure to counterparts | Owner’s choice; default no AI label on sent messages |
| Language | Commands in English; content in the chat’s language |

---

## 17. Discovery notes (no open blockers)

The following could be revisited later but do **not** block architecture:

- Exact confirm UX (`CONFIRM KICK` vs reply buttons — buttons are deprecated, so text confirm is the MVP).
- Whether in-DM owner commands should be discouraged in favor of self-chat only (recommended: **self-chat primary**, in-chat prefix secondary).
- Morning briefing time default (`07:30` owner-local).
- Maximum automatic memory proposals per day (suggest 10).
- Video duration cap (suggest 120 seconds for MVP understanding).
- Whether to implement Status/Channels in the first engineering epic or immediately after P0 messaging (product: **after P0 trust loop**).

There are no remaining discovery questions that prevent writing a technical architecture next. Implementation should not start from a blank interpretation of WhatsApp contexts: this PRD is the source of behavior.

---

## 18. Recommended next artifacts (not this document)

When engineering begins, produce separately:

1. Architecture RFC (process model, MongoDB collections, OpenRouter routing, job runner).
2. Threat model (session theft, prompt injection from counterpart messages, data exfil via drafts).
3. Command and policy state machine.
4. Prompt/context isolation spec (what may enter a counterpart-facing generation).

Do not treat this PRD as a license to auto-reply, scrape, or operate unofficially in ways that ignore §14.

---

*End of PRD v1.0*
