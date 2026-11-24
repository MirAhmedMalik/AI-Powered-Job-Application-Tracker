import { readAccessToken } from "../services/tokens.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

// blocks requests that have no valid access token
const protect = (req, res, next) => {
  const data = readAccessToken(req);
  if (!data) return next(new AppError(401, "Session expired. Please log in again"));
  req.userId = data.id; // every query below is scoped to this id
  req.sessionId = data.sid;
  if (data.demo) req.demoExpiresAt = new Date(data.demo * 1000); // set only for demo accounts
  next();
};

// account changes make no sense in a throwaway demo account
export const blockDemo = (req, res, next) =>
  next(req.demoExpiresAt ? new AppError(403, "This is turned off in the demo. Create a free account to use it") : undefined);

// demo accounts get a fixed sample answer instead of a real (paid) AI call
export const demoAnswer = (answer) => (req, res, next) => (req.demoExpiresAt ? res.json(answer) : next());

// Cookie-based routes (refresh, logout): other sites must not be able to trigger them.
// A custom header forces a CORS check, and the Origin must be ours.
export const sameOriginOnly = (req, res, next) => {
  const origin = req.get("origin");
  const ok = req.get("x-requested-with") === "jobtracker" && (!origin || env.CLIENT_URL.includes(origin));
  next(ok ? undefined : new AppError(403, "Request blocked"));
};

export default protect;
