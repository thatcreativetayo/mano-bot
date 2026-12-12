import whatsappWeb, { type Message } from "whatsapp-web.js";
import { existsSync } from "node:fs";
import qrcode from "qrcode-terminal";
import type { Env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import type { IncomingContext, GroupInfo } from "./types.js";

const { Client, LocalAuth } = whatsappWeb;
const macChromePath =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function splitWhatsAppText(text: string, limit = 3500): string[] {
  if (!text) return [""];
  const chunks: string[] = [];
  let offset = 0;

  while (offset < text.length) {
    let end = Math.min(offset + limit, text.length);
    if (end < text.length) {
      const window = text.slice(offset, end);
      const paragraphBreak = window.lastIndexOf("\n\n");
      const lineBreak = window.lastIndexOf("\n");
      const wordBreak = window.lastIndexOf(" ");
      const boundary = Math.max(paragraphBreak + 2, lineBreak + 1, wordBreak + 1);
      if (boundary > Math.floor(limit * 0.6)) end = offset + boundary;
      if (end < text.length && end > offset && /[\uD800-\uDBFF]/.test(text[end - 1]!)) end -= 1;
    }
    chunks.push(text.slice(offset, end));
    offset = end;
  }

  return chunks;
}

function resolveBrowserPath(configuredPath?: string) {
  if (configuredPath) return configuredPath;
  if (process.platform === "darwin" && existsSync(macChromePath)) {
    return macChromePath;
  }
  return undefined;
}

export type WhatsappEvents = {
  onMessage: (
    context: IncomingContext,
    raw: Message,
    group?: GroupInfo,
  ) => Promise<void>;
  onStatus: (status: string) => void;
};
export class WhatsappClientService {
  private client: InstanceType<typeof Client>;
  private seen = new Map<string, number>();
  private status = "starting";
  private ready = false;
  private stopping = false;
  private reconnectTimer?: NodeJS.Timeout;
  private replyInFlight = 0;
  private botMessageIds = new Set<string>();
  constructor(
    private env: Env,
    private events: WhatsappEvents,
  ) {
    this.client = new Client({
      authStrategy: new LocalAuth({
        dataPath: env.WHATSAPP_SESSION_DIR,
        clientId: "mano",
      }),
      puppeteer: {
        headless: env.PUPPETEER_HEADLESS,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
        executablePath: resolveBrowserPath(env.PUPPETEER_EXECUTABLE_PATH),
      },
      takeoverOnConflict: true,
      qrMaxRetries: 5,
    });
    this.bind();
  }
  getStatus() {
    return this.status;
  }
  getRawClient() {
    return this.client;
  }
  async initialize() {
    this.setStatus("connecting");
    await this.client.initialize();
  }
  async shutdown() {
    this.stopping = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    await this.client.destroy();
    this.ready = false;
    this.setStatus("stopped");
  }
  private setStatus(status: string) {
    this.status = status;
    this.events.onStatus(status);
    logger.info({ status }, "WhatsApp connection status");
  }
  private bind() {
    this.client.on("qr", (qr) => {
      this.setStatus("awaiting_qr");
      console.log("\nScan this WhatsApp QR code:\n");
      qrcode.generate(qr, { small: true });
    });
    this.client.on("loading_screen", (percent, message) => {
      // whatsapp-web.js often emits loading_screen again after `ready`
      // while chats sync. That must not flip the client back to "not ready".
      if (this.ready) {
        logger.debug({ percent, message }, "WhatsApp sync after ready");
        return;
      }
      this.setStatus(`loading (${percent}%): ${message}`);
    });
    this.client.on("authenticated", () => this.setStatus("authenticated"));
    this.client.on("auth_failure", (message) => {
      logger.error({ message }, "WhatsApp authentication failed");
      this.ready = false;
      this.setStatus("auth_failure");
    });
    this.client.on("ready", () => {
      this.ready = true;
      this.setStatus("ready");
    });
    this.client.on("disconnected", (reason) => {
      logger.warn({ reason }, "WhatsApp disconnected");
      this.ready = false;
      this.setStatus(`disconnected: ${reason}`);
      if (!this.stopping && reason !== "LOGOUT") this.scheduleReconnect();
    });
    this.client.on("message", (message) => {
      // Incoming messages are gated by the sender allow-list in index.ts.
      void this.handleMessage(message).catch((error) => {
        logger.error({ err: error }, "Failed to handle incoming message");
      });
    });
    this.client.on("message_create", (message) => {
      if (!message.fromMe || this.replyInFlight) {
        return;
      }
      void this.handleMessage(message).catch((error) => {
        logger.error({ err: error }, "Failed to handle owner message");
      });
    });
  }
  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = undefined;
      try {
        await this.client.destroy();
        await this.initialize();
      } catch (error) {
        logger.error({ err: error }, "WhatsApp reconnect failed");
        this.scheduleReconnect();
      }
    }, 5_000);
  }
  private async handleMessage(message: Message) {
    const id = message.id._serialized;
    if (this.botMessageIds.has(id) || this.isDuplicate(id)) return;
    const chat = await message.getChat();
    const isGroup = chat.isGroup;
    const myId = this.client.info?.wid._serialized;
    const isSelfChat = this.isSelfChat(message);
    const mentionedIds = message.mentionedIds ?? [];
    let isReplyToBot = false;
    if (message.hasQuotedMsg) {
      try {
        isReplyToBot = (await message.getQuotedMessage()).fromMe;
      } catch {
        /* quote is no longer available */
      }
    }
    const senderId =
      message.author ?? (message.fromMe ? myId : message.from) ?? message.from;
    // For outgoing messages, WhatsApp keeps `from` as the linked account and
    // `to` as the actual DM/group. Commands must target the latter.
    const chatId = message.fromMe ? message.to : message.from;
    const context: IncomingContext = {
      id,
      chatId,
      senderId,
      body: message.body?.trim() ?? "",
      isGroup,
      isMentioned: Boolean(myId && mentionedIds.includes(myId)),
      isReplyToBot,
      hasMedia: message.hasMedia,
      fromMe: message.fromMe,
      isSelfChat,
    };
    let group: GroupInfo | undefined;
    if (isGroup) {
      const metadata = chat as import("whatsapp-web.js").GroupChat;
      group = {
        name: metadata.name,
        participantIds: metadata.participants.map((p) => p.id._serialized),
        adminIds: metadata.participants
          .filter((p) => p.isAdmin || p.isSuperAdmin)
          .map((p) => p.id._serialized),
        size: metadata.participants.length,
      };
    }
    await this.events.onMessage(context, message, group);
  }
  private isDuplicate(id: string) {
    const now = Date.now();
    for (const [key, value] of this.seen)
      if (now - value > 60 * 60_000) this.seen.delete(key);
    if (this.seen.has(id)) return true;
    this.seen.set(id, now);
    return false;
  }
  private isSelfChat(message: Message) {
    const ownId = this.client.info?.wid._serialized;
    return Boolean(ownId && message.from === ownId && message.to === ownId);
  }
  isReady() {
    return this.ready && Boolean(this.client.info?.wid?._serialized);
  }
  async sendToSelf(text: string) {
    const selfId = this.client.info?.wid?._serialized;
    if (!selfId || this.status !== "ready") throw new Error("WhatsApp is not ready to deliver a reminder.");
    this.replyInFlight += 1;
    try {
      for (const chunk of splitWhatsAppText(text)) {
        const sent = await this.client.sendMessage(selfId, chunk);
        this.botMessageIds.add(sent.id._serialized);
      }
    } finally {
      this.replyInFlight -= 1;
    }
  }
  async reply(
    message: Message,
    text: string,
    options?: { mentions?: string[] },
  ) {
    this.replyInFlight += 1;
    try {
      const chunks = splitWhatsAppText(text);
      const chatId = message.fromMe ? message.to : message.from;
      const first = message.fromMe
        ? await this.client.sendMessage(chatId, chunks[0]!, options?.mentions ? { mentions: options.mentions } : undefined)
        : await message.reply(
            chunks[0]!,
            undefined,
            options?.mentions ? { mentions: options.mentions } : undefined,
          );
      this.botMessageIds.add(first.id._serialized);
      for (const chunk of chunks.slice(1)) {
        const next = await this.client.sendMessage(chatId, chunk);
        this.botMessageIds.add(next.id._serialized);
      }
    } finally {
      this.replyInFlight -= 1;
    }
  }
}
