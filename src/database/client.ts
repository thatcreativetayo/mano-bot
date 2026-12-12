import { MongoClient, type Collection, type Filter } from "mongodb";
import { randomUUID } from "node:crypto";

export type StoredMessage = { role: "user" | "assistant"; content: string };
type ConversationRecord = StoredMessage & { chatId: string; createdAt: Date };
type GroupRuleRecord = { chatId: string; rules: string; updatedAt: Date };
export type GroupSettings = { chatId: string; mode: "quiet" | "on_mention" | "assist"; lastDigestAt?: Date; updatedAt: Date };
export type OwnerSettings = { mode: "assistant" | "command" | "quiet" | "offline"; outboundPaused: boolean; commandPrefix: string; wakeWord: string; timezone: string; updatedAt: Date };
export type MemoryRecord = {
  id: string;
  scopeChatId: string | null;
  sourceChatId: string;
  sourceMessageId?: string;
  kind: string;
  content: string;
  confidence: number;
  embedding?: number[];
  embeddingModel?: string;
  pinned?: boolean;
  createdAt: Date;
  updatedAt: Date;
};
export type ContactRecord = {
  chatId: string; displayName: string; aliases: string[]; relationship: string;
  preferences: string[]; openLoops: string[]; notes: string[]; lastInteractionAt?: Date; whatsappNumber?: string; updatedAt: Date;
};
export type MemoryProposal = {
  id: string; scopeChatId: string | null; sourceChatId: string; sourceMessageId?: string;
  kind: string; content: string; confidence: number;
  status: "pending" | "reviewing" | "approved" | "rejected"; createdAt: Date; reviewedAt?: Date;
};
export type ReplyPolicy = { chatId: string; mode: "off" | "confirm"; paused: boolean; updatedAt: Date };
export type WatchPolicy = { chatId: string; enabled: boolean; updatedAt: Date };
export type OutboundDraft = { id: string; chatId: string; targetName: string; body: string; status: "pending" | "sending" | "sent" | "cancelled"; createdAt: Date; updatedAt: Date; sentAt?: Date };
export type PendingReply = { id: string; chatId: string; inboundMessageId: string; draft: string; status: "pending" | "sending" | "approved" | "rejected" | "cancelled"; createdAt: Date; resolvedAt?: Date };
export type ResearchJob = {
  id: string; prompt: string; sourceUrls: string[]; status: "pending" | "running" | "completed" | "failed" | "cancelled";
  result?: string; error?: string; createdAt: Date; updatedAt: Date; completedAt?: Date; notifiedAt?: Date;
};
type AuditRecord = { id: string; actor: "owner"; action: string; targetChatId?: string; summary: string; outcome: "success" | "pending" | "failed"; createdAt: Date };
type TaskRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
  notes: string;
  sourceChatId: string;
  status: "open" | "completed" | "cancelled";
  createdAt: Date;
  completedAt?: Date;
  remindedAt?: Date;
  recurrence?: "daily" | "weekly" | "weekdays";
};

function cosineSimilarity(a: number[], b: number[]) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i]; }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

