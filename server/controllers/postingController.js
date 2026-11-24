import mongoose from "mongoose";
import Posting from "../models/Posting.js";
import FeedState from "../models/FeedState.js";
import AgentTask from "../models/AgentTask.js";
import { AppError } from "../utils/AppError.js";
import { agent, agentEnabled, requireAgent, AgentError } from "../services/agent.js";
import { refreshIfDue } from "../services/feeds.js";
import { publicTask } from "../services/tasks.js";
import { parsePostingQuery, validateLink } from "../utils/validators.js";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const CARD = "source externalId url applyUrl company title location jobType employment category tags salary postedAt";

// GET /api/postings?search=&source=&jobType=&days=&page=
// Public on purpose: Remotive does not allow its listings behind a sign-up.
export async function listPostings(req, res) {
  const q = parsePostingQuery(req.query);
  const filter = {};
  for (const word of q.search.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const rx = new RegExp(escapeRegex(word), "i");
    (filter.$and ||= []).push({ $or: [{ title: rx }, { company: rx }, { location: rx }, { tags: rx }] });
  }
  if (q.source) filter.source = q.source;
  if (q.jobType) filter.jobType = q.jobType;
  if (q.days) filter.postedAt = { $gte: new Date(Date.now() - q.days * 24 * 60 * 60 * 1000) };

  const total = await Posting.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / q.limit));
  const page = Math.min(pages, q.page);
  const items = await Posting.find(filter).select(CARD).sort({ postedAt: -1, _id: -1 }).skip((page - 1) * q.limit).limit(q.limit).lean();

  // opening the page keeps the feeds fresh (each source still has its own minimum time)
  const task = page === 1 ? await refreshIfDue().catch(() => null) : null;
  res.json({ items, total, page, pages, limit: q.limit, refreshing: task ? publicTask(task).id : null });
}

// GET /api/postings/:id
export async function getPosting(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, "Invalid id");
  const posting = await Posting.findById(req.params.id).select(`${CARD} description`).lean();
  if (!posting) throw new AppError(404, "This job ad is no longer available");
  res.json(posting);
}

// GET /api/postings/sources   names, credits and freshness
export async function listSources(req, res) {
  const feeds = await FeedState.find().sort({ key: 1 }).select("-_id key source label credit lastRunAt nextAt count error").lean();
  res.json({ agent: agentEnabled(), feeds });
}

// POST /api/postings/refresh
export async function refresh(req, res) {
  requireAgent();
  const task = await refreshIfDue();
  if (task) return res.status(202).json({ task: publicTask(task) });
  const next = await FeedState.findOne().sort({ nextAt: 1 }).select("nextAt").lean();
  res.json({ task: null, nextAt: next?.nextAt || null });
}

// POST /api/postings/link   { url }   details for "add job by link"
export async function resolveLink(req, res) {
  requireAgent();
  const { url } = validateLink(req.body);
  try {
    res.json(await agent.resolveLink(url));
  } catch (err) {
    if (err instanceof AgentError) throw new AppError(err.retry ? 502 : 400, err.message);
    throw err;
  }
}

// GET /api/tasks/:id   status of background work (yours, or shared feed refreshes)
export async function getTask(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, "Invalid id");
  const task = await AgentTask.findOne({ _id: req.params.id, user: { $in: [req.userId, null] } }).lean();
  if (!task) throw new AppError(404, "Task not found");
  res.json(publicTask(task));
}
