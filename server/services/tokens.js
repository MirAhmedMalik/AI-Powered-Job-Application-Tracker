import { createHash, createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import Session from "../models/Session.js";
import { AppError } from "../utils/AppError.js";
import { env, isProd } from "../config/env.js";

// Two tokens:
// - access token: JWT, 15 minutes, kept in browser memory, sent in the Authorization header
// - refresh token: random, 30 days, in an httpOnly cookie that scripts can not read.
//   It changes on every use, and only its hash is stored.

const ACCESS_SECONDS = 15 * 60;
const REFRESH_DAYS = 30;
const GRACE_MS = 60 * 1000; // two tabs refreshing together, or a retry after a lost answer
export const COOKIE = "jt_refresh";

const hash = (value) => createHash("sha256").update(value).digest("hex");

// the next refresh token is computed from the old one with a server key,
// so a retry inside the grace time gets exactly the same new token
const nextSecret = (secret) => createHmac("sha256", `${env.JWT_SECRET}:refresh`).update(secret).digest("base64url");

const cookieOptions = () => ({
  httpOnly: true,
  secure: isProd || env.COOKIE_SAMESITE === "none",
  sameSite: env.COOKIE_SAMESITE,
  path: "/api/auth",
});

const setCookie = (res, session, secret) =>
  res.cookie(COOKIE, `${session._id}.${secret}`, { ...cookieOptions(), expires: session.expiresAt });

export const clearCookie = (res) => res.clearCookie(COOKIE, cookieOptions());

export function signAccess(user, sessionId) {
  const data = { id: String(user._id), sid: String(sessionId), typ: "access" };
  let seconds = ACCESS_SECONDS;
  if (user.isDemo) {
    data.demo = Math.floor(user.expiresAt.getTime() / 1000); // when the demo ends
    seconds = Math.max(1, Math.min(seconds, data.demo - Math.floor(Date.now() / 1000)));
  }
  return jwt.sign(data, env.JWT_SECRET, { expiresIn: seconds, algorithm: "HS256" });
}

// data inside a valid access token, or null. (Tokens from before sessions have no typ and are refused.)
export function readAccessToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  try {
    const data = jwt.verify(header.slice(7), env.JWT_SECRET, { algorithms: ["HS256"] });
    return data.typ === "access" ? data : null;
  } catch {
    return null;
  }
}

export async function openSession(req, res, user) {
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = user.isDemo ? user.expiresAt : new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
  const session = await Session.create({
    user: user._id,
    tokenHash: hash(secret),
    expiresAt,
    userAgent: String(req.get("user-agent") || "").slice(0, 200),
  });
  setCookie(res, session, secret);
  return signAccess(user, session._id);
}

const readCookie = (req) => {
  const [id, secret] = String(req.cookies?.[COOKIE] || "").split(".");
  return /^[0-9a-f]{24}$/.test(id || "") && secret ? { id, secret } : null;
};

// swap the refresh token for a new one. Returns the session, or throws 401.
export async function rotateSession(req, res) {
  const cookie = readCookie(req);
  if (!cookie) throw new AppError(401, "Not logged in");
  const now = new Date();
  const oldHash = hash(cookie.secret);
  const secret = nextSecret(cookie.secret);

  // atomic: only one request can use up a given token
  const session = await Session.findOneAndUpdate(
    { _id: cookie.id, tokenHash: oldHash, expiresAt: { $gt: now } },
    { tokenHash: hash(secret), prevHash: oldHash, rotatedAt: now },
    { new: true }
  );
  if (session) {
    setCookie(res, session, secret);
    return session;
  }

  const current = await Session.findOne({ _id: cookie.id, expiresAt: { $gt: now } });
  if (current?.prevHash === oldHash) {
    // the same token moments later: another tab was first, or the last answer got lost
    if (now - current.rotatedAt < GRACE_MS) {
      setCookie(res, current, secret);
      return current;
    }
    // an old token used later: it may be stolen, so end this session for everyone
    await Session.deleteOne({ _id: current._id });
  }
  clearCookie(res);
  throw new AppError(401, "Session expired. Please log in again");
}

export async function closeSession(req, res) {
  const cookie = readCookie(req);
  if (cookie) await Session.deleteOne({ _id: cookie.id, $or: [{ tokenHash: hash(cookie.secret) }, { prevHash: hash(cookie.secret) }] });
  clearCookie(res);
}

export const closeOtherSessions = (userId, keepId) => Session.deleteMany({ user: userId, _id: { $ne: keepId } });
