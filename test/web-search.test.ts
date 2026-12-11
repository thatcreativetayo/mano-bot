import { afterEach, describe, expect, it, vi } from "vitest";
import { searchPublicWeb } from "../src/ai/web-search.js";
import type { Env } from "../src/config/env.js";

const env = { TAVILY_API_KEY: "test-key" } as Env;
afterEach(() => vi.unstubAllGlobals());

describe("public web search", () => {
  it("returns bounded source snippets with their canonical URLs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ title: "Example source", url: "https://example.com/article", content: "A useful source excerpt.", score: 0.9 }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const results = await searchPublicWeb(env, "test research");
    expect(results[0]).toContain("https://example.com/article");
    expect(results[0]).toContain("A useful source excerpt.");
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(options.body))).toMatchObject({ query: "test research", max_results: 6 });
  });

  it("requires an explicit search provider key", async () => {
    await expect(searchPublicWeb({ TAVILY_API_KEY: "" } as Env, "query")).rejects.toThrow(/not configured/i);
  });

  it("rejects empty or non-HTTP result links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ title: "bad", url: "file:///etc/passwd", content: "no" }],
    }), { status: 200 })));
    await expect(searchPublicWeb(env, "query")).rejects.toThrow(/no readable source/i);
  });
});
