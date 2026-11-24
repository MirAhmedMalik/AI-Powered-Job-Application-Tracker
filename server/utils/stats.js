import { APPLIED_STATUSES as STATUSES } from "./constants.js";

const DAY = 24 * 60 * 60 * 1000;

// Monday of that week (UTC), as a number
const weekStart = (date) => {
  const d = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const dayIndex = (new Date(d).getUTCDay() + 6) % 7; // Mon = 0
  return d - dayIndex * DAY;
};

// did this job ever reach this status? (uses history, so Rejected-after-interview still counts)
const reached = (job, status) =>
  job.status === status || (job.statusHistory || []).some((h) => h.status === status);

const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

// a "response" = the company moved it past Applied (interview, offer or rejection)
const REPLIES = ["Interview", "Offer", "Rejected"];
const hasResponse = (job) => REPLIES.includes(job.status) || (job.statusHistory || []).some((h) => REPLIES.includes(h.status));
const hasInterview = (job) => reached(job, "Interview") || reached(job, "Offer");

const groupBy = (jobs, key, emptyLabel) => {
  const map = new Map();
  for (const j of jobs) {
    const name = j[key] || emptyLabel;
    const g = map.get(name) || { name, count: 0, responded: 0, interviewed: 0 };
    g.count++;
    if (hasResponse(j)) g.responded++;
    if (hasInterview(j)) g.interviewed++;
    map.set(name, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, responseRate: pct(g.responded, g.count) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

// middle value of "days from applied to the first reply". null when no job has a dated reply.
// Jobs that were added after the reply (history does not start at Applied) are left out.
const medianDaysToReply = (jobs) => {
  const days = [];
  for (const j of jobs) {
    const h = (j.statusHistory || []).filter((x) => x.status !== "Saved");
    const reply = h.find((x) => REPLIES.includes(x.status));
    if (h[0]?.status !== "Applied" || !reply?.date || !j.appliedDate) continue;
    days.push(Math.max(0, Math.round((new Date(reply.date) - new Date(j.appliedDate)) / DAY)));
  }
  if (!days.length) return null;
  days.sort((a, b) => a - b);
  const mid = Math.floor(days.length / 2);
  return days.length % 2 ? days[mid] : Math.round((days[mid - 1] + days[mid]) / 2);
};

// all numbers for dashboard + analytics
export function buildStats(all, now = new Date(), weeks = 12) {
  const jobs = all.filter((j) => j.status !== "Saved");
  const total = jobs.length;

  const byStatus = STATUSES.map((status) => ({
    status,
    count: jobs.filter((j) => j.status === status).length,
  }));

  const thisWeek = weekStart(now);
  const perWeek = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = thisWeek - i * 7 * DAY; // start of that week
    perWeek.push({
      week: new Date(start).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      count: jobs.filter((j) => j.appliedDate && weekStart(new Date(j.appliedDate)) === start).length,
    });
  }

  const responded = jobs.filter(hasResponse).length;
  const interviewed = jobs.filter(hasInterview).length;
  const offers = jobs.filter((j) => reached(j, "Offer")).length;
  const active = jobs.filter((j) => j.status === "Applied" || j.status === "Interview").length;

  return {
    total,
    saved: all.length - jobs.length,
    active,
    byStatus,
    perWeek,
    responded,
    interviewed,
    offers,
    responseRate: pct(responded, total),
    interviewRate: pct(interviewed, total),
    offerRate: pct(offers, total),
    medianDaysToReply: medianDaysToReply(jobs),
    funnel: [
      { stage: "Applied", count: total },
      { stage: "Responded", count: responded },
      { stage: "Interview", count: interviewed },
      { stage: "Offer", count: offers },
    ],
    bySource: groupBy(jobs, "source", "Not set"),
    byJobType: groupBy(jobs, "jobType", "Not set"),
  };
}
