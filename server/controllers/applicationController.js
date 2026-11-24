import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Application from "../models/Application.js";
import Cv from "../models/Cv.js";
import Posting from "../models/Posting.js";
import { AppError } from "../utils/AppError.js";
import { agent, requireAgent } from "../services/agent.js";
import { markSubmitted, setTracker } from "../services/applying.js";
import { savePostingToTracker } from "../services/tracker.js";
import { enqueue, publicTask } from "../services/tasks.js";
import { validateApproval } from "../utils/validators.js";

const KEEP = 30 * 24 * 60 * 60 * 1000;
const FILLABLE_SOURCES = ["Greenhouse", "Lever"];
const ACTIVE = ["preparing", "awaiting_approval", "approved"];

const card = (a) => ({
  id: a._id, job: a.job, source: a.source, company: a.company, title: a.title, applyUrl: a.applyUrl, status: a.status, error: a.error, createdAt: a.createdAt, updatedAt: a.updatedAt,
});
const full = (a) => ({ ...card(a), fields: a.fields, formHash: a.formHash, result: a.result, approvedAt: a.approvedAt });

const mine = (req) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, "Invalid id");
  return { _id: req.params.id, user: req.userId };
};
const find = async (req) => {
  const app = await Application.findOne(mine(req));
  if (!app) throw new AppError(404, "Application not found");
  return app;
};

// POST /api/applications   { postingId }   prepare a form (nothing is sent)
export async function createApplication(req, res) {
  requireAgent();
  if (!mongoose.isValidObjectId(req.body?.postingId)) throw new AppError(400, "Invalid id");
  const posting = await Posting.findById(req.body.postingId).lean();
  if (!posting) throw new AppError(404, "This job ad is no longer available");
  if (!FILLABLE_SOURCES.includes(posting.source)) throw new AppError(400, `The agent fills in Greenhouse and Lever forms only. Open the ${posting.source} page and apply there`);
  if (!(await Cv.exists({ user: req.userId, status: "ready" }))) throw new AppError(400, "Upload a CV first");

  const job = await savePostingToTracker(req.userId, posting, req.demoExpiresAt);
  const waiting = await Application.findOne({ user: req.userId, job: job._id, status: { $in: ACTIVE } });
  if (waiting) return res.json({ application: full(waiting), task: null }); // already prepared or on its way

  const app = await Application.create({
    user: req.userId, job: job._id, posting: posting._id, source: posting.source, company: posting.company, title: posting.title, applyUrl: posting.applyUrl,
    threadId: randomUUID(), expiresAt: new Date(Date.now() + KEEP),
  });
  try {
    const task = await enqueue({ type: "prepare_application", user: req.userId, payload: { application: String(app._id) }, dedupeKey: `prepare:${app._id}`, maxAttempts: 2 });
    await setTracker(app, "preparing");
    res.status(202).json({ application: full(app), task: publicTask(task) });
  } catch (err) {
    await app.deleteOne(); // too much work waiting
    throw err;
  }
}

// GET /api/applications
export async function listApplications(req, res) {
  const items = await Application.find({ user: req.userId }).sort({ createdAt: -1 }).limit(100).select("-fields -result").lean();
  res.json(items.map(card));
}

// GET /api/applications/:id
export async function getApplication(req, res) {
  res.json(full(await find(req)));
}

// GET /api/applications/:id/screenshot
export async function getScreenshot(req, res) {
  const app = await Application.findOne(mine(req)).select("+screenshot");
  if (!app?.screenshot?.length) throw new AppError(404, "No preview picture");
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Content-Disposition", "inline");
  res.send(app.screenshot);
}

// POST /api/applications/:id/approve   { formHash, answers: [{ key, value }] }
export async function approve(req, res) {
  requireAgent();
  const { formHash, answers } = validateApproval(req.body);
  const app = await find(req);
  if (app.status !== "awaiting_approval") throw new AppError(409, "This application is not waiting for approval");
  if (formHash !== app.formHash) throw new AppError(409, "The form changed. Reload the page and check it again");

  const byKey = new Map(app.fields.map((f) => [f.key, f]));
  for (const key of answers.keys()) {
    const f = byKey.get(key);
    if (!f) throw new AppError(400, "The form changed. Reload the page and check it again");
    if (f.category !== "auto" && f.category !== "ask") throw new AppError(400, `"${f.label}" can only be filled in by you, on the page itself`);
  }
  const fields = app.fields.map((f) => {
    if (!answers.has(f.key)) return f;
    const given = answers.get(f.key);
    const value = f.type === "checkbox" ? [given].flat().filter(Boolean) : String([given].flat()[0] ?? "").trim();
    if (f.options.length && [value].flat().some((v) => v && !f.options.includes(v))) throw new AppError(400, `Choose one of the listed answers for "${f.label}"`);
    const changed = JSON.stringify(value) !== JSON.stringify(f.value);
    return { ...f, value, filledBy: changed ? (value.length ? "user" : "") : f.filledBy };
  });

  // one approval only, also when the button is pressed twice
  const ok = await Application.findOneAndUpdate(
    { ...mine(req), status: "awaiting_approval", formHash },
    { status: "approved", fields, approvedAt: new Date() },
    { new: true }
  );
  if (!ok) throw new AppError(409, "This application is not waiting for approval");
  let task;
  try {
    task = await enqueue({ type: "open_application", user: req.userId, payload: { application: String(ok._id) }, dedupeKey: `open:${ok._id}`, maxAttempts: 1 });
  } catch (err) {
    await Application.updateOne({ _id: ok._id, status: "approved" }, { status: "awaiting_approval" }); // nothing was opened
    throw err;
  }
  await setTracker(ok, "approved");
  res.status(202).json({ application: full(ok), task: publicTask(task) });
}

// POST /api/applications/:id/reject
export async function reject(req, res) {
  const app = await Application.findOneAndUpdate(
    { ...mine(req), status: { $in: ["preparing", "awaiting_approval", "failed"] } },
    { status: "rejected", fields: [], formHash: "", $unset: { screenshot: 1 } },
    { new: true }
  );
  if (!app) {
    await find(req); // 404 when it is not yours
    throw new AppError(409, "This application can't be rejected any more");
  }
  await setTracker(app, "rejected");
  agent.applyResume({ threadId: app.threadId, approved: false }).catch(() => {}); // lets the agent forget it
  res.json(full(app));
}

// POST /api/applications/:id/submitted   the user pressed Submit on the page
export async function confirmSubmitted(req, res) {
  const app = await Application.findOneAndUpdate({ ...mine(req), status: "opened" }, { status: "submitted" }, { new: true });
  if (!app) {
    await find(req);
    throw new AppError(409, "Open the application first");
  }
  await markSubmitted(app);
  res.json(full(app));
}

// DELETE /api/applications/:id   forget the form answers (the tracker entry stays)
export async function deleteApplication(req, res) {
  const app = await Application.findOneAndDelete(mine(req));
  if (!app) throw new AppError(404, "Application not found");
  if (ACTIVE.includes(app.status)) agent.applyResume({ threadId: app.threadId, approved: false }).catch(() => {});
  res.json({ message: "Deleted" });
}
