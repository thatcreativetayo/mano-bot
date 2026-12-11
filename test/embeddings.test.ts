import { afterEach, describe, expect, it, vi } from "vitest";
import { embedText } from "../src/ai/embeddings.js";
import type { Env } from "../src/config/env.js";

const env = { OPENROUTER_API_KEY: "test-key", OPENROUTER_EMBEDDING_MODEL: "openai/text-embedding-3-small", BOT_NAME: "MANO" } as Env;

afterEach(() => vi.unstubAllGlobals());

describe("OpenRouter semantic embeddings", () => {
  it("returns a validated vector from the embeddings endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2, 0.3] }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(embedText(env, "remember this")).resolves.toEqual([0.1, 0.2, 0.3]);
    expect(fetchMock).toHaveBeenCalledWith("https://openrouter.ai/api/v1/embeddings", expect.objectContaining({ method: "POST" }));
  });

  it("rejects malformed vectors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ embedding: [0.1, "bad"] }] }), { status: 200 })));
    await expect(embedText(env, "hello")).rejects.toThrow(/invalid vector/i);
  });

  it("does not call the provider for empty text", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(embedText(env, "   ")).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
