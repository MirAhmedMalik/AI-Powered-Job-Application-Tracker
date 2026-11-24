import Application from "../models/Application.js";
import Cv from "../models/Cv.js";
import Job from "../models/Job.js";
import User from "../models/User.js";
import { agent, AgentError } from "./agent.js";
import { registerTask } from "./tasks.js";

const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
const CATEGORIES = ["auto", "ask", "file", "sensitive", "consent"];

// keep the tracker entry in step with the application
export const setTracker = (app, applicationStatus, extra = {}) =>
  Job.updateOne({ _id: app.job, user: app.user }, { $set: { applicationStatus, ...extra } });

// what may be typed into forms
export function formProfile(profile, hasCv) {
  const words = (profile.name || "").trim().split(/\s+/).filter(Boolean);
  const links = profile.links || [];
  const find = (rx) => links.find((l) => rx.test(l)) || "";
  const linkedin = find(/linkedin\.com/i);
  const github = find(/github\.com/i);
  return {
    firstName: words.slice(0, -1).join(" ") || words[0] || "",
    lastName: words.length > 1 ? words.at(-1) : "",
    fullName: words.join(" "),
    email: profile.email || "",
    phone: profile.phone || "",
    linkedin,
    github,
    website: links.find((l) => l !== linkedin && l !== github) || "",
    hasCv,
  };
}

// the agent's plan, reduced to what we know. Sensitive and consent fields never carry a value.
function cleanFields(list) {
  return (Array.isArray(list) ? list : []).slice(0, 120).map((f) => {
    const category = CATEGORIES.includes(f.category) ? f.category : "sensitive";
    const mayHold = category === "auto" || category === "ask";
    return {
      key: String(f.key || "").slice(0, 200),
      label: String(f.label || "").slice(0, 300),
      type: String(f.type || "").slice(0, 20),
      required: Boolean(f.required),
      options: (Array.isArray(f.options) ? f.options : []).map((o) => String(o).slice(0, 120)).slice(0, 300),
      category,
      value: mayHold ? (Array.isArray(f.value) ? f.value.map(String).slice(0, 50) : String(f.value ?? "").slice(0, 4000)) : "",
      filledBy: ["cv", "user"].includes(f.filledBy) ? f.filledBy : "",
    };
  }).filter((f) => f.key);
}

const failApplication = async (task, message) => {
  const app = await Application.findOneAndUpdate({ _id: task.payload.application, user: task.user, status: { $in: ["preparing", "approved"] } }, { status: "failed", error: message });
  if (app) await setTracker(app, "failed");
};

// step 1: read the form, fill a sealed copy, stop
async function prepare(task, { signal }) {
  const app = await Application.findOne({ _id: task.payload.application, user: task.user, status: "preparing" });
  if (!app) return { skipped: true };
  const cv = await Cv.findOne({ user: task.user, status: "ready" }).lean();
  if (!cv?.profile) throw new AgentError("Upload a CV first.", { retry: false });

  const out = await agent.applyStart({ threadId: app.threadId, url: app.applyUrl, profile: formProfile(cv.profile, cv.size > 0) }, { signal });
  if (out.status !== "awaiting_approval" || !out.formHash) throw new AgentError("The job agent had a problem.");
  const done = await Application.updateOne(
    { _id: app._id, status: "preparing" },
    { status: "awaiting_approval", fields: cleanFields(out.fields), formHash: String(out.formHash), screenshot: Buffer.from(String(out.screenshot || ""), "base64"), error: "" }
  );
  if (done.modifiedCount) await setTracker(app, "awaiting_approval");
  return { fields: out.fields?.length || 0 };
}

registerTask("prepare_application", { run: prepare, timeout: 150_000, onFail: failApplication });

// step 2, only after approval: open the visible, filled page. Never retried, so it can't open twice.
async function openApproved(task, { signal }) {
  const app = await Application.findOne({ _id: task.payload.application, user: task.user, status: "approved" });
  if (!app) return { skipped: true };
  const [cv, user] = await Promise.all([Cv.findOne({ user: task.user }).select("+file"), User.findById(task.user).select("settings").lean()]);
  const answers = Object.fromEntries(app.fields.filter((f) => f.category === "auto" || f.category === "ask").map((f) => [f.key, f.value]));

  const out = await agent.applyResume(
    {
      threadId: app.threadId,
      approved: true,
      formHash: app.formHash,
      answers,
      autoSubmit: user?.settings?.autoSubmit === true,
      cv: cv?.file?.length ? { name: cv.fileName, mime: MIME[cv.fileType], data: cv.file.toString("base64") } : null,
    },
    { signal }
  );
  const submitted = out.status === "submitted";
  const result = {
    notFilled: (out.notFilled || []).map((s) => String(s).slice(0, 200)).slice(0, 40),
    leftForYou: (out.leftForYou || []).map((s) => String(s).slice(0, 200)).slice(0, 40),
    cvAttached: Boolean(out.cvAttached),
    note: String(out.note || "").slice(0, 300),
  };
  await Application.updateOne({ _id: app._id, status: "approved" }, { status: submitted ? "submitted" : "opened", result, error: "", $unset: { screenshot: 1 } });
  if (submitted) await markSubmitted(app);
  else await setTracker(app, "approved");
  return { status: submitted ? "submitted" : "opened" };
}

registerTask("open_application", { run: openApproved, timeout: 150_000, onFail: failApplication });

// the tracker entry becomes a real application
export async function markSubmitted(app) {
  const job = await Job.findOne({ _id: app.job, user: app.user });
  if (!job) return;
  job.applicationStatus = "submitted";
  if (job.status === "Saved") job.status = "Applied"; // also sets the applied date and the history
  await job.save();
}
