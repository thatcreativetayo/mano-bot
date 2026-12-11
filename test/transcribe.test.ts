import { afterEach, describe, expect, it, vi } from "vitest";
import { transcribeAudio } from "../src/ai/transcribe.js";
import type { Env } from "../src/config/env.js";

const env = { OPENROUTER_API_KEY: "test-key", OPENROUTER_TRANSCRIBE_MODEL: "nvidia/nemotron-3.5-transcribe", BOT_NAME: "MANO" } as Env;
afterEach(() => vi.unstubAllGlobals());

describe("OpenRouter audio transcription", () => {
  it("sends base64 audio and returns transcript text", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: "Hello from a voice note." }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(transcribeAudio(env, "audio/ogg", "YXVkaW8=")).resolves.toBe("Hello from a voice note.");
    const [, options] = fetchMock.mock.calls[0];
    const payload = JSON.parse(String(options.body));
    expect(payload.model).toBe("nvidia/nemotron-3.5-transcribe");
    expect(payload.input_audio.format).toBe("ogg");
  });

  it("requires explicit model configuration", async () => {
    await expect(transcribeAudio({ ...env, OPENROUTER_TRANSCRIBE_MODEL: "" } as Env, "audio/ogg", "YXVkaW8=")).rejects.toThrow(/not configured/i);
  });

  it("rejects unsupported media formats", async () => {
    await expect(transcribeAudio(env, "audio/x-unknown", "YXVkaW8=")).rejects.toThrow(/unsupported audio format/i);
  });
});
