import { MongoClient, type Collection } from "mongodb";

export type StoredMessage = { role: "user" | "assistant"; content: string };

type ConversationRecord = StoredMessage & { chatId: string; createdAt: Date };
type GroupRuleRecord = { chatId: string; rules: string; updatedAt: Date };

export class Store {
  private readonly client: MongoClient;
  private conversations!: Collection<ConversationRecord>;
  private groupRules!: Collection<GroupRuleRecord>;
  private usage!: Collection<{ event: string; createdAt: Date }>;

  constructor(uri: string, databaseName: string) {
    this.client = new MongoClient(uri);
    const database = this.client.db(databaseName);
    this.conversations =
      database.collection<ConversationRecord>("conversations");
    this.groupRules = database.collection<GroupRuleRecord>("group_rules");
    this.usage = database.collection("usage_stats");
  }

  async connect() {
    await this.client.connect();
    await Promise.all([
      this.conversations.createIndex({ chatId: 1, createdAt: -1 }),
      this.groupRules.createIndex({ chatId: 1 }, { unique: true }),
    ]);
  }

  async addMessage(
    chatId: string,
    role: StoredMessage["role"],
    content: string,
  ) {
    await this.conversations.insertOne({
      chatId,
      role,
      content,
      createdAt: new Date(),
    });
  }

  async history(chatId: string, limit: number): Promise<StoredMessage[]> {
    const records = await this.conversations
      .find({ chatId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
    return records.reverse().map(({ role, content }) => ({ role, content }));
  }

  async clear(chatId: string) {
    await this.conversations.deleteMany({ chatId });
  }
  async getRules(chatId: string) {
    return (await this.groupRules.findOne({ chatId }))?.rules;
  }
  async setRules(chatId: string, rules: string) {
    await this.groupRules.updateOne(
      { chatId },
      { $set: { rules, updatedAt: new Date() } },
      { upsert: true },
    );
  }
  async event(event: string) {
    await this.usage.insertOne({ event, createdAt: new Date() });
  }
  async close() {
    await this.client.close();
  }
}
