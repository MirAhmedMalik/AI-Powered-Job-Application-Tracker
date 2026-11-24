import { randomUUID } from "node:crypto";
import { log } from "../utils/logger.js";

// Gives every request an id and logs one line when it finishes.
// Only the path is logged: query strings can hold search text, bodies can hold personal data.
export default function requestLog(req, res, next) {
  req.id = randomUUID().slice(0, 8);
  res.setHeader("X-Request-Id", req.id);
  const start = process.hrtime.bigint();
  const path = req.path;

  res.on("finish", () => {
    if (path === "/api/health") return; // uptime pings would fill the log
    const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e6);
    const level = res.statusCode >= 500 ? "error" : "info";
    log[level](`${req.method} ${path} ${res.statusCode}`, { ms, req: req.id, ...(req.userId && { user: String(req.userId) }) });
  });
  next();
}
