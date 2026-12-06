// Starts the whole project in one window: checks, first-time setup, then the AI service, backend and website.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = (name) => path.join(root, name);
const windows = process.platform === "win32";
const children = [];
let stopping = false;

const say = (text) => console.log(`\n== ${text}`);
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (c.exitCode !== null || !c.pid) continue;
    if (windows) spawnSync("taskkill", ["/pid", String(c.pid), "/t", "/f"], { stdio: "ignore" });
    else try { process.kill(-c.pid, "SIGTERM"); } catch { /* already gone */ }
  }
  process.exit(code);
}
function fail(message) { console.error(`\nERROR: ${message}`); stop(1); }

function run(command, args, cwd, label) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.status !== 0) fail(`${label} failed. Read the messages above.`);
}
// npm is a .cmd file on Windows, so it needs the shell. The arguments here are fixed text.
function npm(args, cwd, label) {
  if (spawnSync(`npm ${args}`, { cwd, stdio: "inherit", shell: true }).status !== 0) fail(`${label} failed. Read the messages above.`);
}

/** Runs the install step only the first time, or when the list of packages has changed. */
function whenChanged(file, marker, install) {
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (existsSync(marker) && readFileSync(marker, "utf8") === hash) return;
  install();
  writeFileSync(marker, hash);
}

const listening = (port, host = "127.0.0.1") => new Promise((done) => {
  const socket = net.connect({ port, host });
  const end = (value) => { socket.destroy(); done(value); };
  socket.setTimeout(1000, () => end(false));
  socket.once("connect", () => end(true));
  socket.once("error", () => end(false));
});
const busy = async (port) => (await listening(port)) || (await listening(port, "::1"));
async function waitFor(port, label, seconds = 90) {
  for (let i = 0; i < seconds; i++) {
    if (await busy(port)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`${label} did not start within ${seconds} seconds.`);
}

function readEnv(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter((m) => m && m[2]).map((m) => [m[1], m[2].replace(/^(["'])(.*)\1$/, "$2")]));
}

function serve(name, colour, command, args, cwd, env = {}) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: args.length === 0, detached: !windows, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  const print = (stream) => {
    let rest = "";
    stream.on("data", (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) console.log(`\x1b[${colour}m[${name}]\x1b[0m ${line}`);
    });
  };
  print(child.stdout); print(child.stderr);
  child.on("error", (e) => fail(`${name} could not start: ${e.message}`));
  child.on("exit", (code) => { if (!stopping) fail(`${name} stopped (code ${code}). Everything else has been stopped too.`); });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));

for (const [port, name] of [[8000, "AI service"], [5000, "backend"], [5173, "website"]])
  if (await busy(port)) fail(`Port ${port} (${name}) is already in use. Close the old Evoltrixa windows and try again.`);

say("AI service: checking Python packages");
const ai = dir("ai-service");
const python = path.join(ai, ".venv", windows ? "Scripts/python.exe" : "bin/python");
if (!existsSync(python)) {
  const found = (windows ? ["python", "py"] : ["python3", "python"]).find((c) => spawnSync(c, ["--version"]).status === 0);
  if (!found) fail("Python was not found. Install it and tick 'Add python.exe to PATH'.");
  run(found, ["-m", "venv", ".venv"], ai, "Creating the Python environment");
}
whenChanged(path.join(ai, "requirements.txt"), path.join(ai, ".venv", ".installed"),
  () => run(python, ["-m", "pip", "install", "-r", "requirements.txt"], ai, "Installing Python packages"));

for (const name of ["backend", "frontend"]) {
  say(`${name}: checking packages`);
  const cwd = dir(name);
  const marker = path.join(cwd, "node_modules", ".installed");
  whenChanged(path.join(cwd, "package.json"), marker, () => npm("install", cwd, `Installing ${name} packages`));
}

// Optional AI settings live here; created empty on first start.
if (!existsSync(path.join(ai, ".env"))) writeFileSync(path.join(ai, ".env"), readFileSync(path.join(ai, ".env.example"), "utf8"));

say("Database");
npm("run env:init", dir("backend"), "Creating backend/.env");
const mongo = readEnv(path.join(dir("backend"), ".env")).MONGODB_URI ?? "";
if (/\/\/(localhost|127\.0\.0\.1)/.test(mongo) && !(await busy(27017))) {
  if (windows) spawnSync("net", ["start", "MongoDB"], { stdio: "inherit" });
  if (!(await busy(27017))) fail("MongoDB is not running. Right-click start.bat and choose 'Run as administrator', or start the MongoDB service.");
}
npm("run db:setup", dir("backend"), "Preparing the database");

say("Starting. Keep this window open. Press Ctrl+C to stop everything.");
serve("ai ", 35, python, ["-m", "uvicorn", "app.main:app", "--port", "8000"], ai, readEnv(path.join(ai, ".env")));
await waitFor(8000, "The AI service");
serve("api", 36, "npm run dev", [], dir("backend"));
await waitFor(5000, "The backend");
serve("web", 32, "npm run dev", [], dir("frontend"));
await waitFor(5173, "The website");
say("Evoltrixa is ready at http://localhost:5173");
if (!process.env.NO_BROWSER) {
  const [command, args] = windows ? ["cmd", ["/c", "start", "", "http://localhost:5173"]] : [process.platform === "darwin" ? "open" : "xdg-open", ["http://localhost:5173"]];
  spawn(command, args, { stdio: "ignore" }).on("error", () => { /* open it by hand */ });
}
