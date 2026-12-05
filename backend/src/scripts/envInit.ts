import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const target = path.join(root, ".env");
if (existsSync(target)) {
  console.log(".env already exists; left unchanged.");
} else {
  const example = readFileSync(path.join(root, ".env.example"), "utf8");
  writeFileSync(target, example.replace("JWT_SECRET=", `JWT_SECRET=${randomBytes(48).toString("hex")}`));
  console.log("Created backend/.env with a random JWT secret.");
}
