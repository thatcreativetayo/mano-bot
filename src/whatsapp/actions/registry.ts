import whatsappWeb from "whatsapp-web.js";
import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { Action } from "./types.js";

const { Poll, MessageMedia, ScheduledEvent } = whatsappWeb;
const lines = (values: string[]) => values.join("\n") || "None";
const currentChat = (ctx: Parameters<Action["execute"]>[0]) =>
  ctx.client.getChatById(ctx.message.chatId);
const groupChat = async (ctx: Parameters<Action["execute"]>[0]) => {
  const chat = await currentChat(ctx);
  if (!chat.isGroup)
    throw new Error("This command can only be used in a group.");
  return chat as import("whatsapp-web.js").GroupChat;
};
const splitList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const requireText = (value: string, usage: string) => {
  if (!value.trim()) throw new Error(`Usage: ${usage}`);
  return value.trim();
};
const targetAndText = (value: string, usage: string) => {
  const [target, ...body] = value.split("|");
  if (!target?.trim() || !body.join("|").trim())
    throw new Error(`Usage: ${usage}`);
  return { target: target.trim(), text: body.join("|").trim() };
};
const localFile = (value: string, usage: string) => {
  const filePath = requireText(value, usage);
  if (!isAbsolute(filePath) || !existsSync(filePath)) {
    throw new Error("Provide an existing absolute local file path.");
  }
  return filePath;
};

