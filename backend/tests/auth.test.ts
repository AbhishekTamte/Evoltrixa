import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";

// Always use a separate database, which is dropped afterwards.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/evoltrixa_test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.NODE_ENV = "test";
process.env.SMTP_HOST = "";
process.env.GOOGLE_CLIENT_ID = "test-client";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";

let server: Server;
let url: string;

const sent: {
  to: string;
  subject: string;
  text: string;
}[] = [];

before(async () => {
  const { connectDb } = await import("../src/config/db");
  const { createApp } = await import("../src/app");
  const { allModels, CareerRole } = await import("../src/models");
  const { seed } = await import("../src/scripts/seedData");
  const { mailer } = await import("../src/services/mail");

  // Capture outgoing emails instead of sending real emails.
  mailer.send = async (to, subject, text) => {
    sent.push({ to, subject, text });
  };

  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();

  for (const m of allModels) {
    await m.createIndexes();
  }

  await seed();
  await seed();

  const seeded = await CareerRole.countDocuments();

  await seed();

  assert.equal(
    await CareerRole.countDocuments(),
    seeded,
    "seeding again must not duplicate"
  );

  server = createApp().listen(0);

  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
});

beforeEach(async () => {
  const { RateLimitCounter, LoginAttempt } = await import("../src/models");
  await Promise.all([
    RateLimitCounter.deleteMany({}),
    LoginAttempt.deleteMany({}),
  ]);
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }

  await mongoose.disconnect();
});

const call = (
  path: string,
  body?: unknown,
  cookie = "",
  method = "POST"
) =>
  fetch(url + path, {
    method,
    headers: {
      "content-type": "application/json",
      cookie,
    },
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
  });

const cookies = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

const account = {
  fullName: "Test Student",
  email: "test@example.com",
  password: "Passw0rdOk",
  confirmPassword: "Passw0rdOk",
  acceptTerms: true,
};

const pendingAccount = {
  ...account,
  fullName: "Pending Student",
  email: "pending@example.com",
};

