import { dbOptions } from "./setup.js";
import { describe, test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { openDb, emptyDb, closeDb, startApp, client, newUser } from "./helpers.js";
import { env } from "../config/env.js";
import Application from "../models/Application.js";
import Cv from "../models/Cv.js";
import Job from "../models/Job.js";
import Match from "../models/Match.js";
import Posting from "../models/Posting.js";
import User from "../models/User.js";
import { startWorker, stopWorker, RETRY } from "../services/tasks.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PROFILE = { name: "Ayesha Noor Khan", email: "a@example.com", phone: "+92 300", links: ["https://github.com/a", "https://linkedin.com/in/a", "https://me.example.com"], skills: ["React"], projects: [], education: [], experience: [], certifications: [], experienceMonths: 3, warnings: [], summary: "" };
const FIELDS = [
  { key: "email", label: "Email", type: "text", required: true, options: [], category: "auto", value: "a@example.com", filledBy: "cv" },
  { key: "q.1$[x]", label: "Why us?", type: "textarea", required: true, options: [], category: "ask", value: "", filledBy: "" },
  { key: "visa", label: "Sponsorship?", type: "combobox", required: true, options: ["Yes", "No"], category: "ask", value: "", filledBy: "" },
  { key: "tools", label: "Tools", type: "checkbox", required: false, options: ["Git", "Docker"], category: "ask", value: "", filledBy: "" },
  { key: "gender", label: "Gender", type: "select", required: false, options: ["A"], category: "sensitive", value: "A", filledBy: "" },
  { key: "agree", label: "I agree", type: "checkbox", required: true, options: ["I agree"], category: "consent", value: "", filledBy: "" },
  { key: "odd", label: "Odd", type: "text", required: false, options: [], category: "made-up", value: "x", filledBy: "" },
];
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);

