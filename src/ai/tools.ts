import type { Store } from "../database/client.js";
import type { TurnContext } from "./context.js";
import type { ActionContext } from "../whatsapp/actions/types.js";
import { namespaceActions } from "../whatsapp/actions/registry.js";
import { executeAgentAction } from "../commands/registry.js";
import { fetchPublicUrl } from "./url-fetch.js";

type ToolCall = { id: string; function: { name: string; arguments: string } };
type ToolResult = { tool_call_id: string; role: "tool"; name: string; content: string };

const tools = [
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
      parameters: { type: "object", properties: { title: { type: "string" }, dueAt: { type: ["string", "null"], description: "ISO-8601 timestamp, or null if no due date was specified." }, notes: { type: "string" } }, required: ["title", "dueAt"], additionalProperties: false },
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
  constructor(private store: Store) {}
  definitions(turn: TurnContext) { const sharedTools = tools.filter((tool) => ["memory_search", "memory_remember", "memory_forget"].includes(tool.function.name)); return turn.isSelfChat ? [...tools, { type: "function", function: { name: "whatsapp_action", description: "Run a registered WhatsApp action at the owner’s explicit direction. Use chat.list or contact.search first to resolve exact IDs. Supply targetChatId when operating on another chat. Sensitive and destructive actions automatically require !confirm.", parameters: { type: "object", properties: { actionId: { type: "string", enum: namespaceActions().map((action) => action.id) }, arguments: { type: "string", description: "Exact arguments for the selected action; empty string when none." }, targetChatId: { type: "string", description: "Exact WhatsApp chat ID from MANO chat/contact results. Required for group actions." } }, required: ["actionId", "arguments"], additionalProperties: false } } }] : sharedTools; }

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
            content = await executeAgentAction(actionId, actionArgs, actionContext, targetChatId);
            break;
          }
          case "memory_search": {
            const query = requiredString(args, "query", 500);
            const found = await this.store.searchMemories(query, turn.chatId, turn.isSelfChat, 10);
            content = found.length ? JSON.stringify(found.map(({id,kind,content,confidence,createdAt,sourceChatId,sourceMessageId}) => ({id,kind,content,confidence,createdAt,sourceChatId,sourceMessageId}))) : "No matching memories.";
            break;
          }
          case "memory_remember": {
            if (!turn.ownerInvoked) throw new Error("Only the owner can change saved memory.");
            const text = requiredString(args, "content");
            const kind = requiredString(args, "kind", 30);
            if (!["profile","preference","relationship","decision","instruction","episode","note"].includes(kind)) throw new Error("Unsupported memory kind.");
            const id = await this.store.remember(text, kind as "profile" | "preference" | "relationship" | "decision" | "instruction" | "episode" | "note", turn.isSelfChat ? null : turn.chatId, turn.chatId, turn.messageId);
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
          case "task_create": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("Private tasks can only be created from self-chat.");
            const title = requiredString(args, "title", 300);
            const dueAt = args.dueAt;
            if (dueAt !== null && (typeof dueAt !== "string" || Number.isNaN(Date.parse(dueAt)))) throw new Error("dueAt must be a valid ISO-8601 timestamp or null.");
            const notes = typeof args.notes === "string" ? args.notes.slice(0, 2000) : "";
            const id = await this.store.createTask(title, dueAt ? new Date(dueAt as string) : null, notes, turn.chatId);
            content = `Created task ${id}.`;
            break;
          }
          case "task_list": {
            if (!turn.ownerInvoked || !turn.isSelfChat) throw new Error("The private task list is only available in self-chat.");
            const tasks = await this.store.listTasks(20);
            content = tasks.length ? JSON.stringify(tasks.map(({id,title,dueAt,status}) => ({id,title,dueAt,status}))) : "No open tasks.";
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
