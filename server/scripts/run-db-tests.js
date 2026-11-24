// npm run test:db   runs every test, including the database ones.
// Uses TEST_MONGO_URI, or the cluster in server/.env with a SEPARATE database: jobtracker_test.
// The test collections are removed at the end. Your real database is never opened.
import { spawn } from "node:child_process";
import dotenv from "dotenv";

const file = dotenv.config({ quiet: true }).parsed || {};
let uri = process.env.TEST_MONGO_URI;
if (!uri && file.MONGO_URI) {
  const url = new URL(file.MONGO_URI);
  url.pathname = "/jobtracker_test";
  uri = url.toString();
}
if (!uri) {
  console.error("Set TEST_MONGO_URI (a database whose name ends in _test), or MONGO_URI in server/.env.");
  process.exit(1);
}

// one file at a time: the files share one test database
spawn(process.execPath, ["--test", "--test-concurrency=1", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, TEST_MONGO_URI: uri },
}).on("exit", (code) => process.exit(code ?? 1));
