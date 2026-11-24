import { dbOptions } from "./setup.js";
import { describe, test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { openDb, emptyDb, closeDb, startApp, client, newUser } from "./helpers.js";
import { env } from "../config/env.js";
import Cv from "../models/Cv.js";
import Job from "../models/Job.js";
import Posting from "../models/Posting.js";
import FeedState from "../models/FeedState.js";
import AgentTask from "../models/AgentTask.js";
import { enqueue, registerTask, startWorker, stopWorker, RETRY } from "../services/tasks.js";
import { AgentError } from "../services/agent.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PDF = Buffer.from("%PDF-1.7 fake file for tests");
const PROFILE = { name: "Ali", skills: ["React", "react", "Node.js"], education: [], projects: [{ title: "App", description: "x", skills: [] }], links: ["https://github.com/a", "javascript:alert(1)"], evil: { $where: 1 } };
const posting = (id, extra = {}) => ({
  source: "Remotive", externalId: String(id), url: `https://remotive.com/j/${id}`, applyUrl: `https://remotive.com/j/${id}`, company: "Acme", title: `React Developer ${id}`,
  location: "Worldwide", jobType: "Remote", tags: ["react"], description: "Long text", postedAt: new Date().toISOString(), ...extra,
});

describe("agent (database, fake agent)", dbOptions, () => {
  let app, me, fakeServer;
  const fake = { calls: [], answer: {} }; // answer[path] = [status, body] or function

  before(async () => {
    await openDb();
    fakeServer = http.createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c)).on("end", async () => {
        const body = Buffer.concat(chunks);
        fake.calls.push({ path: req.url, secret: req.headers["x-agent-secret"], body });
        let a = fake.answer[req.url];
        if (typeof a === "function") a = await a(body);
        const [status, data] = a || [404, {}];
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
      });
    });
    await new Promise((r) => fakeServer.listen(0, "127.0.0.1", r));
    env.AGENT_URL = `http://127.0.0.1:${fakeServer.address().port}`;
    RETRY.base = 50;
    app = await startApp();
  });
  after(async () => {
    await stopWorker();
    app.stop();
    fakeServer.close();
    fakeServer.closeAllConnections();
    await closeDb();
  });
  beforeEach(async () => {
    await stopWorker();
    await emptyDb();
    fake.calls = [];
    fake.answer = { "/cv/parse": [200, { type: "pdf", pages: 1, text: "SECRET CV TEXT", profile: PROFILE }] };
    me = await newUser(app.base);
    startWorker();
  });

  const upload = async (who, file = PDF, name = "My CV.pdf") => {
    const res = await fetch(app.base + "/cv", {
      method: "POST",
      headers: { "content-type": "application/pdf", "x-file-name": encodeURIComponent(name), ...(who?.token && { authorization: `Bearer ${who.token}` }) },
      body: file,
    });
    return { status: res.status, body: await res.json() };
  };
  const waitTask = async (id, who = me) => {
    for (let i = 0; i < 100; i++) {
      const { body } = await who.get(`/tasks/${id}`);
      if (["done", "failed"].includes(body.status)) return body;
      await sleep(100);
    }
    throw new Error("task did not finish");
  };

  // ------------------------------------------------------------------ CV
  test("CV: upload, background reading, profile, download", async () => {
    const r = await upload(me);
    assert.equal(r.status, 202);
    assert.equal(r.body.cv.status, "processing");
    assert.equal((await waitTask(r.body.task.id)).status, "done");
    const { cv } = (await me.get("/cv")).body;
    assert.deepEqual([cv.status, cv.fileName, cv.profile.name], ["ready", "My CV.pdf", "Ali"]);
    assert.deepEqual(cv.profile.skills, ["React", "Node.js"], "doubles removed");
    assert.equal(cv.profile.evil, undefined);
    assert.deepEqual(cv.profile.links, [], "a list with an unsafe link is dropped");
    assert.equal(fake.calls[0].secret, "test-agent-secret");
    assert.ok(fake.calls[0].body.equals(PDF));

    const file = await fetch(app.base + "/cv/file", { headers: { authorization: `Bearer ${me.token}` } });
    assert.match(file.headers.get("content-disposition"), /^attachment/);
    assert.equal(file.headers.get("x-content-type-options"), "nosniff");
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(PDF));
  });

  test("CV: text and file never leave through normal answers or tasks", async () => {
    const r = await upload(me);
    await waitTask(r.body.task.id);
    for (const p of ["/cv", `/tasks/${r.body.task.id}`]) assert.ok(!JSON.stringify((await me.get(p)).body).includes("SECRET"));
    assert.ok(!JSON.stringify(await AgentTask.find().lean()).includes("SECRET"));
    assert.equal((await Cv.findOne({ user: me.user.id })).text, undefined, "not selected by default");
    assert.equal((await Cv.findOne({ user: me.user.id }).select("+text")).text, "SECRET CV TEXT");
  });

  test("CV: wrong type, too large, empty, no login, strange names", async () => {
    assert.equal((await upload(me, Buffer.from("MZ program"))).status, 400);
    assert.equal((await upload(me, Buffer.from("PK\x03\x04 other zip"))).status, 400);
    assert.equal((await upload(me, Buffer.alloc(0))).status, 400);
    const big = await upload(me, Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]));
    assert.equal(big.status, 413);
    assert.match(big.body.message, /5 MB/);
    assert.equal((await upload(null)).status, 401);
    assert.equal(await Cv.countDocuments(), 0);
    for (const [name, want] of [["../../etc/passwd", "passwd.pdf"], ["a\r\nX-Evil: 1.pdf", "aX-Evil 1.pdf"], ["<b>cv</b>.exe", "b.exe.pdf"], ["", "cv.pdf"], ["سی وی.pdf", "سی وی.pdf"]]) {
      const r = await upload(me, PDF, name);
      assert.equal(r.body.cv.fileName, want, name);
      await waitTask(r.body.task.id);
    }
  });

  test("CV: private to its owner, and delete removes everything", async () => {
    await waitTask((await upload(me)).body.task.id);
    const other = await newUser(app.base);
    assert.equal((await other.get("/cv")).body.cv, null);
    assert.equal((await other.get("/cv/file")).status, 404);
    assert.equal((await other.del("/cv")).status, 404);
    assert.equal((await other.put("/cv/profile", { name: "X" })).status, 404);
    assert.equal((await me.del("/cv")).status, 200);
    assert.equal(await Cv.countDocuments(), 0);
    assert.equal((await me.get("/cv")).body.cv, null);
  });

  test("CV: a new upload replaces the old one, a slow old result is ignored", async () => {
    let release;
    fake.answer["/cv/parse"] = (body) =>
      body.includes("first") ? new Promise((r) => { release = () => r([200, { text: "old", profile: { name: "Old" } }]); }) : [200, { text: "new", profile: { name: "New" } }];
    const a = await upload(me, Buffer.from("%PDF-1.7 first"));
    while (!release) await sleep(20);
    const b = await upload(me, Buffer.from("%PDF-1.7 second"));
    await waitTask(b.body.task.id);
    release();
    await waitTask(a.body.task.id);
    assert.equal((await me.get("/cv")).body.cv.profile.name, "New");
    assert.equal(await Cv.countDocuments(), 1);
  });

  test("CV: user can correct the profile; bad input is named", async () => {
    await waitTask((await upload(me)).body.task.id);
    const ok = await me.put("/cv/profile", { ...PROFILE, name: "Ali Raza", skills: ["Vue"], links: ["https://github.com/a"] });
    assert.deepEqual([ok.status, ok.body.cv.profile.name, ok.body.cv.profileEdited], [200, "Ali Raza", true]);
    const bad = await me.put("/cv/profile", { links: ["javascript:alert(1)"], skills: ["x".repeat(100)] });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.errors).sort(), ["links.0", "skills.0"]);
  });

  test("CV: clear message from the agent, no pointless retries", async () => {
    fake.answer["/cv/parse"] = [422, { message: "This PDF is protected with a password.", retry: false }];
    const t = await waitTask((await upload(me)).body.task.id);
    assert.deepEqual([t.status, t.error], ["failed", "This PDF is protected with a password."]);
    assert.equal(fake.calls.length, 1);
    assert.deepEqual((({ status, error }) => [status, error])((await me.get("/cv")).body.cv), ["failed", "This PDF is protected with a password."]);
  });

  test("CV: retried when the agent has a bad moment; can be started again by hand", async () => {
    let n = 0;
    fake.answer["/cv/parse"] = () => (++n < 3 ? [500, {}] : [200, { text: "ok", profile: PROFILE }]);
    assert.equal((await waitTask((await upload(me)).body.task.id)).status, "done");
    assert.equal(n, 3);

    fake.answer["/cv/parse"] = [500, { message: "stack trace SECRET" }];
    const t = await waitTask((await upload(me)).body.task.id);
    assert.equal(t.status, "failed");
    assert.ok(!t.error.includes("SECRET"));
    fake.answer["/cv/parse"] = [200, { text: "ok", profile: PROFILE }];
    const again = await me.post("/cv/parse");
    assert.equal(again.status, 202);
    assert.equal((await waitTask(again.body.task.id)).status, "done");
  });

  test("CV: demo has a sample profile, uploads and deletes are off", async () => {
    const demo = client(app.base);
    await demo.post("/auth/demo");
    const { cv } = (await demo.get("/cv")).body;
    assert.deepEqual([cv.status, cv.hasFile, cv.profile.name], ["ready", false, "Ayesha Khan"]);
    assert.equal((await upload(demo)).status, 403);
    assert.equal((await demo.del("/cv")).status, 403);
    assert.ok((await Cv.findOne({ user: demo.user?.id ?? cv.user }) ?? (await Cv.findOne({ version: "demo" }))).expiresAt);
  });

  // ------------------------------------------------------------------ queue
  test("queue: limited concurrency, same work only once", async () => {
    let now = 0, most = 0;
    registerTask("t_slow", { run: async () => { most = Math.max(most, ++now); await sleep(150); now--; }, timeout: 5000 });
    const made = await Promise.all(Array.from({ length: 6 }, (_, i) => enqueue({ type: "t_slow", dedupeKey: `k${i}` })));
    for (const t of made) await waitTask(t._id);
    assert.equal(most, 2);

    registerTask("t_once", { run: () => sleep(300), timeout: 5000 });
    const same = await Promise.all([1, 2, 3].map(() => enqueue({ type: "t_once", dedupeKey: "same" })));
    assert.equal(new Set(same.map((t) => String(t._id))).size, 1);
    await waitTask(same[0]._id);
    assert.notEqual(String((await enqueue({ type: "t_once", dedupeKey: "same" }))._id), String(same[0]._id), "can run again later");
  });

  test("queue: time limit, crash, retry limit, safe messages", async () => {
    let aborted = false;
    registerTask("t_hang", { run: (_, { signal }) => new Promise(() => signal.addEventListener("abort", () => { aborted = true; })), timeout: 200 });
    const hang = await waitTask((await enqueue({ type: "t_hang", maxAttempts: 1 }))._id);
    assert.match(hang.error, /too long/);
    assert.ok(aborted);

    let tries = 0;
    registerTask("t_crash", { run: async () => { tries++; throw new Error("internal SECRET detail"); }, timeout: 1000 });
    const crash = await waitTask((await enqueue({ type: "t_crash", maxAttempts: 1 }))._id);
    assert.ok(!crash.error.includes("SECRET"));
    assert.equal(tries, 1);

    let soft = 0;
    registerTask("t_soft", { run: async () => { soft++; throw new AgentError("later"); }, timeout: 1000 });
    assert.equal((await waitTask((await enqueue({ type: "t_soft", maxAttempts: 3 }))._id)).status, "failed");
    assert.equal(soft, 3);
  });

  test("queue: work left by a dead server is taken over, but not forever", async () => {
    await stopWorker();
    let runs = 0;
    registerTask("t_orphan", { run: async () => { runs++; return { ok: 1 }; }, timeout: 1000 });
    const lost = (attempts) => AgentTask.create({ type: "t_orphan", status: "running", active: true, attempts, maxAttempts: 3, lockedUntil: new Date(Date.now() - 1000) });
    const [once, worn] = [await lost(1), await lost(3)];
    const alive = await AgentTask.create({ type: "t_orphan", status: "running", active: true, attempts: 1, lockedUntil: new Date(Date.now() + 60_000) });
    startWorker();
    assert.equal((await waitTask(once._id)).status, "done");
    assert.equal((await waitTask(worn._id)).status, "failed");
    assert.equal(runs, 1);
    assert.equal((await AgentTask.findById(alive._id)).status, "running", "a running task is left alone");
  });

  test("queue: tasks are private, and one user can't fill the queue", async () => {
    registerTask("t_wait", { run: () => sleep(2500), timeout: 8000 });
    const t = await enqueue({ type: "t_wait", user: me.user.id });
    const other = await newUser(app.base);
    assert.equal((await other.get(`/tasks/${t._id}`)).status, 404);
    await enqueue({ type: "t_wait", user: me.user.id });
    await enqueue({ type: "t_wait", user: me.user.id });
    await assert.rejects(enqueue({ type: "t_wait", user: me.user.id }), /in progress/);
    await enqueue({ type: "t_wait", user: other.user.id });
    assert.equal((await client(app.base).get(`/tasks/${t._id}`)).status, 401);
    await waitTask(t._id);
  });

  // ------------------------------------------------------------------ job ads
  const feeds = (keys) => [200, { feeds: keys.map((key) => ({ key, source: key === "remoteok" ? "RemoteOK" : "Remotive", label: key, minSeconds: 21600, credit: { name: key, home: "https://x.com" } })) }];
  const feedAnswer = (byKey) => (body) => {
    const { key } = JSON.parse(body);
    const jobs = byKey[key];
    if (typeof jobs[0] === "number") return jobs; // [status, body]
    return [200, { key, jobs, stale: false, fetchedAt: Date.now() / 1000, nextAt: Date.now() / 1000 + 21600 }];
  };

  test("feeds: opening the page refreshes once, then respects the waiting time", async () => {
    fake.answer["/feeds"] = feeds(["remotive", "remoteok"]);
    fake.answer["/feeds/fetch"] = feedAnswer({ remotive: [posting(1), posting(2)], remoteok: [posting(9, { source: "RemoteOK", url: "https://remoteok.com/9", applyUrl: "https://remoteok.com/9" })] });
    const anyone = client(app.base);
    const first = await anyone.get("/postings");
    assert.equal(first.status, 200, "browsing needs no account");
    assert.ok(first.body.refreshing);
    const done = await waitTask(first.body.refreshing);
    assert.deepEqual(done.result, { feeds: 2, postings: 3, failed: 0 });

    const list = (await anyone.get("/postings")).body;
    assert.deepEqual([list.total, list.refreshing], [3, null]);
    assert.equal(list.items[0].description, undefined);
    assert.ok(list.items.every((i) => i.url.startsWith("https://") && i.source));
    assert.equal((await anyone.get(`/postings/${list.items[0]._id}`)).body.description, "Long text");
    assert.equal(fake.calls.filter((c) => c.path === "/feeds/fetch").length, 2);
    const again = await me.post("/postings/refresh");
    assert.equal(again.body.task, null);
    assert.ok(again.body.nextAt);
    const src = (await anyone.get("/postings/sources")).body;
    assert.deepEqual([src.agent, src.feeds.length, src.feeds[0].credit.name], [true, 2, "remoteok"]);
  });

  test("feeds: filters, search, pages", async () => {
    fake.answer["/feeds"] = feeds(["remotive"]);
    fake.answer["/feeds/fetch"] = feedAnswer({ remotive: [posting(1, { title: "Vue Dev (x)", jobType: "Hybrid" }), posting(2), posting(3, { postedAt: new Date(Date.now() - 40 * 864e5).toISOString() }), posting(4, { url: "http://insecure.com" }), { externalId: "5" }] });
    await waitTask((await me.get("/postings")).body.refreshing);
    const n = async (q) => (await me.get("/postings" + q)).body.total;
    assert.equal(await n(""), 3, "unsafe or broken ads are not stored");
    assert.equal(await n("?search=vue+acme"), 1);
    assert.equal(await n("?search=" + encodeURIComponent("(x)")), 1);
    assert.equal(await n("?search=.*"), 0);
    assert.equal(await n("?jobType=Hybrid"), 1);
    assert.equal(await n("?days=30"), 2);
    assert.equal(await n("?source=RemoteOK"), 0);
    assert.equal(await n("?source[$ne]=x"), 3);
    const p2 = (await me.get("/postings?limit=2&page=2")).body;
    assert.deepEqual([p2.items.length, p2.pages], [1, 2]);
    assert.equal((await me.get("/postings/not-an-id")).status, 400);
    assert.equal((await me.get("/postings/64b000000000000000000000")).status, 404);
  });

  test("feeds: ads that disappear expire soon; a failing source keeps the others working", async () => {
    fake.answer["/feeds"] = feeds(["remotive", "remoteok"]);
    fake.answer["/feeds/fetch"] = feedAnswer({ remotive: [posting(1), posting(2)], remoteok: [502, { message: "This source can't be reached right now.", retry: true, retryAfter: 1800 }] });
    const t = await waitTask((await me.get("/postings")).body.refreshing);
    assert.deepEqual(t.result, { feeds: 2, postings: 2, failed: 1 });
    const bad = await FeedState.findOne({ key: "remoteok" });
    assert.match(bad.error, /can't be reached/);
    assert.ok(bad.nextAt - Date.now() > 25 * 60 * 1000, "waits as long as the source asked");

    await FeedState.updateOne({ key: "remotive" }, { nextAt: new Date(0) });
    fake.answer["/feeds/fetch"] = feedAnswer({ remotive: [posting(2)] });
    await waitTask((await me.post("/postings/refresh")).body.task.id);
    const left = await Posting.find().sort({ externalId: 1 }).lean();
    const days = left.map((p) => Math.round((p.expiresAt - Date.now()) / 864e5));
    assert.deepEqual(days, [2, 30]);
  });

  test("feeds: many visitors at once start one refresh", async () => {
    fake.answer["/feeds"] = feeds(["remotive"]);
    fake.answer["/feeds/fetch"] = feedAnswer({ remotive: [posting(1)] });
    const out = await Promise.all(Array.from({ length: 8 }, () => me.get("/postings")));
    const ids = new Set(out.map((r) => r.body.refreshing).filter(Boolean));
    assert.equal(ids.size, 1);
    await waitTask([...ids][0]);
    assert.equal(fake.calls.filter((c) => c.path === "/feeds/fetch").length, 1);
  });

  test("links: passed to the agent, errors are clear, login needed", async () => {
    fake.answer["/links/resolve"] = (b) => (JSON.parse(b).url.includes("bad") ? [422, { message: "This job could not be read.", retry: false }] : [200, { source: "LinkedIn", posting: null, note: "We never open linkedin.com automatically." }]);
    assert.equal((await me.post("/postings/link", { url: "https://www.linkedin.com/jobs/view/1" })).body.source, "LinkedIn");
    const bad = await me.post("/postings/link", { url: "https://boards.greenhouse.io/bad/jobs/1" });
    assert.deepEqual([bad.status, bad.body.message], [400, "This job could not be read."]);
    assert.equal((await me.post("/postings/link", { url: "ftp://x" })).status, 400);
    assert.equal((await me.post("/postings/link", { url: { $gt: "" } })).status, 400);
    assert.equal((await client(app.base).post("/postings/link", { url: "https://x.com" })).status, 401);
  });

  test("agent switched off: clear message, the rest of the app works", async () => {
    const url = env.AGENT_URL;
    env.AGENT_URL = "";
    try {
      const r = await upload(me);
      assert.equal(r.status, 503);
      assert.match(r.body.message, /not set up/);
      const list = await me.get("/postings");
      assert.deepEqual([list.status, list.body.refreshing], [200, null]);
      assert.equal((await me.get("/cv")).status, 200);
      assert.equal((await me.post("/jobs", { company: "A", role: "B", source: "Remotive" })).status, 201);
    } finally {
      env.AGENT_URL = url;
    }
  });

  test("tracker: agent fields can not be set from a form, one entry per ad", async () => {
    const r = await me.post("/jobs", { company: "A", role: "B", matchScore: 100, applicationStatus: "submitted", externalId: "x", applyUrl: "https://x.com" });
    assert.deepEqual([r.body.matchScore, r.body.applicationStatus, r.body.externalId], [null, "", ""]);
    await Job.create({ user: me.user.id, company: "A", role: "B", source: "Lever", externalId: "spotify:1" });
    await assert.rejects(Job.create({ user: me.user.id, company: "A", role: "B", source: "Lever", externalId: "spotify:1" }), { code: 11000 });
    await me.post("/jobs", { company: "A", role: "B" }); // jobs without an id are not limited
    assert.equal(await Job.countDocuments({ user: me.user.id }), 3);
  });
});
