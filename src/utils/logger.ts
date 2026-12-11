import pino from "pino";
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: ["OPENROUTER_API_KEY", "authorization", "headers.authorization"],
});
