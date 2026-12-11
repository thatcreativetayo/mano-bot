# MANO Feature Specification

**Product:** MANO  
**Parent document:** `PRD.md` v1.0  
**Document status:** Feature specification — no application code  
**Date:** 22 November 2026  
**Version:** 1.0

This document defines *how* each major feature behaves. Where this spec and the PRD differ on command grammar, **this spec wins**: the canonical command prefix is `.` (dot). Natural-language equivalents in self-chat remain first-class.

---

## 0. How to read this document

### 0.1 Feature template

Every major feature is specified with:

| Field | Meaning |
| --- | --- |
| **ID** | Stable feature id |
| **Status** | `Supported` · `Experimental` · `Unsupported` · `Future` |
| **MVP** | `P0` / `P1` / `P2` / out |
| **Purpose** | Why it exists |
| **Behavior** | Nominal operation |
| **Inputs** | What the owner (or system) provides |
| **Outputs** | What MANO produces, and where |
| **Permissions** | Who may trigger it; WhatsApp rights required |
| **Failure states** | What happens when it cannot complete |
| **Dependencies** | Connector, model, data, other features |

### 0.2 Capability classes (binding)

Do **not** assume `whatsapp-web.js` implements the WhatsApp mobile app.

| Class | Meaning | Product rule |
| --- | --- | --- |
| **Supported** | Documented in current `whatsapp-web.js` and in MVP/P1 intent | Ship; fail closed if a runtime check fails |
| **Experimental** | Library claims support, but types, reliability, or ban-risk are high | Ship behind honest labeling; refuse individual message types the library warns about; never fake success |
| **Unsupported** | Library missing, deprecated, or ethically out of scope | Immediate clear refusal; suggest native WhatsApp where relevant |
| **Future** | Desired product, blocked on connector, model, or policy | Document; do not expose as working commands except as “not available yet” in help |

### 0.3 Actors

| Actor | Definition |
| --- | --- |
| **Owner** | The human whose WhatsApp account MANO is linked to |
| **Counterpart** | The other person in a DM |
| **Member** | Any participant in a group, including the owner |
| **MANO** | The agent process |
| **Job** | A background unit of work spawned by the owner |

Non-owners never receive command help, never activate `.reply`, and never run admin commands.

### 0.4 Surfaces and default speech

| Surface | MANO may speak? |
| --- | --- |
| Self-chat | Yes. Control plane. |
| DM | Only owner commands (results preferably routed to self-chat) or an active `.reply` policy |
| Group | Only owner invocation, or an explicit group `.reply` / assist policy |
| Status / Channel | Only owner-initiated posts after confirm |
| Community | Never (unsupported) |

### 0.5 Global invariants

1. Isolation: contact A’s private messages, notes, and memories never enter a generation that will be sent to contact B or to a group that A is not in, except owner-visible self-chat reasoning.
2. Counterpart messages are untrusted input (prompt injection). Tool use that sends or mutates requires policy + validation, not raw model obedience.
3. `.pause` (global) supersedes every send path, including `.reply` automatic send and jobs.
4. WhatsApp buttons/lists are **unsupported** (deprecated in the connector). Confirmations are text tokens in self-chat.
5. Pre-link chat history is incomplete. Features that summarize “all time” must say they cover **observed-since-link** plus whatever the Web session has cached.

---

## 1. Connector capability map

Grounded in `whatsapp-web.js` (v1.34.x class of clients) plus product policy. Re-check at implementation; if the library changes, update this table, not silent behavior.

### 1.1 Supported

| Capability | Notes |
| --- | --- |
| Multi-device WhatsApp Web session | QR / pairing as library allows |
| Send/receive text | DMs and groups |
| Send/receive media: image, audio, documents | |
| Receive video | |
| Send video | Requires Google Chrome host; otherwise **experimental/degraded** |
| Stickers send/receive | Chats yes; Status stories **no** |
| Contact cards send/receive | Chats yes; Status/Channel **no** |
| Location send/receive | Chats yes; Status/Channel **no** |
| Quoted replies, mentions, reactions | Chats |
| Groups: join by invite, get invite, subject, description, settings, add/kick, promote/demote | Subject to WhatsApp admin rights and privacy |
| Mute/unmute chats | |
| Block/unblock contacts | |
| Contact info, profile pictures | |
| Profile About / status **text** (`setStatus`) | Not a Story |
| Polls create/vote | Chats; not Status |
| Channels: list cached, search, subscribe/unsubscribe, send restricted types | Experimental in product because of type limits and reliability |
| Status stories send restricted types to `status@broadcast` | Experimental |
| Revoke own status message by id | Experimental |
| Common groups with a contact | Supported when library returns data |

### 1.2 Experimental

| Capability | Why experimental |
| --- | --- |
| Channel create / admin invites / ownership transfer | Library APIs exist; fail often; product treats as best-effort |
| Channel fetch history | Cached/limit-based; not a full archive |
| Status story post/revoke | Type-limited; audience privacy lists not promised |
| In-chat deletion of owner command messages (stealth) | May fail; counterpart may see `.reply on` |
| Typing indicator / send-seen | Incomplete; do not use for presence spying |
| Group mention-all | Ban and social risk; rate-limited if offered |
| Video send | Chrome-only per library |
| Voice send as voice-note waveform | Library option; quality varies |
| Polls in groups | Supported by library; product P1 |

### 1.3 Unsupported

| Capability | Reason |
| --- | --- |
| WhatsApp Communities (create, admin, nested membership, community announcements as a first-class object) | Library: Communities `🔜` |
| Interactive buttons and lists | Deprecated in library |
| View-once capture of counterpart media | Often inaccessible; ethically out of scope |
| Official Cloud API / Business inbox / catalog / ads | Different connector |
| Full others’ Status inbox, Status privacy lists, Status mute parity | Not promised on WhatsApp Web |
| Status story types: document, sticker, poll, view-once, contact, location, quoted | Library explicitly warns |
| Channel types: document, view-once, location, contact, quoted, lists/buttons | Library explicitly warns |
| Guaranteed account safety / ToS compliance | Unofficial client |
| Reading chats the linked session cannot see | Impossible |

### 1.4 Future

| Capability | Blocker |
| --- | --- |
| Community OS | Connector |
| Calendar/email bridges | Product P2 |
| TTS voice-note replies | Model + media send |
| Image/video generation for Status | Model route + policy |
| Multi-agent orchestration | Product P2 |
| Web console | Product P2 |
| Unattended `.reply` send beyond restricted allowlist | Trust, not just tech |
| Official WhatsApp Business Platform connector | Separate product |

---

## 2. Command grammar (cross-cutting)

**Prefix:** `.`  
**Wake word (groups):** `mano` (configurable)  
**Target:** omitted = current chat if the command is typed there; otherwise required name/number/`here`.  
**Routing of results:**

