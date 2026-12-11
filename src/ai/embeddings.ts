import type { Env } from "../config/env.js";

export async function embedText(env: Env, input: string): Promise<number[] | undefined> {
  const text = input.trim().slice(0, 8_000);
  if (!text || !env.OPENROUTER_EMBEDDING_MODEL) return undefined;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + env.OPENROUTER_API_KEY,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/thatcreativetayo/mano-bot",
        "X-Title": env.BOT_NAME + " Memory",
      },
      body: JSON.stringify({ model: env.OPENROUTER_EMBEDDING_MODEL, input: text }),
    });
    if (!response.ok) throw new Error("Embedding provider returned HTTP " + response.status + ".");
    const payload = await response.json() as { data?: Array<{ embedding?: unknown }> };
    const vector = payload.data?.[0]?.embedding;
    if (!Array.isArray(vector) || vector.length === 0 || vector.length > 8192 || vector.some((value) => typeof value !== "number" || !Number.isFinite(value))) {
      throw new Error("Embedding provider returned an invalid vector.");
    }
    return vector as number[];
  } finally {
    clearTimeout(timeout);
  }
}
