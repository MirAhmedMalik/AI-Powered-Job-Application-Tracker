// npm run setup   installs all three parts (client, server, agent) and links server and agent with a secret.
// Safe to run again: it never overwrites values you already have.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => path.join(root, ...p);
const win = process.platform === "win32";
const python = at("agent", ".venv", win ? "Scripts/python.exe" : "bin/python");
const run = (cmd, cwd = root) => {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd, stdio: "inherit" });
};
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
const value = (text, key) => (new RegExp(`^${key}=(.+)$`, "m").exec(text)?.[1] || "").trim();
const append = (file, lines) => {
  const old = read(file);
  fs.writeFileSync(file, old + (old && !old.endsWith("\n") ? "\n" : "") + lines.join("\n") + "\n");
};

run("npm install --no-audit --no-fund", at("server"));
run("npm install --no-audit --no-fund", at("client"));

if (!fs.existsSync(python)) {
  const candidates = win ? ["py -3.13", "py -3.12", "python"] : ["python3.13", "python3.12", "python3"];
  const found = candidates.find((c) => {
    try {
      execSync(`${c} --version`, { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  });
  if (!found) console.log("Python was not found. The app works without it, but the job agent needs Python 3.12 or 3.13.");
  else run(`${found} -m venv agent/.venv`);
}
if (fs.existsSync(python)) run(`"${python}" -m pip install -q --disable-pip-version-check -r agent/requirements.txt`);

// settings
const serverEnv = at("server", ".env");
const agentEnv = at("agent", ".env");
if (!fs.existsSync(serverEnv)) {
  fs.copyFileSync(at("server", ".env.example"), serverEnv);
  console.log("Created server/.env. Fill in MONGO_URI and JWT_SECRET.");
}
const secret = value(read(serverEnv), "AGENT_SECRET") || value(read(agentEnv), "AGENT_SECRET") || randomBytes(32).toString("hex");
if (!value(read(serverEnv), "AGENT_URL")) append(serverEnv, ["", "# job agent (added by npm run setup)", "AGENT_URL=http://127.0.0.1:8000"]);
if (!value(read(serverEnv), "AGENT_SECRET")) append(serverEnv, [`AGENT_SECRET=${secret}`]);
if (!value(read(agentEnv), "AGENT_SECRET")) append(agentEnv, ["# same as AGENT_SECRET in server/.env (added by npm run setup)", `AGENT_SECRET=${secret}`]);

console.log("\nReady. Start everything with: npm run dev");
