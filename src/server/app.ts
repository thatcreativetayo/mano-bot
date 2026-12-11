import Fastify from "fastify";
import type { Env } from "../config/env.js";
export function createServer(
  env: Env,
  status: () => string,
  startedAt: number,
) {
  const app = Fastify({ logger: false });
  app.get("/health", async () => ({
    status: "ok",
    whatsapp: status(),
    ai: "configured",
    model: env.OPENROUTER_MODEL,
    uptime: Math.floor((Date.now() - startedAt) / 1000),
  }));
  app.get("/status", async () => ({
    whatsapp: status(),
    model: env.OPENROUTER_MODEL,
    bot: env.BOT_NAME,
  }));
  return app;
}
