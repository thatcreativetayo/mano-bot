import { MongoClient, type Collection, type Filter } from "mongodb";
import { randomUUID } from "node:crypto";

export type StoredMessage = { role: "user" | "assistant"; content: string };
type ConversationRecord = StoredMessage & { chatId: string; createdAt: Date };
type GroupRuleRecord = { chatId: string; rules: string; updatedAt: Date };
export type MemoryRecord = {
  id: string;
  scopeChatId: string | null;
  sourceChatId: string;
  sourceMessageId?: string;
  kind: string;
  content: string;
  confidence: number;
  createdAt: Date;
  updatedAt: Date;
};
type TaskRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
  notes: string;
  sourceChatId: string;
  status: "open" | "completed";
  createdAt: Date;
  completedAt?: Date;
  remindedAt?: Date;
};

const escapeRegex = (value: string) =>
  value.split("").map((char) => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");

export class Store {
  private readonly client: MongoClient;
  private conversations: Collection<ConversationRecord>;
  private groupRules: Collection<GroupRuleRecord>;
  private usage: Collection<{ event: string; createdAt: Date }>;
  private memories: Collection<MemoryRecord>;
  private tasks: Collection<TaskRecord>;

  constructor(uri: string, databaseName: string) {
    this.client = new MongoClient(uri);
    const database = this.client.db(databaseName);
    this.conversations = database.collection<ConversationRecord>("conversations");
    this.groupRules = database.collection<GroupRuleRecord>("group_rules");
    this.usage = database.collection("usage_stats");
    this.memories = database.collection<MemoryRecord>("memories");
    this.tasks = database.collection<TaskRecord>("tasks");
  }

  async connect() {
    await this.client.connect();
    await Promise.all([
      this.conversations.createIndex({ chatId: 1, createdAt: -1 }),
      this.groupRules.createIndex({ chatId: 1 }, { unique: true }),
      this.memories.createIndex({ scopeChatId: 1, createdAt: -1 }),
      this.tasks.createIndex({ status: 1, dueAt: 1 }),
      this.tasks.createIndex({ id: 1 }, { unique: true }),
    ]);
  }

  async addMessage(chatId: string, role: StoredMessage["role"], content: string) {
    await this.conversations.insertOne({ chatId, role, content, createdAt: new Date() });
  }

  async history(chatId: string, limit: number): Promise<StoredMessage[]> {
    const records = await this.conversations.find({ chatId }).sort({ createdAt: -1 }).limit(limit).toArray();
    return records.reverse().map(({ role, content }) => ({ role, content }));
  }

  async clear(chatId: string) {
    await this.conversations.deleteMany({ chatId });
  }

  async getRules(chatId: string) {
    return (await this.groupRules.findOne({ chatId }))?.rules;
  }

  async setRules(chatId: string, rules: string) {
    await this.groupRules.updateOne({ chatId }, { $set: { rules, updatedAt: new Date() } }, { upsert: true });
  }

  async event(event: string) {
    await this.usage.insertOne({ event, createdAt: new Date() });
  }

  async remember(content: string, kind: string, scopeChatId: string | null, sourceChatId: string, sourceMessageId?: string) {
    const id = randomUUID();
    const now = new Date();
    await this.memories.insertOne({ id, scopeChatId, sourceChatId, sourceMessageId, kind, content, confidence: 1, createdAt: now, updatedAt: now });
    return id;
  }

  async searchMemories(query: string, chatId: string, isSelfChat: boolean, limit = 10): Promise<MemoryRecord[]> {
    const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    const filter: Filter<MemoryRecord> = isSelfChat ? {} : { scopeChatId: chatId };
    if (terms.length) {
      filter.$or = terms.map((term) => ({ content: { $regex: escapeRegex(term), $options: "i" } }));
    }
    return this.memories.find(filter).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 25)).toArray();
  }

  async forgetMemories(query: string, chatId: string, isSelfChat: boolean) {
    const scope = isSelfChat ? {} : { scopeChatId: chatId };
    const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    if (!terms.length) return 0;
    const result = await this.memories.deleteMany({
      ...scope,
      $or: terms.map((term) => ({ content: { $regex: escapeRegex(term), $options: "i" } })),
    });
    return result.deletedCount;
  }

  async createTask(title: string, dueAt: Date | null, notes: string, sourceChatId: string) {
    const id = "t_" + randomUUID().slice(0, 12);
    await this.tasks.insertOne({ id, title, dueAt, notes, sourceChatId, status: "open", createdAt: new Date() });
    return id;
  }

  async listTasks(limit = 20) {
    return this.tasks.find({ status: "open" }).sort({ dueAt: 1, createdAt: -1 }).limit(Math.min(limit, 50)).toArray();
  }


  async dueTasks(now = new Date()) {
    return this.tasks.find({ status: "open", dueAt: { $lte: now }, remindedAt: { $exists: false } })
      .sort({ dueAt: 1 }).limit(25).toArray();
  }

  async markTaskReminded(id: string) {
    await this.tasks.updateOne({ id, status: "open", remindedAt: { $exists: false } }, { $set: { remindedAt: new Date() } });
  }

  async completeTask(id: string) {
    const result = await this.tasks.updateOne({ id, status: "open" }, { $set: { status: "completed", completedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async close() {
    await this.client.close();
  }
}
