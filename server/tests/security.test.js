import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { parseEnv } from "../config/env.js";
import { passwordProblem } from "../utils/passwords.js";
import { validateJob } from "../utils/validators.js";

const good = { MONGO_URI: "mongodb://localhost/x", JWT_SECRET: "0123456789abcdef0123456789abcdef" };

test("env: good values pass and get defaults", () => {
  const { env, errors } = parseEnv(good);
  assert.deepEqual(errors, []);
  assert.deepEqual([env.PORT, env.COOKIE_SAMESITE, env.TRUST_PROXY, env.DEMO_ENABLED], [5000, "lax", 1, true]);
  assert.deepEqual(parseEnv({ ...good, CLIENT_URL: "https://a.app/, https://b.app" }).env.CLIENT_URL, ["https://a.app", "https://b.app"]);
});

test("env: missing or wrong values are named, secrets are not printed", () => {
  const { errors } = parseEnv({ JWT_SECRET: "short", MONGO_URI: "http://oops-secret-host" });
  assert.equal(errors.length, 2);
  assert.match(errors.join(), /MONGO_URI must start/);
  assert.match(errors.join(), /JWT_SECRET must be at least/);
  assert.ok(!errors.join().includes("oops"));
  assert.equal(parseEnv({}).errors.length, 2);
});

test("env: warns about risky settings", () => {
  const { warnings } = parseEnv({ ...good, NODE_ENV: "production", JWT_SECRET: "0123456789abcdefg", EMAIL_USER: "a@b.co" });
  assert.equal(warnings.length, 3);
});

test("passwords: length, common, personal", () => {
  assert.match(passwordProblem("1234567"), /8 characters/);
  assert.match(passwordProblem("Password123"), /common/);
  assert.match(passwordProblem("aaaaaaaaaa"), /common/);
  assert.match(passwordProblem("ayeshakhan", { name: "Ayesha Khan" }), /name or email/);
  assert.match(passwordProblem("é".repeat(40)), /too long/);
  assert.equal(passwordProblem("three plain words"), "");
});

test("validateJob: objects never pass as text (operator injection)", () => {
  for (const key of ["company", "notes", "link", "location"]) assert.throws(() => validateJob({ [key]: { $gt: "" } }), /not valid/);
  assert.throws(() => validateJob({ contacts: [{ name: { $ne: 1 } }] }), /not valid/);
  assert.deepEqual(validateJob({ notes: null }), { notes: "" });
  assert.deepEqual(validateJob(null), {});
});

test("rate limits: failed logins count per account, across IP addresses", async () => {
  process.env.TEST_RATE_LIMIT = "1";
  const { accountLimiter } = await import("../middleware/rateLimit.js");
  const app = express().set("trust proxy", 1).use(express.json());
  app.post("/login", accountLimiter, (req, res) => res.status(req.body.ok ? 200 : 400).json({}));
  const server = app.listen(0);
  const hit = async (email, i, ok) =>
    (await fetch(`http://localhost:${server.address().port}/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${i}` },
      body: JSON.stringify({ email, ok }),
    })).status;
  for (let i = 0; i < 15; i++) assert.equal(await hit("good@test.dev", i, true), 200); // successes do not count
  for (let i = 0; i < 10; i++) assert.equal(await hit("victim@test.dev", i), 400);
  assert.equal(await hit("VICTIM@test.dev ", 99), 429);
  assert.equal(await hit("someone@test.dev", 1), 400);
  server.close();
  server.closeAllConnections();
  delete process.env.TEST_RATE_LIMIT;
});
