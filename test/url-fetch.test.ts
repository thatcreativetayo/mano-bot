import { describe, expect, it } from "vitest";
import { fetchPublicUrl } from "../src/ai/url-fetch.js";

describe("safe URL fetching", () => {
  it("rejects local and private network targets before making a request", async () => {
    await expect(fetchPublicUrl("http://127.0.0.1:3000/health")).rejects.toThrow(/private|reserved|unsupported/i);
    await expect(fetchPublicUrl("http://localhost/admin")).rejects.toThrow(/local and internal/i);
    await expect(fetchPublicUrl("file:///etc/passwd")).rejects.toThrow(/HTTP and HTTPS/i);
  });

  it("rejects non-standard ports", async () => {
    await expect(fetchPublicUrl("https://example.com:8443")).rejects.toThrow(/ports/i);
  });
});
