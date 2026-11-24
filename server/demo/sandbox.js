import { randomUUID } from "node:crypto";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Cv from "../models/Cv.js";
import Match from "../models/Match.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";
import { buildSampleJobs } from "./sampleJobs.js";
import { sampleProfile } from "./sampleCv.js";

// Every visitor gets a private throwaway account with its own copy of the sample jobs.
// User and jobs carry the same expiresAt, and MongoDB TTL indexes delete them.
// Real accounts never have expiresAt, so the TTL indexes can not touch them.

export const DEMO_HOURS = 2;
export const MAX_SANDBOXES = 200; // active at once, protects the free database
export const MAX_DEMO_JOBS = 60; // per sandbox

export const demoEnabled = () => env.DEMO_ENABLED;

export async function createSandbox(now = new Date()) {
  if (!demoEnabled()) throw new AppError(404, "The demo is turned off");

  const active = await User.countDocuments({ isDemo: true, expiresAt: { $gt: now } });
  if (active >= MAX_SANDBOXES) throw new AppError(503, "The demo is busy right now. Try again in a few minutes");

  const expiresAt = new Date(now.getTime() + DEMO_HOURS * 60 * 60 * 1000);
  const user = await User.create({
    name: "Ayesha Khan",
    email: `demo-${randomUUID()}@demo.invalid`,
    password: "!", // not a bcrypt hash, so a password login can never match
    isDemo: true,
    expiresAt,
  });

  try {
    const jobs = buildSampleJobs(now).map((job) => ({ ...job, user: user._id, expiresAt }));
    await Job.insertMany(jobs, { timestamps: false });
    // a ready profile without a file (uploads are off in the demo)
    await Cv.create({ user: user._id, version: "demo", status: "ready", fileName: "sample-cv.pdf", fileType: "pdf", size: 0, profile: sampleProfile, expiresAt });
  } catch (err) {
    await Promise.allSettled([Job.deleteMany({ user: user._id }), Cv.deleteMany({ user: user._id }), User.deleteOne({ _id: user._id })]);
    throw err;
  }
  return user;
}

// used by "npm run demo:clean"
export async function removeAllSandboxes() {
  const ids = await User.find({ isDemo: true }).distinct("_id");
  const jobs = await Job.deleteMany({ user: { $in: ids } });
  await Cv.deleteMany({ user: { $in: ids } });
  await Match.deleteMany({ user: { $in: ids } });
  const users = await User.deleteMany({ _id: { $in: ids }, isDemo: true });
  return { users: users.deletedCount, jobs: jobs.deletedCount };
}
