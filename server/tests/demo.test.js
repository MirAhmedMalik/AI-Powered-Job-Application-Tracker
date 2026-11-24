import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import Job from "../models/Job.js";
import User from "../models/User.js";
import protect, { blockDemo, demoAnswer } from "../middleware/auth.js";
import { signAccess, readAccessToken } from "../services/tokens.js";
import { buildSampleJobs } from "../demo/sampleJobs.js";
import { buildStats } from "../utils/stats.js";

const run = (mw, req) => {
  const out = { next: false };
  const res = { status: (s) => ((out.status = s), res), json: (b) => ((out.body = b), res) };
  mw(req, res, (err) => ((out.next = true), (out.err = err)));
  return out;
};

test("sample jobs are valid documents and cover every status", () => {
  const user = new User({ name: "x", email: "x@y.zz", password: "!" });
  const jobs = buildSampleJobs();
  for (const j of jobs) assert.equal(new Job({ ...j, user: user._id }).validateSync(), undefined);
  for (const s of ["Applied", "Interview", "Offer", "Rejected"]) assert.ok(jobs.some((j) => j.status === s), s);
  assert.ok(jobs.every((j) => j.statusHistory.at(-1).status === j.status), "history ends at the current status");
  assert.ok(jobs.some((j) => j.interviews.some((i) => i.date > new Date())), "has an upcoming interview");
});

test("sample people use reserved example.com addresses", () => {
  for (const j of buildSampleJobs()) for (const c of j.contacts) assert.match(c.email, /@example\.com$/);
});

test("real users and jobs never get expiresAt (TTL can not delete them)", () => {
  const u = new User({ name: "Real", email: "real@y.zz", password: "x" });
  assert.equal(u.expiresAt, undefined);
  assert.equal(u.isDemo, false);
  assert.equal(new Job({ company: "A", role: "B", user: u._id }).expiresAt, undefined);
});

test("demo token is marked, real token is not", () => {
  const bearer = (user) => ({ headers: { authorization: "Bearer " + signAccess(user, "s1") } });
  const soon = new Date(Date.now() + 5 * 60 * 1000);
  const demo = bearer({ _id: "1", isDemo: true, expiresAt: soon });
  const real = bearer({ _id: "2" });
  assert.ok(run(protect, demo).next && run(protect, real).next);
  assert.ok(demo.demoExpiresAt > new Date());
  assert.ok(readAccessToken(demo).exp * 1000 <= soon.getTime(), "never outlives the demo");
  assert.equal(real.demoExpiresAt, undefined);

  assert.equal(run(blockDemo, demo).err.status, 403);
  assert.equal(run(blockDemo, real).err, undefined);

  assert.deepEqual(run(demoAnswer({ sample: true }), demo).body, { sample: true });
  assert.ok(run(demoAnswer({ sample: true }), real).next);
});

test("stats: reply time and source quality", () => {
  const day = (n) => new Date(Date.UTC(2026, 0, n));
  const s = buildStats([
    { status: "Interview", source: "Referral", appliedDate: day(1), statusHistory: [{ status: "Applied", date: day(1) }, { status: "Interview", date: day(5) }] },
    { status: "Rejected", source: "Indeed", appliedDate: day(1), statusHistory: [{ status: "Applied", date: day(1) }, { status: "Rejected", date: day(11) }] },
    { status: "Applied", source: "Indeed", appliedDate: day(1), statusHistory: [{ status: "Applied", date: day(1) }] },
    { status: "Offer", appliedDate: day(1), statusHistory: [{ status: "Offer", date: day(1) }] }, // added late: not counted in reply time
  ]);
  assert.equal(s.medianDaysToReply, 7);
  assert.deepEqual(s.bySource.find((x) => x.name === "Indeed"), { name: "Indeed", count: 2, responded: 1, interviewed: 0, responseRate: 50 });
  assert.equal(buildStats([]).medianDaysToReply, null);
});
