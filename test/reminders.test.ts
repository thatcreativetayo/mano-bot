import { describe, expect, it, vi } from "vitest";
import { ReminderScheduler } from "../src/services/reminders.js";
import type { Store } from "../src/database/client.js";

describe("ReminderScheduler", () => {
  it("delivers due tasks to self-chat and marks them only after delivery", async () => {
    const task = { id: "t_demo", title: "Test reminder", dueAt: new Date(), status: "open" };
    const store = {
      dueTasks: vi.fn().mockResolvedValue([task]),
      markTaskReminded: vi.fn().mockResolvedValue(undefined),
    } as unknown as Store;
    const deliver = vi.fn().mockResolvedValue(undefined);
    const scheduler = new ReminderScheduler(store, deliver, "Africa/Lagos");
    scheduler.start(60_000);
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(store.markTaskReminded).toHaveBeenCalledWith("t_demo", task.dueAt));
    scheduler.stop();
  });

  it("leaves a reminder pending when WhatsApp delivery fails", async () => {
    const task = { id: "t_retry", title: "Retry me", dueAt: new Date(), status: "open" };
    const store = {
      dueTasks: vi.fn().mockResolvedValue([task]),
      markTaskReminded: vi.fn().mockResolvedValue(undefined),
    } as unknown as Store;
    const deliver = vi.fn().mockRejectedValue(new Error("offline"));
    const scheduler = new ReminderScheduler(store, deliver, "Africa/Lagos");
    scheduler.start(60_000);
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
    expect(store.markTaskReminded).not.toHaveBeenCalled();
    scheduler.stop();
  });
});
