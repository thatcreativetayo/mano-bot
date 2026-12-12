import { randomUUID } from "node:crypto";
import type { Action, ActionContext } from "./types.js";

type PendingAction = {
  action: Action;
  args: string;
  context: ActionContext;
  expiresAt: number;
  confirmationChatId: string;
};

export class ActionExecutor {
  private pending = new Map<string, PendingAction>();

  cancelAll() {
    this.pending.clear();
  }

  async execute(
    action: Action,
    context: ActionContext,
    args: string,
    authorize: () => Promise<void>,
    confirmationChatId = context.message.chatId,
    confirmationPreview = args,
    requireConfirmation = false,
  ) {
    await authorize();
    if (requireConfirmation || action.risk === "sensitive" || action.risk === "destructive") {
      const token = randomUUID().slice(0, 8);
      this.pending.set(token, {
        action,
        args,
        context,
        confirmationChatId,
        expiresAt: Date.now() + 120_000,
      });
      return `Confirmation required for ${action.id}. Preview: ${confirmationPreview.slice(0, 300) || "(no arguments)"}. Confirm with .confirm ${token} in this control chat within 2 minutes.`;
    }
    return action.execute(context, args);
  }

  async confirm(
    context: ActionContext,
    token: string,
    authorize: (action: Action, pendingContext: ActionContext, confirmerContext: ActionContext) => Promise<void>,
  ) {
    const pending = this.pending.get(token);
    if (!pending || pending.confirmationChatId !== context.message.chatId || pending.expiresAt < Date.now()) {
      this.pending.delete(token);
      throw new Error("That confirmation token is invalid, expired, or belongs to another control chat.");
    }
    this.pending.delete(token);
    await authorize(pending.action, pending.context, context);
    return pending.action.execute(pending.context, pending.args);
  }
}
