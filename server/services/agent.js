import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

// The Python agent (folder agent/). Only this server talks to it.

export const agentEnabled = () => Boolean(env.AGENT_URL && env.AGENT_SECRET);

export function requireAgent() {
  if (!agentEnabled()) throw new AppError(503, "The job agent is not set up. Add AGENT_URL and AGENT_SECRET in server/.env and start the agent");
}

// retry = trying again later can help. The message is safe to show.
export class AgentError extends Error {
  constructor(message, { retry = true, retryAfter = 0 } = {}) {
    super(message);
    this.retry = retry;
    this.retryAfter = retryAfter;
  }
}

async function call(method, path, { body, json, signal, timeout = 60_000 } = {}) {
  requireAgent();
  const limit = AbortSignal.timeout(timeout);
  let res;
  try {
    res = await fetch(env.AGENT_URL + path, {
      method,
      headers: { "x-agent-secret": env.AGENT_SECRET, "content-type": json ? "application/json" : "application/octet-stream" },
      body: json ? JSON.stringify(json) : body,
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
      redirect: "error",
    });
  } catch (err) {
    if (err.name === "TimeoutError") throw new AgentError("The job agent took too long.");
    throw new AgentError("The job agent can't be reached. Is it running?");
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  if (res.status === 401) throw new AgentError("AGENT_SECRET is different in server/.env and agent/.env.", { retry: false });
  const known = res.status === 422 || res.status === 502;
  throw new AgentError(known && data.message ? String(data.message).slice(0, 200) : "The job agent had a problem.", {
    retry: data.retry ?? res.status >= 500,
    retryAfter: Number(data.retryAfter) || 0,
  });
}

export const agent = {
  parseCv: (file, options) => call("POST", "/cv/parse", { ...options, body: file, timeout: 60_000 }),
  feeds: (options) => call("GET", "/feeds", { ...options, timeout: 30_000 }),
  fetchFeed: (key, options) => call("POST", "/feeds/fetch", { ...options, json: { key }, timeout: 150_000 }),
  capabilities: () => call("GET", "/capabilities", { timeout: 8_000 }),
  match: (data, options) => call("POST", "/match", { ...options, json: data, timeout: 120_000 }),
  explain: (data) => call("POST", "/match/explain", { json: data, timeout: 100_000 }),
  applyStart: (data, options) => call("POST", "/apply/start", { ...options, json: data, timeout: 120_000 }),
  applyResume: (data, options) => call("POST", "/apply/resume", { ...options, json: data, timeout: 120_000 }),
  resolveLink: (url) => call("POST", "/links/resolve", { json: { url }, timeout: 30_000 }),
};
