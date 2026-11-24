import { randomUUID } from "node:crypto";
import Cv from "../models/Cv.js";
import Job from "../models/Job.js";
import Match from "../models/Match.js";
import Posting from "../models/Posting.js";
import { agent, AgentError } from "./agent.js";
import { registerTask } from "./tasks.js";

const MAX_POSTINGS = 1000;
const KEEP = 30 * 24 * 60 * 60 * 1000;
const strings = (list, max) => (Array.isArray(list) ? list : []).map((s) => String(s).slice(0, 120)).slice(0, max);

export const toAgentPosting = (p) => ({
  id: String(p._id), title: p.title, description: (p.description || "").slice(0, 6000), tags: p.tags || [], location: p.location || "", company: p.company || "", employment: p.employment || "",
});

// score every current job ad against the user's CV
async function matchJobs(task, { signal, progress }) {
  const cv = await Cv.findOne({ user: task.user, status: "ready" }).select("+text").lean();
  if (!cv?.profile) throw new AgentError("Upload a CV first.", { retry: false });
  const postings = await Posting.find().sort({ postedAt: -1, _id: -1 }).limit(MAX_POSTINGS).select("title description tags location company employment source externalId").lean();
  if (!postings.length) throw new AgentError("There are no job ads yet. Refresh the job list first.", { retry: false });
  await progress(0, postings.length);

  const { results, method } = await agent.match({ profile: cv.profile, text: cv.text || "", postings: postings.map(toAgentPosting) }, { signal });
  const byId = new Map(postings.map((p) => [String(p._id), p]));
  const runId = randomUUID();
  const expiresAt = cv.expiresAt || new Date(Date.now() + KEEP);
  const ops = [];
  for (const r of results || []) {
    const score = Math.round(Number(r.score));
    if (!byId.has(String(r.id)) || !(score >= 0 && score <= 100)) continue;
    ops.push({
      updateOne: {
        filter: { user: task.user, posting: byId.get(String(r.id))._id },
        update: {
          $set: {
            score, runId, expiresAt, reason: String(r.reason || "").slice(0, 600), matched: strings(r.matched, 20), missing: strings(r.missing, 20), flags: strings(r.flags, 5),
            parts: { skills: Number(r.parts?.skills) || 0, text: Number(r.parts?.text) || 0, level: Number(r.parts?.level) || 0 }, explanation: null,
          },
        },
        upsert: true,
      },
    });
  }
  if (ops.length) await Match.bulkWrite(ops, { ordered: false });
  await Match.deleteMany({ user: task.user, runId: { $ne: runId } }); // ads that are gone

  // tracker entries that came from these ads get the new score
  const scores = new Map(ops.map((o) => [String(o.updateOne.filter.posting), o.updateOne.update.$set.score]));
  const saved = await Job.find({ user: task.user, externalId: { $gt: "" } }).select("source externalId").lean();
  const key = (x) => `${x.source}|${x.externalId}`;
  const idByKey = new Map(postings.map((p) => [key(p), String(p._id)]));
  const updates = saved.filter((j) => idByKey.has(key(j))).map((j) => ({ updateOne: { filter: { _id: j._id }, update: { matchScore: scores.get(idByKey.get(key(j))) ?? null } } }));
  if (updates.length) await Job.bulkWrite(updates, { ordered: false, timestamps: false });

  await progress(postings.length, postings.length);
  return { matched: ops.length, best: ops.reduce((m, o) => Math.max(m, o.updateOne.update.$set.score), 0), method };
}

registerTask("match_jobs", { run: matchJobs, timeout: 150_000 });
