import "dotenv/config";
import { z } from "zod";

// All environment variables, checked once at startup. Import { env } instead of reading process.env.
const optional = z.string().trim().optional().transform((v) => v || "");

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGO_URI: z.string({ error: "is required" }).trim().regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
  JWT_SECRET: z.string({ error: "is required" }).trim().min(16, "must be at least 16 characters (32 or more is better)"),

  // frontend origins allowed by CORS, comma separated
  CLIENT_URL: z
    .string()
    .default("http://localhost:5173")
    .transform((s) => s.split(",").map((x) => x.trim().replace(/\/$/, "")).filter(Boolean)),

  // lax  = frontend and API share one domain (Vercel rewrite, recommended)
  // none = frontend calls the API on another domain (needs HTTPS; Safari and Firefox may block it)
  COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
  // how many proxies sit in front of the API: 1 on Render, 2 behind Vercel rewrite + Render
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),

  DEMO_ENABLED: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  EMAIL_USER: optional,
  EMAIL_PASS: optional,
  REMINDER_CRON: optional,
  ANTHROPIC_API_KEY: optional,
  CLAUDE_MODEL: optional,

  // Python agent (folder agent/): both or neither
  AGENT_URL: optional.refine((v) => !v || /^https?:\/\/\S+$/.test(v), "must start with http:// or https://").transform((v) => v.replace(/\/$/, "")),
  AGENT_SECRET: optional.refine((v) => !v || v.length >= 16, "must be at least 16 characters"),
  TASK_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2), // background tasks at the same time
});

// empty values count as "not set", so defaults apply
const present = (source) => Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ""));

export function parseEnv(source) {
  const result = envSchema.safeParse(present(source));
  if (!result.success) {
    return { errors: result.error.issues.map((i) => `${i.path.join(".")} ${i.message}`), warnings: [] };
  }
  const env = result.data;
  const prod = env.NODE_ENV === "production";
  const warnings = [];
  if (Boolean(env.AGENT_URL) !== Boolean(env.AGENT_SECRET)) warnings.push("Set both AGENT_URL and AGENT_SECRET, or neither. The job agent is off.");
  if (env.JWT_SECRET.length < 32) warnings.push("JWT_SECRET is short. Use 32 or more random characters.");
  if (prod && env.CLIENT_URL.some((u) => u.includes("localhost"))) warnings.push("CLIENT_URL still points at localhost. Browsers on your real site will be blocked by CORS.");
  if (Boolean(env.EMAIL_USER) !== Boolean(env.EMAIL_PASS)) warnings.push("Set both EMAIL_USER and EMAIL_PASS, or neither. Reminder emails are off.");
  if (env.EMAIL_PASS && env.EMAIL_PASS.replace(/\s/g, "").length !== 16) warnings.push("EMAIL_PASS is not 16 letters. Gmail needs an App Password, so reminder emails will probably fail.");
  return { env, errors: [], warnings };
}

const parsed = parseEnv(process.env);
if (parsed.errors.length) {
  console.error("Cannot start. Fix these values in server/.env:\n" + parsed.errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

export const env = parsed.env;
export const envWarnings = parsed.warnings;
export const isProd = env.NODE_ENV === "production";
