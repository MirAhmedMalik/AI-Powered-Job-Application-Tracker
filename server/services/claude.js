import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";
import { log } from "../utils/logger.js";

export const aiEnabled = () => Boolean(env.ANTHROPIC_API_KEY);

// Call the Claude Messages API and return the text answer
export async function askClaude({ system, prompt, maxTokens = 1000 }) {
  const key = env.ANTHROPIC_API_KEY;
  if (!key) throw new AppError(503, "AI is not set up. Add ANTHROPIC_API_KEY in server/.env");

  let r;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.CLAUDE_MODEL || "claude-haiku-5-5",
        // current models think before they answer, and that counts against the limit too
        max_tokens: maxTokens + 2000,
        output_config: { effort: "low" },
        system,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    log.warn("AI request failed", { error: err.message });
    throw new AppError(502, "Could not reach the AI service. Try again");
  }

  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    log.warn("AI error", { status: r.status, type: data.error?.type });
    if (r.status === 401) throw new AppError(502, "AI key is invalid");
    if (r.status === 429) throw new AppError(429, "AI is busy. Try again in a minute");
    throw new AppError(502, "AI service error. Check your API key and credits");
  }

  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

// read the JSON even if the model adds extra text or code fences
export function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new AppError(502, "Could not read the AI answer. Try again");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AppError(502, "Could not read the AI answer. Try again");
  }
}
