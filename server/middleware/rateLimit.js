import { createHash } from "node:crypto";
import rateLimit from "express-rate-limit";
import { readAccessToken } from "../services/tokens.js";
import { env } from "../config/env.js";

// Counters live in memory: correct for one server instance. Use a Redis store when you run several.
const MIN = 60 * 1000;

const make = (windowMs, limit, message, options = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message },
    skip: () => env.NODE_ENV === "test" && !process.env.TEST_RATE_LIMIT,
    ...options,
  });

// logged-in requests count per user, so people who share one IP (campus, mobile data) don't block each other
const byUser = (req) => {
  const data = readAccessToken(req);
  return data ? `u:${data.id}` : `ip:${req.ip}`;
};

// all API routes
export const apiLimiter = make(15 * MIN, 600, "Too many requests. Please slow down.", { keyGenerator: byUser });

// login / register / password, per IP
export const authLimiter = make(15 * MIN, 30, "Too many attempts. Try again in 15 minutes.");

// failed logins per account, so changing IP does not help to guess one person's password
export const accountLimiter = make(15 * MIN, 10, "Too many attempts for this account. Try again in 15 minutes.", {
  skipSuccessfulRequests: true,
  keyGenerator: (req) => createHash("sha256").update(String(req.body?.email || "").trim().toLowerCase()).digest("hex"),
});

// session refresh happens by itself every few minutes
export const refreshLimiter = make(15 * MIN, 200, "Too many requests. Please slow down.");

// new demo accounts, per IP
export const demoLimiter = make(15 * MIN, 10, "Too many demo sessions. Try again in 15 minutes.");

// job agent, per user
export const cvLimiter = make(60 * MIN, 20, "Too many uploads. Try again in an hour.", { keyGenerator: byUser });
export const linkLimiter = make(60 * MIN, 60, "Too many links. Try again later.", { keyGenerator: byUser });
export const matchLimiter = make(60 * MIN, 20, "Too many matching runs. Try again later.", { keyGenerator: byUser });
export const applyLimiter = make(60 * MIN, 20, "Too many applications at once. Quality beats quantity: try again in an hour.", { keyGenerator: byUser });
export const refreshFeedsLimiter = make(15 * MIN, 20, "Too many refreshes. Try again later.", { keyGenerator: byUser });

// AI calls cost money
export const aiLimiter = make(60 * MIN, 30, "AI limit reached. Try again later.", { keyGenerator: byUser });
