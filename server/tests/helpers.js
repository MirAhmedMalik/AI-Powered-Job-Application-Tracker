import mongoose from "mongoose";
import { TEST_DB } from "./setup.js";
import { createApp } from "../app.js";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Session from "../models/Session.js";
import Cv from "../models/Cv.js";
import Posting from "../models/Posting.js";
import FeedState from "../models/FeedState.js";
import AgentTask from "../models/AgentTask.js";
import Match from "../models/Match.js";
import Application from "../models/Application.js";

const models = [User, Job, Session, Cv, Posting, FeedState, AgentTask, Match, Application];

export async function openDb() {
  await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 20_000 });
  if (!mongoose.connection.name.endsWith("_test")) throw new Error("not a test database");
  await emptyDb();
  for (const m of models) await m.syncIndexes();
}

export async function emptyDb() {
  for (const m of models) await m.deleteMany({});
}

// drop only our own collections: the empty test database then disappears by itself
export async function closeDb() {
  for (const m of models) await m.collection.drop().catch(() => {});
  await mongoose.disconnect();
}

export async function startApp() {
  const server = await new Promise((resolve) => {
    const s = createApp().listen(0, () => resolve(s));
  });
  const base = `http://localhost:${server.address().port}/api`;
  return { base, stop: () => { server.close(); server.closeAllConnections(); } };
}

// tiny browser: keeps the cookie and the access token
export function client(base) {
  const me = {
    token: "",
    cookie: "",
    async call(method, path, body, headers = {}) {
      const res = await fetch(base + path, {
        method,
        headers: {
          "content-type": "application/json",
          "x-requested-with": "jobtracker",
          ...(me.token && { authorization: `Bearer ${me.token}` }),
          ...(me.cookie && { cookie: me.cookie }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.getSetCookie?.()[0] || "";
      const pair = set.split(";")[0];
      if (set) me.cookie = /Expires=Thu, 01 Jan 1970/.test(set) ? "" : pair;
      const type = res.headers.get("content-type") || "";
      const data = type.includes("json") ? await res.json() : await res.text();
      if (data?.token) me.token = data.token;
      return { status: res.status, body: data, setCookie: set, headers: res.headers };
    },
    get: (p, h) => me.call("GET", p, undefined, h),
    post: (p, b, h) => me.call("POST", p, b ?? {}, h),
    put: (p, b, h) => me.call("PUT", p, b, h),
    patch: (p, b) => me.call("PATCH", p, b ?? {}),
    del: (p) => me.call("DELETE", p),
  };
  return me;
}

export async function newUser(base, email = `u${Math.random().toString(36).slice(2)}@test.dev`) {
  const c = client(base);
  const r = await c.post("/auth/register", { name: "Test Person", email, password: "correct horse 9" });
  if (r.status !== 201) throw new Error("register failed: " + JSON.stringify(r.body));
  c.user = r.body.user;
  c.email = email;
  return c;
}
