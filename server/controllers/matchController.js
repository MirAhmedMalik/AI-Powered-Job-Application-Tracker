import mongoose from "mongoose";
import Cv from "../models/Cv.js";
import Match from "../models/Match.js";
import Posting from "../models/Posting.js";
import { AppError } from "../utils/AppError.js";
import { agent, agentEnabled, requireAgent, AgentError } from "../services/agent.js";
import { toAgentPosting } from "../services/matching.js";
import { savePostingToTracker } from "../services/tracker.js";
import { enqueue, publicTask } from "../services/tasks.js";
import { parseMatchQuery } from "../utils/validators.js";

const CARD = "source externalId url applyUrl company title location jobType employment category tags salary postedAt";

const findPosting = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, "Invalid id");
  const posting = await Posting.findById(id).lean();
  if (!posting) throw new AppError(404, "This job ad is no longer available");
  return posting;
};

// what the agent can do right now (asked at most every 30 seconds)
let cached = { at: 0, value: null };
export async function capabilities(req, res) {
  const off = { agent: false, apply: false, autoSubmit: false, explain: false };
  if (!agentEnabled()) return res.json(off);
  if (Date.now() - cached.at > 30_000) {
    const value = await agent.capabilities().then((c) => ({ agent: true, apply: Boolean(c.apply), autoSubmit: Boolean(c.autoSubmit), explain: Boolean(c.explain) })).catch(() => off);
    cached = { at: Date.now(), value };
  }
  const demo = Boolean(req.demoExpiresAt);
  res.json({ ...cached.value, ...(demo && { apply: false, explain: false }) });
}

// POST /api/matches/run
export async function runMatch(req, res) {
  requireAgent();
  if (!(await Cv.exists({ user: req.userId, status: "ready" }))) throw new AppError(400, "Upload a CV first");
  const task = await enqueue({ type: "match_jobs", user: req.userId, dedupeKey: `match:${req.userId}` });
  res.status(202).json({ task: publicTask(task) });
}

// GET /api/matches?minScore=&search=&source=&jobType=&page=
export async function listMatches(req, res) {
  const q = parseMatchQuery(req.query);
  const user = new mongoose.Types.ObjectId(req.userId);
  const rx = q.search && new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const postingFilter = {
    ...(q.source && { "posting.source": q.source }),
    ...(q.jobType && { "posting.jobType": q.jobType }),
    ...(rx && { $or: [{ "posting.title": rx }, { "posting.company": rx }, { "posting.location": rx }] }),
  };
  const [out] = await Match.aggregate([
    { $match: { user, score: { $gte: q.minScore } } },
    { $sort: { score: -1, _id: 1 } },
    { $limit: 1000 },
    { $lookup: { from: Posting.collection.name, localField: "posting", foreignField: "_id", as: "posting" } },
    { $unwind: "$posting" }, // ads that are gone drop out
    { $match: postingFilter },
    { $facet: {
      total: [{ $count: "n" }],
      items: [
        { $skip: (q.page - 1) * q.limit },
        { $limit: q.limit },
        { $project: { score: 1, reason: 1, matched: 1, missing: 1, flags: 1, parts: 1, explanation: 1, updatedAt: 1, posting: Object.fromEntries(["_id", ...CARD.split(" ")].map((k) => [k, 1])) } },
      ],
    } },
  ]);
  const total = out.total[0]?.n || 0;
  res.json({ items: out.items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)), limit: q.limit });
}

// POST /api/matches/:postingId/explain   (optional, costs a little Claude credit)
export async function explainMatch(req, res) {
  requireAgent();
  const posting = await findPosting(req.params.postingId);
  const match = await Match.findOne({ user: req.userId, posting: posting._id });
  if (!match) throw new AppError(404, "Run the matching first");
  if (match.explanation) return res.json(match.explanation);
  const cv = await Cv.findOne({ user: req.userId, status: "ready" }).lean();
  if (!cv?.profile) throw new AppError(400, "Upload a CV first");
  try {
    const { score, reason, matched, missing } = match;
    const e = await agent.explain({ profile: cv.profile, posting: toAgentPosting(posting), result: { score, reason, matched, missing } });
    const list = (x) => (Array.isArray(x) ? x : []).map((s) => String(s).slice(0, 240)).slice(0, 3);
    match.explanation = { summary: String(e.summary || "").slice(0, 500), strengths: list(e.strengths), gaps: list(e.gaps), tips: list(e.tips) };
    await match.save();
    res.json(match.explanation);
  } catch (err) {
    if (err instanceof AgentError) throw new AppError(err.retry ? 502 : 400, err.message);
    throw err;
  }
}

// POST /api/postings/:id/save
export async function savePosting(req, res) {
  const posting = await findPosting(req.params.id);
  res.status(201).json(await savePostingToTracker(req.userId, posting, req.demoExpiresAt));
}
