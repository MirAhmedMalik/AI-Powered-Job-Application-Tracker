// Import this FIRST in every test file. It fixes the environment, so tests never use
// your real database, email account or API key (values set here win over server/.env).
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: "test-secret-test-secret-test-secret",
  CLIENT_URL: "http://localhost:5173",
  COOKIE_SAMESITE: "lax",
  TRUST_PROXY: "1",
  DEMO_ENABLED: "true",
  EMAIL_USER: "",
  EMAIL_PASS: "",
  ANTHROPIC_API_KEY: "",
  AGENT_URL: "http://127.0.0.1:1", // agent tests start their own fake
  AGENT_SECRET: "test-agent-secret",
  TASK_CONCURRENCY: "2",
  MONGO_URI: process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:1/unused_test",
});

// database tests run only when TEST_MONGO_URI is set, and only on a database called "..._test"
export const TEST_DB = process.env.TEST_MONGO_URI || "";
if (TEST_DB && !/\/[^/?]*_test(\?|$)/.test(TEST_DB)) {
  console.error("TEST_MONGO_URI must name a database that ends in _test. Nothing was run.");
  process.exit(1);
}
export const dbOptions = { skip: TEST_DB ? false : "set TEST_MONGO_URI (or run npm run test:db)" };