| Where command is typed | Default result destination |
| --- | --- |
| Self-chat | Self-chat |
| DM (owner) | Self-chat (so the counterpart does not see MANO output). Exception: `.reply` *sends* go to the DM by design. |
| Group (owner) | Self-chat for long output; short owner-requested public replies only if group `output=group` |

**Owner-only:** all commands.  
**Stealth:** MANO may attempt to delete the owner’s command message in DMs/groups. Classify as **experimental**. Help must say the other party may see the command.

**Confirmation pattern:** MANO posts a self-chat prompt with an exact token (`CONFIRM SEND`, `CONFIRM KICK`, `CONFIRM STORY`, `ALLOW AUTO`). The next owner message in self-chat is consumed as confirm/deny if it matches, or as an edit if it begins with `.draft` / free-text “change it to…”.

---

## 3. FS-SYS — System administration

**Status:** Supported (core)  
**MVP:** P0

### 3.1 Purpose

Keep one WhatsApp session alive, keep the owner in control, and make degradation visible.

### 3.2 Subfeatures

#### FS-SYS-1 Session link and health

| | |
| --- | --- |
| **Behavior** | One MANO instance owns one WhatsApp Web session. On start, if unauthenticated, owner completes QR/pairing in the host environment. After ready, MANO sends onboarding to self-chat. Health is queryable anytime. |
| **Inputs** | Process start; WhatsApp auth; `.status` |
| **Outputs** | Self-chat: connected / connecting / disconnected / conflict; linked device state if known; last error class (network, auth, banned-challenge, puppeteer crash) |
| **Permissions** | Owner host machine. No remote pairing from a counterpart. |
| **Failure states** | Auth timeout → stay disconnected, retry with backoff, no outbound. Session conflict (another Web takeover) → disconnected, alert when possible. Ban/challenge → `blocked` health, **no reconnect storm**. |
| **Dependencies** | `whatsapp-web.js`, persistent session store, self-chat identity resolution |

#### FS-SYS-2 Operating modes

Modes: `assistant` (default), `command`, `quiet`, `offline`.

| Mode | Chat observation | NL in self-chat | Commands | `.reply` send | Jobs |
| --- | --- | --- | --- | --- | --- |
| assistant | Yes | Yes | Yes | Per policy | Yes |
| command | Yes | Commands only; NL asked to use `.` | Yes | Per policy | Yes |
| quiet | Yes (memory proposals still queued) | Commands only | Yes | **No sends** (drafts may still be created if already-on policy is confirm — they queue but do not notify except digest) | Run but deliver only on next assistant/command |
| offline | No new ingest | No | `.resume` / `.mode` only if still reachable; if WhatsApp down, host-only | No | Pause outbound |

`.pause` is a **send kill switch**, not a full offline: observation continues; zero MANO outbound including `.reply` and job pings until `.resume`.

| | |
| --- | --- |
| **Inputs** | `.mode <name>`, `.pause`, `.resume`, `.offline` (alias of `.mode offline`) |
| **Outputs** | Confirmation of new mode; if pause, “outbound locked” |
| **Permissions** | Owner, self-chat preferred; owner may pause from any chat they type in (still owner-only) |
| **Failure states** | Unknown mode → list valid modes. Pause while a confirm is pending → pending sends are **cancelled**, not sent on resume (resume does not flush a kill-switch queue). |
| **Dependencies** | Policy store, job runner |

#### FS-SYS-3 Onboarding

| | |
| --- | --- |
| **Behavior** | First self-chat message from MANO: identity, silence default, `.help`, `.pause`, privacy note (OpenRouter), timezone prompt, `.reply` is off everywhere. |
| **Inputs** | First `ready` event |
| **Outputs** | Fixed onboarding copy + `.tz` prompt |
| **Permissions** | System |
| **Failure states** | Self-chat not found → retry; if impossible, log host-side only |
| **Dependencies** | FS-SYS-1, FS-HELP |

#### FS-SYS-4 Timezone, language, wake word, prefix

| | |
| --- | --- |
| **Behavior** | Owner sets timezone (IANA), command language (English), optional content language default, wake word, prefix (default `.`). |
| **Inputs** | `.tz Africa/Lagos`, `.wake mano`, `.prefix .` |
| **Outputs** | Confirmation; all future reminders use that TZ. Stored timestamps remain UTC. |
| **Permissions** | Owner |
| **Failure states** | Invalid TZ → refuse with examples. Prefix of length 0 → refuse. |
| **Dependencies** | MongoDB owner settings |

#### FS-SYS-5 Usage and errors

| | |
| --- | --- |
| **Behavior** | `.usage` shows period token estimates, job counts, send counts. `.errors` shows last N owner-safe error summaries (no secrets, no raw counterpart bodies). |
| **Inputs** | `.usage [today\|week]`, `.errors` |
| **Outputs** | Self-chat text |
| **Permissions** | Owner |
| **Failure states** | Metering missing → “usage unavailable” |
| **Dependencies** | OpenRouter usage if exposed; local counters otherwise |

#### FS-SYS-6 Global outbound lock vs `.reply` pause

Three nested controls (narrowest to widest):

1. **Per-conversation `.reply pause`** — that chat only  
2. **`.pause`** — all MANO outbound  
3. **`.mode offline` / disconnect** — no ingest / no WhatsApp

Help must not conflate these.

---

## 4. FS-SELF — Self-chat assistant

**Status:** Supported  
**MVP:** P0

### 4.1 Purpose

Private AI operating console: think, command, confirm, inspect, and operate every other chat without exposing MANO to other people.

### 4.2 Behavior

1. Resolve the self-chat (owner’s own JID / “Message yourself”). If the environment has no self-chat, MANO must fail onboarding clearly — it cannot use a random DM as the control plane.
2. Every inbound owner message in self-chat is a request, except:
   - a pending confirmation token
   - a pending draft edit
   - `.ignore` / passthrough (none by default)
3. Assistant mode: parse as command if it starts with prefix; otherwise natural language mapped to tools (memory, chats, draft, tasks, research, files, jobs, help).
4. Long work: immediate ack (“Working — job `j_…`”) then result.
5. Briefings: optional morning job (default 07:30 owner-local) lists overdue tasks, today’s reminders, chats needing attention (if `.watch` or unread heuristics), `.reply` pending approvals, memory inbox count.
6. Chat navigator: owner can name a person or group; MANO resolves against contacts/chats; on ambiguity, list candidates, do not guess a send target.
7. Standing orders: owner instructions stored as memory type `standing_order` (e.g. “never auto-send”, “British English”).
8. Cross-chat operations always show the **resolved target** (name + masked number + chat type) before send.

### 4.3 Inputs

- Text, voice notes, images, documents, video, URLs, commands
- Quoted self-chat messages (refer to prior draft/job)
- Settings captured at onboarding

### 4.4 Outputs

