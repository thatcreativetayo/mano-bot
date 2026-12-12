import type { Env } from "../config/env.js";
import type { Store } from "../database/client.js";
import { ContextManager } from "./context.js";
import { ToolRuntime } from "./tools.js";
import { embedText } from "./embeddings.js";
import type { ActionContext } from "../whatsapp/actions/types.js";

type MediaInput = { mimetype: string; data: string; filename?: string };
type UserContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } } | { type: "file"; file: { filename: string; file_data: string } }>;

type ProviderMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: UserContent | null;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
  name?: string;
};

export class OpenRouter {
  private contexts: ContextManager;
  private tools: ToolRuntime;

  constructor(private env: Env, private store: Store) {
    this.contexts = new ContextManager(store, env.OWNER_TIMEZONE);
    this.tools = new ToolRuntime(store, env);
  }

  async ask(chatId: string, prompt: string, isSelfChat = false, ownerInvoked = false, actionContext?: ActionContext, media?: MediaInput, allowTools = true, persistMessages = true): Promise<string> {
    const turn = { chatId, isSelfChat, ownerInvoked, messageId: actionContext?.message.id, query: prompt };
    let queryEmbedding: number[] | undefined;
    try { queryEmbedding = await embedText(this.env, prompt); } catch { /* lexical retrieval remains available when embeddings are unavailable */ }
    const context = await this.contexts.build(turn, queryEmbedding, this.env.OPENROUTER_EMBEDDING_MODEL);
    const messages: ProviderMessage[] = [
      { role: "system", content: context.system },
      ...context.history.map((item) => ({ role: item.role, content: item.content }) as ProviderMessage),
      { role: "user", content: media ? media.mimetype === "application/pdf" ? [
        { type: "text", text: prompt || "Please inspect and summarize this PDF. Identify key points, important details, and uncertainties." },
        { type: "file", file: { filename: media.filename || "attachment.pdf", file_data: "data:application/pdf;base64," + media.data } },
      ] : [
        { type: "text", text: prompt || "Please inspect this image. Describe relevant contents and read visible text where possible." },
        { type: "image_url", image_url: { url: "data:" + media.mimetype + ";base64," + media.data } },
      ] : prompt },
    ];
    if (persistMessages) await this.store.addMessage(chatId, "user", prompt + (media ? "\n[Attachment: " + media.mimetype + "]" : ""));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60_000);
    try {
      for (let step = 0; step < 6; step++) {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: "Bearer " + this.env.OPENROUTER_API_KEY,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/thatcreativetayo/mano-bot",
            "X-Title": this.env.BOT_NAME,
          },
          body: JSON.stringify({
            model: this.env.OPENROUTER_MODEL,
            messages,
            ...(allowTools ? { tools: this.tools.definitions(turn), tool_choice: "auto" } : {}),
            temperature: this.env.AI_TEMPERATURE,
            max_tokens: this.env.AI_MAX_TOKENS,
          }),
        });

        if (!response.ok) {
          const detail = await response.text();
          if (response.status === 429) throw new Error("The AI provider is rate-limiting requests. Please try again shortly.");
          throw new Error("AI provider error (" + response.status + "): " + detail.slice(0, 240));
        }

        const body = await response.json() as {
          choices?: Array<{
            message?: {
              content?: string | null;
              tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
            };
          }>;
        };
        const message = body.choices?.[0]?.message;
        if (!message) throw new Error("AI provider returned an empty response.");

        if (allowTools && message.tool_calls?.length) {
          messages.push({
            role: "assistant",
            content: message.content ?? null,
            tool_calls: message.tool_calls,
          });
          const results = await this.tools.execute(message.tool_calls, turn, actionContext);
          messages.push(...results);
          continue;
        }

        const answer = message.content?.trim();
        if (!answer) throw new Error("AI provider returned no text response.");
        if (persistMessages) await this.store.addMessage(chatId, "assistant", answer);
        return answer;
      }
      throw new Error("MANO reached its tool-call limit for this turn. Try splitting the request into smaller steps.");
    } finally {
      clearTimeout(timeout);
    }
  }
}
