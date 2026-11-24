// shared lists (keep in sync with client/src/lib/constants.js)
export const STATUSES = ["Saved", "Applied", "Interview", "Offer", "Rejected"];
// a Saved job is not an application yet, so it does not count in the statistics
export const APPLIED_STATUSES = ["Applied", "Interview", "Offer", "Rejected"];
export const JOB_TYPES = ["Remote", "Onsite", "Hybrid"];
export const PRIORITIES = ["Low", "Medium", "High"];
export const SOURCES = ["LinkedIn", "Rozee", "Indeed", "Glassdoor", "Referral", "Company website", "Remotive", "RemoteOK", "Greenhouse", "Lever", "Adzuna", "Other"];
// agent workflow of a job ("" = not started by the agent)
export const APPLICATION_STATUSES = ["", "saved", "preparing", "awaiting_approval", "approved", "opened", "rejected", "submitted", "failed"];
export const INTERVIEW_MODES = ["Online", "Onsite", "Phone"];