export const actions: Action[] = [
  {
    id: "group.info",
    namespace: "group",
    name: "info",
    description: "Show group metadata.",
    usage: "!group info",
    risk: "read",
    execute: async (ctx) => {
      const group = await groupChat(ctx);
      return [
        `Name: ${group.name}`,
        `ID: ${group.id._serialized}`,
        `Owner: ${group.owner?._serialized ?? "unknown"}`,
        `Created: ${group.createdAt?.toISOString() ?? "unknown"}`,
        `Members: ${group.participants.length}`,
        `Description: ${group.description || "(none)"}`,
      ].join("\n");
    },
  },
  {
    id: "group.members",
    namespace: "group",
    name: "members",
    description: "List participant IDs.",
    usage: "!group members",
    risk: "read",
    execute: async (ctx) =>
      lines((await groupChat(ctx)).participants.map((p) => p.id._serialized)),
  },
  {
    id: "group.admins",
    namespace: "group",
    name: "admins",
    description: "List group administrators.",
    usage: "!group admins",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await groupChat(ctx)).participants
          .filter((p) => p.isAdmin || p.isSuperAdmin)
          .map((p) => p.id._serialized),
      ),
  },
  {
    id: "group.invite",
    namespace: "group",
    name: "invite",
    description: "Get the group invite link.",
    usage: "!group invite",
    risk: "sensitive",
    execute: async (ctx) =>
      `https://chat.whatsapp.com/${await (await groupChat(ctx)).getInviteCode()}`,
  },
  {
    id: "group.name",
    namespace: "group",
    name: "name",
    description: "Change the group subject.",
    usage: "!group name New name",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await groupChat(ctx)
      ).setSubject(requireText(args, "!group name <name>")))
        ? "Group name updated."
        : "WhatsApp rejected the group name update.",
  },
  {
    id: "group.description",
    namespace: "group",
    name: "description",
    description: "Change the group description.",
    usage: "!group description Text",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await groupChat(ctx)
      ).setDescription(requireText(args, "!group description <text>")))
        ? "Group description updated."
        : "WhatsApp rejected the description update.",
  },
  {
    id: "group.announce",
    namespace: "group",
    name: "announce",
    description: "Allow only admins to send messages.",
    usage: "!group announce on|off",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await groupChat(ctx)
      ).setMessagesAdminsOnly(args.trim() !== "off"))
        ? `Announcement mode ${args.trim() === "off" ? "disabled" : "enabled"}.`
        : "WhatsApp rejected the setting change.",
  },
  {
    id: "group.info-lock",
    namespace: "group",
    name: "info-lock",
    description: "Limit group-info changes to admins.",
    usage: "!group info-lock on|off",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (await groupChat(ctx)).setInfoAdminsOnly(args.trim() !== "off"))
        ? "Group info permission updated."
        : "WhatsApp rejected the setting change.",
  },
  {
    id: "group.add-lock",
    namespace: "group",
    name: "add-lock",
    description: "Limit member adds to admins.",
    usage: "!group add-lock on|off",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await groupChat(ctx)
      ).setAddMembersAdminsOnly(args.trim() !== "off"))
        ? "Member-add permission updated."
        : "WhatsApp rejected the setting change.",
  },
  {
    id: "group.add",
    namespace: "group",
    name: "add",
    description: "Add participant IDs.",
    usage: "!group add user@c.us[,user2@c.us]",
    risk: "sensitive",
    execute: async (ctx, args) =>
      `Add result: ${JSON.stringify(await (await groupChat(ctx)).addParticipants(splitList(requireText(args, "!group add <user@c.us>"))))}`,
  },
  {
    id: "group.remove",
    namespace: "group",
    name: "remove",
    description: "Remove participant IDs.",
    usage: "!group remove user@c.us[,user2@c.us]",
    risk: "destructive",
    execute: async (ctx, args) =>
      `Remove result: ${JSON.stringify(await (await groupChat(ctx)).removeParticipants(splitList(requireText(args, "!group remove <user@c.us>"))))}`,
  },
  {
    id: "group.promote",
    namespace: "group",
    name: "promote",
    description: "Promote participants to admin.",
    usage: "!group promote user@c.us",
    risk: "sensitive",
    execute: async (ctx, args) =>
      `Promote result: ${JSON.stringify(await (await groupChat(ctx)).promoteParticipants(splitList(requireText(args, "!group promote <user@c.us>"))))}`,
  },
  {
    id: "group.demote",
    namespace: "group",
    name: "demote",
    description: "Demote group administrators.",
    usage: "!group demote user@c.us",
    risk: "destructive",
    execute: async (ctx, args) =>
      `Demote result: ${JSON.stringify(await (await groupChat(ctx)).demoteParticipants(splitList(requireText(args, "!group demote <user@c.us>"))))}`,
  },
  {
    id: "group.requests",
    namespace: "group",
    name: "requests",
    description: "List pending membership requests.",
    usage: "!group requests",
    risk: "read",
    execute: async (ctx) =>
      JSON.stringify(await (await groupChat(ctx)).getGroupMembershipRequests()),
  },
  {
    id: "group.approve-requests",
    namespace: "group",
    name: "approve-requests",
    description: "Approve selected pending membership requests.",
    usage: "!group approve-requests user@c.us[,user2@c.us]",
    risk: "sensitive",
    execute: async (ctx, args) =>
      JSON.stringify(
        await (
          await groupChat(ctx)
        ).approveGroupMembershipRequests({
          requesterIds: splitList(
            requireText(args, "!group approve-requests <user@c.us>"),
          ),
          sleep: [250, 500],
        }),
      ),
  },
  {
    id: "group.reject-requests",
    namespace: "group",
    name: "reject-requests",
    description: "Reject selected pending membership requests.",
    usage: "!group reject-requests user@c.us[,user2@c.us]",
    risk: "destructive",
    execute: async (ctx, args) =>
      JSON.stringify(
        await (
          await groupChat(ctx)
        ).rejectGroupMembershipRequests({
          requesterIds: splitList(
            requireText(args, "!group reject-requests <user@c.us>"),
          ),
          sleep: [250, 500],
        }),
      ),
  },
  {
    id: "group.revoke-invite",
    namespace: "group",
    name: "revoke-invite",
    description: "Invalidate the current invite link.",
    usage: "!group revoke-invite",
    risk: "destructive",
    execute: async (ctx) => {
      await (await groupChat(ctx)).revokeInvite();
      return "Invite link revoked.";
    },
  },
  {
    id: "group.leave",
    namespace: "group",
    name: "leave",
    description: "Leave this group.",
    usage: "!group leave",
    risk: "destructive",
    execute: async (ctx) => {
      await (await groupChat(ctx)).leave();
      return "Left group.";
    },
  },
  {
    id: "chat.list",
    namespace: "chat",
    name: "list",
    description: "List cached chats.",
    usage: "!chat list",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await ctx.client.getChats()).map(
          (chat) =>
            `${chat.isGroup ? "group" : "dm"} | ${chat.name} | ${chat.id._serialized}`,
        ),
      ),
  },
  {
    id: "chat.info",
    namespace: "chat",
    name: "info",
    description: "Show current chat metadata.",
    usage: "!chat info",
    risk: "read",
    execute: async (ctx) => {
      const chat = await currentChat(ctx);
      return [
        `Name: ${chat.name}`,
        `ID: ${chat.id._serialized}`,
        `Type: ${chat.isGroup ? "group" : "direct"}`,
        `Unread: ${chat.unreadCount}`,
        `Archived: ${chat.archived}`,
        `Pinned: ${chat.pinned}`,
        `Muted: ${chat.isMuted}`,
      ].join("\n");
    },
  },
  {
    id: "chat.history",
    namespace: "chat",
    name: "history",
    description: "Show accessible recent messages.",
    usage: "!chat history [limit]",
    risk: "read",
    execute: async (ctx, args) =>
      lines(
        (
          await (
            await currentChat(ctx)
          ).fetchMessages({ limit: Math.min(Number(args) || 10, 50) })
        ).map(
          (message) =>
            `${message.fromMe ? "You" : (message.author ?? message.from)}: ${message.body || `[${message.type}]`}`,
        ),
      ),
  },
  {
    id: "chat.search",
    namespace: "chat",
    name: "search",
    description: "Search accessible messages in the current chat.",
    usage: "!chat search text",
    risk: "read",
    execute: async (ctx, args) =>
      lines(
        (
          await ctx.client.searchMessages(
            requireText(args, "!chat search <text>"),
            {
              chatId: ctx.message.chatId,
              limit: 20,
            },
          )
        ).map(
          (message) =>
            `${message.id._serialized} | ${message.body || `[${message.type}]`}`,
        ),
      ),
  },
  {
    id: "chat.pinned-messages",
    namespace: "chat",
    name: "pinned-messages",
    description: "List pinned messages in this chat.",
    usage: "!chat pinned-messages",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await (await currentChat(ctx)).getPinnedMessages()).map(
          (message) =>
            `${message.id._serialized} | ${message.body || `[${message.type}]`}`,
        ),
      ),
  },
  {
    id: "chat.labels",
    namespace: "chat",
    name: "labels",
    description: "List labels assigned to this chat.",
    usage: "!chat labels",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await (await currentChat(ctx)).getLabels()).map(
          (label) => `${label.name} | ${label.id}`,
        ),
      ),
  },
  {
    id: "chat.note",
    namespace: "chat",
    name: "note",
    description:
      "Read the WhatsApp Business customer note for this chat when available.",
    usage: "!chat note",
    risk: "read",
    execute: async (ctx) =>
      JSON.stringify(await (await currentChat(ctx)).getCustomerNote()),
  },
  {
    id: "chat.set-note",
    namespace: "chat",
    name: "set-note",
    description: "Set the WhatsApp Business customer note for this chat.",
    usage: "!chat set-note Text",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await (
        await currentChat(ctx)
      ).addOrEditCustomerNote(requireText(args, "!chat set-note <text>"));
      return "Customer note saved.";
    },
  },
  {
    id: "chat.archive",
    namespace: "chat",
    name: "archive",
    description: "Archive this chat.",
    usage: "!chat archive",
    risk: "write",
    execute: async (ctx) => {
      await (await currentChat(ctx)).archive();
      return "Chat archived.";
    },
  },
  {
    id: "chat.unarchive",
    namespace: "chat",
    name: "unarchive",
    description: "Unarchive this chat.",
    usage: "!chat unarchive",
    risk: "write",
    execute: async (ctx) => {
      await (await currentChat(ctx)).unarchive();
      return "Chat unarchived.";
    },
  },
  {
    id: "chat.pin",
    namespace: "chat",
    name: "pin",
    description: "Pin this chat.",
    usage: "!chat pin",
    risk: "write",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).pin())
        ? "Chat pinned."
        : "WhatsApp rejected the pin.",
  },
  {
    id: "chat.unpin",
    namespace: "chat",
    name: "unpin",
    description: "Unpin this chat.",
    usage: "!chat unpin",
    risk: "write",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).unpin())
        ? "Chat unpinned."
        : "WhatsApp rejected the unpin.",
  },
  {
    id: "chat.mute",
    namespace: "chat",
    name: "mute",
    description: "Mute this chat.",
    usage: "!chat mute",
    risk: "write",
    execute: async (ctx) => {
      await (await currentChat(ctx)).mute();
      return "Chat muted.";
    },
  },
  {
    id: "chat.unmute",
    namespace: "chat",
    name: "unmute",
    description: "Unmute this chat.",
    usage: "!chat unmute",
    risk: "write",
    execute: async (ctx) => {
      await (await currentChat(ctx)).unmute();
      return "Chat unmuted.";
    },
  },
  {
    id: "chat.read",
    namespace: "chat",
    name: "read",
    description: "Mark this chat read.",
    usage: "!chat read",
    risk: "write",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).sendSeen())
        ? "Chat marked read."
        : "Could not mark chat read.",
  },
  {
    id: "chat.unread",
    namespace: "chat",
    name: "unread",
    description: "Mark this chat unread.",
    usage: "!chat unread",
    risk: "write",
    execute: async (ctx) => {
      await (await currentChat(ctx)).markUnread();
      return "Chat marked unread.";
    },
  },
  {
    id: "chat.sync",
    namespace: "chat",
    name: "sync",
    description: "Request history sync for this chat.",
    usage: "!chat sync",
    risk: "write",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).syncHistory())
        ? "History sync requested."
        : "WhatsApp did not start a history sync.",
  },
  {
    id: "chat.clear",
    namespace: "chat",
    name: "clear",
    description: "Clear cached messages in this chat.",
    usage: "!chat clear",
    risk: "destructive",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).clearMessages())
        ? "Chat messages cleared."
        : "WhatsApp rejected clearing this chat.",
  },
  {
    id: "chat.delete",
    namespace: "chat",
    name: "delete",
    description: "Delete this chat.",
    usage: "!chat delete",
    risk: "destructive",
    execute: async (ctx) =>
      (await (await currentChat(ctx)).delete())
        ? "Chat deleted."
        : "WhatsApp rejected deleting this chat.",
  },
  {
    id: "msg.react",
    namespace: "msg",
    name: "react",
    description: "React to the command message.",
    usage: "!msg react ❤️",
    risk: "write",
    execute: async (ctx, args) => {
      await ctx.raw.react(requireText(args, "!msg react <emoji>"));
      return "Reaction sent.";
    },
  },
  {
    id: "msg.star",
    namespace: "msg",
    name: "star",
    description: "Star the command message.",
    usage: "!msg star",
    risk: "write",
    execute: async (ctx) => {
      await ctx.raw.star();
      return "Message starred.";
    },
  },
  {
    id: "msg.unstar",
    namespace: "msg",
    name: "unstar",
    description: "Unstar the command message.",
    usage: "!msg unstar",
    risk: "write",
    execute: async (ctx) => {
      await ctx.raw.unstar();
      return "Message unstarred.";
    },
  },
  {
    id: "msg.info",
    namespace: "msg",
    name: "info",
    description: "Show delivery data for the command message.",
    usage: "!msg info",
    risk: "read",
    execute: async (ctx) => JSON.stringify(await ctx.raw.getInfo()),
  },
  {
    id: "poll.create",
    namespace: "poll",
    name: "create",
    description: "Create a poll in the current chat.",
    usage: "!poll create Question | Option 1 | Option 2",
    risk: "write",
    execute: async (ctx, args) => {
      const [question, ...options] = args
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean);
      if (!question || options.length < 2)
        throw new Error("Usage: !poll create Question | Option 1 | Option 2");
      await (await currentChat(ctx)).sendMessage(new Poll(question, options));
      return "Poll created.";
    },
  },
  {
    id: "contact.list",
    namespace: "contact",
    name: "list",
    description: "List cached contacts.",
    usage: "!contact list",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await ctx.client.getContacts())
          .filter((contact) => contact.isUser)
          .map(
            (contact) =>
              `${contact.name ?? contact.pushname ?? contact.number} | ${contact.id._serialized}`,
          ),
      ),
  },
  {
    id: "contact.search",
    namespace: "contact",
    name: "search",
    description: "Search cached contacts by name.",
    usage: "!contact search Name",
    risk: "read",
    execute: async (ctx, args) => {
      const query = requireText(args, "!contact search <name>").toLowerCase();
      return lines(
        (await ctx.client.getContacts())
          .filter((contact) =>
            `${contact.name} ${contact.pushname} ${contact.number}`
              .toLowerCase()
              .includes(query),
          )
          .map(
            (contact) =>
              `${contact.name ?? contact.pushname ?? contact.number} | ${contact.id._serialized}`,
          ),
      );
    },
  },
  {
    id: "contact.info",
    namespace: "contact",
    name: "info",
    description: "Show contact information.",
    usage: "!contact info user@c.us",
    risk: "read",
    execute: async (ctx, args) => {
      const contact = await ctx.client.getContactById(
        requireText(args, "!contact info <user@c.us>"),
      );
      return [
        `Name: ${contact.name ?? contact.pushname ?? "unknown"}`,
        `ID: ${contact.id._serialized}`,
        `Number: ${contact.number}`,
        `Business: ${contact.isBusiness}`,
        `Saved: ${contact.isMyContact}`,
        `Blocked: ${contact.isBlocked}`,
      ].join("\n");
    },
  },
  {
    id: "contact.about",
    namespace: "contact",
    name: "about",
    description: "Read a contact's About if visible.",
    usage: "!contact about user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      (
        await ctx.client.getContactById(
          requireText(args, "!contact about <user@c.us>"),
        )
      )
        .getAbout()
        .then((about) => about ?? "About is unavailable."),
  },
  {
    id: "contact.common-groups",
    namespace: "contact",
    name: "common-groups",
    description: "List common group IDs.",
    usage: "!contact common-groups user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      lines(
        (
          await (
            await ctx.client.getContactById(
              requireText(args, "!contact common-groups <user@c.us>"),
            )
          ).getCommonGroups()
        ).map((group) => group._serialized),
      ),
  },
  {
    id: "presence.available",
    namespace: "presence",
    name: "available",
    description: "Mark your linked session online.",
    usage: "!presence available",
    risk: "write",
    execute: async (ctx) => {
      await ctx.client.sendPresenceAvailable();
      return "Presence set to available.";
    },
  },
  {
    id: "presence.unavailable",
    namespace: "presence",
    name: "unavailable",
    description: "Mark your linked session offline.",
    usage: "!presence unavailable",
    risk: "write",
    execute: async (ctx) => {
      await ctx.client.sendPresenceUnavailable();
      return "Presence set to unavailable.";
    },
  },
  {
    id: "msg.send",
    namespace: "msg",
    name: "send",
    description: "Send text to a cached chat ID.",
    usage: "!msg send chat-id | Message",
    risk: "sensitive",
    execute: async (ctx, args) => {
      const { target, text } = targetAndText(
        args,
        "!msg send <chat-id> | <message>",
      );
      await ctx.client.sendMessage(target, text);
      return "Message sent.";
    },
  },
  {
    id: "msg.reply",
    namespace: "msg",
    name: "reply",
    description: "Reply to the command message.",
    usage: "!msg reply Message",
    risk: "write",
    execute: async (ctx, args) => {
      await ctx.raw.reply(requireText(args, "!msg reply <message>"));
      return "Reply sent.";
    },
  },
  {
    id: "msg.forward",
    namespace: "msg",
    name: "forward",
    description: "Forward the command message to a cached chat.",
    usage: "!msg forward chat-id",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await ctx.raw.forward(requireText(args, "!msg forward <chat-id>"));
      return "Message forwarded.";
    },
  },
  {
    id: "msg.edit",
    namespace: "msg",
    name: "edit",
    description: "Edit the command message if WhatsApp permits it.",
    usage: "!msg edit New text",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await ctx.raw.edit(requireText(args, "!msg edit <text>")))
        ? "Message edited."
        : "WhatsApp did not permit editing this message.",
  },
  {
    id: "msg.delete",
    namespace: "msg",
    name: "delete",
    description: "Delete the command message for everyone when permitted.",
    usage: "!msg delete",
    risk: "destructive",
    execute: async (ctx) => {
      await ctx.raw.delete(true);
      return "Delete requested.";
    },
  },
  {
    id: "msg.pin",
    namespace: "msg",
    name: "pin",
    description: "Pin the command message for one day.",
    usage: "!msg pin",
    risk: "write",
    execute: async (ctx) =>
      (await ctx.raw.pin(86_400))
        ? "Message pinned."
        : "WhatsApp rejected pinning this message.",
  },
  {
    id: "msg.unpin",
    namespace: "msg",
    name: "unpin",
    description: "Unpin the command message.",
    usage: "!msg unpin",
    risk: "write",
    execute: async (ctx) => {
      await ctx.raw.unpin();
      return "Message unpinned.";
    },
  },
  {
    id: "msg.reactions",
    namespace: "msg",
    name: "reactions",
    description: "Show reactions on the command message.",
    usage: "!msg reactions",
    risk: "read",
    execute: async (ctx) => JSON.stringify(await ctx.raw.getReactions()),
  },
  {
    id: "msg.media-info",
    namespace: "msg",
    name: "media-info",
    description: "Show accessible media metadata on the command message.",
    usage: "!msg media-info",
    risk: "read",
    execute: async (ctx) =>
      ctx.raw.hasMedia
        ? JSON.stringify(
            (await ctx.raw.downloadMedia())
              ? { type: ctx.raw.type, hasMedia: true }
              : { type: ctx.raw.type, available: false },
          )
        : "This message has no media.",
  },
  {
    id: "media.send-file",
    namespace: "media",
    name: "send-file",
    description: "Send a local media file to the current chat.",
    usage: "!media send-file /absolute/path/to/file",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await (
        await currentChat(ctx)
      ).sendMessage(
        MessageMedia.fromFilePath(
          localFile(args, "!media send-file <absolute-path>"),
        ),
      );
      return "Media sent.";
    },
  },
  {
    id: "media.send-document",
    namespace: "media",
    name: "send-document",
    description: "Send a local file as a document.",
    usage: "!media send-document /absolute/path/to/file",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await (
        await currentChat(ctx)
      ).sendMessage(
        MessageMedia.fromFilePath(
          localFile(args, "!media send-document <absolute-path>"),
        ),
        { sendMediaAsDocument: true },
      );
      return "Document sent.";
    },
  },
  {
    id: "poll.votes",
    namespace: "poll",
    name: "votes",
    description: "Show votes for a poll message ID.",
    usage: "!poll votes message-id",
    risk: "read",
    execute: async (ctx, args) =>
      JSON.stringify(
        await ctx.client.getPollVotes(
          requireText(args, "!poll votes <message-id>"),
        ),
      ),
  },
  {
    id: "poll.vote",
    namespace: "poll",
    name: "vote",
    description: "Vote on a poll message by ID and option text.",
    usage: "!poll vote message-id | Option",
    risk: "write",
    execute: async (ctx, args) => {
      const { target, text } = targetAndText(
        args,
        "!poll vote <message-id> | <option>",
      );
      await (await ctx.client.getMessageById(target)).vote(splitList(text));
      return "Vote sent.";
    },
  },
  {
    id: "contact.profile-picture",
    namespace: "contact",
    name: "profile-picture",
    description: "Get a contact profile-picture URL when privacy permits.",
    usage: "!contact profile-picture user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      (
        await ctx.client.getContactById(
          requireText(args, "!contact profile-picture <user@c.us>"),
        )
      ).getProfilePicUrl(),
  },
  {
    id: "contact.country-code",
    namespace: "contact",
    name: "country-code",
    description: "Get the country calling code for a contact ID.",
    usage: "!contact country-code user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      ctx.client.getCountryCode(
        requireText(args, "!contact country-code <user@c.us>"),
      ),
  },
  {
    id: "contact.device-count",
    namespace: "contact",
    name: "device-count",
    description: "Get the visible device count for a contact ID.",
    usage: "!contact device-count user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      `Devices: ${await ctx.client.getContactDeviceCount(requireText(args, "!contact device-count <user@c.us>"))}`,
  },
  {
    id: "contact.blocked",
    namespace: "contact",
    name: "blocked",
    description: "List currently blocked contacts.",
    usage: "!contact blocked",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await ctx.client.getBlockedContacts()).map(
          (contact) =>
            `${contact.name ?? contact.pushname ?? contact.number} | ${contact.id._serialized}`,
        ),
      ),
  },
  {
    id: "contact.block",
    namespace: "contact",
    name: "block",
    description: "Block a contact.",
    usage: "!contact block user@c.us",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await ctx.client.getContactById(
          requireText(args, "!contact block <user@c.us>"),
        )
      ).block())
        ? "Contact blocked."
        : "WhatsApp rejected the block.",
  },
  {
    id: "contact.unblock",
    namespace: "contact",
    name: "unblock",
    description: "Unblock a contact.",
    usage: "!contact unblock user@c.us",
    risk: "sensitive",
    execute: async (ctx, args) =>
      (await (
        await ctx.client.getContactById(
          requireText(args, "!contact unblock <user@c.us>"),
        )
      ).unblock())
        ? "Contact unblocked."
        : "WhatsApp rejected the unblock.",
  },
  {
    id: "contact.registered",
    namespace: "contact",
    name: "registered",
    description: "Check whether an ID is registered on WhatsApp.",
    usage: "!contact registered user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      (await ctx.client.isRegisteredUser(
        requireText(args, "!contact registered <user@c.us>"),
      ))
        ? "Registered on WhatsApp."
        : "Not registered or unavailable.",
  },
  {
    id: "contact.format-number",
    namespace: "contact",
    name: "format-number",
    description: "Format a WhatsApp number.",
    usage: "!contact format-number user@c.us",
    risk: "read",
    execute: async (ctx, args) =>
      ctx.client.getFormattedNumber(
        requireText(args, "!contact format-number <user@c.us>"),
      ),
  },
  {
    id: "label.list",
    namespace: "label",
    name: "list",
    description: "List available labels.",
    usage: "!label list",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await ctx.client.getLabels()).map(
          (label) => `${label.name} | ${label.id} | ${label.hexColor}`,
        ),
      ),
  },
  {
    id: "label.current",
    namespace: "label",
    name: "current",
    description: "List labels attached to the current chat.",
    usage: "!label current",
    risk: "read",
    execute: async (ctx) =>
      lines(
        (await (await currentChat(ctx)).getLabels()).map(
          (label) => `${label.name} | ${label.id}`,
        ),
      ),
  },
  {
    id: "label.set",
    namespace: "label",
    name: "set",
    description: "Replace labels on the current chat.",
    usage: "!label set label-id[,label-id]",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await (
        await currentChat(ctx)
      ).changeLabels(splitList(requireText(args, "!label set <label-id>")));
      return "Chat labels updated.";
    },
  },
  {
    id: "settings.auto-download-photos",
    namespace: "settings",
    name: "auto-download-photos",
    description: "Enable or disable photo auto-download.",
    usage: "!settings auto-download-photos on|off",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await ctx.client.setAutoDownloadPhotos(args.trim() !== "off");
      return "Photo auto-download setting updated.";
    },
  },
  {
    id: "settings.auto-download-video",
    namespace: "settings",
    name: "auto-download-video",
    description: "Enable or disable video auto-download.",
    usage: "!settings auto-download-video on|off",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await ctx.client.setAutoDownloadVideos(args.trim() !== "off");
      return "Video auto-download setting updated.";
    },
  },
  {
    id: "settings.auto-download-audio",
    namespace: "settings",
    name: "auto-download-audio",
    description: "Enable or disable audio auto-download.",
    usage: "!settings auto-download-audio on|off",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await ctx.client.setAutoDownloadAudio(args.trim() !== "off");
      return "Audio auto-download setting updated.";
    },
  },
  {
    id: "settings.auto-download-documents",
    namespace: "settings",
    name: "auto-download-documents",
    description: "Enable or disable document auto-download.",
    usage: "!settings auto-download-documents on|off",
    risk: "sensitive",
    execute: async (ctx, args) => {
      await ctx.client.setAutoDownloadDocuments(args.trim() !== "off");
      return "Document auto-download setting updated.";
    },
  },
  {
    id: "call.link",
    namespace: "call",
    name: "link",
    description: "Create a voice or video call link now.",
    usage: "!call link voice|video",
    risk: "sensitive",
    execute: async (ctx, args) =>
      `Call link: ${await ctx.client.createCallLink(new Date(), args.trim() === "video" ? "video" : "voice")}`,
  },
  {
    id: "event.create",
    namespace: "event",
    name: "create",
    description: "Create a scheduled event in the current chat.",
    usage: "!event create Name | 2026-12-31T18:00:00Z",
    risk: "sensitive",
    execute: async (ctx, args) => {
      const { target: name, text: date } = targetAndText(
        args,
        "!event create <name> | <ISO date>",
      );
      const start = new Date(date);
      if (Number.isNaN(start.getTime()))
        throw new Error("Provide a valid ISO date.");
      await (
        await currentChat(ctx)
      ).sendMessage(new ScheduledEvent(name, start));
      return "Scheduled event created.";
    },
  },
];

export function findAction(namespace: string, name: string) {
  return actions.find(
    (action) => action.namespace === namespace && action.name === name,
  );
}
export function namespaceActions(namespace?: string) {
  return namespace
    ? actions.filter((action) => action.namespace === namespace)
    : actions;
}
