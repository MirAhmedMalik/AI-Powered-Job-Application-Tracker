import AgentTask from "../models/AgentTask.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";
import { log } from "../utils/logger.js";
import { AgentError } from "./agent.js";

// Background queue on MongoDB: limited concurrency, time limits, retries with growing pauses.
// A task that was running when the server died is picked up again after its lock ends.

const MAX_ACTIVE_PER_USER = 3;
const KEEP_MS = 24 * 60 * 60 * 1000;
const IDLE_POLL_MS = 15_000;

const handlers = new Map(); // type -> { run, timeout, onFail }
export const registerTask = (type, handler) => handlers.set(type, { timeout: 120_000, ...handler });

export const publicTask = (t) => ({
  id: t._id,
  type: t.type,
  status: t.status,
  progress: t.progress,
  result: t.result,
  error: t.error,
  createdAt: t.createdAt,
});

export async function enqueue({ type, user = null, payload = {}, dedupeKey, maxAttempts = 3 }) {
  if (user && (await AgentTask.countDocuments({ user, active: true })) >= MAX_ACTIVE_PER_USER)
    throw new AppError(429, "You already have work in progress. Wait until it finishes");
  let task;
  try {
    task = await AgentTask.create({ type, user, payload, maxAttempts, active: true, ...(dedupeKey && { dedupeKey }) });
  } catch (err) {
    if (err.code !== 11000) throw err;
    task = await AgentTask.findOne({ dedupeKey, active: true }); // the same work is already waiting
    if (!task) return enqueue({ type, user, payload, dedupeKey, maxAttempts }); // it finished just now
  }
  kick();
  return task;
}

async function claim() {
  const now = new Date();
  const longest = Math.max(120_000, ...[...handlers.values()].map((h) => h.timeout));
  return AgentTask.findOneAndUpdate(
    {
      type: { $in: [...handlers.keys()] },
      $or: [
        { status: "queued", runAt: { $lte: now } },
        { status: "running", lockedUntil: { $lt: now } }, // its server died
      ],
    },
    { status: "running", lockedUntil: new Date(now.getTime() + longest + 30_000), $inc: { attempts: 1 } },
    { sort: { runAt: 1 }, new: true }
  );
}

const finish = (task, fields) =>
  AgentTask.updateOne(
    { _id: task._id, attempts: task.attempts }, // not if another server took over meanwhile
    { $set: { ...fields, expiresAt: new Date(Date.now() + KEEP_MS) }, $unset: { active: 1, lockedUntil: 1 } }
  );

async function run(task) {
  const { run: work, timeout, onFail } = handlers.get(task.type);
  const abort = new AbortController();
  let timer;
  try {
    if (task.attempts > task.maxAttempts) throw new AgentError("The server restarted while this was running.", { retry: false });
    const progress = (done, total, note = "") => AgentTask.updateOne({ _id: task._id }, { progress: { done, total, note } });
    const result = await Promise.race([
      work(task, { signal: abort.signal, progress }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          abort.abort();
          reject(new AgentError("This took too long and was stopped."));
        }, timeout);
      }),
    ]);
    await finish(task, { status: "done", result: result ?? null, error: "" });
  } catch (err) {
    const known = err instanceof AgentError || err instanceof AppError;
    const message = known ? err.message : "Something went wrong. Try again later.";
    if (!known) log.error("Task crashed", { task: String(task._id), type: task.type, error: err.stack || err.message });
    const retry = (err.retry ?? !known) && task.attempts < task.maxAttempts;
    if (retry) {
      const wait = err.retryAfter ? err.retryAfter * 1000 : RETRY.base * 4 ** (task.attempts - 1);
      await AgentTask.updateOne(
        { _id: task._id, attempts: task.attempts },
        { $set: { status: "queued", runAt: new Date(Date.now() + wait), error: message }, $unset: { lockedUntil: 1 } }
      );
      setTimeout(kick, Math.min(wait, 60_000) + 50).unref();
    } else {
      await finish(task, { status: "failed", error: message });
      await onFail?.(task, message);
    }
    log.warn("Task attempt failed", { task: String(task._id), type: task.type, attempt: task.attempts, retry, message });
  } finally {
    clearTimeout(timer);
  }
}

export const RETRY = { base: 5000 }; // 5 s, 20 s, 80 s (tests make it shorter)

let started = false;
let busy = 0;
let poll = null;

// fill the free slots with waiting tasks
export async function kick() {
  if (!started) return;
  while (busy < env.TASK_CONCURRENCY) {
    busy++;
    let task = null;
    try {
      task = await claim();
    } catch (err) {
      log.warn("Task queue can't reach MongoDB", { error: err.message });
    }
    if (!task) {
      busy--;
      return;
    }
    run(task)
      .catch((err) => log.error("Task could not be saved", { error: err.message }))
      .finally(() => {
        busy--;
        kick();
      });
  }
}

export function startWorker() {
  started = true;
  poll = setInterval(kick, IDLE_POLL_MS);
  poll.unref();
  kick();
}

export async function stopWorker() {
  started = false;
  clearInterval(poll);
  for (let i = 0; busy > 0 && i < 80; i++) await new Promise((r) => setTimeout(r, 100));
}
