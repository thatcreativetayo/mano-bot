import { describe, expect, it, vi } from "vitest";
import { ActionExecutor } from "../src/whatsapp/actions/executor.js";
import type { Action, ActionContext } from "../src/whatsapp/actions/types.js";

const context = (chatId = "self", senderId = "owner") => ({
  client: {},
  message: { chatId, senderId, isGroup: false },
  raw: {},
}) as unknown as ActionContext;

function makeAction(id: string) {
  return {
    id,
    namespace: "poll",
    name: "create",
    description: "Create a poll",
    usage: ".poll create",
    risk: "write",
    execute: vi.fn(async () => "executed " + id),
  } as unknown as Action;
}

function tokenFrom(preview: string) {
  const match = preview.match(/\.confirm ([a-f0-9]{8})/);
  if (!match) throw new Error("Missing confirmation token");
  return match[1]!;
}

describe("action confirmations", () => {
  it("requires a token-bound confirmation for AI-initiated writes", async () => {
    const executor = new ActionExecutor();
    const action = makeAction("poll.create");
    const preview = await executor.execute(action, context(), "question", async () => undefined, "self", "group:123", true);
    expect(action.execute).not.toHaveBeenCalled();
    const result = await executor.confirm(context(), tokenFrom(preview), async () => undefined);
    expect(result).toBe("executed poll.create");
    expect(action.execute).toHaveBeenCalledTimes(1);
  });

  it("keeps multiple pending actions separate", async () => {
    const executor = new ActionExecutor();
    const first = makeAction("poll.first");
    const second = makeAction("poll.second");
    const firstPreview = await executor.execute(first, context(), "one", async () => undefined, "self", "first", true);
    const secondPreview = await executor.execute(second, context(), "two", async () => undefined, "self", "second", true);
    await executor.confirm(context(), tokenFrom(firstPreview), async () => undefined);
    await executor.confirm(context(), tokenFrom(secondPreview), async () => undefined);
    expect(first.execute).toHaveBeenCalledTimes(1);
    expect(second.execute).toHaveBeenCalledTimes(1);
  });

  it("does not allow a token to be confirmed from another control chat", async () => {
    const executor = new ActionExecutor();
    const action = makeAction("poll.create");
    const preview = await executor.execute(action, context(), "question", async () => undefined, "self", "group:123", true);
    await expect(executor.confirm(context("other"), tokenFrom(preview), async () => undefined)).rejects.toThrow(/another control chat/i);
    expect(action.execute).not.toHaveBeenCalled();
  });

  it("passes the actual confirmer context to authorization", async () => {
    const executor = new ActionExecutor();
    const action = makeAction("poll.create");
    const preview = await executor.execute(action, context(), "question", async () => undefined, "self", "group:123", true);
    const confirmer = context("self", "owner-confirming");
    const authorize = vi.fn(async () => undefined);
    await executor.confirm(confirmer, tokenFrom(preview), authorize);
    expect(authorize).toHaveBeenCalledWith(action, expect.anything(), confirmer);
  });
});
