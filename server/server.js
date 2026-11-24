import mongoose from "mongoose";
import { env, envWarnings } from "./config/env.js"; // first: checks the environment
import connectDB from "./config/db.js";
import { createApp } from "./app.js";
import { startReminders, stopReminders } from "./utils/reminders.js";
import { startWorker, stopWorker } from "./services/tasks.js";
import { log } from "./utils/logger.js";

envWarnings.forEach((w) => log.warn(w));

try {
  await connectDB();
} catch (err) {
  log.error("Cannot reach MongoDB. Check MONGO_URI and the Atlas network access list.", { error: err.message });
  process.exit(1);
}

const server = createApp().listen(env.PORT, () => log.info(`Server on http://localhost:${env.PORT}`));
// longer than the proxies in front (Render, Vercel), so they never reuse a connection we just closed
server.keepAliveTimeout = 65_000;
server.headersTimeout = 70_000;

startReminders();
startWorker(); // background tasks (CV reading, job feeds)

// hosts send SIGTERM before a restart: finish open requests, then close the database
let closing = false;
const shutdown = (signal) => {
  if (closing) return;
  closing = true;
  log.info(`${signal} received, closing`);
  stopReminders();
  server.close(async () => {
    await stopWorker();
    await mongoose.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (err) => log.error("Unhandled rejection", { error: err?.stack || String(err) }));
