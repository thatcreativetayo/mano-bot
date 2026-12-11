import "dotenv/config";
import { z } from "zod";

const bool = z
  .enum(["true", "false"])
  .default("true")
  .transform((value) => value === "true");
const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
const schema = z.object({
  OPENROUTER_API_KEY: z.string().min(1, "OPENROUTER_API_KEY is required"),
  OPENROUTER_MODEL: z.string().default("nvidia/nemotron-3.5-super-vl:free"),
  OPENROUTER_EMBEDDING_MODEL: z.string().default("openai/text-embedding-3-small"),
  OPENROUTER_TRANSCRIBE_MODEL: z.string().default(""),
  TAVILY_API_KEY: z.string().default(""),
  BOT_NAME: z.string().default("MANO"),
  OWNER_TIMEZONE: z.string().default("Africa/Lagos").refine((value) => {
    try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return true; }
    catch { return false; }
  }, "OWNER_TIMEZONE must be a valid IANA timezone"),
  COMMAND_PREFIX: z.string().min(1).max(4).default("."),
  BOT_TRIGGERS: z
    .string()
    .default("mano,hey mano,mano,")
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.string().default("info"),
  MONGODB_URI: z.string().url().default("mongodb://127.0.0.1:27017"),
  MONGODB_DATABASE: z.string().min(1).default("mano"),
  WHATSAPP_SESSION_DIR: z.string().default("./data/whatsapp-session"),
  PUPPETEER_HEADLESS: bool,
  PUPPETEER_EXECUTABLE_PATH: z.string().optional(),
  AI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.7),
  AI_MAX_TOKENS: z.coerce.number().int().positive().default(800),
  CONVERSATION_HISTORY_LIMIT: z.coerce.number().int().positive().default(12),
  ALLOWED_USERS: csv,
  ALLOWED_GROUPS: csv,
  ADMIN_USERS: csv,
  EVERYONE_COOLDOWN_SECONDS: z.coerce.number().int().nonnegative().default(300),
  EVERYONE_GROUP_SIZE_LIMIT: z.coerce.number().int().positive().default(100),
});
export type Env = z.infer<typeof schema>;
export function loadEnv(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success)
    throw new Error(
      `Invalid environment: ${parsed.error.issues.map((i) => i.message).join(", ")}`,
    );
  return parsed.data;
}