const escapeRegex = (value: string) =>
  value.split("").map((char) => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");

export class Store {
  private readonly client: MongoClient;
  private conversations: Collection<ConversationRecord>;
  private groupRules: Collection<GroupRuleRecord>;
  private groupSettings: Collection<GroupSettings>;
  private usage: Collection<{ event: string; createdAt: Date }>;
  private memories: Collection<MemoryRecord>;
  private tasks: Collection<TaskRecord>;
  private contacts: Collection<ContactRecord>;
  private proposals: Collection<MemoryProposal>;
  private audit: Collection<AuditRecord>;
  private jobs: Collection<ResearchJob>;
  private settings: Collection<OwnerSettings>;
  private replyPolicies: Collection<ReplyPolicy>;
  private pendingReplies: Collection<PendingReply>;
  private watches: Collection<WatchPolicy>;
  private drafts: Collection<OutboundDraft>;

  constructor(uri: string, databaseName: string) {
    this.client = new MongoClient(uri);
    const database = this.client.db(databaseName);
    this.conversations = database.collection<ConversationRecord>("conversations");
    this.groupRules = database.collection<GroupRuleRecord>("group_rules");
    this.groupSettings = database.collection<GroupSettings>("group_settings");
    this.usage = database.collection("usage_stats");
    this.memories = database.collection<MemoryRecord>("memories");
    this.tasks = database.collection<TaskRecord>("tasks");
    this.contacts = database.collection<ContactRecord>("contacts");
    this.proposals = database.collection<MemoryProposal>("memory_proposals");
    this.audit = database.collection<AuditRecord>("action_audit");
    this.jobs = database.collection<ResearchJob>("research_jobs");
    this.settings = database.collection<OwnerSettings>("owner_settings");
    this.replyPolicies = database.collection<ReplyPolicy>("reply_policies");
    this.pendingReplies = database.collection<PendingReply>("pending_replies");
    this.watches = database.collection<WatchPolicy>("chat_watches");
    this.drafts = database.collection<OutboundDraft>("outbound_drafts");
  }

  async connect() {
    await this.client.connect();
    await Promise.all([
      this.conversations.createIndex({ chatId: 1, createdAt: -1 }),
      this.groupRules.createIndex({ chatId: 1 }, { unique: true }),
      this.groupSettings.createIndex({ chatId: 1 }, { unique: true }),
      this.memories.createIndex({ scopeChatId: 1, createdAt: -1 }),
      this.tasks.createIndex({ status: 1, dueAt: 1 }),
      this.tasks.createIndex({ id: 1 }, { unique: true }),
      this.contacts.createIndex({ chatId: 1 }, { unique: true }),
      this.proposals.createIndex({ status: 1, scopeChatId: 1, createdAt: -1 }),
      this.proposals.createIndex({ id: 1 }, { unique: true }),
      this.audit.createIndex({ createdAt: -1 }),
      this.jobs.createIndex({ status: 1, createdAt: 1 }),
      this.jobs.createIndex({ id: 1 }, { unique: true }),
      this.replyPolicies.createIndex({ chatId: 1 }, { unique: true }),
      this.pendingReplies.createIndex({ id: 1 }, { unique: true }),
      this.pendingReplies.createIndex({ chatId: 1, inboundMessageId: 1 }, { unique: true }),
      this.pendingReplies.createIndex({ status: 1, createdAt: -1 }),
      this.watches.createIndex({ chatId: 1 }, { unique: true }),
      this.drafts.createIndex({ id: 1 }, { unique: true }),
      this.drafts.createIndex({ status: 1, createdAt: -1 }),
    ]);
  }





  async createOutboundDraft(chatId: string, targetName: string, body: string) {
    const id = "d_" + randomUUID().slice(0, 12);
    const now = new Date();
    await this.drafts.insertOne({ id, chatId, targetName, body: body.slice(0, 3500), status: "pending", createdAt: now, updatedAt: now });
    return id;
  }
  async listOutboundDrafts(limit = 20) {
    return this.drafts.find({ status: "pending" }).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 30)).toArray();
  }
  async getOutboundDraft(id: string) {
    return this.drafts.findOne({ id, status: "pending", createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60_000) } });
  }
  async updateOutboundDraft(id: string, body: string) {
    const result = await this.drafts.updateOne({ id, status: "pending" }, { $set: { body: body.slice(0, 3500), updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }
  async claimOutboundDraft(id: string) {
    return this.drafts.findOneAndUpdate({ id, status: "pending", createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60_000) } }, { $set: { status: "sending", updatedAt: new Date() } }, { returnDocument: "after" });
  }
  async resetOutboundDraft(id: string) {
    await this.drafts.updateOne({ id, status: "sending" }, { $set: { status: "pending", updatedAt: new Date() } });
  }
  async finishOutboundDraft(id: string, sent: boolean) {
    const result = await this.drafts.updateOne({ id, status: "sending" }, { $set: { status: sent ? "sent" : "cancelled", updatedAt: new Date(), ...(sent ? { sentAt: new Date() } : {}) } });
    return result.modifiedCount > 0;
  }
  async cancelOutboundDraft(id: string) {
    const result = await this.drafts.updateOne({ id, status: "pending" }, { $set: { status: "cancelled", updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async setWatch(chatId: string, enabled: boolean) {
    await this.watches.updateOne({ chatId }, { $set: { chatId, enabled, updatedAt: new Date() } }, { upsert: true });
    return this.getWatch(chatId);
  }
  async getWatch(chatId: string) {
    return (await this.watches.findOne({ chatId }))?.enabled ?? false;
  }
  async listWatches() {
    return this.watches.find({ enabled: true }).sort({ updatedAt: -1 }).toArray();
  }

  async getReplyPolicy(chatId: string) {
    return (await this.replyPolicies.findOne({ chatId })) ?? { chatId, mode: "off" as const, paused: false, updatedAt: new Date() };
  }
  async setReplyPolicy(chatId: string, mode: "off" | "confirm", paused = false) {
    await this.replyPolicies.updateOne({ chatId }, { $set: { mode, paused, updatedAt: new Date() } }, { upsert: true });
    if (mode === "off") await this.pendingReplies.updateMany({ chatId, status: { $in: ["pending", "sending"] } }, { $set: { status: "cancelled", resolvedAt: new Date() } });
    return this.getReplyPolicy(chatId);
  }
  async supersedePendingReplies(chatId: string) {
    const result = await this.pendingReplies.updateMany({ chatId, status: { $in: ["pending", "sending"] } }, { $set: { status: "cancelled", resolvedAt: new Date() } });
    return result.modifiedCount;
  }
  async cancelPendingReply(id: string) {
    const result = await this.pendingReplies.updateOne({ id, status: "pending" }, { $set: { status: "cancelled", resolvedAt: new Date() } });
    return result.modifiedCount > 0;
  }
  async isPendingReplySending(id: string) {
    return Boolean(await this.pendingReplies.findOne({ id, status: "sending" }, { projection: { id: 1 } }));
  }
  async createPendingReply(chatId: string, inboundMessageId: string, draft: string) {
    const id = "rp_" + randomUUID().slice(0, 12);
    await this.pendingReplies.insertOne({ id, chatId, inboundMessageId, draft: draft.slice(0, 3500), status: "pending", createdAt: new Date() });
    return id;
  }
  async listPendingReplies(limit = 20) {
    return this.pendingReplies.find({ status: "pending", createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60_000) } }).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 30)).toArray();
  }
  async getPendingReply(id: string) {
    return this.pendingReplies.findOne({ id, status: "pending", createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60_000) } });
  }
  async claimPendingReply(id: string) {
    return this.pendingReplies.findOneAndUpdate(
      { id, status: "pending", createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60_000) } },
      { $set: { status: "sending" } },
      { returnDocument: "after" },
    );
  }
  async resetPendingReply(id: string) {
    await this.pendingReplies.updateOne({ id, status: "sending" }, { $set: { status: "pending" } });
  }
  async resolvePendingReply(id: string, status: "approved" | "rejected") {
    const result = await this.pendingReplies.updateOne({ id, status: { $in: ["pending", "sending"] } }, { $set: { status, resolvedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async getOwnerSettings(defaults: { commandPrefix: string; wakeWord: string; timezone: string }): Promise<OwnerSettings> {
    const current = await this.settings.findOne({} as Filter<OwnerSettings>);
    if (current) return current;
    const initial: OwnerSettings = { mode: "assistant", outboundPaused: false, ...defaults, updatedAt: new Date() };
    await this.settings.updateOne({} as Filter<OwnerSettings>, { $setOnInsert: initial }, { upsert: true });
    return (await this.settings.findOne({} as Filter<OwnerSettings>)) ?? initial;
  }
  async updateOwnerSettings(patch: Partial<Pick<OwnerSettings, "mode" | "outboundPaused" | "commandPrefix" | "wakeWord" | "timezone">>) {
    await this.settings.updateOne({} as Filter<OwnerSettings>, { $set: { ...patch, updatedAt: new Date() } }, { upsert: true });
    return this.settings.findOne({} as Filter<OwnerSettings>);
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


  async getGroupSettings(chatId: string): Promise<GroupSettings> {
    return (await this.groupSettings.findOne({ chatId })) ?? { chatId, mode: "quiet", updatedAt: new Date() };
  }
  async setGroupMode(chatId: string, mode: GroupSettings["mode"]) {
    await this.groupSettings.updateOne({ chatId }, { $set: { chatId, mode, updatedAt: new Date() } }, { upsert: true });
    return this.getGroupSettings(chatId);
  }
  async listAssistGroups() {
    return this.groupSettings.find({ mode: "assist" }).toArray();
  }
  async markGroupDigested(chatId: string, at = new Date()) {
    await this.groupSettings.updateOne({ chatId, mode: "assist" }, { $set: { lastDigestAt: at, updatedAt: new Date() } });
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

  async remember(content: string, kind: string, scopeChatId: string | null, sourceChatId: string, sourceMessageId?: string, embedding?: number[], embeddingModel?: string) {
    const id = randomUUID();
    const now = new Date();
    await this.memories.insertOne({ id, scopeChatId, sourceChatId, sourceMessageId, kind, content, confidence: 1, embedding, embeddingModel, createdAt: now, updatedAt: now });
    return id;
  }

  async searchMemories(query: string, chatId: string, isSelfChat: boolean, limit = 10, queryEmbedding?: number[], embeddingModel?: string): Promise<MemoryRecord[]> {
    const terms = query.toLowerCase().trim().split(/\s+/).filter((term) => term.length > 1).slice(0, 12);
    const scopeFilter: Filter<MemoryRecord> = isSelfChat ? {} : { scopeChatId: chatId };
    const lexicalFilter: Filter<MemoryRecord> = terms.length
      ? { ...scopeFilter, $or: terms.map((term) => ({ content: { $regex: escapeRegex(term), $options: "i" } })) }
      : scopeFilter;
    const lexicalCandidates = await this.memories.find(lexicalFilter).sort({ createdAt: -1 }).limit(300).toArray();
    const semanticCandidates = queryEmbedding && embeddingModel
      ? await this.memories.find({ ...scopeFilter, embeddingModel, embedding: { $exists: true } }).sort({ updatedAt: -1 }).limit(300).toArray()
      : [];
    const candidates = [...new Map([...lexicalCandidates, ...semanticCandidates].map((item) => [item.id, item])).values()];
    if (!terms.length && !queryEmbedding) return candidates.slice(0, Math.min(Math.max(limit, 1), 25));
    const phrase = query.toLowerCase().trim();
    const ranked = candidates.map((memory) => {
      const value = memory.content.toLowerCase();
      const matches = terms.filter((term) => value.includes(term)).length;
      const recencyDays = Math.max(0, (Date.now() - memory.updatedAt.getTime()) / 86_400_000);
      const recency = 1 / (1 + recencyDays / 45);
      const phraseBoost = phrase.length > 3 && value.includes(phrase) ? 2 : 0;
      const lexical = matches / terms.length * 5 + phraseBoost;
      const vector = queryEmbedding && embeddingModel && memory.embeddingModel === embeddingModel && memory.embedding?.length === queryEmbedding.length
        ? cosineSimilarity(queryEmbedding, memory.embedding)
        : 0;
      return { memory, score: lexical + Math.max(0, vector) * 4 + recency * 0.35 + memory.confidence * 0.15 };
    }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
    return ranked.slice(0, Math.min(Math.max(limit, 1), 25)).map((item) => item.memory);
  }


  async correctMemory(id: string, content: string, embedding?: number[], embeddingModel?: string) {
    const result = await this.memories.updateOne({ id }, { $set: { content: content.slice(0, 2000), embedding, embeddingModel, updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }
  async pinMemory(id: string, pinned: boolean) {
    const result = await this.memories.updateOne({ id }, { $set: { pinned, updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }
  async exportMemories() {
    return this.memories.find({}).sort({ scopeChatId: 1, createdAt: -1 }).limit(5000).toArray();
  }
  async wipeMemories() {
    const [memories, proposals] = await Promise.all([this.memories.deleteMany({}), this.proposals.deleteMany({})]);
    return { memories: memories.deletedCount, proposals: proposals.deletedCount };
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


  async upsertContact(input: Omit<ContactRecord, "updatedAt">) {
    await this.contacts.updateOne({ chatId: input.chatId }, { $set: { ...input, updatedAt: new Date() } }, { upsert: true });
    return this.contacts.findOne({ chatId: input.chatId });
  }
  async touchContactMetadata(chatId: string, displayName: string, whatsappNumber: string) {
    const now = new Date();
    await this.contacts.updateOne(
      { chatId },
      {
        $set: { displayName, whatsappNumber, lastInteractionAt: now, updatedAt: now },
        $setOnInsert: { aliases: [], relationship: "", preferences: [], openLoops: [], notes: [] },
      },
      { upsert: true },
    );
    return this.contacts.findOne({ chatId });
  }
  async getContact(chatId: string) { return this.contacts.findOne({ chatId }); }
  async searchContacts(query: string, limit = 10) {
    const terms = query.trim().split(/\\s+/).filter(Boolean).slice(0, 6);
    if (!terms.length) return [];
    return this.contacts.find({ $or: terms.flatMap((term) => {
      const pattern = { $regex: escapeRegex(term), $options: "i" };
      return [{ displayName: pattern }, { aliases: pattern }, { relationship: pattern }, { notes: pattern }];
    }) }).sort({ updatedAt: -1 }).limit(Math.min(Math.max(limit, 1), 20)).toArray();
  }
  async proposeMemory(content: string, kind: string, scopeChatId: string | null, sourceChatId: string, sourceMessageId?: string, confidence = 0.65) {
    const id = "mp_" + randomUUID().slice(0, 12);
    await this.proposals.insertOne({ id, content, kind, scopeChatId, sourceChatId, sourceMessageId, confidence: Math.max(0, Math.min(1, confidence)), status: "pending", createdAt: new Date() });
    return id;
  }
  async listMemoryProposals(isSelfChat: boolean, chatId: string, limit = 20) {
    return this.proposals.find({ status: "pending", ...(isSelfChat ? {} : { scopeChatId: chatId }) }).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 30)).toArray();
  }
  async getMemoryProposal(id: string) { return this.proposals.findOne({ id, status: "pending" }); }

  async reviewMemoryProposal(id: string, decision: "approve" | "reject", embedding?: number[], embeddingModel?: string) {
    const proposal = await this.proposals.findOneAndUpdate(
      { id, status: "pending" },
      { $set: { status: "reviewing" } },
      { returnDocument: "after" },
    );
    if (!proposal) return false;
    try {
      if (decision === "approve") await this.remember(proposal.content, proposal.kind, proposal.scopeChatId, proposal.sourceChatId, proposal.sourceMessageId, embedding, embeddingModel);
      await this.proposals.updateOne({ id, status: "reviewing" }, { $set: { status: decision === "approve" ? "approved" : "rejected", reviewedAt: new Date() } });
      return true;
    } catch (error) {
      await this.proposals.updateOne({ id, status: "reviewing" }, { $set: { status: "pending" } });
      throw error;
    }
  }

  async createResearchJob(prompt: string, sourceUrls: string[]) {
    const id = "r_" + randomUUID().slice(0, 12);
    const now = new Date();
    await this.jobs.insertOne({ id, prompt, sourceUrls: sourceUrls.slice(0, 5), status: "pending", createdAt: now, updatedAt: now });
    return id;
  }
  async listResearchJobs(limit = 10) {
    return this.jobs.find({}).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 20)).toArray();
  }
  async cancelResearchJob(id: string) {
    const result = await this.jobs.updateOne({ id, status: { $in: ["pending", "running"] } }, { $set: { status: "cancelled", updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async pendingResearchNotifications() {
    return this.jobs.find({ status: { $in: ["completed", "failed"] }, notifiedAt: { $exists: false } }).sort({ completedAt: 1 }).limit(10).toArray();
  }
  async markResearchJobNotified(id: string) {
    await this.jobs.updateOne({ id, status: { $in: ["completed", "failed"] }, notifiedAt: { $exists: false } }, { $set: { notifiedAt: new Date() } });
  }

  async recoverStaleResearchJobs(staleAfterMs = 10 * 60_000) {
    const cutoff = new Date(Date.now() - staleAfterMs);
    const result = await this.jobs.updateMany(
      { status: "running", updatedAt: { $lt: cutoff } },
      { $set: { status: "pending", updatedAt: new Date() } },
    );
    return result.modifiedCount;
  }

  async claimResearchJob() {
    return this.jobs.findOneAndUpdate({ status: "pending" }, { $set: { status: "running", updatedAt: new Date() } }, { sort: { createdAt: 1 }, returnDocument: "after" });
  }
  async isResearchJobRunning(id: string) {
    return Boolean(await this.jobs.findOne({ id, status: "running" }, { projection: { id: 1 } }));
  }
  async completeResearchJob(id: string, result: string) {
    const updated = await this.jobs.updateOne({ id, status: "running" }, { $set: { status: "completed", result, updatedAt: new Date(), completedAt: new Date() } });
    return updated.modifiedCount > 0;
  }
  async failResearchJob(id: string, error: string) {
    await this.jobs.updateOne({ id, status: "running" }, { $set: { status: "failed", error: error.slice(0, 1000), updatedAt: new Date(), completedAt: new Date() } });
  }

  async recordAction(action: string, summary: string, targetChatId: string | undefined, outcome: AuditRecord["outcome"]) {
    await this.audit.insertOne({ id: randomUUID(), actor: "owner", action, summary: summary.slice(0, 1000), targetChatId, outcome, createdAt: new Date() });
  }
  async recentActions(limit = 10) {
    return this.audit.find({}).sort({ createdAt: -1 }).limit(Math.min(Math.max(limit, 1), 30)).toArray();
  }

  async createTask(title: string, dueAt: Date | null, notes: string, sourceChatId: string, recurrence?: "daily" | "weekly" | "weekdays") {
    const id = "t_" + randomUUID().slice(0, 12);
    await this.tasks.insertOne({ id, title, dueAt, notes, sourceChatId, recurrence, status: "open", createdAt: new Date() });
    return id;
  }

  async listTasks(limit = 20) {
    return this.tasks.find({ status: "open" }).sort({ dueAt: 1, createdAt: -1 }).limit(Math.min(limit, 50)).toArray();
  }


  async dueTasks(now = new Date()) {
    return this.tasks.find({ status: "open", dueAt: { $lte: now }, remindedAt: { $exists: false } })
      .sort({ dueAt: 1 }).limit(25).toArray();
  }

  async markTaskReminded(id: string, deliveredDueAt: Date | null) {
    if (!deliveredDueAt) return;
    const occurrence = { id, status: "open" as const, dueAt: deliveredDueAt, remindedAt: { $exists: false } };
    const task = await this.tasks.findOne(occurrence);
    if (!task) return;
    if (!task.recurrence || !task.dueAt) {
      await this.tasks.updateOne(occurrence, { $set: { remindedAt: new Date() } });
      return;
    }
    const next = new Date(task.dueAt);
    do {
      next.setUTCDate(next.getUTCDate() + (task.recurrence === "weekly" ? 7 : 1));
      if (task.recurrence === "weekdays" && [0, 6].includes(next.getUTCDay())) next.setUTCDate(next.getUTCDate() + (next.getUTCDay() === 6 ? 2 : 1));
    } while (next <= new Date());
    await this.tasks.updateOne(occurrence, { $set: { dueAt: next }, $unset: { remindedAt: "" } });
  }

  async snoozeTask(id: string, dueAt: Date) {
    const result = await this.tasks.updateOne({ id, status: "open" }, { $set: { dueAt, updatedAt: new Date() }, $unset: { remindedAt: "" } });
    return result.modifiedCount > 0;
  }

  async cancelTask(id: string) {
    const result = await this.tasks.updateOne({ id, status: "open" }, { $set: { status: "cancelled", completedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async completeTask(id: string) {
    const result = await this.tasks.updateOne({ id, status: "open" }, { $set: { status: "completed", completedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  async close() {
    await this.client.close();
  }
}
