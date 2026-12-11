import { describe, expect, it } from "vitest";
import {
  PermissionService,
  isAllowedSender,
} from "../src/services/permissions.js";

const participant = (id: string, admin = false, superAdmin = false) => ({
  id: { _serialized: id },
  isAdmin: admin,
  isSuperAdmin: superAdmin,
});

function client(
  ownerId = "111@c.us",
  mappings: Record<string, { lid: string; pn: string }> = {},
) {
  return {
    info: { wid: { _serialized: ownerId } },
    getContactLidAndPhone: async (ids: string[]) =>
      ids.map((id) => mappings[id]).filter(Boolean),
  } as unknown as import("whatsapp-web.js").Client;
}

function group(
  participants: ReturnType<typeof participant>[],
  owner = "111@c.us",
) {
  return {
    id: { _serialized: "test@g.us" },
    owner: { _serialized: owner },
    participants,
  } as unknown as import("whatsapp-web.js").GroupChat;
}

describe("PermissionService group permissions", () => {
  const service = new PermissionService();

  it("allows an actual group administrator when the linked account is admin", async () => {
    const result = await service.groupPermission(
      client(),
      group([participant("111@c.us", true)]),
      "111@c.us",
    );
    expect(result.allowed).toBe(true);
    expect(result.senderIsAdmin).toBe(true);
  });

  it("blocks a regular group member", async () => {
    const result = await service.groupPermission(
      client(),
      group([participant("111@c.us", true), participant("222@c.us")]),
      "222@c.us",
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("not a WhatsApp group administrator");
  });

  it("recognizes a group owner even if its admin flag is absent", async () => {
    const result = await service.groupPermission(
      client(),
      group([participant("111@c.us")], "111@c.us"),
      "111@c.us",
    );
    expect(result.senderIsOwner).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it("handles LID-to-phone mappings without trusting raw number comparison", async () => {
    const mappings = {
      "owner@lid": { lid: "owner@lid", pn: "111@c.us" },
      "111@c.us": { lid: "owner@lid", pn: "111@c.us" },
    };
    const result = await service.groupPermission(
      client("owner@lid", mappings),
      group([participant("111@c.us", true)]),
      "owner@lid",
    );
    expect(result.senderIsParticipant).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it("treats c.us and s.whatsapp.net as compatible phone JIDs", async () => {
    const result = await service.groupPermission(
      client("111@c.us"),
      group([participant("111@s.whatsapp.net", true)]),
      "111@s.whatsapp.net",
    );
    expect(result.allowed).toBe(true);
  });

  it("fails safely when an identifier cannot be resolved", async () => {
    const result = await service.groupPermission(
      client(),
      group([participant("111@c.us", true)]),
      "unknown@lid",
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("could not be resolved");
  });

  it("denies privileged actions if the linked account is not an administrator", async () => {
    const result = await service.groupPermission(
      client(),
      group(
        [participant("111@c.us", false), participant("222@c.us", true)],
        "999@c.us",
      ),
      "222@c.us",
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain(
      "linked WhatsApp account is not a group administrator",
    );
  });

  it("uses current participant metadata supplied at execution time", async () => {
    const stale = group([participant("111@c.us", false)], "999@c.us");
    const fresh = group([participant("111@c.us", true)], "999@c.us");
    expect(
      (await service.groupPermission(client(), stale, "111@c.us")).allowed,
    ).toBe(false);
    expect(
      (await service.groupPermission(client(), fresh, "111@c.us")).allowed,
    ).toBe(true);
  });
});

describe("sender allow-list", () => {
  it("denies unlisted senders when the allow-list is empty", async () => {
    expect(await isAllowedSender(client(), "222@c.us", [])).toBe(false);
  });

  it("matches a formatted international phone number", async () => {
    expect(
      await isAllowedSender(client(), "2348037077238@c.us", [
        "+234 803 707 7238",
      ]),
    ).toBe(true);
  });

  it("treats c.us and s.whatsapp.net as the same phone identity", async () => {
    expect(
      await isAllowedSender(client(), "2348037077238@c.us", [
        "2348037077238@s.whatsapp.net",
      ]),
    ).toBe(true);
  });

  it("matches a LID sender through its phone-number mapping", async () => {
    const mappings = {
      "friend@lid": { lid: "friend@lid", pn: "2348037077238@c.us" },
    };
    expect(
      await isAllowedSender(client("111@c.us", mappings), "friend@lid", [
        "2348037077238",
      ]),
    ).toBe(true);
  });

  it("matches an exact LID allow-list entry", async () => {
    expect(await isAllowedSender(client(), "friend@lid", ["friend@lid"])).toBe(
      true,
    );
  });

  it("does not match a different number", async () => {
    expect(await isAllowedSender(client(), "222@c.us", ["2348037077238"])).toBe(
      false,
    );
  });
});