function extractToken(message: string): string {
  const match = /(?:[#?&])token=([\w-]+)/.exec(message);

  assert.ok(
    match,
    "Email must contain a valid token link"
  );

  return match[1];
}

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

// --------------------------------------------------
// Registration validation
// --------------------------------------------------

test("rejects invalid signup", async () => {
  assert.equal(
    (await call("/register", {
      ...account,
      confirmPassword: "different",
    })).status,
    422
  );

  assert.equal(
    (await call("/register", {
      ...account,
      password: "weak",
      confirmPassword: "weak",
    })).status,
    422
  );

  assert.equal(
    (await call("/register", {
      ...account,
      email: "invalid-email",
    })).status,
    422
  );

  assert.equal(
    (await call("/register", {
      ...account,
      acceptTerms: false,
    })).status,
    422
  );
});

// --------------------------------------------------
// Email verification and registration
// --------------------------------------------------

test("signup requires email verification before login", async () => {
  const { User, EmailVerificationToken } =
    await import("../src/models");

  sent.length = 0;

  const created = await call("/register", account);

  assert.equal(created.status, 201);

  const registration = await created.json();

  assert.equal(
    registration.verificationRequired,
    true
  );

  // Registration must not create an authenticated session.
  assert.ok(
    !cookies(created).includes("access="),
    "Unverified account must not receive an access cookie"
  );

  assert.ok(
    !cookies(created).includes("refresh="),
    "Unverified account must not receive a refresh cookie"
  );

  const user = await User.findOne({
    email: account.email,
  });

  assert.ok(user);
  assert.equal(user.emailVerified, false);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, account.email);

  assert.ok(
    !sent[0].text.includes(account.password),
    "Verification emails must never contain passwords"
  );

  const token = extractToken(sent[0].text);

  const storedToken = await EmailVerificationToken.findOne({
    userId: user._id,
    tokenHash: hashToken(token),
  });

  assert.ok(
    storedToken,
    "Verification token must be stored as a hash"
  );

  assert.ok(
    storedToken.expiresAt.getTime() > Date.now(),
    "Verification token must have a future expiry"
  );

  // Duplicate registration must be rejected.
  assert.equal(
    (await call("/register", account)).status,
    409
  );

  // Wrong password must still be rejected.
  assert.equal(
    (await call("/login", {
      email: account.email,
      password: "nope",
    })).status,
    401
  );

  // Correct password must not bypass verification.
  assert.equal(
    (await call("/login", {
      email: account.email,
      password: account.password,
    })).status,
    403
  );

  // Verify the registered account.
  const verified = await call("/verify-email", {
    token,
  });

  assert.equal(verified.status, 200);

  const verification = await verified.json();

  assert.equal(verification.verified, true);

  const updated = await User.findById(user._id);

  assert.equal(updated?.emailVerified, true);

  // Verification tokens must be single use.
  assert.equal(
    (await call("/verify-email", { token })).status,
    400
  );

  // Login must succeed after verification.
  const login = await call("/login", {
    email: account.email,
    password: account.password,
  });

  assert.equal(login.status, 200);

  const loginCookies = login.headers.getSetCookie();

  assert.ok(
    loginCookies.length > 0,
    "Successful login must create authentication cookies"
  );

  assert.ok(
    loginCookies.every((c) => c.includes("HttpOnly")),
    "Authentication cookies must be HttpOnly"
  );
});

// --------------------------------------------------
// Invalid verification tokens
// --------------------------------------------------

test("rejects invalid email verification token", async () => {
  const invalidToken = randomBytes(32).toString("hex");

  const res = await call("/verify-email", {
    token: invalidToken,
  });

  assert.equal(res.status, 400);
});

test("rejects missing or malformed verification tokens", async () => {
  const missing = await call("/verify-email", {});

  assert.ok(
    [400, 422].includes(missing.status),
    `Unexpected status: ${missing.status}`
  );

  const malformed = await call("/verify-email", {
    token: "invalid-token",
  });

  assert.ok(
    [400, 422].includes(malformed.status),
    `Unexpected status: ${malformed.status}`
  );
});

// --------------------------------------------------
// Expired verification tokens
// --------------------------------------------------

test("rejects expired email verification token", async () => {
  const { User, EmailVerificationToken } =
    await import("../src/models");

  sent.length = 0;

  const registration = await call(
    "/register",
    pendingAccount
  );

  assert.equal(registration.status, 201);
  assert.equal(sent.length, 1);

  const token = extractToken(sent[0].text);

  const user = await User.findOne({
    email: pendingAccount.email,
  });

  assert.ok(user);
  assert.equal(user.emailVerified, false);

  // Simulate an expired verification token.
  await EmailVerificationToken.updateOne(
    {
      userId: user._id,
      tokenHash: hashToken(token),
    },
    {
      $set: {
        expiresAt: new Date(Date.now() - 60_000),
      },
    }
  );

  const result = await call("/verify-email", {
    token,
  });

  assert.equal(result.status, 400);

  const updated = await User.findById(user._id);

  assert.equal(updated?.emailVerified, false);
});

// --------------------------------------------------
// Resend verification email
// --------------------------------------------------

test("resend verification issues a usable new token", async () => {
  const { User } = await import("../src/models");

  sent.length = 0;

  const resend = await call("/resend-verification", {
    email: pendingAccount.email,
  });

  assert.equal(resend.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, pendingAccount.email);

  const newToken = extractToken(sent[0].text);

  const verified = await call("/verify-email", {
    token: newToken,
  });

  assert.equal(verified.status, 200);

  const user = await User.findOne({
    email: pendingAccount.email,
  });

  assert.equal(user?.emailVerified, true);

  const login = await call("/login", {
    email: pendingAccount.email,
    password: pendingAccount.password,
  });

  assert.equal(login.status, 200);
});

test("resend verification does not expose account existence", async () => {
  sent.length = 0;

  const unknown = await call("/resend-verification", {
    email: "nobody@example.com",
  });

  const verified = await call("/resend-verification", {
    email: account.email,
  });

  assert.equal(unknown.status, 200);
  assert.equal(verified.status, 200);

  assert.deepEqual(
    await unknown.json(),
    await verified.json(),
    "Responses must not expose account existence"
  );

  assert.equal(
    sent.length,
    0,
    "Unknown and verified accounts must not receive verification emails"
  );
});

// --------------------------------------------------
// Session management
// --------------------------------------------------

test("logout invalidates the session", async () => {
  const login = await call("/login", {
    email: account.email,
    password: account.password,
  });

  assert.equal(login.status, 200);

  const jar = cookies(login);

  assert.ok(jar);

  assert.equal(
    (await call("/me", undefined, jar, "GET")).status,
    200
  );

  assert.equal(
    (await call("/logout", undefined, jar)).status,
    204
  );

  assert.equal(
    (await call("/me", undefined, jar, "GET")).status,
    401
  );
});

test("a reused refresh token revokes the login", async () => {
  const login = await call("/login", {
    email: account.email,
    password: account.password,
  });

  assert.equal(login.status, 200);

  const first = cookies(login);

  const rotated = await call(
    "/refresh",
    undefined,
    first
  );

  assert.equal(rotated.status, 204);

  assert.equal(
    (await call("/refresh", undefined, first)).status,
    401
  );

  assert.equal(
    (await call(
      "/me",
      undefined,
      cookies(rotated),
      "GET"
    )).status,
    401
  );
});

test("protected route requires login", async () => {
  assert.equal(
    (await call("/me", undefined, "", "GET")).status,
    401
  );
});

test("session check never errors for visitors", async () => {
  const res = await call(
    "/session",
    undefined,
    "",
    "GET"
  );

  assert.equal(res.status, 200);

  assert.deepEqual(
    await res.json(),
    {
      user: null,
      canRefresh: false,
    }
  );
});

// --------------------------------------------------
// Password reset
// --------------------------------------------------

test("password reset link works once and signs out old sessions", async () => {
  sent.length = 0;

  const login = await call("/login", {
    email: account.email,
    password: account.password,
  });

  assert.equal(login.status, 200);

  const old = cookies(login);

  assert.equal(
    (await call("/forgot-password", {
      email: "nobody@example.com",
    })).status,
    200
  );

  assert.equal(
    (await call("/forgot-password", {
      email: account.email,
    })).status,
    200
  );

  assert.equal(sent.length, 1);

  assert.ok(
    !sent[0].text.includes(account.password)
  );

  const token = extractToken(sent[0].text);

  const next = {
    token,
    password: "N3wPassword",
    confirmPassword: "N3wPassword",
  };

  assert.equal(
    (await call("/reset-password", next)).status,
    204
  );

  assert.equal(
    (await call("/reset-password", next)).status,
    400
  );

  assert.equal(
    (await call("/me", undefined, old, "GET")).status,
    401
  );

  assert.equal(
    (await call("/login", {
      email: account.email,
      password: account.password,
    })).status,
    401
  );

  assert.equal(
    (await call("/login", {
      email: account.email,
      password: "N3wPassword",
    })).status,
    200
  );
});

// --------------------------------------------------
// Google authentication
// --------------------------------------------------

test("google sign-in checks state and never takes over a password account", async () => {
  const { google } = await import("../src/services/google");
  const { User } = await import("../src/models");

  let email = "g.student@example.com";

  google.exchange = async () =>
    `x.${Buffer.from(JSON.stringify({
      iss: "https://accounts.google.com",
      aud: "test-client",
      exp: Date.now() / 1000 + 60,
      email_verified: true,
      sub: email,
      email,
      name: "G Student",
    })).toString("base64url")}.y`;

  const flow = async (tamper = false) => {
    const start = await fetch(
      url + "/google",
      { redirect: "manual" }
    );

    const state = new URL(
      start.headers.get("location")!
    ).searchParams.get("state")!;

    return fetch(
      `${url}/google/callback?code=abc&state=${
        tamper ? "wrong" : state
      }`,
      {
        redirect: "manual",
        headers: {
          cookie: cookies(start),
        },
      }
    );
  };

  assert.match(
    (await flow(true)).headers.get("location")!,
    /google_cancelled/
  );

  const ok = await flow();

  assert.match(
    ok.headers.get("location")!,
    /\/dashboard$/
  );

  assert.ok(
    cookies(ok).includes("access=")
  );

  const googleUser = await User.findOne({
    email,
  });

  assert.ok(googleUser);

  assert.equal(
    googleUser.emailVerified,
    true,
    "Google-verified accounts must not need separate email verification"
  );

  email = account.email;

  assert.match(
    (await flow()).headers.get("location")!,
    /google_link_required/
  );
});


test("account deletion requires authentication", async () => {
  const res = await call(
    "/account",
    {
      currentPassword: "N3wPassword",
      confirmation: "DELETE",
    },
    "",
    "DELETE"
  );

  assert.equal(res.status, 401);
});

test("account deletion rejects incorrect password", async () => {
  const login = await call("/login", {
    email: account.email,
    password: "N3wPassword",
  });

  assert.equal(login.status, 200);

  const res = await call(
    "/account",
    {
      currentPassword: "WrongPassword123",
      confirmation: "DELETE",
    },
    cookies(login),
    "DELETE"
  );

  assert.ok([401, 403, 422].includes(res.status));

  const { User } = await import("../src/models");

  assert.ok(await User.exists({
    email: account.email,
  }));
});

test("account deletion requires explicit confirmation", async () => {
  const login = await call("/login", {
    email: account.email,
    password: "N3wPassword",
  });

  assert.equal(login.status, 200);

  const res = await call(
    "/account",
    {
      currentPassword: "N3wPassword",
      confirmation: "CANCEL",
    },
    cookies(login),
    "DELETE"
  );

  assert.equal(res.status, 422);
});

test("account deletion removes personal data and invalidates sessions", async () => {
  const {
    User,
    Profile,
    Resume,
    Session,
    ActivityLog,
    Notification,
    EmailVerificationToken,
    PasswordResetToken,
    UserCareerPreference,
    CareerRecommendation,
    SkillGapAnalysis,
    GithubEvaluation,
    CareerRole,
    CareerRoleSkill,
    SkillTaxonomy,
  } = await import("../src/models");

  const { store, filePath } =
    await import("../src/services/files");

  const { access } =
    await import("node:fs/promises");

  const user = await User.findOne({
    email: account.email,
  });

  assert.ok(user);

  const userId = user._id;
  const filter = { userId };

  // Preserve shared collection counts.
  const roleCount = await CareerRole.countDocuments();
  const roleSkillCount = await CareerRoleSkill.countDocuments();
  const taxonomyCount = await SkillTaxonomy.countDocuments();

  // Create test files.
  const resumeFile = await store(
    "resumes",
    "pdf",
    Buffer.from("Test resume")
  );

  const pictureFile = await store(
    "pictures",
    "png",
    Buffer.from("Test profile picture")
  );

  await Resume.create({
    userId,
    originalName: "test.pdf",
    storedFile: resumeFile,
    kind: "uploaded",
  });

  await Profile.updateOne(filter, {
    pictureFile,
  });

  await Notification.create({
    userId,
    title: "Test notification",
    body: "Account deletion test",
  });

  await ActivityLog.create({
    userId,
    action: "deletion_test",
  });

  await UserCareerPreference.create({
    userId,
    roles: [],
  });

  await CareerRecommendation.create({
    userId,
    result: {},
  });

  await SkillGapAnalysis.create({
    userId,
    roles: [],
    result: {},
  });

  await GithubEvaluation.create({
    userId,
    repository: "test/repository",
    overallScore: 75,
    report: {},
  });

  await PasswordResetToken.create({
    userId,
    tokenHash: hashToken(randomBytes(32).toString("hex")),
    expiresAt: new Date(Date.now() + 60_000),
  });

  await EmailVerificationToken.create({
    userId,
    tokenHash: hashToken(randomBytes(32).toString("hex")),
    expiresAt: new Date(Date.now() + 60_000),
  });

  // Create sessions on two different devices.
  const first = await call("/login", {
    email: account.email,
    password: "N3wPassword",
  });

  const second = await call("/login", {
    email: account.email,
    password: "N3wPassword",
  });

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);

  const firstSession = cookies(first);
  const secondSession = cookies(second);

  // Permanently delete the account.
  const deleted = await call(
    "/account",
    {
      currentPassword: "N3wPassword",
      confirmation: "DELETE",
    },
    firstSession,
    "DELETE"
  );

  assert.equal(deleted.status, 204);

  // Account must no longer exist.
  assert.equal(
    await User.findById(userId),
    null
  );

  // All associated personal records must be removed.
  const remaining = await Promise.all([
    Profile.countDocuments(filter),
    Resume.countDocuments(filter),
    Session.countDocuments(filter),
    ActivityLog.countDocuments(filter),
    Notification.countDocuments(filter),
    EmailVerificationToken.countDocuments(filter),
    PasswordResetToken.countDocuments(filter),
    UserCareerPreference.countDocuments(filter),
    CareerRecommendation.countDocuments(filter),
    SkillGapAnalysis.countDocuments(filter),
    GithubEvaluation.countDocuments(filter),
  ]);

  assert.ok(
    remaining.every((count) => count === 0),
    "All account-specific records must be deleted"
  );

  // Physical files must also be removed.
  await assert.rejects(
    access(filePath("resumes", resumeFile)),
    { code: "ENOENT" }
  );

  await assert.rejects(
    access(filePath("pictures", pictureFile)),
    { code: "ENOENT" }
  );

  // Both devices must lose authentication.
  assert.equal(
    (await call("/me", undefined, firstSession, "GET")).status,
    401
  );

  assert.equal(
    (await call("/me", undefined, secondSession, "GET")).status,
    401
  );

  // Deleted credentials must no longer work.
  assert.equal(
    (await call("/login", {
      email: account.email,
      password: "N3wPassword",
    })).status,
    401
  );

  // Shared application data must remain intact.
  assert.equal(
    await CareerRole.countDocuments(),
    roleCount
  );

  assert.equal(
    await CareerRoleSkill.countDocuments(),
    roleSkillCount
  );

  assert.equal(
    await SkillTaxonomy.countDocuments(),
    taxonomyCount
  );

  // Other users must remain unaffected.
  assert.ok(await User.exists({
    email: pendingAccount.email,
  }));
});


