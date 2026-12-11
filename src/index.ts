import { loadEnv } from "./config/env.js";
import { Store } from "./database/client.js";
import { OpenRouter } from "./ai/openrouter.js";
import { Cooldowns } from "./services/cooldown.js";
import { isAllowedSender } from "./services/permissions.js";
import { parseCommand } from "./commands/parser.js";
import { executeCommand } from "./commands/registry.js";
import { WhatsappClientService } from "./whatsapp/client.js";
import { createServer } from "./server/app.js";
import { logger } from "./utils/logger.js";
import { ReminderScheduler } from "./services/reminders.js";
import { ResearchScheduler } from "./services/research.js";

const env = loadEnv(),
  startedAt = Date.now(),
  store = new Store(env.MONGODB_URI, env.MONGODB_DATABASE),
  ai = new OpenRouter(env, store),
  cooldowns = new Cooldowns();
try {
  await store.connect();
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Unknown MongoDB error";
  const hint = message.includes("bad auth")
    ? "Check the Atlas database username/password and URL-encode special characters in the password."
    : message.includes("querySrv") || message.includes("ENOTFOUND")
      ? "Check the Atlas cluster hostname and your DNS/network connection."
      : "Check MONGODB_URI, Atlas network access, and database availability.";
  logger.fatal({ message, hint }, "Unable to connect to MongoDB");
  process.exit(1);
}
let whatsapp: WhatsappClientService;
whatsapp = new WhatsappClientService(env, {
  onStatus: () => undefined,
  onMessage: async (message, raw, group) => {
    if (!message.body && !(message.isSelfChat && message.hasMedia)) return;
    const senderAllowed =
      message.fromMe ||
      (message.isGroup &&
        (env.ALLOWED_GROUPS.length === 0 ||
          env.ALLOWED_GROUPS.includes(message.chatId)) &&
        (await isAllowedSender(
          whatsapp.getRawClient(),
          message.senderId,
          env.ALLOWED_USERS,
        )));
    if (!senderAllowed) {
      logger.debug(
        { senderId: message.senderId, chatId: message.chatId },
        "Ignored message from unlisted sender",
      );
      return;
    }
    const command = parseCommand(message.body, env.COMMAND_PREFIX);
    const invoked = Boolean(
      command ||
      message.isSelfChat ||
      message.isMentioned ||
      message.isReplyToBot ||
      env.BOT_TRIGGERS.some((trigger) =>
        message.body.toLowerCase().startsWith(trigger.toLowerCase()),
      ),
    );
    if (!invoked) return;
    const reply = (text: string, options?: { mentions?: string[] }) =>
      whatsapp.reply(raw, text.slice(0, 4000), options);
    if (command) {
      try {
        const handled = await executeCommand(command.name, command.args, {
          message,
          group,
          reply,
          ai,
          store,
          env,
          cooldowns,
          status: () => whatsapp.getStatus(),
          client: whatsapp.getRawClient(),
          raw,
        });
        if (!handled)
          await reply(`Unknown command. Use ${env.COMMAND_PREFIX}help.`);
      } catch (error) {
        const detail =
          error instanceof Error ? error.message : "Unknown command error";
        logger.warn(
          { detail, command: command.name },
          "Command denied or failed",
        );
        await reply(`Command not completed: ${detail}`);
      }
      return;
    }
    const prompt = message.isGroup
      ? message.body.replace(
          new RegExp(
            `^(${env.BOT_TRIGGERS.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})[,,:]?\\s*`,
            "i",
          ),
          "",
        )
      : message.body;
    if (prompt || (message.isSelfChat && message.hasMedia)) {
      let image: { mimetype: string; data: string } | undefined;
      const viewOnce = (raw as typeof raw & { isViewOnce?: boolean }).isViewOnce;
      if (viewOnce) {
        await reply("I do not access or process view-once media.");
        return;
      }
      if (message.isSelfChat && message.hasMedia && raw.type !== "image") {
        await reply("I can currently inspect images only. Document, audio, and video processing are not wired up yet.");
        return;
      }
      if (message.isSelfChat && message.hasMedia && raw.type === "image") {
        const downloaded = await raw.downloadMedia();
        if (downloaded?.mimetype.startsWith("image/") && downloaded.data.length <= 6_000_000) {
          image = { mimetype: downloaded.mimetype, data: downloaded.data };
        } else if (downloaded) {
          await reply("That image is too large to process. The current limit is approximately 4.5 MB.");
          return;
        }
      }
      const userPrompt = prompt || (image ? "" : "I sent an attachment. Can you inspect it?");
      await reply(await ai.ask(message.chatId, userPrompt, message.isSelfChat, message.fromMe, { client: whatsapp.getRawClient(), message, raw, group }, image));
    }
  },
});
const reminders = new ReminderScheduler(store, (text) => whatsapp.sendToSelf(text), env.OWNER_TIMEZONE);
const research = new ResearchScheduler(env, store, (text) => whatsapp.sendToSelf(text));
reminders.start();
research.start();
const server = createServer(env, () => whatsapp.getStatus(), startedAt);
await server.listen({ port: env.PORT, host: "127.0.0.1" });
logger.info({ port: env.PORT }, "Health endpoint started");
await whatsapp.initialize();
const stop = async () => {
  logger.info("Shutting down");
  reminders.stop();
  research.stop();
  await whatsapp.shutdown();
  await server.close();
  store.close();
  process.exit(0);
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
