import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.js";
import jobRoutes from "./routes/jobs.js";
import aiRoutes from "./routes/ai.js";
import { agentRoutes, applicationRoutes, cvRoutes, matchRoutes, postingRoutes, taskRoutes } from "./routes/agent.js";
import "./services/feeds.js"; // registers the background task types
import "./services/cv.js";
import "./services/matching.js";
import "./services/applying.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import requestLog from "./middleware/requestLog.js";
import sanitize from "./middleware/sanitize.js";
import { notFound, errorHandler } from "./middleware/error.js";
import { dbReady } from "./config/db.js";
import { env, isProd } from "./config/env.js";

// builds the Express app without starting it (tests use this too)
export function createApp() {
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY); // correct client IPs behind Render / Vercel
  app.set("query parser", "simple"); // ?a[$gt]=1 stays a plain string key

  app.use(requestLog);

  // this server only answers JSON and CSV, so the page policy can forbid everything
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: "cross-origin" }, // the frontend may live on another domain (CORS still decides)
      hsts: isProd,
    })
  );

  app.use(
    cors({
      // no origin = same-origin, curl, server to server
      origin: (origin, cb) => cb(null, !origin || env.CLIENT_URL.includes(origin)),
      credentials: true, // refresh cookie
      exposedHeaders: ["Content-Disposition", "X-Request-Id"],
      maxAge: 600,
    })
  );

  app.get("/", (req, res) => res.send("Job Tracker API running"));
  // "is the process up": always 200, used by uptime pings. db tells if MongoDB is reachable.
  app.get("/api/health", (req, res) => res.json({ ok: true, db: dbReady() ? "up" : "down", time: new Date().toISOString() }));
  // "can it serve requests": 503 while MongoDB is down
  app.get("/api/health/ready", (req, res) => res.status(dbReady() ? 200 : 503).json({ ok: dbReady() }));

  app.use("/api", apiLimiter);
  app.use(cookieParser());
  app.use("/api/cv", (req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); }, cvRoutes); // reads its own body (a file)
  app.use(express.json({ limit: "200kb" }));
  app.use(sanitize); // strip $ / . keys (NoSQL injection)
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store"); // personal data: never in shared caches
    next();
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/postings", postingRoutes);
  app.use("/api/tasks", taskRoutes);
  app.use("/api/matches", matchRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/agent", agentRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