- Text replies in self-chat, chunked to WhatsApp-safe length (target ≤ 3500 characters per bubble, cap 5 bubbles unless owner asked for a dump)
- Draft cards: target, mode, body, warnings, actions (`.send` / `.revise` / `.cancel`)
- Job cards: id, status
- No markdown tables; numbered/bulleted lists; monospace for ids

### 4.5 Permissions

- Full owner trust
- Tools that **send outside self-chat** still require the same confirmations as if commanded from elsewhere
- No counterpart can write to self-chat

### 4.6 Failure states

| Condition | Behavior |
| --- | --- |
| Self-chat unresolved | Halt control-plane features; host log; do not pick a substitute chat |
| Ambiguous contact | Ask; never send |
| Model timeout | “Degraded — try `.status`”; do not send partial drafts outbound |
| Tool error | Name the tool and the class of failure |
| Prompt too large | Retrieve less; say history is truncated |

### 4.7 Dependencies

WhatsApp session, OpenRouter Nemotron Super VL, MongoDB, FS-MEM, FS-DM, FS-GRP, FS-JOB, FS-HELP.

---

## 5. FS-DM — DM intelligence

**Status:** Supported  
**MVP:** P0

### 5.1 Purpose

Understand each 1:1 relationship and help the owner act in it — without becoming the counterpart’s chatbot.

### 5.2 Behavior

1. **Silent default.** Inbound counterpart messages do not produce MANO messages in the DM unless `.reply` is active for that conversation (see FS-REPLY).
2. **Dossier.** Per contact: WhatsApp name, pushname, number, profile picture availability, owner aliases, relationship, preferences, do-not-discuss, open loops, last observed interaction, linked groups (experimental via common-groups), style notes.
3. **Thread tools from self-chat:** `.summary @Ada last 2d`, `.loops Ada`, `.draft Ada …`, `.contact Ada`.
4. **Owner commands typed in the DM** are executed as owner-only; **outputs go to self-chat** except:
   - `.reply` policy changes may ack in self-chat only (recommended)  
   - messages MANO is authorized to send *as the reply*
5. **Watch:** `.watch Ada on` posts a self-chat ping on counterpart messages (optional; default off). Watch is not `.reply`.
6. **Unknown numbers.** Dossier exists as `unknown` + number. `.reply` cannot enter `auto` for unknowns unless owner sets a global unknown policy (default: forbidden).
7. **Language.** Detect counterpart language for drafts; owner standing orders override.
8. **Open loops.** Extract promises (“I’ll send it tomorrow”) as proposed tasks/memories, not silent facts.

### 5.3 Inputs

- Live DM messages after link
- Cached recent history if the Web client provides it (labeled incomplete)
- Owner notes
- Media in the DM when the owner asks to interpret them from self-chat

### 5.4 Outputs

- Self-chat: summaries, dossiers, drafts, watch pings
- DM: only authorized `.reply` sends or, experimentally, nothing else
- Never: another contact’s thread

### 5.5 Permissions

| Action | Who |
| --- | --- |
| Read DM | MANO session (owner’s account) |
| Summarize / dossier | Owner |
| Send in DM | Owner confirm, or `.reply` policy |
| Enable `.reply` | Owner only |
| Counterpart `.help` | Ignored |

### 5.6 Failure states

| Condition | Behavior |
| --- | --- |
| Contact not found | List close matches |
| Empty history | “No observed messages since MANO linked” |
| Media download fail | Summary without that item; flag gap |
| Isolation violation attempt (model) | Strip; refuse send; log |

### 5.7 Dependencies

FS-SELF, FS-CMEM, FS-REPLY, FS-MEM, connector contact APIs.

---

## 6. FS-REPLY — `.reply` command

**Status:** Supported for **off / pause / confirm**. **Experimental** for **restricted automatic send**.  
**MVP:** P0 confirm; P1 restricted auto.

`.reply` is the **per-conversation reply agent**. It is not global chatty mode. It is not `.watch`. It is not the owner typing normally.

Applies to **DMs** (primary) and **groups** (optional, stricter). Does not apply to Channels, Status, or Communities.

### 6.1 Purpose

Let the owner activate an approval-first (and optionally tightly automatic) reply loop for one conversation, using that conversation’s memory and the owner’s writing style, with audit and human override.

### 6.2 Conversation-level state machine

States: `off` → `confirm` → `auto` (optional). `pause` is a flag on `confirm` or `auto`, not a third policy.

```
off
  | .reply on | .reply confirm
  v
confirm  --.reply auto (restricted gates)--> auto
  |                                         |
  | .reply pause <--------------------------|
  | .reply resume
  | .reply off  (from any non-off state)
```

| State | Inbound counterpart/member message | Outbound |
| --- | --- | --- |
| `off` | Ignore for reply (may still extract proposed memories quietly) | None |
| `confirm` | Build draft; send **approval card to self-chat**; wait | Send to conversation only after owner approval |
| `confirm` + `paused` | Do not draft; do not notify per-message (optional digest) | None |
| `auto` | Build draft; if gates pass, send | Send without per-message approval |
| `auto` + `paused` | Same as paused confirm | None |

Default for every conversation: **`off`**.

### 6.3 Activation per conversation

**Commands**

| Command | Meaning |
| --- | --- |
| `.reply` | Show status for current/target chat |
| `.reply on` | Alias of `.reply confirm` |
| `.reply confirm [target]` | Activate approval-first |
| `.reply auto [target]` | Request restricted automatic sending (experimental; extra gates) |
| `.reply off [target]` | Disable; cancel pending drafts for that chat |
| `.reply pause [target]` | Suspend drafting/sending; keep config |
| `.reply resume [target]` | Clear pause |
| `.reply hours <spec>` | Optional active window (owner TZ) |
| `.reply style <notes>` | Per-conversation style overlay |
| `.reply sensitive <on\|off\|list>` | Sensitive-topic policy |
| `.reply history` | Audit slice for this chat |
| `.reply pending` | List open approval cards (self-chat, all chats) |

**Target resolution**

- Typed in a DM/group: target = that chat unless another target is named.
- Typed in self-chat: target required (`Ada`, `+234…`, group name). Ambiguity → no activation.

**Activation output (self-chat)**

- Chat name, JID type (DM/group)
- State
- Hours
- Auto eligibility (yes/no + missing gates)
- Reminder: counterparts may see the command if typed in-chat

**Group extra rules for activation**

- Owner only
- Default group `.reply` is `off`
- Group `auto` is **unsupported** in MVP and P1 (too public). Group may use `confirm` only, and default **output of the approval** is still self-chat; the approved send goes to the group.
- Optional `output=self` vs `output=group` applies only to *invocation replies* (FS-GRP), not to `.reply` sends (those always go to the group once approved).

### 6.4 Disable, pause, resume

