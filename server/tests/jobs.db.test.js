import { dbOptions } from "./setup.js";
import { describe, test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { openDb, emptyDb, closeDb, startApp, client, newUser } from "./helpers.js";
import Job, { COLLATION } from "../models/Job.js";
import { runReminders } from "../utils/reminders.js";

const DAY = 24 * 60 * 60 * 1000;
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();

// every stage name in an explain plan
const stages = (plan, out = []) => {
  if (plan && typeof plan === "object") {
    if (plan.stage) out.push(plan.stage);
    Object.values(plan).forEach((v) => stages(v, out));
  }
  return out;
};

describe("jobs (database)", dbOptions, () => {
  let app, me;
  before(async () => { await openDb(); app = await startApp(); });
  after(async () => { app.stop(); await closeDb(); });
  beforeEach(async () => { await emptyDb(); me = await newUser(app.base); });

  const add = async (data = {}, who = me) => {
    const r = await who.post("/jobs", { company: "Acme", role: "Dev", ...data });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body;
  };

  test("needs login", async () => {
    const c = client(app.base);
    for (const p of ["/jobs", "/jobs/board", "/jobs/stats", "/jobs/export", "/jobs/options", "/jobs/events?from=2026-01-01&to=2026-01-02"])
      assert.equal((await c.get(p)).status, 401, p);
  });

  test("users never see or change each other's jobs", async () => {
    const mine = await add({ company: "SecretCo", notes: "private", followUpDate: inDays(1) });
    const other = await newUser(app.base);
    assert.equal((await other.get(`/jobs/${mine._id}`)).status, 404);
    assert.equal((await other.put(`/jobs/${mine._id}`, { company: "Hacked" })).status, 404);
    assert.equal((await other.patch(`/jobs/${mine._id}/star`)).status, 404);
    assert.equal((await other.del(`/jobs/${mine._id}`)).status, 404);
    const range = `from=${inDays(-5)}&to=${inDays(5)}`;
    for (const p of ["/jobs", "/jobs?search=Secret", "/jobs/board", "/jobs/options", `/jobs/events?${range}`, "/jobs/export", "/jobs/stats"]) {
      const r = await other.get(p);
      assert.equal(r.status, 200, p);
      assert.ok(!JSON.stringify(r.body).includes("SecretCo"), p);
    }
    assert.equal((await other.get("/jobs/stats")).body.total, 0);
    // the owner can not be changed by the client
    await me.put(`/jobs/${mine._id}`, { user: other.user.id, expiresAt: inDays(0) });
    const doc = await Job.findById(mine._id);
    assert.equal(String(doc.user), me.user.id);
    assert.equal(doc.expiresAt, undefined);
    assert.equal(doc.company, "SecretCo");
  });

  test("create, partial update, history, delete", async () => {
    const job = await add({ notes: "keep me", description: "long text" });
    assert.equal(job.statusHistory.length, 1);
    const up = await me.put(`/jobs/${job._id}`, { status: "Interview" });
    assert.deepEqual([up.body.notes, up.body.description, up.body.statusHistory.length], ["keep me", "long text", 2]);
    assert.equal((await me.patch(`/jobs/${job._id}/star`)).body.starred, true);
    assert.equal((await me.del(`/jobs/${job._id}`)).status, 200);
    assert.equal((await me.get(`/jobs/${job._id}`)).status, 404);
    assert.equal((await me.get("/jobs/not-an-id")).status, 400);
  });

  test("validation: clear messages per field", async () => {
    const bad = await me.post("/jobs", { company: "", role: "x", link: "javascript:alert(1)", salaryMin: -5 });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.errors).sort(), ["company", "link", "salaryMin"]);
    const job = await add({ salaryMin: 100 });
    assert.ok((await me.put(`/jobs/${job._id}`, { salaryMax: 50 })).body.errors.salaryMax, "compared with the stored minimum");
    assert.equal((await me.post("/jobs", { company: { $gt: "" }, role: "x" })).status, 400);
    assert.equal((await me.post("/jobs", { company: "A", role: "B", notes: "x".repeat(5001) })).status, 400);
  });

  test("list: pages, sort, search, filters, and no long texts", async () => {
    const names = ["delta", "Alpha", "charlie", "Bravo", "echo", "a+b (x)"];
    for (const [i, company] of names.entries())
      await add({ company, notes: "n", description: "d", appliedDate: inDays(-i), status: i % 2 ? "Interview" : "Applied", starred: i === 0 });

    const p1 = (await me.get("/jobs?limit=4")).body;
    assert.deepEqual([p1.items.length, p1.total, p1.pages, p1.page], [4, 6, 2, 1]);
    assert.equal(p1.items[0].company, "delta");
    const p2 = (await me.get("/jobs?limit=4&page=2")).body;
    assert.equal(new Set([...p1.items, ...p2.items].map((j) => j._id)).size, 6);
    assert.equal((await me.get("/jobs?limit=4&page=99")).body.page, 2);
    assert.equal(p1.items[0].notes, undefined);
    assert.equal(p1.items[0].description, undefined);

    const byName = (await me.get("/jobs?sort=company")).body.items.map((j) => j.company);
    assert.deepEqual(byName, ["a+b (x)", "Alpha", "Bravo", "charlie", "delta", "echo"]);
    assert.equal((await me.get("/jobs?search=" + encodeURIComponent("a+b ("))).body.total, 1);
    assert.equal((await me.get("/jobs?search=ALPH")).body.total, 1);
    assert.equal((await me.get("/jobs?search=.*")).body.total, 0);
    assert.equal((await me.get("/jobs?status=Interview")).body.total, 3);
    assert.equal((await me.get("/jobs?status=Nonsense&page=abc&limit=9999")).body.total, 6);
    assert.equal((await me.get("/jobs?starred=true")).body.total, 1);
    assert.equal((await me.get("/jobs?status[$ne]=Applied")).body.total, 6, "operators in the URL are ignored");
  });

  test("board: limited cards, real totals", async () => {
    for (let i = 0; i < 5; i++) await add({ company: `A${i}` });
    await add({ status: "Offer" });
    const b = (await me.get("/jobs/board?limit=3")).body;
    assert.equal(b.items.filter((j) => j.status === "Applied").length, 3);
    assert.deepEqual(b.totals, { Saved: 0, Applied: 5, Interview: 0, Offer: 1, Rejected: 0 });
    assert.equal(b.total, 6);
    const f = (await me.get("/jobs/board?status=Offer")).body;
    assert.deepEqual([f.items.length, f.total], [1, 1]);
  });

  test("events: range, overdue, closed jobs, limits", async () => {
    await add({ company: "Soon", followUpDate: inDays(3) });
    await add({ company: "Late", followUpDate: inDays(-30) });
    await add({ company: "Closed", followUpDate: inDays(3), status: "Rejected" });
    await add({ company: "Iv", interviews: [{ date: inDays(2) }] });
    await add({ company: "Far", interviews: [{ date: inDays(60) }] });
    const get = async (extra = "") => (await me.get(`/jobs/events?from=${inDays(-1)}&to=${inDays(14)}${extra}`)).body.map((j) => j.company).sort();
    assert.deepEqual(await get(), ["Iv", "Soon"]);
    assert.deepEqual(await get("&overdue=1"), ["Iv", "Late", "Soon"]);
    assert.equal((await me.get("/jobs/events")).status, 400);
    assert.equal((await me.get(`/jobs/events?from=${inDays(0)}&to=${inDays(400)}`)).status, 400);
  });

  test("export: CSV with filters, formulas made safe", async () => {
    await add({ company: "=HYPERLINK(1)", notes: 'say "hi", ok' });
    await add({ company: "Other", status: "Offer" });
    const r = await me.get("/jobs/export");
    assert.match(r.headers.get("content-disposition"), /job-applications-.*\.csv/);
    const lines = r.body.split("\r\n");
    assert.equal(lines.length, 3);
    assert.ok(r.body.includes("'=HYPERLINK(1)") && r.body.includes('"say ""hi"", ok"'));
    assert.equal((await me.get("/jobs/export?status=Offer")).body.split("\r\n").length, 2);
  });

  test("main queries use indexes (no full scan, no sort in memory)", async () => {
    const docs = Array.from({ length: 300 }, (_, i) => ({ user: me.user.id, company: `C${i}`, role: "Dev", appliedDate: inDays(-i), status: i % 3 ? "Applied" : "Offer" }));
    await Job.insertMany(docs);
    const user = me.user.id;
    const plans = {
      newest: Job.find({ user }).sort({ appliedDate: -1, _id: -1 }).limit(15),
      oldest: Job.find({ user }).sort({ appliedDate: 1, _id: 1 }).limit(15),
      updated: Job.find({ user }).sort({ updatedAt: -1, _id: -1 }).limit(15),
      added: Job.find({ user }).sort({ createdAt: -1, _id: -1 }).limit(15),
      company: Job.find({ user }).sort({ company: 1, _id: 1 }).collation(COLLATION).limit(15),
      column: Job.find({ user, status: "Offer" }).sort({ appliedDate: -1, _id: -1 }).limit(25),
    };
    for (const [name, q] of Object.entries(plans)) {
      const plan = await q.explain("queryPlanner");
      const used = stages(plan.queryPlanner.winningPlan);
      assert.ok(used.includes("IXSCAN"), `${name}: ${used}`);
      assert.ok(!used.includes("COLLSCAN") && !used.includes("SORT"), `${name}: ${used}`);
    }
  });

  test("reminders: sent once, even when two servers run together; failures are retried", async () => {
    await add({ company: "Due", followUpDate: inDays(-1) });
    await add({ company: "Iv", interviews: [{ date: inDays(0.5), title: "Tech" }] });
    await add({ company: "Later", followUpDate: inDays(5) });
    await Job.create({ user: me.user.id, company: "DemoCo", role: "x", followUpDate: new Date(Date.now() - DAY), expiresAt: new Date(Date.now() + DAY) });

    await assert.doesNotReject(runReminders(async () => { throw new Error("smtp down"); }));
    const sent = [];
    const send = async (m) => { sent.push(m); };
    await Promise.all([runReminders(send), runReminders(send)]);
    await runReminders(send);
    assert.deepEqual(sent.map((m) => m.subject).sort(), ["Follow up: Dev at Due", "Interview soon: Dev at Iv"]);
    assert.ok(sent.every((m) => m.to === me.email));
  });
});
