import Job from "../models/Job.js";
import Match from "../models/Match.js";
import { AppError } from "../utils/AppError.js";
import { MAX_DEMO_JOBS } from "../demo/sandbox.js";

// put a job ad into the user's tracker (status "Saved"). Saving twice returns the same entry.
export async function savePostingToTracker(userId, posting, demoExpiresAt) {
  const key = { user: userId, source: posting.source, externalId: posting.externalId };
  const existing = await Job.findOne(key);
  if (existing) return existing;
  const count = await Job.countDocuments({ user: userId });
  if (demoExpiresAt && count >= MAX_DEMO_JOBS) throw new AppError(403, `The demo is limited to ${MAX_DEMO_JOBS} jobs. Create a free account to add more`);
  if (count >= 5000) throw new AppError(403, "Your tracker is full. Delete some old jobs first");

  const match = await Match.findOne({ user: userId, posting: posting._id }).select("score").lean();
  try {
    return await Job.create({
      ...key,
      company: posting.company,
      role: posting.title,
      status: "Saved",
      link: posting.url,
      applyUrl: posting.applyUrl,
      location: posting.location,
      jobType: posting.jobType,
      description: posting.description || "",
      notes: posting.salary ? `Salary in the ad: ${posting.salary}` : "",
      matchScore: match?.score ?? null,
      applicationStatus: "saved",
      ...(demoExpiresAt && { expiresAt: demoExpiresAt }),
    });
  } catch (err) {
    if (err.code === 11000) return Job.findOne(key); // saved twice at the same moment
    throw err;
  }
}
