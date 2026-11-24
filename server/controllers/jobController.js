import { once } from "node:events";
import mongoose from "mongoose";
import Job, { COLLATION } from "../models/Job.js";
import { AppError } from "../utils/AppError.js";
import { validateJob, parseListQuery, parseBoardQuery, parseEventsQuery, parseFilterQuery } from "../utils/validators.js";
import { buildStats } from "../utils/stats.js";
import { MAX_DEMO_JOBS } from "../demo/sandbox.js";
import { csvCell } from "../utils/csv.js";
import { STATUSES } from "../utils/constants.js";

const MAX_JOBS = 5000; // per account
const DAY = 24 * 60 * 60 * 1000;

// make search text safe for regex
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SORTS = {
  newest: { appliedDate: -1, _id: -1 },
  oldest: { appliedDate: 1, _id: 1 },
  company: { company: 1, _id: 1 },
  updated: { updatedAt: -1, _id: -1 },
  added: { createdAt: -1, _id: -1 },
};

// what a card or a table row shows. Long texts (notes, description) are loaded only on the details page.
const CARD_FIELDS =
  "company role status link location jobType source priority starred salaryMin salaryMax salaryCurrency " +
  "appliedDate followUpDate reminderSent matchScore applicationStatus interviews._id interviews.title interviews.date interviews.mode createdAt updatedAt";

const toId = (userId) => new mongoose.Types.ObjectId(userId);

// Mongo filter from checked query params. Always starts with the owner.
function buildFilter(userId, q) {
  const filter = { user: toId(userId) };
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [{ company: rx }, { role: rx }, { location: rx }];
  }
  for (const key of ["status", "jobType", "priority", "source"]) if (q[key]) filter[key] = q[key];
  if (q.starred) filter.starred = true;
  if (q.from || q.to) filter.appliedDate = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
  return filter;
}

const findMyJob = async (req) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, "Invalid id");
  const job = await Job.findOne({ _id: req.params.id, user: req.userId });
  if (!job) throw new AppError(404, "Job not found");
  return job;
};

// GET /api/jobs?search=&status=&jobType=&priority=&source=&starred=&from=&to=&sort=&page=&limit=
export async function listJobs(req, res) {
  const q = parseListQuery(req.query);
  const filter = buildFilter(req.userId, q);
  const total = await Job.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / q.limit));
  const page = Math.min(pages, q.page);

  const find = Job.find(filter).select(CARD_FIELDS).sort(SORTS[q.sort]).skip((page - 1) * q.limit).limit(q.limit).lean();
  if (q.sort === "company") find.collation(COLLATION); // only this index is case-insensitive
  res.json({ items: await find, total, page, pages, limit: q.limit });
}

// GET /api/jobs/board?limit=25 + the same filters.  First cards of every column, and the real totals.
export async function getBoard(req, res) {
  const q = parseBoardQuery(req.query);
  const filter = buildFilter(req.userId, q);
  const columns = q.status ? [q.status] : STATUSES;

  const [counts, ...lists] = await Promise.all([
    Job.aggregate([{ $match: filter }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    ...columns.map((status) =>
      Job.find({ ...filter, status }).select(CARD_FIELDS).sort(SORTS.newest).limit(q.limit).lean()
    ),
  ]);

  const totals = Object.fromEntries(STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0]));
  res.json({ items: lists.flat(), totals, total: Object.values(totals).reduce((a, b) => a + b, 0), limit: q.limit });
}

// GET /api/jobs/events?from=&to=&overdue=1   jobs with a follow-up or interview in the range
export async function getEvents(req, res) {
  const { from, to, overdue } = parseEventsQuery(req.query);
  const open = { status: { $in: ["Applied", "Interview"] } };
  const jobs = await Job.find({
    user: req.userId,
    $or: [
      { followUpDate: { ...(!overdue && { $gte: from }), $lte: to, $ne: null }, ...open },
      { interviews: { $elemMatch: { date: { $gte: from, $lte: to } } } },
    ],
  })
    .select(CARD_FIELDS)
    .limit(500)
    .lean();
  res.json(jobs);
}

// GET /api/jobs/options   short list for the "use a saved job" picker
export async function getOptions(req, res) {
  res.json(await Job.find({ user: req.userId }).select("company role").sort(SORTS.updated).limit(200).lean());
}

// GET /api/jobs/:id
export async function getJob(req, res) {
  res.json(await findMyJob(req));
}

// POST /api/jobs
export async function createJob(req, res) {
  const data = validateJob(req.body, { isCreate: true });
  const demo = req.demoExpiresAt;
  const count = await Job.countDocuments({ user: req.userId });
  if (demo && count >= MAX_DEMO_JOBS) throw new AppError(403, `The demo is limited to ${MAX_DEMO_JOBS} jobs. Create a free account to add more`);
  if (count >= MAX_JOBS) throw new AppError(403, `You reached the limit of ${MAX_JOBS} jobs. Delete some old ones first`);

  const job = await Job.create({ ...data, user: req.userId, ...(demo && { expiresAt: demo }) });
  res.status(201).json(job);
}

