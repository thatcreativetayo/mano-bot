import type { Env } from "../config/env.js";

type SearchResult = { title?: string; url?: string; content?: string; score?: number };

export async function searchPublicWeb(env: Env, query: string): Promise<string[]> {
  if (!env.TAVILY_API_KEY) throw new Error("Autonomous web search is not configured. Add TAVILY_API_KEY, or supply public URLs with .research <question> | <url>.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: env.TAVILY_API_KEY, query: query.slice(0, 1000), search_depth: "advanced", max_results: 6, include_answer: false, include_raw_content: true }),
    });
    if (!response.ok) throw new Error("Web search provider returned HTTP " + response.status + ".");
    const payload = await response.json() as { results?: SearchResult[] };
    const results = (payload.results ?? []).filter((item) => typeof item.url === "string" && /^https?:\/\//i.test(item.url) && typeof item.content === "string" && item.content.trim());
    if (!results.length) throw new Error("Web search returned no readable source results.");
    return results.slice(0, 6).map((item) => [
      "TITLE: " + (item.title ?? "Untitled"),
      "URL: " + item.url,
      "RELEVANCE: " + (typeof item.score === "number" ? item.score.toFixed(3) : "not provided"),
      "CONTENT: " + item.content!.slice(0, 9_000),
    ].join("\n"));
  } finally {
    clearTimeout(timeout);
  }
}
