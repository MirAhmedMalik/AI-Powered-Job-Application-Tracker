// npm run dev   starts server, client and job agent together. Ctrl+C stops all of them.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const python = path.join(root, "agent", ".venv", win ? "Scripts/python.exe" : "bin/python");

const free = (port) =>
  new Promise((resolve) => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });

const parts = [
  { name: "server", port: 5000, cmd: process.execPath, args: ["node_modules/nodemon/bin/nodemon.js", "-q", "server.js"], cwd: "server" },
  { name: "client", port: 5173, cmd: process.execPath, args: ["node_modules/vite/bin/vite.js"], cwd: "client" },
];
const hasAgent = fs.existsSync(python) && fs.existsSync(path.join(root, "agent", ".env"));
if (hasAgent) parts.push({ name: "agent", port: 8000, cmd: python, args: ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--no-access-log"], cwd: "agent" });
else console.log("The job agent is not set up (run: npm run setup). Starting without it.");

for (const p of parts) {
  if (!fs.existsSync(path.join(root, p.cwd, p.name === "agent" ? ".venv" : "node_modules"))) {
    console.error(`${p.name} is not installed. Run: npm run setup`);
    process.exit(1);
  }
  if (!(await free(p.port))) {
    console.error(`Port ${p.port} is in use, so the ${p.name} can't start. Close the other window that uses it and try again.`);
    process.exit(1);
  }
}

const children = [];
let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (win) spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
  process.exit(code);
};

for (const p of parts) {
  const child = spawn(p.cmd, p.args, { cwd: path.join(root, p.cwd), stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "0", PYTHONUNBUFFERED: "1" } });
  children.push(child);
  const print = (data) => {
    for (const line of data.toString().split(/\r?\n/)) if (line.trim()) console.log(`[${p.name}] ${line}`);
  };
  child.stdout.on("data", print);
  child.stderr.on("data", print);
  child.on("exit", (code) => {
    if (stopping) return;
    console.error(`[${p.name}] stopped (code ${code})`);
    if (p.name !== "agent") stop(1); // the app works without the agent
  });
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
console.log("Starting. Open http://localhost:5173 (Ctrl+C stops everything)");
