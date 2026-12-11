import type { Env } from "../config/env.js";
import type { Store } from "../database/client.js";

export class OpenRouter {
  constructor(
    private env: Env,
    private store: Store,
  ) {}
  async ask(chatId: string, prompt: string): Promise<string> {
    const messages = [
      {
        role: "system",
        content: `You are ${this.env.BOT_NAME}, a concise, helpful WhatsApp assistant. Never claim to perform an action you did not perform.`,
      },
      ...(await this.store.history(
        chatId,
        this.env.CONVERSATION_HISTORY_LIMIT,
      )),
      { role: "user", content: prompt },
    ];
    await this.store.addMessage(chatId, "user", prompt);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${this.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/mano",
            "X-Title": this.env.BOT_NAME,
          },
          body: JSON.stringify({
            model: this.env.OPENROUTER_MODEL,
            messages,
            temperature: this.env.AI_TEMPERATURE,
            max_tokens: this.env.AI_MAX_TOKENS,
          }),
        },
      );
      if (!response.ok) {
        const detail = await response.text();
        if (response.status === 429)
          throw new Error(
            "The AI provider is rate-limiting requests. Please try again shortly.",
          );
        throw new Error(
          `AI provider error (${response.status}): ${detail.slice(0, 160)}`,
        );
      }
      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const answer = body.choices?.[0]?.message?.content?.trim();
      if (!answer) throw new Error("AI provider returned no text response.");
      await this.store.addMessage(chatId, "assistant", answer);
      return answer;
    } finally {
      clearTimeout(timeout);
    }
  }
}
