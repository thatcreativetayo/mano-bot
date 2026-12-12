import type { Store } from "../database/client.js";
import { logger } from "../utils/logger.js";

export class ReminderScheduler {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private store: Store,
    private deliver: (text: string) => Promise<void>,
    private timezone: string,
  ) {}

  start(intervalMs = 30_000) {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.store.dueTasks();
      for (const task of due) {
        const when = task.dueAt
          ? new Intl.DateTimeFormat("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: this.timezone,
            }).format(task.dueAt)
          : "now";
        const text = "⏰ MANO reminder\n" + task.title + "\nDue: " + when + "\nTask ID: " + task.id;
        try {
          await this.deliver(text);
          await this.store.markTaskReminded(task.id, task.dueAt);
        } catch (error) {
          logger.warn({ taskId: task.id, error }, "Reminder delivery deferred");
          break;
        }
      }
    } catch (error) {
      logger.error({ error }, "Reminder scheduler tick failed");
    } finally {
      this.running = false;
    }
  }
}