test("stored files are encrypted and correctly decrypted", async () => {
  const { store, readStored, filePath, discard } =
    await import("../src/services/files");

  const { readFile } =
    await import("node:fs/promises");

  const original = Buffer.from(
    "%PDF-1.4\nConfidential resume content"
  );

  const name = await store("resumes", "pdf", original);

  try {
    const raw = await readFile(filePath("resumes", name));

    assert.ok(!raw.equals(original));
    assert.ok(!raw.includes(original));

    assert.equal(
      raw.subarray(0, 8).toString("ascii"),
      "EVOLENC1"
    );

    const decrypted = await readStored("resumes", name);

    assert.deepEqual(decrypted, original);
  } finally {
    await discard("resumes", name);
  }
});

test("identical files produce different encrypted content", async () => {
  const { store, filePath, discard } =
    await import("../src/services/files");

  const { readFile } =
    await import("node:fs/promises");

  const data = Buffer.from("%PDF-1.4\nIdentical content");

  const first = await store("resumes", "pdf", data);
  const second = await store("resumes", "pdf", data);

  try {
    const a = await readFile(filePath("resumes", first));
    const b = await readFile(filePath("resumes", second));

    assert.notDeepEqual(a, b);

    // Verify independent initialization vectors.
    assert.notDeepEqual(
      a.subarray(8, 20),
      b.subarray(8, 20)
    );
  } finally {
    await discard("resumes", first);
    await discard("resumes", second);
  }
});

