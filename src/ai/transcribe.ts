import type { Env } from "../config/env.js";

const FORMATS: Record<string, string> = {
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/aac": "aac",
  "audio/webm": "webm",
  "audio/flac": "flac",
};

export async function transcribeAudio(env: Env, mimetype: string, base64: string): Promise<string> {
  if (!env.OPENROUTER_TRANSCRIBE_MODEL) throw new Error("Audio transcription is not configured. Set OPENROUTER_TRANSCRIBE_MODEL to enable it.");
  if (!mimetype.startsWith("audio/") || base64.length > 12_000_000) throw new Error("Unsupported or oversized audio attachment.");
  const format = FORMATS[mimetype.toLowerCase().split(";")[0]];
  if (!format) throw new Error("Unsupported audio format: " + mimetype + ".");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + env.OPENROUTER_API_KEY,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/thatcreativetayo/mano-bot",
        "X-OpenRouter-Title": env.BOT_NAME,
      },
      body: JSON.stringify({ model: env.OPENROUTER_TRANSCRIBE_MODEL, input_audio: { data: base64, format } }),
    });
    if (!response.ok) throw new Error("Transcription provider returned HTTP " + response.status + ".");
    const payload = await response.json() as { text?: unknown };
    if (typeof payload.text !== "string" || !payload.text.trim()) throw new Error("No speech could be transcribed from this audio.");
    return payload.text.trim().slice(0, 20_000);
  } finally {
    clearTimeout(timeout);
  }
}
