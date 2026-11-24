import { toDateInput } from "./format";

// Turn jobs into calendar events: follow-ups (date only) and interviews (date + time).
// Each event has a "key" = yyyy-mm-dd used to place it on a day.
export function buildEvents(jobs) {
  const events = [];
  for (const job of jobs) {
    if (job.followUpDate && (job.status === "Applied" || job.status === "Interview")) {
      events.push({
        id: `f-${job._id}`,
        type: "followup",
        key: toDateInput(job.followUpDate),
        date: new Date(job.followUpDate),
        title: `Follow up · ${job.company}`,
        job,
      });
    }
    for (const iv of job.interviews || []) {
      const d = new Date(iv.date);
      const pad = (n) => String(n).padStart(2, "0");
      events.push({
        id: `i-${iv._id || iv.date}`,
        type: "interview",
        key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, // local day
        date: d,
        title: `${iv.title || "Interview"} · ${job.company}`,
        interview: iv,
        job,
      });
    }
  }
  return events.sort((a, b) => a.key.localeCompare(b.key) || a.date - b.date);
}
