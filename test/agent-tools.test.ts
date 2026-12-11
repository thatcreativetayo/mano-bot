import { describe, expect, it } from "vitest";
import { ToolRuntime } from "../src/ai/tools.js";
import type { Store } from "../src/database/client.js";
import type { Env } from "../src/config/env.js";

describe("MANO agent tool availability", () => {
  const runtime = new ToolRuntime({} as Store, { OPENROUTER_API_KEY: "test", OPENROUTER_EMBEDDING_MODEL: "", BOT_NAME: "MANO" } as Env);

  it("keeps private task and WhatsApp action tools out of shared chats", () => {
    const names = runtime.definitions({ chatId: "group@g.us", isSelfChat: false, ownerInvoked: false })
      .map((tool) => tool.function.name);
    expect(names).toContain("memory_search");
    expect(names).toContain("memory_propose");
    expect(names).toContain("memory_proposals");
    expect(names).toContain("memory_review");
    expect(names).not.toContain("contact_search");
    expect(names).not.toContain("action_audit");
    expect(names).not.toContain("research_job_create");
    expect(names).not.toContain("research_job_list");
    expect(names).not.toContain("research_job_cancel");
    expect(names).not.toContain("task_list");
    expect(names).not.toContain("whatsapp_action");
  });

  it("exposes owner tools only in self-chat", () => {
    const names = runtime.definitions({ chatId: "self", isSelfChat: true, ownerInvoked: true })
      .map((tool) => tool.function.name);
    expect(names).toContain("task_create");
    expect(names).toContain("task_snooze");
    expect(names).toContain("task_cancel");
    expect(names).toContain("whatsapp_action");
    expect(names).toContain("contact_search");
    expect(names).toContain("contact_update");
    expect(names).toContain("action_audit");
    expect(names).toContain("research_job_create");
    expect(names).toContain("research_job_list");
    expect(names).toContain("research_job_cancel");
    expect(names).toContain("memory_review");
  });
});