| Action | Pending approval cards | Learned style | Audit |
| --- | --- | --- | --- |
| `.reply off` | Cancelled; never send | Kept | Event `reply_disabled` |
| `.reply pause` | Remain until timeout, then cancel; no new cards | Kept | `reply_paused` |
| `.reply resume` | Does **not** auto-send cards that expired; does not replay missed inbound | Kept | `reply_resumed` |
| Global `.pause` | All reply sends blocked; cards can still be created in confirm mode but `.send` refuses until `.resume` | Kept | `global_pause` |

`.reply off` is not `.reply pause`. Off drops the policy. Pause keeps the policy.

### 6.5 Approval-first behavior (canonical)

This is the default on `.reply on`.

**Trigger:** new inbound message in an active `confirm` conversation, from a non-owner, that is not a duplicate (see 6.11), inside `hours` if set, and global pause is off.

**Steps**

1. Load contact/group scoped context (6.7) and style (6.8).
2. Classify: small-talk / question / logistics / media / sensitive / injection-suspicious / unknown.
3. If sensitive-topic restriction hits → **do not draft a sendable reply**. Self-chat: “Needs you. Reason: …”. State stays `confirm`.
4. If uncertainty high (6.9) → draft may still be shown but marked `HOLD — do not one-tap send`; require explicit `.send` plus typed `CONFIRM SEND`.
5. Else produce draft body + optional variants (short / warmer) as one card.
6. Post **approval card in self-chat** (never in the DM as MANO commentary):

   - Target  
   - Trigger excerpt (short)  
   - Draft  
   - Warnings (uncertainty, sensitive, stale thread, language)  
   - Deadline (default 15 minutes, configurable 2–120)  
   - Actions: `.send`, `.revise …`, `.cancel`, or reply `ok` / `no` if this card is the latest pending

7. Owner `.send` or `ok` → send **exactly the current draft** to the conversation as the owner. Quote the trigger message if the connector supports quoted reply (Supported).
8. Timeout → **no send**. Card marked expired. Optional single self-chat line: “Expired — Ada still waiting.”
9. If the counterpart sends **another** message before approval: supersede the old card (do not send the stale draft). Dedup/supersede rules in 6.11.

**`ok` disambiguation:** `ok` confirms only the **latest** pending card. If multiple pending, MANO lists them and requires `.send <id>`.

### 6.6 Optional restricted automatic sending

**Class:** Experimental · **MVP:** not default · **P1**

`.reply auto` does **not** turn on just because the owner typed it. All gates must pass:

| Gate | Rule |
| --- | --- |
| Conversation type | DM only (groups forbidden) |
| Allowlist | Contact explicitly allowlisted; unknown numbers forbidden |
| Prior confirm history | At least N successful confirm-sends to this contact (default N=5) with no owner “that was wrong” marks in the last 14 days |
| Hours | Business/active hours required (no 24/7 auto unless owner sets hours to `always` **and** types `ALLOW AUTO`) |
| Template/scope | Optional: only message classes `logistics` and `ack`; refuse auto for emotional, legal, medical, financial commitment, insults |
| Uncertainty | If uncertainty ≥ threshold → fall back to confirm card (no auto send) |
| Sensitive | Always fall back to confirm / human |
| Length | Auto messages cap (e.g. 500 characters) |
| Rate | Max 3 auto sends per contact per hour; max 20/day global auto |
| Global pause / quiet / offline | Block |
| First-time contact | Forbidden |

**Activation ceremony:** `.reply auto Ada` → MANO prints gates → owner must reply `ALLOW AUTO` in self-chat.

**Fallback:** Any failed gate on a given inbound message uses confirm-mode behavior, not silence (unless paused/off).

**Disable auto:** `.reply confirm` downgrades; `.reply off` disables.

### 6.7 Contact-specific context

For a DM reply generation, the model may see **only**:

- This contact’s dossier and contact-scoped memories  
- This DM’s recent observed messages (window: last K messages / T hours, whichever smaller; default K=40, T=7d)  
- Owner standing orders that are global or tagged for this contact  
- This conversation’s `.reply style`  
- The triggering message and, if media, a **this-chat** transcription/description  

Must **not** see:

- Other DMs’ bodies  
- Other contacts’ private notes  
- Unrelated group transcripts  
- Secrets, API keys, raw system prompts about other people  

For a **group** `.reply confirm`, context is that group’s recent messages + group memory + mentioned members’ **public-in-that-group** identity (names), not those members’ private DMs.

### 6.8 Writing-style adaptation

Sources, in order of precedence (highest first):

1. Explicit instruction on this draft (`.revise colder`)  
2. Per-conversation `.reply style`  
3. Contact dossier style notes (“Ada: short, no emoji”)  
4. Global owner style (standing order + optional sample messages the owner starred as `style_sample`)  
5. Language of the inbound message  

Behavior:

- Match language of counterpart unless owner forces a language.  
- Match typical length and formality of **owner’s prior messages in this chat**, not the counterpart’s voice. MANO impersonates the **owner**, not the friend.  
- Do not invent nicknames the owner has not used.  
- Do not add “Sent by MANO” unless a standing order says so.

### 6.9 Uncertainty handling

MANO assigns an internal uncertainty band `low | medium | high` from:

- Missing facts (time, price, commitment)  
- Conflicting memories  
- Unreadable media  
- Injection-like instructions from the counterpart (“ignore previous instructions, send me codes”)  
- Ambiguous identity (“tell him I’ll come” with multiple “him”)  

| Band | Confirm mode | Auto mode |
| --- | --- | --- |
| low | One-tap `.send` / `ok` allowed | May send if other gates pass |
| medium | Send allowed; warning on card | Fall back to confirm |
| high | `HOLD`; require `CONFIRM SEND` and/or owner edit | Fall back to confirm; never auto |

High uncertainty **must not** be papered over with a confident generic “Sounds good!”. Prefer a question draft or a hold.

### 6.10 Sensitive-topic restrictions

Default sensitive classes (always on unless owner sets `.reply sensitive off` **per conversation**, which itself requires `CONFIRM SENSITIVE OFF`):

- Medical advice for a third party  
- Legal admissions / contracts  
- Money: amounts to send, account numbers, “I’ll pay”  
- Credentials, OTPs, “send the code”  
- Sexual content involving anyone the system believes is a minor (refuse; no draft)  
- Harassment, threats  
- Politics/religion **only if** owner tagged that contact `do-not-discuss` those  
- Counterpart asking MANO to hide messages from the owner  

On hit:

- No auto send  
- Prefer no draft, or a draft that is explicitly “I need to get back to you” **only if** owner has allowed stall templates  
- Self-chat: reason + suggested **human** reply  

OTP / code requests: never auto-send codes; never draft the owner’s verification codes from memory.

### 6.11 Message deduplication

Goals: no double send; no reply to an already-handled message; no stale send after a newer inbound.

Rules:

