import Posting from "../models/Posting.js";
import FeedState from "../models/FeedState.js";
import { agent, agentEnabled } from "./agent.js";
import { enqueue, registerTask } from "./tasks.js";

const DAY = 24 * 60 * 60 * 1000;
const KEEP_SEEN = 30 * DAY; // safety net when a feed stops answering
const KEEP_GONE = 2 * DAY; // ad left the feed
const CLAIM_MS = 10 * 60 * 1000;

const str = (v, max) => String(v ?? "").slice(0, max);
const isHttps = (u) => /^https:\/\/[^\s]+$/.test(u || "");

// take only known fields from the agent's answer
function toDoc(p) {
  const posted = p.postedAt ? new Date(p.postedAt) : null;
  return {
    board: str(p.board, 60),
    url: str(p.url, 500),
    applyUrl: str(p.applyUrl, 500),
    company: str(p.company, 120),
    title: str(p.title, 120),
    location: str(p.location, 120),
    jobType: ["Remote", "Hybrid", "Onsite"].includes(p.jobType) ? p.jobType : "",
    employment: str(p.employment, 40),
    category: str(p.category, 60),
    tags: (Array.isArray(p.tags) ? p.tags : []).map((t) => str(t, 40)).slice(0, 12),
    salary: str(p.salary, 80),
    description: str(p.description, 8000),
    postedAt: posted && !Number.isNaN(posted.getTime()) ? posted : null,
  };
}

export async function savePostings(feed, source, items, { complete = true } = {}) {
  const now = new Date();
  const ops = (items || [])
    .filter((p) => p.externalId && p.title && p.company && isHttps(p.url) && isHttps(p.applyUrl))
    .map((p) => ({
      updateOne: {
        filter: { source, externalId: str(p.externalId, 120) },
        update: { $set: { ...toDoc(p), feed, lastSeenAt: now, expiresAt: new Date(now.getTime() + KEEP_SEEN) } },
        upsert: true,
      },
    }));
  if (ops.length) await Posting.bulkWrite(ops, { ordered: false });
  // ads that are no longer in a fresh, complete answer go away soon
  if (complete) {
    const gone = new Date(now.getTime() + KEEP_GONE);
    await Posting.updateMany({ feed, lastSeenAt: { $lt: now }, expiresAt: { $gt: gone } }, { expiresAt: gone });
  }
  return ops.length;
}

// run fn over items, at most n at a time
async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) await fn(queue.shift()); }));
}

async function refreshFeeds(task, { signal, progress }) {
  const { feeds } = await agent.feeds({ signal });
  const keys = feeds.map((f) => f.key);
  for (const f of feeds)
    await FeedState.updateOne({ key: f.key }, { $set: { source: f.source, label: f.label, credit: f.credit } }, { upsert: true });
  await FeedState.deleteMany({ key: { $nin: keys } });

  const due = await FeedState.find({ nextAt: { $lte: new Date() } }).lean();
  let done = 0, found = 0, failed = 0;
  await progress(0, due.length);

  await pool(due, 2, async (f) => {
    if (signal.aborted) return;
    // claim the feed, so two servers never call one source together
    const now = new Date();
    const claim = await FeedState.updateOne({ key: f.key, nextAt: { $lte: now } }, { nextAt: new Date(now.getTime() + CLAIM_MS) });
    if (claim.modifiedCount) {
      try {
        const r = await agent.fetchFeed(f.key, { signal });
        const count = await savePostings(f.key, f.source, r.jobs, { complete: !r.stale });
        found += count;
        await FeedState.updateOne({ key: f.key }, { lastRunAt: new Date(r.fetchedAt * 1000), nextAt: new Date(r.nextAt * 1000), count, error: r.stale ? "Using older results" : "" });
      } catch (err) {
        failed++;
        const wait = Math.max(CLAIM_MS, (err.retryAfter || 0) * 1000);
        await FeedState.updateOne({ key: f.key }, { nextAt: new Date(Date.now() + wait), error: String(err.message).slice(0, 200) });
      }
    }
    await progress(++done, due.length, f.label);
  });
  return { feeds: due.length, postings: found, failed };
}

registerTask("refresh_feeds", { run: refreshFeeds, timeout: 8 * 60 * 1000 });

// is any feed due? (also true before the very first run)
export async function feedsDue() {
  const [total, due] = await Promise.all([FeedState.estimatedDocumentCount(), FeedState.exists({ nextAt: { $lte: new Date() } })]);
  return total === 0 || Boolean(due);
}

// start a refresh if one is due. Returns the task, or null when everything is fresh.
export async function refreshIfDue() {
  if (!agentEnabled() || !(await feedsDue())) return null;
  return enqueue({ type: "refresh_feeds", dedupeKey: "feeds", maxAttempts: 2 });
}
