import { describe, expect, it } from "vitest";
import { parseCommand } from "../src/commands/parser.js";
import { Cooldowns } from "../src/services/cooldown.js";
import { isAllowed, isAdmin } from "../src/services/permissions.js";

describe("command parser", () => {
  it("parses a prefixed command and arguments", () => {
    expect(parseCommand("!ask hello world", "!")).toEqual({
      name: "ask",
      args: "hello world",
    });
  });
  it("ignores ordinary text", () =>
    expect(parseCommand("hello", "!")).toBeUndefined());
});

describe("permissions and cooldowns", () => {
  it("uses an empty allow list as unrestricted", () =>
    expect(isAllowed("abc", [])).toBe(true));
  it("recognises administrators", () =>
    expect(isAdmin("a", ["a"], [])).toBe(true));
  it("enforces cooldowns", () => {
    const cooldowns = new Cooldowns();
    expect(cooldowns.take("x", 5)).toBe(0);
    expect(cooldowns.take("x", 5)).toBeGreaterThan(0);
  });
});
