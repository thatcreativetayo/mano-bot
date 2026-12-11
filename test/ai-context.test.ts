import { describe, expect, it } from "vitest";
import { ContextManager } from "../src/ai/context.js";

describe("MANO context policy", () => {
  it("keeps self-chat and shared-chat rules explicit", async () => {
    const store = {
      history: async () => [],
      searchMemories: async (_query: string, _chatId: string, isSelfChat: boolean) => {
        expect(isSelfChat).toBe(true);
        return [];
      },
    } as never;
    const manager = new ContextManager(store);
    const self = await manager.build({ chatId: "self", isSelfChat: true, ownerInvoked: true });
    expect(self.system).toContain("private owner self-chat");
  });
});
