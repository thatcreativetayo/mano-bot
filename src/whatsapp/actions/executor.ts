import type { Action, ActionContext } from "./types.js";

type PendingAction = {
  action: Action;
  args: string;
  context: ActionContext;
  expiresAt: number;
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
  ) {
    await authorize();
    if (action.risk === "sensitive" || action.risk === "destructive") {
      const key = confirmationChatId;
      this.pending.set(key, {
        action,
        args,
        context,
        expiresAt: Date.now() + 120_000,
      });
      return `Confirmation required for ${action.id}. Preview: ${confirmationPreview.slice(0, 300) || "(no arguments)"}. Send the configured confirmation command in the control chat within 2 minutes to proceed.`;
    }
    return action.execute(context, args);
  }

  async confirm(
    context: ActionContext,
    authorize: (action: Action, context: ActionContext) => Promise<void>,
  ) {
    const pending = this.pending.get(context.message.chatId);
    if (!pending || pending.expiresAt < Date.now()) {
      this.pending.delete(context.message.chatId);
      throw new Error("There is no active confirmation for this chat.");
    }
    this.pending.delete(context.message.chatId);
    await authorize(pending.action, pending.context);
    return pending.action.execute(pending.context, pending.args);
  }
}
