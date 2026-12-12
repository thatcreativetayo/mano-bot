import type { OpenRouter } from "../ai/openrouter.js";
import type { Store } from "../database/client.js";
import type { Env } from "../config/env.js";
import type { Cooldowns } from "../services/cooldown.js";
import type { GroupInfo, IncomingContext } from "../whatsapp/types.js";
import { PermissionService } from "../services/permissions.js";
import type { Message } from "whatsapp-web.js";
import { findAction, namespaceActions } from "../whatsapp/actions/registry.js";
import { ActionExecutor } from "../whatsapp/actions/executor.js";
import type { Action, ActionContext } from "../whatsapp/actions/types.js";
export type CommandContext = {
  message: IncomingContext;
  group?: GroupInfo;
  reply: (text: string, options?: { mentions?: string[] }) => Promise<void>;
  ai: OpenRouter;
  store: Store;
  env: Env;
  cooldowns: Cooldowns;
  status: () => string;
  client: import("whatsapp-web.js").Client;
  raw: Message;
};
const permissions = new PermissionService();
const actionExecutor = new ActionExecutor();
export function cancelPendingActions() { actionExecutor.cancelAll(); }

async function requireGroupAdmin(ctx: CommandContext) {
  const chat = await ctx.client.getChatById(ctx.message.chatId);
  if (!chat.isGroup) throw new Error("This command can only run in a group.");
  const result = await permissions.groupPermission(
    ctx.client,
    chat as import("whatsapp-web.js").GroupChat,
    ctx.message.senderId,
  );
  if (!result.allowed)
    throw new Error(
      result.reason ?? "Group administrator permission was denied.",
    );
  return result;
}

async function authorizeAction(ctx: CommandContext, action: Action) {
  if (action.risk !== "read") {
    const settings = await ctx.store.getOwnerSettings({ commandPrefix: ctx.env.COMMAND_PREFIX, wakeWord: "mano", timezone: ctx.env.OWNER_TIMEZONE });
    if (settings.outboundPaused || settings.mode === "quiet" || settings.mode === "offline") throw new Error("MANO's outbound lock or current mode blocks write actions.");
  }
  if (action.namespace === "group" && action.risk !== "read") {
    await requireGroupAdmin(ctx);
  }
}

export async function executeAgentAction(
  actionId: string,
  args: string,
  context: ActionContext,
  targetChatId: string | undefined,
  store: Store,
  env: Env,
): Promise<string> {
  const [namespace, name] = actionId.split(".");
  if (!namespace || !name) throw new Error("Action ID must be a registered namespace.action pair.");
  const action = findAction(namespace, name);
  if (!action) throw new Error("Unknown WhatsApp action: " + actionId);

  let actionContext = context;
  if (targetChatId) {
    const cachedChats = await context.client.getChats();
    const target = cachedChats.find((chat) => chat.id._serialized === targetChatId);
    if (!target) throw new Error("Target chat ID must match an existing WhatsApp chat returned by MANO.");
    let group: GroupInfo | undefined;
    if (target.isGroup) {
      const metadata = target as import("whatsapp-web.js").GroupChat;
      group = {
        name: metadata.name,
        participantIds: metadata.participants.map((p) => p.id._serialized),
        adminIds: metadata.participants.filter((p) => p.isAdmin || p.isSuperAdmin).map((p) => p.id._serialized),
        size: metadata.participants.length,
      };
    }
    actionContext = {
      ...context,
      message: { ...context.message, chatId: targetChatId, isGroup: target.isGroup },
      group,
    };
  }

  if (action.namespace === "group" && !actionContext.message.isGroup) {
    throw new Error("Group actions require targetChatId for a WhatsApp group.");
  }

  const authorize = async () => {
    if (action.risk !== "read") {
      const settings = await store.getOwnerSettings({ commandPrefix: env.COMMAND_PREFIX, wakeWord: "mano", timezone: env.OWNER_TIMEZONE });
      if (settings.outboundPaused || settings.mode === "quiet" || settings.mode === "offline") throw new Error("MANO's outbound lock or current mode blocks write actions.");
    }
    if (action.namespace !== "group" || action.risk === "read") return;
    const chat = await actionContext.client.getChatById(actionContext.message.chatId);
    if (!chat.isGroup) throw new Error("Group actions can only run inside a group.");
    const result = await permissions.groupPermission(
      actionContext.client,
      chat as import("whatsapp-web.js").GroupChat,
      actionContext.message.senderId,
    );
    if (!result.allowed) throw new Error(result.reason ?? "Group administrator permission was denied.");
  };
  return actionExecutor.execute(action, actionContext, args, authorize, context.message.chatId, targetChatId ? "Target: " + targetChatId + "; " + args : args, action.risk !== "read");
}

