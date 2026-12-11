import { describe, expect, it } from "vitest";
import { createPinnedLookup, fetchPublicUrl } from "../src/ai/url-fetch.js";
import { vi } from "vitest";

describe("safe URL fetching", () => {
  it("rejects local and private network targets before making a request", async () => {
    await expect(fetchPublicUrl("http://127.0.0.1/health")).rejects.toThrow(/private|reserved|unsupported/i);
    await expect(fetchPublicUrl("http://localhost/admin")).rejects.toThrow(/local and internal/i);
    await expect(fetchPublicUrl("file:///etc/passwd")).rejects.toThrow(/HTTP and HTTPS/i);
  });


  it("pins DNS lookups to the validated public address set", () => {
    const addresses = [{ address: "93.184.216.34", family: 4 }];
    const lookup = createPinnedLookup(addresses);
    const callback = vi.fn();
    (lookup as unknown as (hostname: string, options: { all: boolean }, callback: (...args: unknown[]) => void) => void)(
      "rebinding.example",
      { all: true },
      callback,
    );
    expect(callback).toHaveBeenCalledWith(null, addresses);
  });
  it("rejects non-standard ports", async () => {
    await expect(fetchPublicUrl("https://example.com:8443")).rejects.toThrow(/ports/i);
  });
});
