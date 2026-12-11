import { describe, expect, it } from "vitest";
import { ToolRuntime } from "../src/ai/tools.js";
import type { Store } from "../src/database/client.js";

describe("MANO agent tool availability", () => {
  const runtime = new ToolRuntime({} as Store);

  it("keeps private task and WhatsApp action tools out of shared chats", () => {
    const names = runtime.definitions({ chatId: "group@g.us", isSelfChat: false, ownerInvoked: false })
      .map((tool) => tool.function.name);
    expect(names).toContain("memory_search");
    expect(names).not.toContain("task_list");
    expect(names).not.toContain("whatsapp_action");
  });

  it("exposes owner tools only in self-chat", () => {
    const names = runtime.definitions({ chatId: "self", isSelfChat: true, ownerInvoked: true })
      .map((tool) => tool.function.name);
    expect(names).toContain("task_create");
    expect(names).toContain("whatsapp_action");
  });
});
