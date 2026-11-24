import Cv from "../models/Cv.js";
import { agent, AgentError } from "./agent.js";
import { registerTask } from "./tasks.js";
import { cleanProfile } from "../utils/cvProfile.js";

// read the uploaded file, send it to the agent, keep the result
async function parseCv(task, { signal }) {
  const { user } = task;
  const { version } = task.payload;
  const cv = await Cv.findOne({ user, version }).select("+file");
  if (!cv) return { skipped: true }; // deleted or replaced meanwhile

  const out = await agent.parseCv(cv.file, { signal });
  if (!out.profile || typeof out.text !== "string") throw new AgentError("The job agent had a problem.");
  await Cv.updateOne(
    { user, version },
    { status: "ready", text: out.text.slice(0, 40_000), profile: cleanProfile(out.profile), profileEdited: false, pages: Number(out.pages) || 0, error: "" }
  );
  return { skills: out.profile.skills?.length || 0 };
}

registerTask("parse_cv", {
  run: parseCv,
  timeout: 90_000,
  onFail: (task, message) => Cv.updateOne({ user: task.user, version: task.payload.version }, { status: "failed", error: message }),
});