test("tampered encrypted files are rejected", async () => {
  const { store, readStored, filePath, discard } =
    await import("../src/services/files");

  const { readFile, writeFile } =
    await import("node:fs/promises");

  const name = await store(
    "resumes",
    "pdf",
    Buffer.from("%PDF-1.4\nOriginal content")
  );

  try {
    const target = filePath("resumes", name);
    const raw = await readFile(target);

    raw[raw.length - 1] ^= 0xff;

    await writeFile(target, raw);

    await assert.rejects(
      readStored("resumes", name)
    );
  } finally {
    await discard("resumes", name);
  }
});

test("encrypted files cannot be swapped between filenames", async () => {
  const { store, readStored, filePath, discard } =
    await import("../src/services/files");

  const { readFile, writeFile } =
    await import("node:fs/promises");

  const first = await store(
    "resumes",
    "pdf",
    Buffer.from("%PDF-1.4\nFirst document")
  );

  const second = await store(
    "resumes",
    "pdf",
    Buffer.from("%PDF-1.4\nSecond document")
  );

  try {
    const raw = await readFile(
      filePath("resumes", first)
    );

    await writeFile(
      filePath("resumes", second),
      raw
    );

    await assert.rejects(
      readStored("resumes", second)
    );
  } finally {
    await discard("resumes", first);
    await discard("resumes", second);
  }
});

