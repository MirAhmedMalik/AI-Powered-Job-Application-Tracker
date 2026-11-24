// npm run demo:seed   create one demo sandbox now (checks that seeding works)
// npm run demo:clean  delete every demo account and its jobs (real accounts are never touched)
import mongoose from "mongoose";
import { env } from "../config/env.js";
import Job from "../models/Job.js";
import { createSandbox, removeAllSandboxes } from "../demo/sandbox.js";

const action = process.argv[2];
if (!["seed", "clean"].includes(action)) {
  console.error("Use: npm run demo:seed  or  npm run demo:clean");
  process.exit(1);
}

await mongoose.connect(env.MONGO_URI);
try {
  if (action === "seed") {
    const user = await createSandbox();
    const count = await Job.countDocuments({ user: user._id });
    console.log(`Demo sandbox created with ${count} jobs. It deletes itself at ${user.expiresAt.toISOString()}.`);
  } else {
    const { users, jobs } = await removeAllSandboxes();
    console.log(`Removed ${users} demo accounts and ${jobs} demo jobs.`);
  }
} finally {
  await mongoose.disconnect();
}