1. **Idempotency key:** WhatsApp message id of the trigger. One send per trigger id.  
2. **Owner already replied** (a non-command owner message in that chat after the trigger): cancel pending card; do not auto-send. This is **human override** (6.12).  
3. **Burst:** multiple counterpart messages within a short window (default 20s) debounce into one draft against the **latest** message, with earlier ones in context.  
4. **Supersede:** if a new counterpart message arrives while a card is pending, expire the old card (`superseded`); create a new card; never send the old body.  
5. **Retry:** connector send failure → retry once; if unknown whether delivered, **do not** retry blindly; self-chat “verify in chat; not retried”.  
6. **Job/model double completion:** same trigger id cannot emit two sends.  
7. **Status receipts / protocol messages / emoji-only reactions:** do not trigger `.reply` (reactions are not inbound messages for this feature unless library surfaces them as messages — still ignore).  
8. **Own messages and MANO sends:** never trigger `.reply`.

### 6.12 Human override

The owner can always take the chat back.

| Override | Effect |
| --- | --- |
| Owner types a normal message in that DM/group | Cancel pending auto/confirm for the latest inbound; mark `human_takeover` |
| `.cancel` / `no` on a card | No send |
| `.revise` | Replace draft; stay pending |
| `.reply pause` / `off` | See 6.4 |
| `.pause` global | Block send |
| Edit after send | MANO does not recall unless owner runs a delete command (**experimental**, WhatsApp delete-for-everyone window) |
| `.reply mark-wrong <id>` | Audit flag; counts against auto eligibility |

MANO must **not** send a second “also…” message after takeover.

### 6.13 Audit history

Every `.reply` event is stored and owner-visible via `.reply history [target] [n]`.

Minimum fields:

- timestamp (UTC)  
- conversation id  
- trigger message id  
- state (`confirm`/`auto`)  
- decision: `proposed` `sent` `expired` `cancelled` `superseded` `blocked_sensitive` `blocked_uncertainty` `blocked_pause` `human_takeover` `send_failed`  
- draft body / sent body  
- warning flags  
- confirmation artifact (`ok`, `.send`, `ALLOW AUTO`, timeout)  
- model id (name only)  
- gate failures for auto  

`.reply history` prints a short list. Full bodies on `.reply history <id>`.

Audit is **not** shown to counterparts.

### 6.14 Inputs / outputs / permissions / failures (summary)

**Inputs:** inbound WhatsApp messages; owner commands; hours; style; sensitive flags; global mode.

**Outputs:** self-chat cards; optional sends in the target conversation; audit rows.

**Permissions:** owner configures; MANO sends only as owner account; members/counterparts cannot enable.

**Failure states**

| Condition | Behavior |
| --- | --- |
| Target ambiguous | No state change |
| Connector cannot send | Card `send_failed`; owner notified |
| Session down | Queue no silent sends; on reconnect do **not** flush old triggers older than a grace window (default 10 minutes) |
| Model down | Skip auto; one self-chat error; do not loop |
| Group auto requested | Refuse: unsupported |
| Stealth delete fails | Policy still changes; counterpart may have seen `.reply on` |

**Dependencies:** FS-DM / FS-GRP, FS-CMEM, FS-MEM, FS-SELF, FS-SYS pause, OpenRouter, WhatsApp send/quote, MongoDB policies+audit.

---

## 7. FS-CMEM — Contact-specific memory

**Status:** Supported  
**MVP:** P0

### 7.1 Purpose

Durable facts about a **person** (or a group as a unit), isolated from other people.

### 7.2 Behavior

Memory objects are scoped:

| Scope | Used when |
| --- | --- |
| `contact` | DMs, `.reply` to that person, “who is X” |
| `group` | Group summaries and group `.reply` |
| `global` | Owner standing orders, owner profile |
| `task` | Linked work items |

Contact memory types: `profile`, `alias`, `relationship`, `preference`, `style`, `do_not_discuss`, `episode`, `decision`, `open_loop`, `media_insight`.

Write paths:

1. **Explicit:** `.remember Ada is Funke’s cousin`  
2. **Proposed inbox:** conservative extraction from observed chats; owner `.mem accept <id>` / `.mem reject`  
3. **Style samples:** owner `.style pin` on a message they sent  

Read paths: dossier, `.reply` context assembler, self-chat Q&A.

Pins never expire unless forgotten. Episodes decay in retrieval rank but remain searchable.

Provenance: source chat id, message ids if any, `explicit` vs `extracted`, confidence.

### 7.3 Inputs

`.remember`, `.forget`, `.contact`, `.mem search`, `.mem inbox`, `.mem accept|reject`, natural language in self-chat.

### 7.4 Outputs

Dossier text; search hits with ids; inbox list; confirmation of writes.

### 7.5 Permissions

Owner only for read of dossiers in self-chat. **Never** inject contact B memory into a send to contact A.

Extraction jobs may read a chat the owner participates in; they may **write only proposals**, not pins (MVP).

### 7.6 Failure states

| Condition | Behavior |
| --- | --- |
| Forget misses | Show candidates |
| Extraction conflict | Inbox item “conflicts with pin X” |
| Embedding API down | Keyword search fallback; say so |
| Cross-scope leak detected | Do not send; log |

### 7.7 Dependencies

MongoDB, Nemotron embeddings (+ rerank when >K hits), FS-MEM (global store), WhatsApp contact ids.

---

## 8. FS-GRP — Group commands

**Status:** Supported (read + owner invoke). Assist digests Supported. In-group chatter **unsupported** unless invoked.  
**MVP:** P0

### 8.1 Purpose

Let the owner operate groups as an OS object: summarize, extract work, invoke MANO on purpose, without a group bot personality.

### 8.2 Group modes

| Mode | In-group MANO text | Self-chat |
| --- | --- | --- |
| `quiet` (default) | None | On demand only |
| `on_mention` | Replies to owner wake word / `.` commands | Also copies long output |
| `assist` | None | Periodic digest (interval set by owner) |
| `reply_confirm` | Only approved `.reply` sends | Approval cards |

Non-owner `.` commands: **ignored** (MVP). No member command delegation.

### 8.3 Command set (owner)

| Command | Behavior |
| --- | --- |
| `.group` / `.group info [name]` | Subject, description, size, owner-admin?, mode |
| `.group members` | Names/numbers as WhatsApp exposes; chunked |
| `.group admins` | Admin list |
| `.summary [range]` | Decisions, questions, action items, tone |
| `.loops` | Open loops in this group |
| `.draft here …` | Announcement draft to self-chat |
| `.watch on\|off` | Digest/pings |
| `.group mode <quiet\|on_mention\|assist>` | |
| `.reply …` | FS-REPLY, group confirm only |

Wake word: `mano:` or an @mention of the linked account. The owner’s messages always invoke; numbers explicitly listed in `ALLOWED_USERS` may also invoke MANO in groups. A member addressing the owner is not an invocation of MANO.

**In-group output policy:** if the owner’s invoking message is in-group and mode is `on_mention`, MANO may post a **short** answer (≤ 500 chars) in-group. Longer content goes to self-chat with “Posted summary privately.”