test("storage rejects path traversal attempts", async () => {
  const { filePath } =
    await import("../src/services/files");

  const invalidNames = [
    "../secret.pdf",
    "../../.env",
    "..\\secret.pdf",
    "C:\\Windows\\secret.pdf",
    "/etc/passwd",
    "folder/file.pdf",
    "%2e%2e%2fsecret.pdf",
    "file.exe",
    "",
  ];

  for (const name of invalidNames) {
    assert.throws(
      () => filePath("resumes", name),
      `Unsafe filename accepted: ${name}`
    );
  }
});

test("storage rejects unsupported file extensions", async () => {
  const { store } =
    await import("../src/services/files");

  const data = Buffer.from("Invalid file");

  await assert.rejects(
    store("resumes", "exe", data)
  );

  await assert.rejects(
    store("pictures", "svg", data)
  );

  await assert.rejects(
    store("resumes", "../pdf", data)
  );
});

test("storage rejects empty files", async () => {
  const { store } =
    await import("../src/services/files");

  await assert.rejects(
    store("resumes", "pdf", Buffer.alloc(0))
  );
});

test("legacy plaintext files can be migrated securely", async () => {
  const {
    store,
    readStored,
    filePath,
    discard,
    migrateStoredFile,
  } = await import("../src/services/files");

  const { readFile, writeFile } =
    await import("node:fs/promises");

  const original = Buffer.from(
    "%PDF-1.4\nLegacy resume"
  );

  const name = await store(
    "resumes",
    "pdf",
    original
  );

  try {
    const target = filePath("resumes", name);

    // Simulate an existing legacy plaintext file.
    await writeFile(target, original);

    assert.equal(
      await migrateStoredFile("resumes", name),
      "migrated"
    );

    const raw = await readFile(target);

    assert.ok(!raw.equals(original));

    assert.deepEqual(
      await readStored("resumes", name),
      original
    );

    // Migration must be safe to run again.
    assert.equal(
      await migrateStoredFile("resumes", name),
      "already_encrypted"
    );
  } finally {
    await discard("resumes", name);
  }
});


