import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/evoltrixa_test_api";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.NODE_ENV = "test";
process.env.AI_SERVICE_KEY = "";

// Stand-in for the Python service, so these tests only need MongoDB.
const fakeAi = createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/skill-gap/analyze") res.end(JSON.stringify({ roles: [{ role: "Data Analyst", coverage: 60 }], priorities: [] }));
    else res.end(JSON.stringify({ status: "ok", recommendations: [] }));
  });
});
let server: Server;
let url: string;

before(async () => {
  await new Promise<void>((done) => fakeAi.listen(0, done));
  process.env.AI_SERVICE_URL = `http://127.0.0.1:${(fakeAi.address() as AddressInfo).port}`;
  const { connectDb } = await import("../src/config/db");
  const { createApp } = await import("../src/app");
  const { allModels } = await import("../src/models");
  const { seed } = await import("../src/scripts/seedData");
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  for (const m of allModels) await m.createIndexes();
  await seed();
  server = createApp().listen(0);
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server?.close();
  fakeAi.close();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const call = (path: string, method = "GET", body?: unknown, cookie = "") =>
  fetch(url + path, { method, headers: { "content-type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined });
async function signup(email: string): Promise<string> {
  const res = await call("/auth/register", "POST", { fullName: "Test User", email, password: "Passw0rdOk", confirmPassword: "Passw0rdOk", acceptTerms: true });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

test("profile save, partial update and completion", async () => {
  const jar = await signup("a@example.com");
  assert.equal((await call("/profile", "PUT", { phone: "123", skills: [{ name: "SQL", level: 2 }] }, jar)).status, 200);
  assert.equal((await call("/profile", "PATCH", { location: "Pune" }, jar)).status, 200);
  const data = (await (await call("/profile", "GET", undefined, jar)).json()) as { profile: { phone: string; location: string; skills: unknown[] } };
  assert.deepEqual([data.profile.phone, data.profile.location, data.profile.skills.length], ["123", "Pune", 1]);
  assert.equal((await call("/profile", "PATCH", { skills: [{ name: "SQL", level: 9 }] }, jar)).status, 422);
  const done = (await (await call("/profile/completion", "GET", undefined, jar)).json()) as { percent: number };
  assert.ok(done.percent > 0 && done.percent < 100);
});

test("rejects uploads that are not PDF or DOCX", async () => {
  const jar = await signup("b@example.com");
  const form = new FormData();
  form.append("resume", new Blob(["plain text"]), "resume.pdf");
  const res = await fetch(url + "/profile/resume-upload", { method: "POST", headers: { cookie: jar }, body: form });
  assert.equal(res.status, 422);
});

test("roles, skill gap, dashboard and user isolation", async () => {
  const jar = await signup("c@example.com");
  assert.equal((await call("/skill-gap/analyze", "POST", {}, jar)).status, 422);
  assert.equal((await call("/career/preferences", "POST", { roles: ["Astronaut"] }, jar)).status, 422);
  assert.equal((await call("/career/preferences", "POST", { roles: ["Data Analyst"] }, jar)).status, 200);
  assert.equal((await call("/skill-gap/analyze", "POST", {}, jar)).status, 201);
  const overview = (await (await call("/dashboard/overview", "GET", undefined, jar)).json()) as { readiness: { role: string } };
  assert.equal(overview.readiness.role, "Data Analyst");
  const other = await signup("d@example.com");
  const latest = (await (await call("/skill-gap/latest", "GET", undefined, other)).json()) as { analysis: unknown };
  assert.equal(latest.analysis, null);
});

test("private routes need a login", async () => {
  for (const path of ["/profile", "/dashboard/overview", "/career/preferences", "/github/history"])
    assert.equal((await call(path)).status, 401);
});