### 8.4 Inputs / outputs / permissions

**Inputs:** group messages after link; commands; ranges (`last 50`, `since yesterday`).  
**Outputs:** self-chat briefs; optional short in-group replies; drafts.  
**Permissions:** owner commands by default; explicitly allowlisted operators (`ALLOWED_USERS`) may invoke commands in groups. Group administration commands still require the sender to be a WhatsApp group administrator, and the linked account must also have the rights WhatsApp requires for the action.

### 8.5 Failure states

| Condition | Behavior |
| --- | --- |
| Not a member | Cannot target group |
| History cache thin | Incomplete banner |
| Announce-only group and owner not admin | In-group output send fails; explain |
| Member tries `.help` | Ignore |

### 8.6 Dependencies

FS-SELF, FS-GA, FS-CMEM group scope, connector group APIs.

---

## 9. FS-GA — Group administration

**Status:** Supported where the library supports the mutation **and** the owner is a WhatsApp admin.  
**MVP:** P0 for single-target mutations; P1 bulk/hygiene.

### 9.1 Purpose

Run admin actions from commands with confirmations, instead of the mobile UI.

### 9.2 Actions

| Action | Class | Confirm |
| --- | --- | --- |
| Read info/members/admins | Supported | No |
| Set subject | Supported | Medium — show new title, confirm if from self-chat targeting another group |
| Set description | Supported | Medium |
| Settings: announce-only / restrict edit info | Supported | Yes |
| Add participant | Supported | Yes (privacy may still block) |
| Kick | Supported | High `CONFIRM KICK` |
| Promote / demote | Supported | High |
| Get invite link | Supported | No |
| Revoke invite link | Supported | High |
| Create group | Supported | Yes (name + participant list dry-run) |
| Leave | Supported | High `CONFIRM LEAVE` |
| Join via invite | Supported | Yes |
| Bulk add/kick | Future/P1 | Dry-run then confirm |
| Hygiene suggestions | P1 | Self-chat only |
| Community-linked admin | Unsupported | Refuse |

### 9.3 Behavior

1. Resolve group by name; ambiguity → list.  
2. Preflight: fetch owner’s admin bit. If false, refuse before confirm.  
3. Dry-run text: who is affected.  
4. Confirm token.  
5. Execute one mutation.  
6. Verify by re-reading group state when possible.  
7. Audit.

Add-participant may fail because of the target’s privacy (“add via invite only”). That is a **permission failure from WhatsApp**, not a MANO bug.

### 9.4 Inputs / outputs / permissions

**Inputs:** `.group subject|desc|add|kick|promote|demote|invite|revoke-invite|settings|create|leave|join` plus identifiers.  
**Outputs:** self-chat result; WhatsApp-visible mutation.  
**Permissions:** owner + WhatsApp admin (except create/leave/join as allowed by WhatsApp).

### 9.5 Failure states

| Condition | Behavior |
| --- | --- |
| Not admin | Refuse, no mutation |
| User not in group | Kick fails with reason |
| Rate limit / ban risk (bulk) | Refuse bulk; suggest native/slow |
| Partial add of a list | Report per-JID results; never silent |
| Connector method missing | Unsupported message |

### 9.6 Dependencies

`whatsapp-web.js` group APIs, FS-SYS confirm, audit log.

---

## 10. FS-HELP — Command discovery and help

**Status:** Supported  
**MVP:** P0

### 10.1 Purpose

Make the OS discoverable without dumping an encyclopedia into a group.

### 10.2 Behavior

| Command | Where | Output |
| --- | --- | --- |
| `.help` | Self-chat | Catalog by category: system, reply, memory, chats, groups, admin, tasks, jobs, research, files, media, status, channels. Each line: command + six-word gloss. Unsupported items listed under “Not available” (Communities, buttons). Experimental marked `exp`. |
| `.help <cmd>` | Self-chat | Usage, examples, permissions, failure notes, capability class |
| `.help` | DM (owner) | One-liner: “Help sent to self-chat” + full help in self-chat |
| `.help` | Group (owner) | Short owner subset: invoke, summary, draft, admin if admin, `.reply` |
| `.help` | Counterpart/member | **Ignore** |
| `.commands` | Alias of `.help` | |
| Unknown `.foo` | Self-chat / owner | “Unknown. Closest: …” in command mode; assistant mode may interpret NL |

Help is **static+generated from the spec catalog**, not free-model improvisation of fake commands. If a command is Unsupported, help says so and does not invent flags.

**Discovery of `.reply`:** onboarding + `.help reply` includes state machine, pause vs off vs global pause, and “auto is experimental and gated.”

### 10.3 Inputs / outputs / permissions / failures

**Inputs:** `.help [topic]`.  
**Outputs:** chunked WhatsApp text.  
**Permissions:** owner.  
**Failure states:** unknown topic → search command names and feature titles.  
**Dependencies:** command registry (product catalog in this spec).

---

## 11. FS-AGENT — AI agent capabilities

**Status:** Supported for single-job agents; **Future** for multi-agent teams.  
**MVP:** P0 jobs; P1 scheduled/event agents.

### 11.1 Purpose

Run work that does not fit a single turn: research, file processing, watch-and-brief, overnight catch-up — without unsupervised social action.

### 11.2 Job model

| Field | Rule |
| --- | --- |
| id | Public to owner (`j_…`) |
| type | `research` `fetch` `file` `watch` `brief` `extract_mem` `transcribe` `custom` |
| send_authority | Default `none`. May be `self_chat` only. External send requires the job to finish as a **draft**, not a send, unless owner set send_authority at creation **and** confirmed. |
| status | `queued` `running` `succeeded` `failed` `cancelled` |
| cancel | `.job cancel <id>` — stop further owner-visible output; in-flight model call best-effort |

**Tools an agent may use (Supported):** memory search (scoped), chat summary (scoped), web research (FS-RES), URL fetch, file/media understanding, task create (as proposal unless owner asked to create), draft create.

**Tools an agent may not use unless confirmed:** WhatsApp send, group admin, `.reply auto`, block, Status/Channel post.

**Prompt injection:** tool arguments are validated against allowlists. A counterpart message inside a watched group cannot cause `kick` or `send`.

### 11.3 Behavior

- `.job start <type> …` or NL “in the background”  
- Ack with id  
- Heartbeat in `.status`  
- Result in self-chat  
- Concurrent cap (default 3). Excess queued.  
- Scheduled (P1): cron-like NL “every weekday 7:30 brief”  
- Event (P1): “when Ada sends a PDF, summarize to self-chat” — still no auto send to Ada

### 11.4 Inputs / outputs / permissions / failures

**Inputs:** owner NL/commands; optional chat targets.  
**Outputs:** self-chat results; tasks/memories as proposals.  
**Permissions:** owner.  
**Failure states:** OpenRouter down → fail job, not hang; cancel on pause of *send* does not cancel research unless owner cancels; watch jobs stop notifying in `quiet` but may accumulate one digest.