test("unencrypted stored files are rejected", async () => {
  const { store, readStored, filePath, discard } =
    await import("../src/services/files");

  const { writeFile } =
    await import("node:fs/promises");

  const original = Buffer.from(
    "%PDF-1.4\nConfidential content"
  );

  const name = await store("resumes", "pdf", original);

  try {
    await writeFile(
      filePath("resumes", name),
      original
    );

    await assert.rejects(
      readStored("resumes", name),
      (error: Error) =>
        error.message.includes("securely")
    );
  } finally {
    await discard("resumes", name);
  }
});

test("modified encryption headers are rejected", async () => {
  const { store, readStored, filePath, discard } =
    await import("../src/services/files");

  const { readFile, writeFile } =
    await import("node:fs/promises");

  const name = await store(
    "resumes",
    "pdf",
    Buffer.from("%PDF-1.4\nProtected document")
  );

  try {
    const target = filePath("resumes", name);
    const raw = await readFile(target);

    raw[0] ^= 0xff;

    await writeFile(target, raw);

    await assert.rejects(
      readStored("resumes", name)
    );
  } finally {
    await discard("resumes", name);
  }
});

test("ClamAV accepts harmless file content", async (t) => {
  const { env } = await import("../src/config/env");
  const { scanFile } = await import("../src/services/malware");

  if (!env.CLAMAV_ENABLED || !env.CLAMAV_REQUIRED) {
    t.skip("Required ClamAV scanning is not enabled");
    return;
  }

  await assert.doesNotReject(
    scanFile(
      Buffer.from("Harmless Evoltrixa security test.")
    )
  );
});

