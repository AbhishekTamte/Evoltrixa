import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const target = path.join(root, ".env");
if (existsSync(target)) {
  // Add settings introduced by newer versions without touching existing values.
  const current = readFileSync(target, "utf8");
  const have = new Set([...current.matchAll(/^\s*([A-Z0-9_]+)\s*=/gm)].map((m) => m[1]));
  const missing = readFileSync(path.join(root, ".env.example"), "utf8").split(/\r?\n/).filter((line) => /^[A-Z0-9_]+=/.test(line) && !have.has(line.split("=")[0]));
  if (missing.length) appendFileSync(target, `\n# Added by an update. See .env.example for help.\n${missing.join("\n")}\n`);
  console.log(missing.length ? `Added ${missing.length} new setting(s) to backend/.env.` : ".env already exists; left unchanged.");
} else {
  const example = readFileSync(path.join(root, ".env.example"), "utf8");
  writeFileSync(target, example.replace("JWT_SECRET=", `JWT_SECRET=${randomBytes(48).toString("hex")}`));
  console.log("Created backend/.env with a random JWT secret.");
}