// PUT /api/jobs/:id  (partial update is fine: only sent fields change)
export async function updateJob(req, res) {
  const data = validateJob(req.body);
  const job = await findMyJob(req);

  // follow-up date changed -> allow a new reminder email
  if ("followUpDate" in data) {
    const key = (d) => (d ? d.toISOString().slice(0, 10) : "");
    if (key(data.followUpDate) !== key(job.followUpDate)) job.reminderSent = false;
  }

  // interviews: keep "reminderSent" only if the date did not change
  if (data.interviews) {
    data.interviews = data.interviews.map(({ _id, ...iv }) => {
      const old = _id && mongoose.isValidObjectId(_id) ? job.interviews.id(_id) : null;
      const sameDate = old && old.date?.getTime() === iv.date.getTime();
      return { ...(old && { _id }), ...iv, reminderSent: sameDate ? old.reminderSent : false };
    });
  }
  if (data.contacts) {
    data.contacts = data.contacts.map(({ _id, ...c }) => (_id && mongoose.isValidObjectId(_id) ? { _id, ...c } : c));
  }

  job.set(data);
  // one side sent: compare with the stored other side
  if (("salaryMin" in data || "salaryMax" in data) && job.salaryMin != null && job.salaryMax != null && job.salaryMin > job.salaryMax)
    throw new AppError(400, "Max salary must be more than min salary", { salaryMax: "Max salary must be more than min salary" });
  await job.save();
  res.json(job);
}

// PATCH /api/jobs/:id/star  (toggle favorite)
export async function toggleStar(req, res) {
  const job = await findMyJob(req);
  job.starred = !job.starred;
  await job.save();
  res.json(job);
}

// DELETE /api/jobs/:id
export async function deleteJob(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, "Invalid id");
  const { deletedCount } = await Job.deleteOne({ _id: req.params.id, user: req.userId });
  if (!deletedCount) throw new AppError(404, "Job not found");
  res.json({ message: "Job deleted" });
}

// GET /api/jobs/stats?days=30|90  (no days = all time)
export async function getStats(req, res) {
  const days = { 30: 30, 90: 90 }[req.query.days];
  const filter = { user: req.userId };
  if (days) filter.appliedDate = { $gte: new Date(Date.now() - days * DAY) };

  const jobs = await Job.find(filter).select("status appliedDate statusHistory source jobType -_id").limit(MAX_JOBS).lean();
  res.json(buildStats(jobs, new Date(), days ? Math.ceil(days / 7) + 1 : 12));
}

const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const CSV_COLUMNS = [
  ["Company", (j) => j.company],
  ["Role", (j) => j.role],
  ["Status", (j) => j.status],
  ["Priority", (j) => j.priority || ""],
  ["Starred", (j) => (j.starred ? "Yes" : "No")],
  ["Location", (j) => j.location || ""],
  ["Job type", (j) => j.jobType || ""],
  ["Salary min", (j) => j.salaryMin ?? ""],
  ["Salary max", (j) => j.salaryMax ?? ""],
  ["Currency", (j) => (j.salaryMin != null || j.salaryMax != null ? j.salaryCurrency || "" : "")],
  ["Source", (j) => j.source || ""],
  ["Applied date", (j) => day(j.appliedDate)],
  ["Follow-up date", (j) => day(j.followUpDate)],
  ["Next interview", (j) => {
    const next = (j.interviews || []).map((i) => new Date(i.date)).filter((x) => x >= new Date()).sort((a, b) => a - b)[0];
    return next ? next.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
  }],
  ["Contacts", (j) => (j.contacts || []).map((c) => [c.name, c.email, c.phone].filter(Boolean).join(" / ")).join("; ")],
  ["Link", (j) => j.link || ""],
  ["Notes", (j) => j.notes || ""],
];

// GET /api/jobs/export  (CSV, same filters as the list; streamed, so memory stays flat)
export async function exportCsv(req, res) {
  const filter = buildFilter(req.userId, parseFilterQuery(req.query));
  const cursor = Job.find(filter).select("-description -statusHistory").sort(SORTS.newest).limit(MAX_JOBS).lean().cursor();

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="job-applications-${day(new Date())}.csv"`);
  // BOM so Excel reads UTF-8 correctly
  res.write("﻿" + CSV_COLUMNS.map(([h]) => csvCell(h)).join(","));
  for await (const job of cursor) {
    const line = "\r\n" + CSV_COLUMNS.map(([, get]) => csvCell(get(job))).join(",");
    if (!res.write(line)) await once(res, "drain");
    if (res.destroyed) return cursor.close(); // the visitor closed the tab
  }
  res.end();
}