test("ClamAV rejects the standard EICAR antivirus test signature", async (t) => {
  const { env } = await import("../src/config/env");
  const { scanFile } = await import("../src/services/malware");

  if (!env.CLAMAV_ENABLED || !env.CLAMAV_REQUIRED) {
    t.skip("Required ClamAV scanning is not enabled");
    return;
  }

  // EICAR is a harmless standardized antivirus test string.
  // It is not executable malware.
  const eicar = Buffer.from(
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" +
    "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
  );

  await assert.rejects(
    scanFile(eicar),
    (error: Error) =>
      error.message.includes("failed the security scan")
  );
});

// --------------------------------------------------
// Persistent rate limiting and account protection
// --------------------------------------------------

test("account locks after five failed login attempts", async () => {
  const { LoginAttempt } = await import("../src/models");
  const { accountKey } = await import("../src/services/loginProtection");
  for (let i = 0; i < 5; i++) {
    const result = await call("/login", {
      email: pendingAccount.email,
      password: "IncorrectPassword123",
    });
    assert.equal(result.status, i === 4 ? 429 : 401);
  }
  const attempt = await LoginAttempt.findOne({
    accountKey: accountKey(pendingAccount.email),
  });
  assert.ok(attempt);
  assert.equal(attempt.failedAttempts, 5);
  assert.ok(attempt.lockedUntil);
  assert.ok(attempt.lockedUntil.getTime() > Date.now());
  const locked = await call("/login", {
    email: pendingAccount.email,
    password: pendingAccount.password,
  });
  assert.equal(locked.status, 429);
});

test("successful login clears previous failed attempts", async () => {
  const { LoginAttempt } = await import("../src/models");
  const { accountKey } = await import("../src/services/loginProtection");
  const key = accountKey(pendingAccount.email);
  for (let i = 0; i < 3; i++) {
    assert.equal((await call("/login", {
      email: pendingAccount.email,
      password: "IncorrectPassword123",
    })).status, 401);
  }
  assert.ok(await LoginAttempt.exists({ accountKey: key }));
  assert.equal((await call("/login", {
    email: pendingAccount.email,
    password: pendingAccount.password,
  })).status, 200);
  assert.equal(await LoginAttempt.countDocuments({ accountKey: key }), 0);
});

