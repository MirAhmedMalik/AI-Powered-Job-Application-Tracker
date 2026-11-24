import "./setup.js";
import { test, before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

const { default: User } = await import("../models/User.js");
const { default: Job } = await import("../models/Job.js");
const { default: Cv } = await import("../models/Cv.js");
const { default: Session } = await import("../models/Session.js");
const { createApp } = await import("../app.js");
const { MAX_DEMO_JOBS, MAX_SANDBOXES } = await import("../demo/sandbox.js");

// real routes, controllers and middleware; only the database calls are replaced
const db = { active: 0, jobCount: 0, users: [], jobs: [], created: [] };
let server, base;

before(async () => {
  mock.method(User, "countDocuments", async () => db.active);
  mock.method(User, "create", async (d) => { const u = new User(d); db.users.push(u); return u; });
  mock.method(User, "deleteOne", async () => ({}));
  mock.method(Job, "deleteMany", async () => ({}));
  mock.method(Job, "insertMany", async (d) => db.jobs.push(...d));
  mock.method(Job, "countDocuments", async () => db.jobCount);
  mock.method(Job, "create", async (d) => { const j = new Job(d); db.created.push(j); return j; });

  mock.method(Cv, "create", async (d) => new Cv(d));
  mock.method(Cv, "deleteMany", async () => ({}));
  mock.method(Session, "create", async (d) => new Session(d));

  await new Promise((r) => (server = createApp().listen(0, r)));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => { server.close(); server.closeAllConnections(); mock.restoreAll(); });
beforeEach(() => Object.assign(db, { active: 0, jobCount: 0, users: [], jobs: [], created: [] }));

const call = async (path, { token, body, method = "POST" } = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};

test("demo creates a private user whose jobs all expire with it", async () => {
  const { status, body } = await call("/auth/demo");
  assert.equal(status, 201);
  assert.equal(body.user.isDemo, true);
  assert.match(body.user.email, /@demo\.invalid$/);
  assert.equal(body.user.password, undefined);
  const [user] = db.users;
  assert.ok(db.jobs.length > 15);
  assert.ok(db.jobs.every((j) => String(j.user) === String(user._id) && +j.expiresAt === +user.expiresAt));
});

test("two visitors never share an account", async () => {
  const a = await call("/auth/demo");
  const b = await call("/auth/demo");
  assert.notEqual(a.body.user.id, b.body.user.id);
});

test("demo visitor: new jobs expire, account changes are blocked, AI is a sample", async () => {
  const { body: { token } } = await call("/auth/demo");
  const made = await call("/jobs", { token, body: { company: "A", role: "B" } });
  assert.equal(made.status, 201);
  assert.ok(db.created[0].expiresAt > new Date());

  assert.equal((await call("/auth/me", { token, method: "PUT", body: { name: "X" } })).status, 403);
  assert.equal((await call("/auth/password", { token, method: "PUT", body: { currentPassword: "a", newPassword: "bbbbbbbb" } })).status, 403);

  const ai = await call("/ai/match", { token, body: { jobDescription: "x", cvText: "y" } });
  assert.equal(ai.body.sample, true);
});

test("a visitor can not send their own expiresAt or owner", async () => {
  const { body: { token, user } } = await call("/auth/demo");
  await call("/jobs", { token, body: { company: "A", role: "B", expiresAt: "2099-01-01", user: "000000000000000000000001" } });
  assert.ok(db.created[0].expiresAt < new Date("2099-01-01"));
  assert.equal(String(db.created[0].user), user.id);
});

test("limits: jobs per demo, and active demos", async () => {
  const { body: { token } } = await call("/auth/demo");
  db.jobCount = MAX_DEMO_JOBS;
  assert.equal((await call("/jobs", { token, body: { company: "A", role: "B" } })).status, 403);
  db.active = MAX_SANDBOXES;
  assert.equal((await call("/auth/demo")).status, 503);
});
