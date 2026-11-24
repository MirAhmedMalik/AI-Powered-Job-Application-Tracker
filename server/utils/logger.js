import { env, isProd } from "../config/env.js";

// Small structured logger: one JSON line per event in production, plain text in development.
// Never pass request bodies, tokens, CV text or emails to it.
const write = (level, msg, data) => {
  if (env.NODE_ENV === "test") return;
  const out = level === "error" ? console.error : console.log;
  if (isProd) return out(JSON.stringify({ time: new Date().toISOString(), level, msg, ...data }));
  const extra = data && Object.keys(data).length ? " " + Object.entries(data).map(([k, v]) => `${k}=${v}`).join(" ") : "";
  out(`${level === "info" ? "" : `[${level}] `}${msg}${extra}`);
};

export const log = {
  info: (msg, data) => write("info", msg, data),
  warn: (msg, data) => write("warn", msg, data),
  error: (msg, data) => write("error", msg, data),
};
