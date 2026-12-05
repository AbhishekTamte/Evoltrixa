import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import mongoose from "mongoose";

// Always a separate database, which is dropped afterwards.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/evoltrixa_test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.NODE_ENV = "test";

let server: Server;
let url: string;

before(async () => {
  const { connectDb } = await import("../src/config/db");
  const { createApp } = await import("../src/app");
  const { allModels, CareerRole } = await import("../src/models");
  const { seed } = await import("../src/scripts/seedData");
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  for (const m of allModels) await m.createIndexes();
  await seed();
  await seed();
  const seeded = await CareerRole.countDocuments();
  await seed();
  assert.equal(await CareerRole.countDocuments(), seeded, "seeding again must not duplicate");
  server = createApp().listen(0);
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
});

after(async () => {
  server?.close();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const call = (path: string, body?: unknown, cookie = "", method = "POST") =>
  fetch(url + path, { method, headers: { "content-type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined });
const cookies = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const account = { fullName: "Test Student", email: "test@example.com", password: "Passw0rdOk", confirmPassword: "Passw0rdOk", acceptTerms: true };

test("rejects invalid signup", async () => {
  assert.equal((await call("/register", { ...account, confirmPassword: "different" })).status, 422);
  assert.equal((await call("/register", { ...account, password: "weak", confirmPassword: "weak" })).status, 422);
});

test("signup, duplicate email, login and wrong password", async () => {
  const created = await call("/register", account);
  assert.equal(created.status, 201);
  assert.ok(created.headers.getSetCookie().every((c) => c.includes("HttpOnly")));
  assert.equal((await call("/register", account)).status, 409);
  assert.equal((await call("/login", { email: account.email, password: "nope" })).status, 401);
  assert.equal((await call("/login", { email: account.email, password: account.password })).status, 200);
});

test("logout invalidates the session", async () => {
  const jar = cookies(await call("/login", { email: account.email, password: account.password }));
  assert.equal((await call("/me", undefined, jar, "GET")).status, 200);
  assert.equal((await call("/logout", undefined, jar)).status, 204);
  assert.equal((await call("/me", undefined, jar, "GET")).status, 401);
});

test("a reused refresh token revokes the login", async () => {
  const first = cookies(await call("/login", { email: account.email, password: account.password }));
  const rotated = await call("/refresh", undefined, first);
  assert.equal(rotated.status, 204);
  assert.equal((await call("/refresh", undefined, first)).status, 401);
  assert.equal((await call("/me", undefined, cookies(rotated), "GET")).status, 401);
});

test("protected route requires login", async () => {
  assert.equal((await call("/me", undefined, "", "GET")).status, 401);
});
