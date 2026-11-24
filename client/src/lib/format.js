// Date-only fields (applied, follow-up) are saved as UTC midnight -> show them in UTC
// so the day never shifts. Date-time fields (interviews) are shown in local time.

export const fmtDate = (d, opts = {}) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", ...opts }) : "—";

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";

export const fmtTime = (d) => new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

// yyyy-mm-dd for <input type="date">
export const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// yyyy-mm-ddThh:mm (local) for <input type="datetime-local">
export const toDateTimeInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  const pad = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

// "today" as yyyy-mm-dd in UTC date terms, matching date-only fields
export const todayKey = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())).toISOString().slice(0, 10);
};

// relative day label: "Today", "Tomorrow", "in 3 days", "2 days ago"
export function relativeDay(dateKey) {
  const a = new Date(todayKey() + "T00:00:00Z");
  const b = new Date(dateKey + "T00:00:00Z");
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

const compact = (n) => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);

export function fmtSalary(job) {
  const { salaryMin: min, salaryMax: max, salaryCurrency: cur = "PKR" } = job || {};
  if (min == null && max == null) return "";
  if (min != null && max != null) return min === max ? `${cur} ${compact(min)}` : `${cur} ${compact(min)}–${compact(max)}`;
  return min != null ? `${cur} ${compact(min)}+` : `Up to ${cur} ${compact(max)}`;
}

export const initials = (text = "") =>
  text.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";

// stable color per company name (for avatars)
const AVATAR_COLORS = [
  "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
];
export const avatarColor = (text = "") =>
  AVATAR_COLORS[[...text].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

export const errorMessage = (err, fallback = "Something went wrong") =>
  err?.response?.data?.message || (err?.message === "Network Error" ? "Cannot reach the server" : fallback);

export const cn = (...parts) => parts.filter(Boolean).join(" ");
