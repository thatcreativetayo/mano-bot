import type { Client, GroupChat } from "whatsapp-web.js";

export type Identifier = { raw: string; user: string; server: string };
export type GroupPermission = {
  chatId: string;
  sender: Identifier;
  owner: Identifier;
  isGroup: boolean;
  senderIsParticipant: boolean;
  senderIsAdmin: boolean;
  senderIsOwner: boolean;
  botIsParticipant: boolean;
  botIsAdmin: boolean;
  botIsOwner: boolean;
  allowed: boolean;
  reason?: string;
};

export function normalizeWhatsAppId(value: string): Identifier {
  const [user = "", server = ""] = value.trim().toLowerCase().split("@", 2);
  return { raw: value, user, server };
}

function sameIdentity(left: Identifier, right: Identifier) {
  if (left.raw === right.raw) return true;
  // c.us and s.whatsapp.net can represent the same phone JID. Never equate LID
  // records by their numeric/user portion unless WhatsApp provides a mapping.
  const phoneServers = new Set(["c.us", "s.whatsapp.net"]);
  return (
    left.user === right.user &&
    phoneServers.has(left.server) &&
    phoneServers.has(right.server)
  );
}

async function mappedIdentities(client: Client, rawId: string) {
  const identities = [normalizeWhatsAppId(rawId)];
  try {
    const mappings = await client.getContactLidAndPhone([rawId]);
    for (const mapping of mappings) {
      if (mapping.lid) identities.push(normalizeWhatsAppId(mapping.lid));
      if (mapping.pn) identities.push(normalizeWhatsAppId(mapping.pn));
    }
  } catch {
    // Resolution is optional. Exact JID matching remains safe when it is unavailable.
  }
  return identities;
}

async function identitiesMatch(client: Client, left: string, right: string) {
  const leftIds = await mappedIdentities(client, left);
  const rightIds = await mappedIdentities(client, right);
  return leftIds.some((a) => rightIds.some((b) => sameIdentity(a, b)));
}

function normalizeAllowListEntry(value: string): Identifier | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.includes("@")) return normalizeWhatsAppId(trimmed);
  const digits = trimmed.replace(/\D/g, "");
  return digits ? normalizeWhatsAppId(`${digits}@c.us`) : undefined;
}

export async function isAllowedSender(
  client: Client,
  senderId: string,
  allowList: string[],
): Promise<boolean> {
  if (allowList.length === 0) return false;
  const allowedIds = allowList
    .map(normalizeAllowListEntry)
    .filter((id): id is Identifier => Boolean(id));
  if (!allowedIds.length) return false;

  const rawId = normalizeWhatsAppId(senderId);
  if (allowedIds.some((allowed) => sameIdentity(rawId, allowed))) return true;

  const senderIds = await mappedIdentities(client, senderId);
  return allowedIds.some((allowed) =>
    senderIds.some((id) => sameIdentity(id, allowed)),
  );
}

export class PermissionService {
  async groupPermission(
    client: Client,
    group: GroupChat,
    senderId: string,
  ): Promise<GroupPermission> {
    const ownerId = client.info?.wid?._serialized;
    if (!ownerId) {
      throw new Error(
        "WhatsApp owner identity is not available yet. Wait for the ready event.",
      );
    }
    const sender = normalizeWhatsAppId(senderId);
    const owner = normalizeWhatsAppId(ownerId);
    const senderParticipant = await this.findParticipant(
      client,
      group,
      senderId,
    );
    const botParticipant = await this.findParticipant(client, group, ownerId);
    const senderIsOwner = Boolean(
      group.owner &&
      (await identitiesMatch(client, group.owner._serialized, senderId)),
    );
    const botIsOwner = Boolean(
      group.owner &&
      (await identitiesMatch(client, group.owner._serialized, ownerId)),
    );
    const senderIsAdmin = Boolean(
      senderParticipant?.isAdmin ||
      senderParticipant?.isSuperAdmin ||
      senderIsOwner,
    );
    const botIsAdmin = Boolean(
      botParticipant?.isAdmin || botParticipant?.isSuperAdmin || botIsOwner,
    );
    const senderIsParticipant = Boolean(senderParticipant || senderIsOwner);
    const botIsParticipant = Boolean(botParticipant || botIsOwner);
    const allowed = senderIsAdmin && botIsAdmin;
    const reason = !senderIsParticipant
      ? "Sender could not be resolved to a current group participant."
      : !senderIsAdmin
        ? "Sender is not a WhatsApp group administrator."
        : !botIsParticipant
          ? "The linked WhatsApp account is not a group participant."
          : !botIsAdmin
            ? "The linked WhatsApp account is not a group administrator, so WhatsApp will reject this action."
            : undefined;
    return {
      chatId: group.id._serialized,
      sender,
      owner,
      isGroup: true,
      senderIsParticipant,
      senderIsAdmin,
      senderIsOwner,
      botIsParticipant,
      botIsAdmin,
      botIsOwner,
      allowed,
      reason,
    };
  }

  private async findParticipant(
    client: Client,
    group: GroupChat,
    identity: string,
  ) {
    for (const participant of group.participants) {
      if (await identitiesMatch(client, participant.id._serialized, identity))
        return participant;
    }
    return undefined;
  }
}

// Retained for non-group allow-list checks used by existing commands and tests.
export function isAllowed(id: string, allowList: string[]) {
  return allowList.length === 0 || allowList.includes(id);
}

export function isAdmin(
  id: string,
  participantIds: string[],
  adminIds: string[],
) {
  return adminIds.includes(id) || participantIds.includes(id);
}
