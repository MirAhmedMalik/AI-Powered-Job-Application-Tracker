import { dbOptions } from "./setup.js";
import { describe, test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { openDb, emptyDb, closeDb, startApp, client, newUser } from "./helpers.js";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Session from "../models/Session.js";
import { removeAllSandboxes } from "../demo/sandbox.js";

describe("auth (database)", dbOptions, () => {
  let app;
  before(async () => { await openDb(); app = await startApp(); });
  after(async () => { app.stop(); await closeDb(); });
  beforeEach(emptyDb);

  test("register: hashes the password, sets an httpOnly cookie, never returns the password", async () => {
    const c = client(app.base);
    const r = await c.post("/auth/register", { name: " Ali ", email: " ALI@Test.dev ", password: "a long password" });
    assert.equal(r.status, 201);
    assert.deepEqual([r.body.user.name, r.body.user.email], ["Ali", "ali@test.dev"]);
    assert.ok(!JSON.stringify(r.body).includes("$2"));
    assert.match(r.setCookie, /HttpOnly/);
    assert.match(r.setCookie, /SameSite=Lax/);
    assert.match(r.setCookie, /Path=\/api\/auth/);
    const u = await User.findOne({ email: "ali@test.dev" });
    assert.match(u.password, /^\$2/);
    const s = await Session.findOne({ user: u._id });
    assert.ok(!c.cookie.includes(s.tokenHash), "only a hash is stored");
  });

  test("register: refuses weak and personal passwords, bad emails, duplicates", async () => {
    const c = client(app.base);
    const reg = (o) => c.post("/auth/register", { name: "Ali", email: "ali@test.dev", password: "a long password", ...o });
    assert.match((await reg({ password: "short" })).body.errors.password, /8 characters/);
    assert.match((await reg({ password: "password123" })).body.errors.password, /common/);
    assert.match((await reg({ password: "ali@test.dev" })).body.errors.password, /name or email/);
    assert.match((await reg({ password: "x".repeat(73) })).body.errors.password, /too long/);
    assert.ok((await reg({ email: "nope" })).body.errors.email);
    assert.equal((await reg({})).status, 201);
    const again = await reg({ email: "ALI@test.dev" });
    assert.equal(again.status, 400);
    assert.ok(again.body.errors.email);
  });

  test("register: two requests at the same moment create one account", async () => {
    const make = () => client(app.base).post("/auth/register", { name: "Ali", email: "race@test.dev", password: "a long password" });
    const out = await Promise.all([make(), make(), make()]);
    assert.equal(out.filter((r) => r.status === 201).length, 1);
    assert.equal(await User.countDocuments({ email: "race@test.dev" }), 1);
  });

  test("login: same answer for unknown email and wrong password, and no NoSQL injection", async () => {
    const u = await newUser(app.base);
    const c = client(app.base);
    const wrong = await c.post("/auth/login", { email: u.email, password: "bad password" });
    const unknown = await c.post("/auth/login", { email: "ghost@test.dev", password: "bad password" });
    assert.deepEqual([wrong.status, wrong.body], [unknown.status, unknown.body]);
    for (const body of [{ email: { $gt: "" }, password: { $gt: "" } }, { email: u.email, password: { $ne: "x" } }, { email: ["a"], password: "x" }, {}])
      assert.equal((await c.post("/auth/login", body)).status, 400);
    assert.equal((await c.post("/auth/login", { email: u.email.toUpperCase(), password: "correct horse 9" })).status, 200);
  });

  test("protected routes need a fresh access token", async () => {
    const u = await newUser(app.base);
    const c = client(app.base);
    assert.equal((await c.get("/auth/me")).status, 401);
    const bearer = (t) => c.get("/auth/me", { authorization: `Bearer ${t}` });
    const sign = (d, o = {}) => jwt.sign(d, o.key || process.env.JWT_SECRET, { expiresIn: 60, algorithm: o.alg || "HS256" });
    assert.equal((await bearer(sign({ id: u.user.id }))).status, 401, "token from before sessions");
    assert.equal((await bearer(sign({ id: u.user.id, typ: "access" }, { key: "another-secret-another" }))).status, 401);
    assert.equal((await bearer(jwt.sign({ id: u.user.id, typ: "access" }, null, { algorithm: "none" }))).status, 401);
    assert.equal((await bearer(u.token)).status, 200);
  });

  test("refresh: rotates the cookie and returns a working token", async () => {
    const u = await newUser(app.base);
    const first = u.cookie;
    u.token = "";
    const r = await u.post("/auth/refresh");
    assert.equal(r.status, 200);
    assert.notEqual(u.cookie, first);
    assert.equal(r.body.user.email, u.email);
    assert.equal((await u.get("/auth/me")).status, 200);
  });

  test("refresh: two tabs at once both stay logged in", async () => {
    const u = await newUser(app.base);
    const tab = () => { const c = client(app.base); c.cookie = u.cookie; return c; };
    const [a, b] = [tab(), tab()];
    const out = await Promise.all([a.post("/auth/refresh"), b.post("/auth/refresh")]);
    assert.deepEqual(out.map((r) => r.status), [200, 200]);
    assert.equal(a.cookie, b.cookie, "both get the same next token");
    assert.equal((await a.post("/auth/refresh")).status, 200);
  });

  test("refresh: an old token used later ends the session (stolen cookie)", async () => {
    const u = await newUser(app.base);
    const thief = client(app.base);
    thief.cookie = u.cookie;
    await u.post("/auth/refresh");
    await Session.updateMany({}, { rotatedAt: new Date(Date.now() - 10 * 60 * 1000) });
    assert.equal((await thief.post("/auth/refresh")).status, 401);
    assert.equal((await u.post("/auth/refresh")).status, 401);
    assert.equal(await Session.countDocuments(), 0);
  });

  test("refresh and logout can not be triggered by other sites", async () => {
    const u = await newUser(app.base);
    for (const path of ["/auth/refresh", "/auth/logout"]) {
      assert.equal((await u.post(path, {}, { "x-requested-with": "" })).status, 403);
      assert.equal((await u.post(path, {}, { origin: "https://evil.example" })).status, 403);
    }
    assert.equal((await u.post("/auth/refresh", {}, { origin: "http://localhost:5173" })).status, 200);
  });

  test("CORS answers only our own frontend", async () => {
    const evil = await client(app.base).get("/health", { origin: "https://evil.example" });
    assert.equal(evil.headers.get("access-control-allow-origin"), null);
    const ours = await client(app.base).get("/health", { origin: "http://localhost:5173" });
    assert.equal(ours.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.equal(ours.headers.get("access-control-allow-credentials"), "true");
  });

  test("logout ends the session", async () => {
    const u = await newUser(app.base);
    const copy = client(app.base);
    copy.cookie = u.cookie;
    assert.equal((await u.post("/auth/logout")).status, 200);
    assert.equal(u.cookie, "");
    assert.equal((await copy.post("/auth/refresh")).status, 401);
  });

  test("changing the password logs out other devices, keeps this one", async () => {
    const here = await newUser(app.base);
    const other = client(app.base);
    await other.post("/auth/login", { email: here.email, password: "correct horse 9" });
    const put = (body) => here.put("/auth/password", body);
    assert.equal((await put({ currentPassword: "wrong one", newPassword: "another good one" })).status, 400);
    assert.equal((await put({ currentPassword: "correct horse 9", newPassword: "qwerty123" })).status, 400);
    assert.equal((await put({ currentPassword: "correct horse 9", newPassword: "another good one" })).status, 200);
    assert.equal((await other.post("/auth/refresh")).status, 401);
    assert.equal((await here.post("/auth/refresh")).status, 200);
    assert.equal((await client(app.base).post("/auth/login", { email: here.email, password: "another good one" })).status, 200);
  });

  test("demo: works end to end, and cleaning demos leaves real data alone", async () => {
    const real = await newUser(app.base);
    await real.post("/jobs", { company: "Real", role: "Job" });
    const demo = client(app.base);
    const r = await demo.post("/auth/demo");
    assert.equal(r.status, 201);
    const board = await demo.get("/jobs/board");
    assert.equal(board.body.total, 22);
    assert.ok(!JSON.stringify(board.body).includes("Real"));
    assert.equal((await demo.post("/auth/refresh")).body.user.isDemo, true);
    assert.equal((await demo.put("/auth/me", { name: "X" })).status, 403);

    const { users, jobs } = await removeAllSandboxes();
    assert.deepEqual([users, jobs], [1, 22]);
    assert.equal(await Job.countDocuments(), 1);
    assert.equal((await real.get("/jobs")).body.total, 1);
    assert.equal((await demo.post("/auth/refresh")).status, 401);
  });

  test("errors are safe: no stack traces, request id present", async () => {
    const c = client(app.base);
    const bad = await fetch(app.base + "/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).message, "Invalid JSON body");
    assert.equal((await c.get("/nope")).status, 404);
    const h = await c.get("/health");
    assert.deepEqual([h.body.ok, h.body.db], [true, "up"]);
    assert.ok(h.headers.get("x-request-id"));
    assert.equal(h.headers.get("x-powered-by"), null);
    assert.equal((await c.get("/health/ready")).status, 200);
  });
});