test("expired account lockout allows login again", async () => {
  const { LoginAttempt } = await import("../src/models");
  const { accountKey } = await import("../src/services/loginProtection");
  const key = accountKey(pendingAccount.email);
  await LoginAttempt.create({
    accountKey: key,
    failedAttempts: 5,
    firstFailedAt: new Date(Date.now() - 1800_000),
    lockedUntil: new Date(Date.now() - 1000),
    expiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal((await call("/login", {
    email: pendingAccount.email,
    password: pendingAccount.password,
  })).status, 200);
  assert.equal(await LoginAttempt.countDocuments({ accountKey: key }), 0);
});

test("unknown accounts also receive brute-force protection", async () => {
  const email = "unknown-security-test@example.com";
  for (let i = 0; i < 5; i++) {
    assert.equal((await call("/login", {
      email,
      password: "IncorrectPassword123",
    })).status, i === 4 ? 429 : 401);
  }
  assert.equal((await call("/login", {
    email,
    password: "IncorrectPassword123",
  })).status, 429);
});

test("rate limit counters persist across store instances", async () => {
  const { MongoRateLimitStore } = await import("../src/services/rateLimit");
  const first = new MongoRateLimitStore("persistence-test");
  const second = new MongoRateLimitStore("persistence-test");
  const key = "test-client";
  await first.resetKey(key);
  assert.equal((await first.increment(key)).totalHits, 1);
  assert.equal((await second.increment(key)).totalHits, 2);
  assert.equal((await first.get(key))?.totalHits, 2);
});

test("rate limit counters support concurrent requests", async () => {
  const { MongoRateLimitStore } = await import("../src/services/rateLimit");
  const store = new MongoRateLimitStore("concurrency-test");
  const key = "concurrent-client";
  await store.resetKey(key);
  await Promise.all(Array.from({ length: 20 }, () => store.increment(key)));
  assert.equal((await store.get(key))?.totalHits, 20);
});

test("expired rate limit windows reset automatically", async () => {
  const { MongoRateLimitStore } = await import("../src/services/rateLimit");
  const { RateLimitCounter } = await import("../src/models");
  const store = new MongoRateLimitStore("expiry-test");
  const key = "expired-client";
  await RateLimitCounter.create({
    key: `expiry-test:${key}`,
    totalHits: 30,
    resetAt: new Date(Date.now() - 1000),
  });
  const result = await store.increment(key);
  assert.equal(result.totalHits, 1);
  assert.ok(result.resetTime);
  assert.ok(result.resetTime.getTime() > Date.now());
});

test("authentication endpoints enforce persistent IP rate limits", async () => {
  for (let i = 0; i < 30; i++) {
    assert.equal((await call("/register", {})).status, 422);
  }
  assert.equal((await call("/register", {})).status, 429);
});

test("password reset clears account lockout", async () => {
  const { LoginAttempt } = await import("../src/models");
  const { accountKey } = await import("../src/services/loginProtection");
  const key = accountKey(pendingAccount.email);
  for (let i = 0; i < 5; i++) {
    assert.equal((await call("/login", {
      email: pendingAccount.email,
      password: "IncorrectPassword123",
    })).status, i === 4 ? 429 : 401);
  }
  sent.length = 0;
  assert.equal((await call("/forgot-password", { email: pendingAccount.email })).status, 200);
  assert.equal(sent.length, 1);
  const token = extractToken(sent[0].text);
  assert.equal((await call("/reset-password", {
    token,
    password: "RecoveryPass123",
    confirmPassword: "RecoveryPass123",
  })).status, 204);
  assert.equal(await LoginAttempt.countDocuments({ accountKey: key }), 0);
  assert.equal((await call("/login", {
    email: pendingAccount.email,
    password: "RecoveryPass123",
  })).status, 200);
});