describe("matching and applying (database, fake agent)", dbOptions, () => {
  let app, me, fakeServer;
  const fake = { calls: [], answer: {} };
  const callsTo = (path) => fake.calls.filter((c) => c.path === path);

  before(async () => {
    await openDb();
    fakeServer = http.createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c)).on("end", async () => {
        const text = Buffer.concat(chunks).toString();
        const body = text ? JSON.parse(text) : null;
        fake.calls.push({ path: req.url, body });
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
    fake.answer = {
      "/match": (b) => [200, { method: "light", results: b.postings.map((p, i) => ({ id: p.id, score: 90 - i * 30, reason: `r${i}`, matched: ["React"], missing: ["Vue"], flags: [], parts: { skills: 50, text: 1, level: 2 } })) }],
      "/apply/start": [200, { status: "awaiting_approval", fields: FIELDS, formHash: "hash-hash-1", screenshot: JPEG.toString("base64") }],
      "/apply/resume": (b) => [200, b.approved ? { status: "opened", cvAttached: true, notFilled: [], leftForYou: ["I agree"] } : { status: "rejected" }],
      "/capabilities": [200, { apply: true, autoSubmit: false, explain: true }],
    };
    me = await newUser(app.base);
    startWorker();
  });

  const giveCv = (who, extra = {}) =>
    Cv.create({ user: who.user.id, version: "v", status: "ready", fileName: "cv.pdf", fileType: "pdf", size: 12, file: Buffer.from("%PDF-1.4 abc"), text: "SECRET", profile: PROFILE, ...extra });
  const addPosting = (n, extra = {}) =>
    Posting.create({ source: "Greenhouse", externalId: `acme:${n}`, feed: "greenhouse:acme", url: `https://job-boards.greenhouse.io/acme/jobs/${n}`, applyUrl: `https://job-boards.greenhouse.io/acme/jobs/${n}`, company: "Acme", title: `Developer ${n}`, location: "Lahore", jobType: "Remote", description: "React job", postedAt: new Date(Date.now() - n * 1000), lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 864e5), ...extra });
  const waitTask = async (id, who = me) => {
    for (let i = 0; i < 100; i++) {
      const { body } = await who.get(`/tasks/${id}`);
      if (["done", "failed"].includes(body.status)) return body;
      await sleep(80);
    }
    throw new Error("task did not finish");
  };
  const prepared = async (n = 1) => {
    const p = await addPosting(n);
    const r = await me.post("/applications", { postingId: p._id });
    assert.equal(r.status, 202, JSON.stringify(r.body));
    await waitTask(r.body.task.id);
    return (await me.get(`/applications/${r.body.application.id}`)).body;
  };
  const job = () => Job.findOne({ user: me.user.id });

  // ------------------------------------------------------------------ matching
  test("matching: scores every ad, best first, private, filters", async () => {
    await giveCv(me);
    for (const n of [1, 2, 3]) await addPosting(n, n === 3 ? { source: "Lever", title: "Vue Dev", jobType: "Hybrid" } : {});
    const run = await me.post("/matches/run");
    assert.deepEqual((await waitTask(run.body.task.id)).result, { matched: 3, best: 90, method: "light" });
    const sent = callsTo("/match")[0].body;
    assert.equal(sent.postings[0].description, "React job");

    const list = (await me.get("/matches")).body;
    assert.deepEqual(list.items.map((m) => m.score), [90, 60, 30]);
    assert.equal(list.items[0].posting.company, "Acme");
    assert.equal(list.items[0].posting.description, undefined);
    assert.ok(list.items[0].posting.url && list.items[0].posting.source);
    const n = async (q) => (await me.get("/matches" + q)).body.total;
    assert.deepEqual([await n("?minScore=60"), await n("?source=Lever"), await n("?jobType=Hybrid"), await n("?search=vue"), await n("?minScore=abc")], [2, 1, 1, 1, 3]);
    assert.deepEqual((await me.get("/matches?limit=2&page=2")).body.items.length, 1);

    const other = await newUser(app.base);
    assert.equal((await other.get("/matches")).body.total, 0);
    assert.equal((await client(app.base).get("/matches")).status, 401);
  });

  test("matching: needs a CV and ads; a second run replaces the first; bad answers are dropped", async () => {
    assert.equal((await me.post("/matches/run")).status, 400);
    await giveCv(me);
    const none = await me.post("/matches/run");
    assert.match((await waitTask(none.body.task.id)).error, /no job ads/);
    const a = await addPosting(1);
    const b = await addPosting(2);
    await waitTask((await me.post("/matches/run")).body.task.id);
    assert.equal(await Match.countDocuments(), 2);
    fake.answer["/match"] = () => [200, { method: "light", results: [{ id: a._id, score: 50 }, { id: b._id, score: 900 }, { id: "x", score: 10 }, {}] }];
    await waitTask((await me.post("/matches/run")).body.task.id);
    assert.deepEqual((await Match.find().lean()).map((m) => m.score), [50]);
    await Posting.deleteMany({});
    assert.equal((await me.get("/matches")).body.total, 0, "ads that are gone drop out");
  });

  test("explain: only on request, saved, clear errors", async () => {
    await giveCv(me);
    const p = await addPosting(1);
    assert.equal((await me.post(`/matches/${p._id}/explain`)).status, 404);
    await waitTask((await me.post("/matches/run")).body.task.id);
    fake.answer["/match/explain"] = [422, { message: "Claude is not set up. Add ANTHROPIC_API_KEY in agent/.env.", retry: false }];
    assert.match((await me.post(`/matches/${p._id}/explain`)).body.message, /not set up/);
    fake.answer["/match/explain"] = [200, { summary: "Good", strengths: ["a", "b", "c", "d"], gaps: null, tips: [] }];
    const e = await me.post(`/matches/${p._id}/explain`);
    assert.deepEqual(e.body, { summary: "Good", strengths: ["a", "b", "c"], gaps: [], tips: [] });
    const n = callsTo("/match/explain").length;
    await me.post(`/matches/${p._id}/explain`);
    assert.equal(callsTo("/match/explain").length, n, "paid once");
  });

  // ------------------------------------------------------------------ tracker
  test("save: one tracker entry, with score, as Saved, and not counted as an application", async () => {
    await giveCv(me);
    const p = await addPosting(1);
    await waitTask((await me.post("/matches/run")).body.task.id);
    const [a, b] = await Promise.all([me.post(`/postings/${p._id}/save`), me.post(`/postings/${p._id}/save`)]);
    assert.equal(a.body._id, b.body._id);
    const j = await job();
    assert.deepEqual([j.status, j.matchScore, j.applicationStatus, j.externalId, j.source, j.link], ["Saved", 90, "saved", "acme:1", "Greenhouse", p.url]);
    let s = (await me.get("/jobs/stats")).body;
    assert.deepEqual([s.total, s.saved, s.responded], [0, 1, 0]);

    await me.put(`/jobs/${j._id}`, { status: "Applied" });
    const now = await job();
    assert.ok(Date.now() - now.appliedDate < 60_000);
    assert.deepEqual(now.statusHistory.map((h) => h.status), ["Saved", "Applied"]);
    s = (await me.get("/jobs/stats")).body;
    assert.deepEqual([s.total, s.saved, s.responded, s.medianDaysToReply], [1, 0, 0, null], "Saved is not a reply");
    assert.deepEqual((await me.get("/jobs/board")).body.totals, { Saved: 0, Applied: 1, Interview: 0, Offer: 0, Rejected: 0 });
    assert.equal((await me.post("/postings/64b000000000000000000000/save")).status, 404);
  });

  // ------------------------------------------------------------------ applying
  test("prepare: form is read, nothing is sent, sensitive values are dropped", async () => {
    await giveCv(me);
    const a = await prepared();
    assert.equal(a.status, "awaiting_approval");
    const by = Object.fromEntries(a.fields.map((f) => [f.key, f]));
    assert.deepEqual([by.email.value, by.gender.value, by.agree.value], ["a@example.com", "", ""]);
    assert.deepEqual([by.odd.category, by.odd.value], ["sensitive", ""], "unknown kinds are hands off");
    assert.deepEqual(callsTo("/apply/start")[0].body.profile, {
      firstName: "Ayesha Noor", lastName: "Khan", fullName: "Ayesha Noor Khan", email: "a@example.com", phone: "+92 300", linkedin: "https://linkedin.com/in/a", github: "https://github.com/a", website: "https://me.example.com", hasCv: true,
    });
    assert.equal(callsTo("/apply/resume").length, 0, "nothing happens without a decision");
    assert.deepEqual([(await job()).status, (await job()).applicationStatus], ["Saved", "awaiting_approval"]);

    const shot = await fetch(`${app.base}/applications/${a.id}/screenshot`, { headers: { authorization: `Bearer ${me.token}` } });
    assert.equal(shot.headers.get("content-type"), "image/jpeg");
    assert.ok(Buffer.from(await shot.arrayBuffer()).equals(JPEG));
    const again = await me.post("/applications", { postingId: (await Posting.findOne())._id });
    assert.deepEqual([again.status, again.body.application.id, again.body.task], [200, a.id, null], "not prepared twice");
  });

  test("approve: opens once with exactly the approved values, never submits", async () => {
    await giveCv(me);
    const a = await prepared();
    const body = { formHash: a.formHash, answers: [{ key: "q.1$[x]", value: " Because " }, { key: "visa", value: "No" }, { key: "tools", value: ["Git"] }] };
    const [x, y] = await Promise.all([me.post(`/applications/${a.id}/approve`, body), me.post(`/applications/${a.id}/approve`, body)]);
    assert.deepEqual([x.status, y.status].sort(), [202, 409], "a double click opens one window");
    await waitTask((x.body.task || y.body.task).id);

    const sent = callsTo("/apply/resume").map((c) => c.body);
    assert.equal(sent.length, 1);
    assert.deepEqual([sent[0].approved, sent[0].formHash, sent[0].autoSubmit], [true, "hash-hash-1", false]);
    assert.deepEqual(sent[0].answers, { email: "a@example.com", "q.1$[x]": "Because", visa: "No", tools: ["Git"] }, "no sensitive or consent fields");
    assert.equal(Buffer.from(sent[0].cv.data, "base64").toString(), "%PDF-1.4 abc");

    const done = (await me.get(`/applications/${a.id}`)).body;
    assert.deepEqual([done.status, done.result.leftForYou, done.result.cvAttached], ["opened", ["I agree"], true]);
    assert.equal((await me.get(`/applications/${a.id}/screenshot`)).status, 404, "the picture is removed");
    assert.deepEqual([(await job()).status, (await job()).applicationStatus], ["Saved", "approved"], "not applied until the user says so");

    const s = await me.post(`/applications/${a.id}/submitted`);
    assert.equal(s.body.status, "submitted");
    assert.deepEqual([(await job()).status, (await job()).applicationStatus], ["Applied", "submitted"]);
    assert.equal((await me.post(`/applications/${a.id}/submitted`)).status, 409);
  });

  test("approve: refused for a changed form, sensitive fields, wrong options, wrong states", async () => {
    await giveCv(me);
    const a = await prepared();
    const go = (b) => me.post(`/applications/${a.id}/approve`, b);
    const ok = { formHash: a.formHash };
    assert.equal((await go({})).status, 400);
    assert.equal((await go({ formHash: "other-hash" })).status, 409);
    for (const answers of [[{ key: "gender", value: "A" }], [{ key: "agree", value: ["I agree"] }], [{ key: "odd", value: "x" }], [{ key: "nope", value: "x" }], [{ key: "visa", value: "Maybe" }], [{ key: "tools", value: ["Rust"] }], [{ key: "visa", value: { $ne: 1 } }]])
      assert.equal((await go({ ...ok, answers })).status, 400, JSON.stringify(answers));
    assert.equal(callsTo("/apply/resume").length, 0);
    assert.equal((await me.get(`/applications/${a.id}`)).body.status, "awaiting_approval", "still waiting after bad tries");
    assert.equal((await me.post(`/applications/${a.id}/submitted`)).status, 409);
  });

  test("reject: nothing opens, answers are removed, agent forgets", async () => {
    await giveCv(me);
    const a = await prepared();
    const r = await me.post(`/applications/${a.id}/reject`);
    assert.deepEqual([r.body.status, r.body.fields], ["rejected", []]);
    await sleep(300);
    assert.deepEqual(callsTo("/apply/resume").map((c) => c.body.approved), [false]);
    assert.equal((await me.post(`/applications/${a.id}/approve`, { formHash: "hash-hash-1" })).status, 409);
    assert.equal((await Application.findById(a.id).select("+screenshot")).screenshot, undefined);
    assert.deepEqual([(await job()).status, (await job()).applicationStatus], ["Saved", "rejected"]);
  });

  test("other users can't see, approve or reject", async () => {
    await giveCv(me);
    const a = await prepared();
    const other = await newUser(app.base);
    const p = `/applications/${a.id}`;
    assert.deepEqual(
      [(await other.get(p)).status, (await other.get(p + "/screenshot")).status, (await other.post(p + "/approve", { formHash: a.formHash })).status, (await other.post(p + "/reject")).status, (await other.post(p + "/submitted")).status, (await other.del(p)).status],
      [404, 404, 404, 404, 404, 404]
    );
    assert.deepEqual((await other.get("/applications")).body, []);
    assert.equal((await me.get(p)).body.status, "awaiting_approval");
    assert.equal((await me.get("/applications")).body[0].fields, undefined);
  });

  test("only Greenhouse and Lever, only with a CV, not in the demo", async () => {
    const p = await addPosting(1);
    assert.match((await me.post("/applications", { postingId: p._id })).body.message, /Upload a CV/);
    await giveCv(me);
    const r = await addPosting(2, { source: "Remotive", externalId: "r2" });
    assert.match((await me.post("/applications", { postingId: r._id })).body.message, /Greenhouse and Lever/);
    assert.equal((await me.post("/applications", { postingId: { $gt: "" } })).status, 400);
    const demo = client(app.base);
    await demo.post("/auth/demo");
    assert.equal((await demo.post("/applications", { postingId: p._id })).status, 403);
    assert.deepEqual((await demo.get("/agent/capabilities")).body, { agent: true, apply: false, autoSubmit: false, explain: false });
    assert.equal((await demo.post("/matches/run")).status, 202, "matching works in the demo");
    assert.equal((await demo.post(`/postings/${p._id}/save`)).status, 201);
    assert.ok((await Job.findOne({ company: "Acme" })).expiresAt, "and expires with it");
  });

  test("failures: clear message, tracker in step, can be tried again, window never opened twice", async () => {
    await giveCv(me);
    fake.answer["/apply/start"] = [422, { message: "No application form was found on this page. The job may be closed.", retry: false }];
    const p = await addPosting(1);
    const r = await me.post("/applications", { postingId: p._id });
    await waitTask(r.body.task.id);
    const failed = (await me.get(`/applications/${r.body.application.id}`)).body;
    assert.deepEqual([failed.status, failed.error], ["failed", "No application form was found on this page. The job may be closed."]);
    assert.equal((await job()).applicationStatus, "failed");

    fake.answer["/apply/start"] = [200, { status: "awaiting_approval", fields: FIELDS, formHash: "hash-hash-2", screenshot: "" }];
    const again = await me.post("/applications", { postingId: p._id });
    await waitTask(again.body.task.id);
    fake.answer["/apply/resume"] = [502, { message: "The application form did not load.", retry: true }];
    const ap = await me.post(`/applications/${again.body.application.id}/approve`, { formHash: "hash-hash-2" });
    assert.equal((await waitTask(ap.body.task.id)).status, "failed");
    assert.equal(callsTo("/apply/resume").length, 1, "opening is never retried by itself");
    assert.equal((await me.get(`/applications/${again.body.application.id}`)).body.status, "failed");
    assert.equal(await Job.countDocuments({ user: me.user.id }), 1);
  });

  test("auto submit: off by default, only the user can switch it on", async () => {
    assert.equal(me.user.settings.autoSubmit, false);
    assert.equal((await me.put("/auth/settings", { autoSubmit: "yes" })).status, 400);
    const on = await me.put("/auth/settings", { autoSubmit: true, isDemo: true });
    assert.deepEqual([on.body.user.settings.autoSubmit, on.body.user.isDemo], [true, undefined]);
    assert.equal((await User.findById(me.user.id)).isDemo, false);
    await giveCv(me);
    const a = await prepared();
    fake.answer["/apply/resume"] = [200, { status: "submitted" }];
    await waitTask((await me.post(`/applications/${a.id}/approve`, { formHash: a.formHash })).body.task.id);
    assert.equal(callsTo("/apply/resume")[0].body.autoSubmit, true);
    assert.deepEqual([(await job()).status, (await job()).applicationStatus], ["Applied", "submitted"]);
  });

  test("deleting the CV removes matches and form answers; deleting an application keeps the tracker entry", async () => {
    await giveCv(me);
    const a = await prepared();
    await waitTask((await me.post("/matches/run")).body.task.id);
    assert.equal((await me.del(`/applications/${a.id}`)).status, 200);
    assert.equal(await Job.countDocuments({ user: me.user.id }), 1);
    const b = await prepared(2);
    await me.del("/cv");
    assert.deepEqual([await Match.countDocuments(), await Application.countDocuments()], [0, 0]);
    assert.equal((await me.get(`/applications/${b.id}`)).status, 404);
  });

  test("capabilities: needs login, safe when the agent is down", async () => {
    assert.equal((await client(app.base).get("/agent/capabilities")).status, 401);
    const r = (await me.get("/agent/capabilities")).body;
    assert.equal(typeof r.apply, "boolean");
  });
});