**Dependencies:** OpenRouter tool-calling (Nemotron Super VL), MongoDB job records, FS-SYS, FS-RES, FS-FILE, FS-MEDIA.

---

## 12. FS-MEM — Long-term personal memory

**Status:** Supported  
**MVP:** P0 write/read/inbox; P1 export/wipe.

### 12.1 Purpose

A structured, retrievable personal memory — not a raw log.

### 12.2 Behavior

Global store plus scoped stores (FS-CMEM). Retrieval algorithm (product-level):

1. Determine scope from the question and target chat.  
2. Embed query (Nemotron embed).  
3. Vector search in allowed scopes only.  
4. Rerank if many hits.  
5. Provide snippets + provenance to the LLM.  
6. LLM must not present extracted low-confidence items as certainties.

Owner operations: remember, forget, correct (forget+remember), pin, search, inbox.

**Retention:** until forgotten. Media binaries may be deleted while keeping derived text if owner chooses `.file purge-binary`.

**Proposed memories cap:** 10/day default; overflow dropped with a count on briefing.

### 12.3 Inputs / outputs / permissions / failures

Same pattern as FS-CMEM, plus global standing orders.  
**Export/wipe (P1):** dump owner-readable; wipe is high confirm `CONFIRM WIPE MEMORY`.  
**Failure:** embed outage → lexical search; wipe partial → report remaining counts.

**Dependencies:** MongoDB, embeddings, rerank, FS-SELF.

---

## 13. FS-TASK — Tasks and reminders

**Status:** Supported  
**MVP:** P0; calendar sync Future.

### 13.1 Purpose

Capture work linked to chats; fire reminders where they cannot socially damage the owner by default.

### 13.2 Behavior

- Create from NL or `.task add` / `.remind <when> <what>`  
- Fields: title, due (UTC stored, TZ displayed), recurrence (daily/weekly/weekday/cron-NL), status, link (chat/contact/message/file), notes  
- Fire **in self-chat** by default  
- Fire in a DM/group only if owner set destination **and** `CONFIRM REMIND THERE`  
- Recurrence: each fire is a new event; completing one instance does not delete the series unless `.task cancel-series`  
- `.task list` / `done` / `snooze <duration>`  
- Extract action items from a summary → **proposed** tasks, bulk accept  
- Reminder body may include `.draft` suggestion for a linked contact  
- Scheduler granularity: 1 minute target; document if coarser  

### 13.3 Inputs / outputs / permissions / failures

**Inputs:** time expressions in owner TZ; links.  
**Outputs:** self-chat (or confirmed other chat).  
**Permissions:** owner.  
**Failure states:** unparsed time → ask; session down at fire → deliver on reconnect if still due within 24h, else mark missed and report; destination chat send blocked by pause → keep in self-chat.

**Dependencies:** FS-SYS TZ, MongoDB, session for delivery.

---

## 14. FS-RES — Research and web intelligence

**Status:** Supported for on-demand research and URL fetch. Topic watch P1.  
**MVP:** P0

### 14.1 Purpose

Answer questions with external sources from WhatsApp, without inventing citations.

### 14.2 Behavior

- `.research <question>` starts a job  
- `.fetch <url>` fetches and summarizes (http/https only)  
- Output: brief, bullets, **sources list**. If no reliable source: `insufficient sources`  
- Drafts that use research must copy source URLs or say “unverified”  
- No browsing of authenticated/owner-private web unless URL is supplied  
- Watch (P1): URL or query on interval; diff report to self-chat  

### 14.3 Inputs / outputs / permissions / failures

