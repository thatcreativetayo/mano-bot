import type { Store } from "../database/client.js";
import type { TurnContext } from "./context.js";
import type { ActionContext } from "../whatsapp/actions/types.js";
import { namespaceActions } from "../whatsapp/actions/registry.js";
import { executeAgentAction } from "../commands/registry.js";
import { fetchPublicUrl } from "./url-fetch.js";
import { embedText } from "./embeddings.js";

type ToolCall = { id: string; function: { name: string; arguments: string } };
type ToolResult = { tool_call_id: string; role: "tool"; name: string; content: string };

const tools = [
  {
    type: "function",
    function: {
      name: "research_job_create",
      description: "Start a durable background research job. If public source URLs are supplied, fetch those exact URLs; otherwise use configured Tavily public web search. The result is delivered to private self-chat.",
      parameters: { type: "object", properties: { prompt: { type: "string" }, sourceUrls: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 5 } }, required: ["prompt"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "research_job_list",
      description: "List recent background research jobs and their status.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "research_job_cancel",
      description: "Cancel a pending or running background research job by exact job ID.",
      parameters: { type: "object", properties: { jobId: { type: "string" } }, required: ["jobId"], additionalProperties: false },
    },
  },

  {
    type: "function",
    function: {
      name: "memory_propose",
      description: "Queue a high-confidence, durable fact from the current conversation for owner review. Do this conservatively for stable preferences, decisions, relationship facts, and standing instructions; never infer sensitive traits. Do not save it directly.",
      parameters: { type: "object", properties: { content: { type: "string" }, kind: { type: "string", enum: ["profile", "preference", "relationship", "decision", "instruction", "episode", "note"] }, confidence: { type: "number" } }, required: ["content", "kind", "confidence"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_proposals",
      description: "List pending memory proposals for owner review. Shared chats only see proposals scoped to that chat.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_review",
      description: "Approve or reject one pending memory proposal by exact ID. Approval creates a durable memory.",
      parameters: { type: "object", properties: { proposalId: { type: "string" }, decision: { type: "string", enum: ["approve", "reject"] } }, required: ["proposalId", "decision"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "contact_search",
      description: "Search the owner's private contact dossiers by name, alias, relationship, or notes. Private self-chat only.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "contact_update",
      description: "Create or update a private contact dossier using an exact WhatsApp chat ID. Include only facts supplied or confirmed by the owner.",
      parameters: { type: "object", properties: { chatId: { type: "string" }, displayName: { type: "string" }, aliases: { type: "array", items: { type: "string" } }, relationship: { type: "string" }, preferences: { type: "array", items: { type: "string" } }, openLoops: { type: "array", items: { type: "string" } }, notes: { type: "array", items: { type: "string" } } }, required: ["chatId", "displayName"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "action_audit",
      description: "Show a recent private audit trail of actions MANO executed or queued.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },

  {
    type: "function",
    function: {
      name: "url_fetch",
      description: "Fetch and extract readable text from a public HTTP or HTTPS URL supplied by the owner. Never use for local or internal services.",
      parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_search",
      description: "Search the owner's saved memories. In shared chats, results are restricted to that chat only.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_remember",
      description: "Save a fact only when the owner explicitly asks MANO to remember it. Shared-chat facts are scoped to that chat.",
      parameters: { type: "object", properties: { content: { type: "string" }, kind: { type: "string", enum: ["profile", "preference", "relationship", "decision", "instruction", "episode", "note"] } }, required: ["content", "kind"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_forget",
      description: "Forget matching saved memories in the current permitted scope. In shared chats, only forget memories scoped to that chat; global memory changes require self-chat.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "task_create",
      description: "Create a private reminder/task in the owner's task list. Use only when the owner clearly asks to create or remember a task. Convert relative times from OWNER LOCAL TIME into a UTC ISO-8601 timestamp; use null when no due date was specified.",
      parameters: { type: "object", properties: { title: { type: "string" }, dueAt: { type: ["string", "null"], description: "ISO-8601 timestamp, or null if no due date was specified." }, notes: { type: "string" }, recurrence: { type: "string", enum: ["daily", "weekly", "weekdays"] } }, required: ["title", "dueAt"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "task_list",
      description: "List the owner's open tasks and reminders.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "task_snooze",
      description: "Snooze an open task until an exact ISO-8601 timestamp. Use owner local time to calculate the timestamp.",
      parameters: { type: "object", properties: { taskId: { type: "string" }, dueAt: { type: "string" } }, required: ["taskId", "dueAt"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "task_cancel",
      description: "Cancel an open task using its exact task ID.",
      parameters: { type: "object", properties: { taskId: { type: "string" } }, required: ["taskId"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "task_complete",
      description: "Mark one of the owner's tasks complete using its exact task ID.",
      parameters: { type: "object", properties: { taskId: { type: "string" } }, required: ["taskId"], additionalProperties: false },
    },
  },
];

function parseArgs(raw: string): Record<string, unknown> {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Tool arguments must be a JSON object.");
  return value as Record<string, unknown>;
}
function requiredString(args: Record<string, unknown>, key: string, max = 2000): string {
  const value = args[key];
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error(`Invalid ${key}.`);
  return value.trim();
}

export class ToolRuntime {
  constructor(private store: Store, private env: import("../config/env.js").Env) {}
  definitions(turn: TurnContext) { const sharedTools = tools.filter((tool) => ["memory_search", "memory_remember", "memory_forget", "memory_propose", "memory_proposals", "memory_review"].includes(tool.function.name)); return turn.isSelfChat ? [...tools, { type: "function", function: { name: "whatsapp_action", description: "Run a registered WhatsApp action at the owner’s explicit direction. Use chat.list or contact.search first to resolve exact IDs. Supply targetChatId when operating on another chat. Sensitive and destructive actions automatically require !confirm.", parameters: { type: "object", properties: { actionId: { type: "string", enum: namespaceActions().map((action) => action.id) }, arguments: { type: "string", description: "Exact arguments for the selected action; empty string when none." }, targetChatId: { type: "string", description: "Exact WhatsApp chat ID from MANO chat/contact results. Required for group actions." } }, required: ["actionId", "arguments"], additionalProperties: false } } }] : sharedTools; }

  async execute(calls: ToolCall[], turn: TurnContext, actionContext?: ActionContext): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const call of calls) {
      let content: string;
      try {
        const args = parseArgs(call.function.arguments);
        switch (call.function.name) {
          case "url_fetch": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("URL fetching is available only in the owner’s private self-chat.");
            content = await fetchPublicUrl(requiredString(args, "url", 2048));
            break;
          }
          case "whatsapp_action": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("WhatsApp actions are available only from the owner’s private self-chat.");
            if (!actionContext) throw new Error("WhatsApp action context is unavailable for this turn.");
            const actionId = requiredString(args, "actionId", 120);
            const actionArgs = typeof args.arguments === "string" ? args.arguments.slice(0, 2000) : "";
            const targetChatId = typeof args.targetChatId === "string" ? args.targetChatId : undefined;
            content = await executeAgentAction(actionId, actionArgs, actionContext, targetChatId, this.store, this.env);
            await this.store.recordAction(actionId, actionArgs || "No arguments", targetChatId, content.toLowerCase().includes("confirmation") ? "pending" : "success");
            break;
          }
          case "memory_search": {
            const query = requiredString(args, "query", 500);
            let vector: number[] | undefined;
            try { vector = await embedText(this.env, query); } catch { /* lexical fallback */ }
            const found = await this.store.searchMemories(query, turn.chatId, turn.isSelfChat, 10, vector, this.env.OPENROUTER_EMBEDDING_MODEL);
            content = found.length ? JSON.stringify(found.map(({id,kind,content,confidence,createdAt,sourceChatId,sourceMessageId}) => ({id,kind,content,confidence,createdAt,sourceChatId,sourceMessageId}))) : "No matching memories.";
            break;
          }
          case "memory_remember": {
            if (!turn.ownerInvoked) throw new Error("Only the owner can change saved memory.");
            const text = requiredString(args, "content");
            const kind = requiredString(args, "kind", 30);
            if (!["profile","preference","relationship","decision","instruction","episode","note"].includes(kind)) throw new Error("Unsupported memory kind.");
            let vector: number[] | undefined;
            try { vector = await embedText(this.env, text); } catch { /* lexical fallback */ }
            const id = await this.store.remember(text, kind, turn.isSelfChat ? null : turn.chatId, turn.chatId, turn.messageId, vector, this.env.OPENROUTER_EMBEDDING_MODEL);
            content = `Saved memory ${id}.`;
            break;
          }
          case "memory_forget": {
            if (!turn.ownerInvoked) throw new Error("Only the owner can forget saved memory.");
            const query = requiredString(args, "query", 500);
            const deleted = await this.store.forgetMemories(query, turn.chatId, turn.isSelfChat);
            content = deleted ? `Forgot ${deleted} matching memory record(s).` : "No matching memory found.";
            break;
          }

          case "memory_propose": {
            if (!turn.ownerInvoked) throw new Error("Only owner-invoked conversations can propose memories.");
            const value = requiredString(args, "content", 1000);
            const kind = requiredString(args, "kind", 30);
            if (!["profile","preference","relationship","decision","instruction","episode","note"].includes(kind)) throw new Error("Unsupported memory kind.");
            const confidence = typeof args.confidence === "number" ? args.confidence : 0.65;
            if (confidence < 0.6 || confidence > 1) throw new Error("Proposal confidence must be between 0.6 and 1.");
            const id = await this.store.proposeMemory(value, kind, turn.isSelfChat ? null : turn.chatId, turn.chatId, turn.messageId, confidence);
            content = "Queued for owner review as " + id + ". It is not saved memory yet.";
            break;
          }
          case "memory_proposals": {
            const pending = await this.store.listMemoryProposals(turn.isSelfChat, turn.chatId, 20);
            content = pending.length ? JSON.stringify(pending.map(({id,kind,content,confidence,createdAt,sourceChatId}) => ({id,kind,content,confidence,createdAt,sourceChatId}))) : "No pending memory proposals.";
            break;
          }
          case "memory_review": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Memory proposals can only be reviewed in private self-chat.");
            const id = requiredString(args, "proposalId", 100);
            const decision = requiredString(args, "decision", 10);
            if (decision !== "approve" && decision !== "reject") throw new Error("Decision must be approve or reject.");
            const proposal = await this.store.getMemoryProposal(id);
            if (!proposal) { content = "Proposal not found or already reviewed."; break; }
            let vector: number[] | undefined;
            if (decision === "approve") { try { vector = await embedText(this.env, proposal.content); } catch { /* lexical fallback */ } }
            content = await this.store.reviewMemoryProposal(id, decision, vector, this.env.OPENROUTER_EMBEDDING_MODEL) ? "Proposal " + decision + "d." : "Proposal not found or already reviewed.";
            break;
          }
          case "contact_search": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Contact dossiers are private to self-chat.");
            const found = await this.store.searchContacts(requiredString(args, "query", 200), 10);
            content = found.length ? JSON.stringify(found) : "No matching contact dossiers.";
            break;
          }
          case "contact_update": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Contact dossiers can only be changed in private self-chat.");
            const chatId = requiredString(args, "chatId", 160);
            if (!/@(c\.us|g\.us)$/.test(chatId)) throw new Error("Provide an exact WhatsApp DM or group chat ID.");
            const existing = await this.store.getContact(chatId);
            const list = (key: string, previous: string[] = []) => Array.isArray(args[key]) ? (args[key] as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 300)) : previous;
            await this.store.upsertContact({ chatId, displayName: requiredString(args, "displayName", 120), aliases: list("aliases", existing?.aliases), relationship: typeof args.relationship === "string" ? args.relationship.slice(0, 300) : existing?.relationship ?? "", preferences: list("preferences", existing?.preferences), openLoops: list("openLoops", existing?.openLoops), notes: list("notes", existing?.notes) });
            content = "Contact dossier updated for " + chatId + ".";
            break;
          }
          case "action_audit": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("The action audit is private to self-chat.");
            const records = await this.store.recentActions(15);
            content = records.length ? JSON.stringify(records) : "No audited actions yet.";
            break;
          }

          case "research_job_create": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Background research jobs can only be started in private self-chat.");
            const prompt = requiredString(args, "prompt", 1000);
            const urls = args.sourceUrls === undefined ? [] : args.sourceUrls;
            if (!Array.isArray(urls) || urls.length > 5 || urls.some((url) => typeof url !== "string" || url.length > 2048)) throw new Error("Provide at most five public source URLs.");
            if (!urls.length && !this.env.TAVILY_API_KEY) throw new Error("Autonomous web search is not configured. Add TAVILY_API_KEY or supply public source URLs.");
            const id = await this.store.createResearchJob(prompt, urls as string[]);
            content = "Research job " + id + " queued. I will deliver the result to this self-chat when it finishes.";
            break;
          }
          case "research_job_list": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Research jobs are private to self-chat.");
            const jobs = await this.store.listResearchJobs(15);
            content = jobs.length ? JSON.stringify(jobs.map(({id,prompt,status,sourceUrls,createdAt,completedAt,error}) => ({id,prompt,status,sourceCount:sourceUrls.length,createdAt,completedAt,error}))) : "No research jobs yet.";
            break;
          }
          case "research_job_cancel": {
            if (!turn.isSelfChat || !turn.ownerInvoked) throw new Error("Research jobs are private to self-chat.");
            const id = requiredString(args, "jobId", 100);
            content = await this.store.cancelResearchJob(id) ? "Cancellation requested for " + id + "." : "Job not found or already finished.";
            break;
          }
          case "task_create": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("Private tasks can only be created from self-chat.");
            const title = requiredString(args, "title", 300);
            const dueAt = args.dueAt;
            if (dueAt !== null && (typeof dueAt !== "string" || Number.isNaN(Date.parse(dueAt)))) throw new Error("dueAt must be a valid ISO-8601 timestamp or null.");
            const notes = typeof args.notes === "string" ? args.notes.slice(0, 2000) : "";
            const recurrence = args.recurrence;
            if (recurrence !== undefined && !["daily", "weekly", "weekdays"].includes(String(recurrence))) throw new Error("Unsupported recurrence.");
            const id = await this.store.createTask(title, dueAt ? new Date(dueAt as string) : null, notes, turn.chatId, recurrence as "daily" | "weekly" | "weekdays" | undefined);
            content = `Created task ${id}.`;
            break;
          }
          case "task_list": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("The private task list is only available in self-chat.");
            const tasks = await this.store.listTasks(20);
            content = tasks.length ? JSON.stringify(tasks.map(({id,title,dueAt,status}) => ({id,title,dueAt,status}))) : "No open tasks.";
            break;
          }
          case "task_snooze": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("Private tasks can only be snoozed from self-chat.");
            const id = requiredString(args, "taskId", 100);
            const dueAt = requiredString(args, "dueAt", 80);
            if (Number.isNaN(Date.parse(dueAt)) || Date.parse(dueAt) <= Date.now()) throw new Error("Snooze time must be a future ISO-8601 timestamp.");
            content = await this.store.snoozeTask(id, new Date(dueAt)) ? "Snoozed task " + id + "." : "Task not found or already closed.";
            break;
          }
          case "task_cancel": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("Private tasks can only be cancelled from self-chat.");
            const id = requiredString(args, "taskId", 100);
            content = await this.store.cancelTask(id) ? "Cancelled task " + id + "." : "Task not found or already closed.";
            break;
          }
          case "task_complete": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("Private tasks can only be completed from self-chat.");
            const id = requiredString(args, "taskId", 100);
            content = await this.store.completeTask(id) ? `Completed task ${id}.` : "Task not found or already completed.";
            break;
          }
          default:
            throw new Error("Tool is not registered.");
        }
      } catch (error) {
        content = `Tool failed: ${error instanceof Error ? error.message : "unknown error"}`;
      }
      results.push({ tool_call_id: call.id, role: "tool", name: call.function.name, content });
    }
    return results;
  }
}
