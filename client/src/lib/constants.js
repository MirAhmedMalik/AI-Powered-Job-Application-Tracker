// keep in sync with server/utils/constants.js
export const STATUSES = ["Saved", "Applied", "Interview", "Offer", "Rejected"];
export const JOB_TYPES = ["Remote", "Onsite", "Hybrid"];
export const PRIORITIES = ["Low", "Medium", "High"];
export const SOURCES = ["LinkedIn", "Rozee", "Indeed", "Glassdoor", "Referral", "Company website", "Remotive", "RemoteOK", "Greenhouse", "Lever", "Adzuna", "Other"];
export const INTERVIEW_MODES = ["Online", "Onsite", "Phone"];
export const CURRENCIES = ["PKR", "USD", "EUR", "GBP", "AED"];

// chart / dot colors (checked for color-blind separation)
export const STATUS_HEX = {
  Saved: "#8a8a96",
  Applied: "#3b82f6",
  Interview: "#c27803",
  Offer: "#0d9488",
  Rejected: "#e11d48",
};

export const PRIORITY_STYLES = {
  High: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  Medium: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  Low: "bg-surface-2 text-muted",
};

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "company", label: "Company A–Z" },
  { value: "updated", label: "Recently updated" },
];