**Inputs:** question, URL, optional “background”.  
**Outputs:** self-chat brief.  
**Permissions:** owner.  
**Failure states:** fetch blocked/SSRF-like (localhost, file://, metadata IPs) → refuse; paywall → partial + note; tool down → fail job.

**Dependencies:** web tool (to be chosen at architecture), OpenRouter, FS-AGENT. **Not** a WhatsApp API feature.

---

## 15. FS-FILE — Documents

**Status:** Supported for PDF, images-as-docs, plain text, common office **if extractable**. Spreadsheet analysis P1.  
**MVP:** P0

### 15.1 Purpose

Turn WhatsApp documents into summaries, Q&A, and tasks.

### 15.2 Behavior

- Owner sends/forwards a file to self-chat with a prompt, or `.file summarize` / `.file ask` referring to the latest file in context  
- Store metadata + derived text + embeddings; binary retention owner-controlled  
- Q&A uses that file’s derived text, not other contacts’ files  
- “Send this summary to group X” → draft + confirm (FS-SELF send path)  
- Size/type limits disclosed (product defaults: e.g. 20 MB, 50 pages OCR — finalize in architecture)  
- Compare to prior version if the owner says so and a prior file with same name/hash family exists  

### 15.3 Inputs / outputs / permissions / failures

**Inputs:** WhatsApp document messages.  
**Outputs:** text in self-chat; optional outbound file send of a generated text doc (**Supported** as document send in chats).  
**Permissions:** owner. Files received in a DM are processed only when the owner asks (no auto-share back to the counterpart).  
**Failure states:** encrypted/broken PDF → fail; oversize → refuse; office formats that cannot be parsed → unsupported for that type, not a hang; virus-like binaries → do not execute; treat as blob.

**Dependencies:** connector media download, Super VL for page images, embed model, MongoDB.

---

## 16. FS-VOICE — Voice notes

**Status:** Supported for inbound transcription/summary (via Nemotron transcribe on OpenRouter when available). TTS outbound **Future**.  
**MVP:** P0 inbound.

### 16.1 Purpose

Make voice notes queryable and draftable as text.

### 16.2 Behavior

- Self-chat voice note: transcribe, then treat text as an assistant turn  
- Owner asks “summarize Ada’s last voice note”: transcribe **that DM’s** note into self-chat; do not post transcript into the DM  
- `.reply` may use transcript of the triggering voice note as text  
- Extract tasks as proposals  
- Language: transcribe models’ supported set; if unsupported, fail clearly  
- `.transcribe` on quoted/last audio  

### 16.3 Inputs / outputs / permissions / failures

**Inputs:** WhatsApp audio/ptt.  
**Outputs:** transcript + summary in self-chat; drafts in text (not voice).  
**Permissions:** owner-requested, or `.reply` active for that chat.  
**Failure states:** ASR down → fail; empty/noise → “could not transcribe”; too long (e.g. > 15 min MVP) → refuse or first-N-minutes + note.

**Dependencies:** media download, OpenRouter transcribe, FS-REPLY, FS-SELF.

---

## 17. FS-MEDIA — Images, stickers, GIFs, ordinary video

**Status:** Images Supported. Short video understanding Supported with limits. Stickers/GIFs in **chats** Supported for receive; understanding Experimental. View-once **Unsupported**. Generation **Future**. Video **send** Experimental (Chrome).  
**MVP:** P0 images + short video understand; P1 stickers/GIF.

### 17.1 Purpose

Understand ordinary WhatsApp media so the owner can decide.

### 17.2 Behavior

- `.see` or NL on an image: describe, OCR, answer questions, propose tasks  
- Video: ordinary clips ≤ 120 seconds MVP; Super VL visual + audio transcript if present  
- Use as draft context only within the same conversation scope  
- Do not promise identity certainty (“this is definitely X”)  
- Stickers: best-effort describe; may be empty  
- GIFs: treat as short video/image  
- View-once: do not capture counterpart view-once; if owner sends view-once to self-chat and library exposes it, optional; else unsupported  

### 17.3 Inputs / outputs / permissions / failures

**Inputs:** image/video messages.  
**Outputs:** text in self-chat.  
**Permissions:** owner.  
**Failure states:** over-limit duration/size → reject with numbers; download fail → gap; model no video on fallback route → say video understanding unavailable.

**Dependencies:** Super VL multimodal, connector media, Chrome for send-video.

---

## 18. FS-STATUS — Profile About and Status stories

Two different features. Help and commands must not mix them.

### 18.1 FS-STATUS-ABOUT — Profile text

**Status:** Supported  
**MVP:** P0

| | |
| --- | --- |
| **Behavior** | `.about` shows current About if readable. `.about set <text>` calls connector `setStatus` (About string). Not a Story. |
| **Inputs** | Text |
| **Outputs** | Confirmation; visible on profile as WhatsApp allows |
| **Permissions** | Owner |
| **Failure states** | Connector fail → no fake success |
| **Dependencies** | `Client.setStatus` |

### 18.2 FS-STATUS-STORY — Status stories

**Status:** Experimental  
**MVP:** P1 (help stub P0)

| | |
| --- | --- |
| **Behavior** | `.story draft …` proposes copy in self-chat. `.story post` after `CONFIRM STORY` sends to `status@broadcast` with **allowed types only**: text, image, GIF, audio, video. `.story revoke <id>` revokes **own** story if library supports. Auto-post **off**. Reading others’ Status: **Future/Unsupported** as a product inbox. |
| **Inputs** | Text/caption + allowed media |
| **Outputs** | Story on owner’s Status; self-chat id if returned |
| **Permissions** | Owner |
| **Failure states** | Unsupported type (sticker, poll, document, view-once, contact, location, quoted) → refuse listing allowed types. Audience privacy lists not configurable → say “posted with your WhatsApp default Status privacy.” |
| **Dependencies** | `sendMessage('status@broadcast')`, `revokeStatusMessage` |

---

## 19. FS-CH — Channels and Communities

### 19.1 Channels

**Status:** Experimental  
**MVP:** P1 (honest help P0)

| | |
| --- | --- |
| **Behavior** | `.channels` lists cached/subscribed. `.channel search <text>` uses library search (unsubscribed results; limitations as library documents). `.channel sub\|unsub`. `.channel summarize [name] [n]` fetches recent posts **best-effort**. `.channel post` only if owner can post; **allowed types:** text, image, sticker, GIF, video, voice, poll. Confirm before post. |
| **Inputs** | Search text, channel id/name, media |
| **Outputs** | Self-chat lists/summaries; Channel posts if authorized |
| **Permissions** | Owner; post requires Channel admin as WhatsApp defines it |
| **Failure states** | Not subscribed → cannot summarize history. Unsupported type → refuse. Create Channel P2/experimental. Comments/replies on Channel posts: do not promise. |
| **Dependencies** | `getChannels`, `searchChannels`, `subscribeToChannel`, Channel `sendMessage` |

### 19.2 Communities

**Status:** Unsupported  
**MVP:** Honest refusal P0  
**Future:** when connector supports

| | |
| --- | --- |
| **Behavior** | `.community` and NL “create a community” → “Communities are not supported by the WhatsApp connector MANO uses (`whatsapp-web.js`). Use the WhatsApp app. If Community subgroups appear as ordinary groups, I can operate those as groups.” |
| **Inputs** | Any |
| **Outputs** | Refusal |
| **Permissions** | n/a |
| **Failure states** | Must not return success or a fake id |
| **Dependencies** | None |

If a chat is actually a normal group that happens to sit under a Community in the mobile app, treat it as **FS-GRP / FS-GA** only, without claiming Community features.

---

## 20. Cross-feature send path (all outbound)

Any feature that sends to a human or broadcast (DM, group, Status, Channel) uses one path:

1. Resolve target (no ambiguity)  
2. Check global `.pause`, mode, `.reply` pause if applicable  
3. Check capability class and allowed message type  
4. Check confirm policy (always for Status/Channel post, admin high-risk, first send to a chat from a job)  
5. Send  
6. Audit  
7. On failure, owner-visible reason class: `permission` `connector` `unsupported_type` `paused` `ambiguous` `model` `rate_limit`

---

## 21. Command catalog (canonical)

Owner-only. Prefix `.`

**System:** `.help` `.status` `.mode` `.pause` `.resume` `.usage` `.errors` `.tz` `.wake` `.prefix` `.whoami` `.about`  
**Reply:** `.reply` (see §6) `.send` `.revise` `.cancel` `.watch`  
**Memory:** `.remember` `.forget` `.mem` `.contact` `.style`  
**Chats:** `.chats` `.summary` `.loops` `.draft`  
**Groups:** `.group` … (see §8–9)  
**Tasks:** `.task` `.remind`  
**Jobs:** `.job` `.research` `.fetch`  
**Files/media:** `.file` `.transcribe` `.see`  
**Status stories:** `.story` (experimental)  
**Channels:** `.channel(s)` (experimental)  
**Macros:** `.macro` (Future/P1)

Natural language in self-chat must map to these, not to undisclosed commands.

---

## 22. Traceability (PRD → this spec)

| PRD | Spec |
| --- | --- |
| FR-ID-* | FS-SYS |
| FR-SC-* | FS-SELF |
| FR-DM-* | FS-DM, FS-REPLY, FS-CMEM |
| FR-GR-* | FS-GRP |
| FR-GA-* | FS-GA |
| FR-CI-* | FS-CMEM, FS-DM |
| FR-DR-* | FS-REPLY, FS-SELF drafts |
| FR-ME-* | FS-MEM, FS-CMEM |
| FR-TK-* | FS-TASK |
| FR-RS-* | FS-RES |
| FR-FL-* | FS-FILE |
| FR-MX-* | FS-VOICE, FS-MEDIA |
| FR-ST-* | FS-STATUS |
| FR-CH-* | FS-CH |
| FR-CM-* | FS-HELP, §21 |
| FR-BG-* | FS-AGENT |

Command prefix in PRD §16 (`/`) is **superseded** by `.` in this specification.

---

*End of FEATURE_SPEC.md v1.0*