export async function executeCommand(
  name: string,
  args: string,
  ctx: CommandContext,
): Promise<boolean> {
  const p = ctx.env.COMMAND_PREFIX;
  const help = `Core: ${p}help, ${p}ping, ${p}info, ${p}status, ${p}mode, ${p}pause, ${p}resume, ${p}prefix, ${p}wake, ${p}tz, ${p}whoami, ${p}confirm <token>\nChats: ${p}chats, ${p}summary, ${p}contact, ${p}loops, ${p}watch\nDrafts: ${p}draft <target> | <instruction>, ${p}revise <id> <instruction>, ${p}send <id>, ${p}cancel <id>\nMemory: ${p}remember, ${p}forget, ${p}mem inbox|search|accept|reject|correct|pin|unpin|export|wipe\nTasks/research: ${p}ask, ${p}task, ${p}research, ${p}job\nGroups: ${p}group mode quiet|on_mention|assist; ${p}group info/members/admins\nNamespaces: ${[...new Set(namespaceActions().map((action) => action.namespace))].join(", ")}`;
  if (name === "menu") {
    const prefix = ctx.env.COMMAND_PREFIX;
    const brand = [
      "╭━━━━━━━━━━━━━━━━━━━━━━╮",
      "       ✦  M A N O  ✦",
      "   your personal WhatsApp AI",
      "╰━━━━━━━━━━━━━━━━━━━━━━╯",
      "",
      "⌁  welcome. here's your control map.",
      "Type a command exactly as shown. Replace words in <angle brackets> with your own values.",
      "",
      "〔 START HERE 〕",
      `${prefix}menu   — this full menu`,
      `${prefix}help   — quick command guide`,
      `${prefix}ask <question>   — talk to MANO`,
      `${prefix}ai <question>   — same as ask`,
      `${prefix}ping   — check if MANO is awake`,
      `${prefix}help [namespace]   — command help`,
      `${prefix}capabilities [namespace]   — list registered actions`,
      `${prefix}search <terms>   — find an action`,
      `${prefix}model   — show the active AI model`,
      "",
      "〔 CORE & CONTROL 〕",
      [`${prefix}status`, `${prefix}info`, `${prefix}mode assistant|command|quiet|offline`, `${prefix}pause`, `${prefix}resume`, `${prefix}prefix <symbol>`, `${prefix}wake <word>`, `${prefix}tz <timezone>`, `${prefix}whoami`, `${prefix}confirm <token>`, `${prefix}clear`, `${prefix}summarize`, `${prefix}translate <language> <text>`].join("\n"),
      "",
      "〔 CHATS & PEOPLE 〕",
      [`${prefix}chats [search]`, `${prefix}summary <chat> [last 2d]`, `${prefix}contact <name>`, `${prefix}loops <name>`, `${prefix}watch <chat> on|off`].join("\n"),
      "",
      "〔 DRAFTS & REPLIES 〕",
      [`${prefix}draft <chat> | <instruction>`, `${prefix}revise <id> <instruction>`, `${prefix}send <id>`, `${prefix}cancel <id>`, `${prefix}reply confirm|off|pause|resume <DM>`, `${prefix}reply pending`, `${prefix}reply approve|reject <id>`].join("\n"),
      "",
      "〔 MEMORY 〕",
      [`${prefix}remember <fact>`, `${prefix}forget <fact>`, `${prefix}mem inbox|search|accept|reject|correct|pin|unpin|export|wipe`].join("\n"),
      "",
      "〔 TASKS & RESEARCH 〕",
      [`${prefix}task list`, `${prefix}task add <title> [| due time]`, `${prefix}task done|cancel <id>`, `${prefix}task snooze <id> | <time>`, `${prefix}remind <time> | <reminder>`, `${prefix}research <question> [| URLs]`, `${prefix}job list|cancel <id>`].join("\n"),
      "",
      "〔 GROUP TOOLS 〕",
      [`${prefix}group mode quiet|on_mention|assist`, `${prefix}group info`, `${prefix}group members`, `${prefix}group admins`, `${prefix}rules`, `${prefix}setrules <text>`, `${prefix}everyone [message]`].join("\n"),
      "",
      "〔 ACTION NAMESPACES 〕",
    ];
    const namespaces = [...new Set(namespaceActions().map((action) => action.namespace))].sort();
    for (const namespace of namespaces) {
      const entries = namespaceActions(namespace);
      brand.push("", `✧ ${namespace.toUpperCase()}  ·  ${entries.length} actions`);
      for (const action of entries) {
        brand.push(`  • ${action.usage.replaceAll("!", prefix)}`, `    ${action.description}`);
      }
    }
    brand.push(
      "",
      "〔 HOW TO USE NAMESPACES 〕",
      `${prefix}<namespace> <action> [details]`,
      `Example: ${prefix}chat info`,
      `Example: ${prefix}msg react ❤️`,
      `Example: ${prefix}group info`,
      "",
      "⌘  SAFETY NOTES",
      "• Read-only actions run immediately.",
      "• Sensitive/destructive actions show a preview and require a confirmation token.",
      "• Group-management actions may require you to be a group admin.",
      "• Private tasks, memory and contact dossiers belong in your self-chat.",
      "",
      `Need one command? Use ${prefix}help <namespace>.`,
      "Made to make your WhatsApp feel a little more organised.  ✦",
    );
    const output = brand.join("\n");
    await ctx.reply(output.length > 12000 ? output.slice(0, 11900) + "\n… menu shortened; use !help <namespace> for details." : output);
    return true;
  }
  if (name === "help") {
    const namespace = args.trim();
    if (namespace) {
      const items = namespaceActions(namespace);
      if (items.length) {
        await ctx.reply(
          items
            .map((action) => `${action.usage.replaceAll("!", ctx.env.COMMAND_PREFIX)} — ${action.description}`)
            .join("\n"),
        );
        return true;
      }
    }
    await ctx.reply(help);
    return true;
  }
  if (name === "ping") {
    await ctx.reply("pong");
    return true;
  }
  if (name === "info") {
    await ctx.reply(
      `${ctx.env.BOT_NAME} — AI assistant using ${ctx.env.OPENROUTER_MODEL}`,
    );
    return true;
  }
  if (name === "model") {
    await ctx.reply(ctx.env.OPENROUTER_MODEL);
    return true;
  }
  if (name === "status") {
    if (!args.trim()) {
      await ctx.reply(ctx.status());
    } else if (args.trim().startsWith("text")) {
      await ctx.reply(
        "Profile About updates are unavailable in this WhatsApp Web build: its runtime no longer exposes the method advertised by whatsapp-web.js. No change was made.",
      );
    } else {
      await ctx.reply("Usage: !status (connection status)");
    }
    return true;
  }
  if (name === "debug" && args.trim() === "permissions") {
    const chat = await ctx.client.getChatById(ctx.message.chatId);
    if (!chat.isGroup) {
      await ctx.reply(
        `Chat ID: ${ctx.message.chatId}\nSender ID: ${ctx.message.senderId}\nThis is not a group.`,
      );
      return true;
    }
    const permission = await permissions.groupPermission(
      ctx.client,
      chat as import("whatsapp-web.js").GroupChat,
      ctx.message.senderId,
    );
    await ctx.reply(
      [
        `Chat ID: ${permission.chatId}`,
        `Sender ID: ${ctx.message.senderId}`,
        `Normalized sender: ${permission.sender.user}@${permission.sender.server || "unknown"}`,
        "Chat is group: yes",
        `Sender participant: ${permission.senderIsParticipant}`,
        `Sender group admin: ${permission.senderIsAdmin}`,
        `Sender group owner: ${permission.senderIsOwner}`,
        `Command sent by linked account: ${ctx.message.fromMe}`,
        `Linked account group owner: ${permission.botIsOwner}`,
        `Bot participant: ${permission.botIsParticipant}`,
        `Bot group admin: ${permission.botIsAdmin}`,
        `Resolution: ${permission.allowed ? "allowed" : "denied"}`,
        permission.reason ? `Reason: ${permission.reason}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return true;
  }
  if (name === "capabilities") {
    const available = namespaceActions(args.trim() || undefined);
    await ctx.reply(
      available.length
        ? available.map((action) => `${action.id} [${action.risk}]`).join("\n")
        : "No actions found for that namespace.",
    );
    return true;
  }
  if (name === "search") {
    const query = args.trim().toLowerCase();
    if (!query) {
      await ctx.reply("Usage: !search <command, action, or description>");
      return true;
    }
    const matches = namespaceActions().filter((action) =>
      `${action.id} ${action.description} ${action.usage}`
        .toLowerCase()
        .includes(query),
    );
    await ctx.reply(
      matches.length
        ? matches
            .map((action) => `${action.usage} — ${action.description}`)
            .join("\n")
        : "No matching actions.",
    );
    return true;
  }
  if (name === "confirm") {
    const token = args.trim();
    if (!token) throw new Error("Usage: .confirm <confirmation-token>");
    const result = await actionExecutor.confirm(
      {
        client: ctx.client,
        message: ctx.message,
        raw: ctx.raw,
        group: ctx.group,
      },
      token,
      (action, pendingContext, confirmerContext) => authorizeAction({
        ...ctx,
        message: { ...pendingContext.message, senderId: confirmerContext.message.senderId },
        group: pendingContext.group,
        client: pendingContext.client,
        raw: pendingContext.raw,
      }, action),
    );
    await ctx.reply(result);
    return true;
  }
  const [subcommand, ...subArgs] = args.trim().split(/\s+/);
  const action = subcommand
    ? findAction(name, subcommand.toLowerCase())
    : undefined;
  if (action) {
    const result = await actionExecutor.execute(
      action,
      {
        client: ctx.client,
        message: ctx.message,
        raw: ctx.raw,
        group: ctx.group,
      },
      subArgs.join(" "),
      () => authorizeAction(ctx, action),
    );
    await ctx.reply(result);
    return true;
  }
  if (name === "clear") {
    await ctx.store.clear(ctx.message.chatId);
    await ctx.reply("Conversation context cleared.");
    return true;
  }
  if (name === "ai" || name === "ask") {
    if (!args)
      await ctx.reply(`Usage: ${ctx.env.COMMAND_PREFIX}${name} <question>`);
    else await ctx.reply(await ctx.ai.ask(ctx.message.chatId, args, ctx.message.isSelfChat, ctx.message.fromMe, { client: ctx.client, message: ctx.message, raw: ctx.raw, group: ctx.group }));
    return true;
  }
  if (name === "summarize") {
    await ctx.reply(
      await ctx.ai.ask(
        ctx.message.chatId,
        "Summarize the conversation context concisely in bullet points.",
        ctx.message.isSelfChat,
        ctx.message.fromMe,
        { client: ctx.client, message: ctx.message, raw: ctx.raw, group: ctx.group },
      ),
    );
    return true;
  }
  if (name === "translate") {
    const [language, ...text] = args.split(/\s+/);
    if (!language || !text.length)
      await ctx.reply(
        `Usage: ${ctx.env.COMMAND_PREFIX}translate <language> <text>`,
      );
    else
      await ctx.reply(
        await ctx.ai.ask(
          ctx.message.chatId,
          `Translate into ${language}: ${text.join(" ")}`,
          ctx.message.isSelfChat,
          ctx.message.fromMe,
          { client: ctx.client, message: ctx.message, raw: ctx.raw, group: ctx.group },
        ),
      );
    return true;
  }
  if (!ctx.message.isGroup) return false;
  if (name === "group") {
    if (!ctx.group) return false;
    await ctx.reply(
      `${ctx.group.name}\nMembers: ${ctx.group.size}\nAdmins: ${ctx.group.adminIds.length}`,
    );
    return true;
  }
  if (name === "members") {
    if (!ctx.group) return false;
    await ctx.reply(
      `Members (${ctx.group.size}):\n${ctx.group.participantIds.join("\n")}`,
    );
    return true;
  }
  if (name === "admins") {
    if (!ctx.group) return false;
    await ctx.reply(
      `Admins:\n${ctx.group.adminIds.join("\n") || "None detected"}`,
    );
    return true;
  }
  if (name === "rules") {
    await ctx.reply(
      (await ctx.store.getRules(ctx.message.chatId)) ?? "No group rules set.",
    );
    return true;
  }
  if (name === "setrules") {
    if (!args)
      await ctx.reply(`Usage: ${ctx.env.COMMAND_PREFIX}setrules <rules>`);
    else {
      await requireGroupAdmin(ctx);
      await ctx.store.setRules(ctx.message.chatId, args);
      await ctx.reply("Group rules saved.");
    }
    return true;
  }
  if (name === "everyone") {
    await requireGroupAdmin(ctx);
    const group = ctx.group;
    if (!group)
      throw new Error("Group metadata is unavailable. Try again shortly.");
    if (group.size > ctx.env.EVERYONE_GROUP_SIZE_LIMIT) {
      await ctx.reply(
        `This group exceeds the ${ctx.env.EVERYONE_GROUP_SIZE_LIMIT}-member safety limit.`,
      );
      return true;
    }
    const wait = ctx.cooldowns.take(
      `everyone:${ctx.message.chatId}`,
      ctx.env.EVERYONE_COOLDOWN_SECONDS,
    );
    if (wait) {
      await ctx.reply(`Please wait ${wait}s before mentioning everyone again.`);
      return true;
    }
    await ctx.reply(args || "Attention everyone", {
      mentions: group.participantIds,
    });
    return true;
  }
  return false;
}
