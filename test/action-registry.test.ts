import { describe, expect, it } from "vitest";
import {
  actions,
  findAction,
  namespaceActions,
} from "../src/whatsapp/actions/registry.js";

describe("WhatsApp action registry", () => {
  it("contains unique, discoverable action IDs", () => {
    expect(new Set(actions.map((action) => action.id)).size).toBe(
      actions.length,
    );
    expect(actions.length).toBeGreaterThanOrEqual(79);
  });

  it("registers guarded group administration operations", () => {
    expect(findAction("group", "name")?.risk).toBe("sensitive");
    expect(findAction("group", "remove")?.risk).toBe("destructive");
    expect(namespaceActions("group").length).toBeGreaterThan(10);
  });
});
