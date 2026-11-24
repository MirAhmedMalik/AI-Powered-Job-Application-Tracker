import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStats } from "../utils/stats.js";
import { toCsv, csvCell } from "../utils/csv.js";
import { validateJob, validateRegister } from "../utils/validators.js";

test("stats: rates use status history", () => {
  const jobs = [
    { status: "Applied", appliedDate: new Date(), statusHistory: [{ status: "Applied" }] },
    { status: "Rejected", appliedDate: new Date(), statusHistory: [{ status: "Applied" }, { status: "Interview" }, { status: "Rejected" }] },
    { status: "Offer", appliedDate: new Date(), source: "LinkedIn" },
    { status: "Applied", appliedDate: new Date(), source: "LinkedIn" },
  ];
  const s = buildStats(jobs);
  assert.equal(s.total, 4);
  assert.equal(s.responded, 2);
  assert.equal(s.interviewed, 2);
  assert.equal(s.offers, 1);
  assert.equal(s.responseRate, 50);
  assert.equal(s.bySource.find((x) => x.name === "LinkedIn").count, 2);
  assert.equal(s.perWeek.length, 12);
  assert.equal(s.perWeek.at(-1).count, 4);
});

test("stats: empty", () => {
  const s = buildStats([]);
  assert.equal(s.responseRate, 0);
  assert.equal(s.total, 0);
});

test("csv escapes quotes, commas and formulas", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("=HYPERLINK()"), "'=HYPERLINK()");
  assert.equal(toCsv([["A", (r) => r.a]], [{ a: 1 }]), "A\r\n1");
});

test("validateJob: create requires company and role", () => {
  assert.throws(() => validateJob({ company: "X" }, { isCreate: true }), /Role is required/);
});

test("validateJob: partial update keeps only sent fields", () => {
  const out = validateJob({ status: "Interview", user: "hacker", _id: "x" });
  assert.deepEqual(out, { status: "Interview" });
});

test("validateJob: rejects bad link, enum and salary range", () => {
  assert.throws(() => validateJob({ link: "javascript:alert(1)" }), /http/);
  assert.throws(() => validateJob({ jobType: "Mars" }), /job type/);
  assert.throws(() => validateJob({ salaryMin: 500, salaryMax: 100 }), /Max salary/);
  assert.equal(validateJob({ followUpDate: "" }).followUpDate, null);
});

test("validateJob: contacts and interviews", () => {
  const out = validateJob({
    contacts: [{ name: " Sara ", email: "SARA@X.COM" }],
    interviews: [{ date: "2026-12-01T10:00", title: "" }],
  });
  assert.equal(out.contacts[0].name, "Sara");
  assert.equal(out.contacts[0].email, "sara@x.com");
  assert.equal(out.interviews[0].title, "Interview");
  assert.throws(() => validateJob({ contacts: [{ name: "A", email: "nope" }] }), /email/);
  assert.throws(() => validateJob({ interviews: [{ title: "x" }] }), /date/);
});

test("validateRegister", () => {
  assert.throws(() => validateRegister({ name: "a", email: "a@b.co", password: "short" }), /8 characters/);
  assert.equal(validateRegister({ name: "A", email: " A@B.CO ", password: "longenough" }).email, "a@b.co");
});
