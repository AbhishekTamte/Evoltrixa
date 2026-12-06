
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";

process.env.MONGODB_URI =
  "mongodb://127.0.0.1:27017/evoltrixa_test_api";

process.env.JWT_SECRET =
  "test-secret-test-secret-test-secret-123";

process.env.NODE_ENV = "test";
process.env.AI_SERVICE_KEY = "";
process.env.SMTP_HOST = "";

// Isolate API tests from the external malware scanner.
// Live scanner tests are handled separately in auth.test.ts.
process.env.CLAMAV_ENABLED = "false";
process.env.CLAMAV_REQUIRED = "false";

const verificationEmails = new Map<string, string>();

// Stand-in for the Python service.
const fakeAi = createServer((req, res) => {
  req.resume();

  req.on("end", () => {
    res.setHeader("content-type", "application/json");

    if (req.url === "/resume/generate") {
      res.setHeader("content-type", "application/pdf");
      res.end("%PDF-1.4 stand-in");

    } else if (req.url === "/skill-gap/analyze") {
      res.end(JSON.stringify({
        roles: [
          {
            role: "Data Analyst",
            coverage: 60,
          },
        ],
        priorities: [],
      }));

    } else {
      res.end(JSON.stringify({
        status: "ok",
        recommendations: [],
      }));
    }
  });
});

let server: Server;
let url: string;

before(async () => {
  await new Promise<void>((done) =>
    fakeAi.listen(0, done)
  );

  process.env.AI_SERVICE_URL =
    `http://127.0.0.1:${(fakeAi.address() as AddressInfo).port}`;

  const { connectDb } = await import("../src/config/db");
  const { createApp } = await import("../src/app");
  const { allModels } = await import("../src/models");
  const { seed } = await import("../src/scripts/seedData");
  const { mailer } = await import("../src/services/mail");

  // Capture verification emails without sending real emails.
  mailer.send = async (to, subject, text) => {
    if (/verify/i.test(subject)) {
      verificationEmails.set(to.toLowerCase(), text);
    }
  };

  await connectDb(process.env.MONGODB_URI!);

  await mongoose.connection.dropDatabase();

  for (const m of allModels) {
    await m.createIndexes();
  }

  await seed();

  server = createApp().listen(0);

  url =
    `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

beforeEach(async () => {
  const { RateLimitCounter, LoginAttempt } =
    await import("../src/models");

  // Reset counters between independent test scenarios.
  await Promise.all([
    RateLimitCounter.deleteMany({}),
    LoginAttempt.deleteMany({}),
  ]);

  verificationEmails.clear();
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

  await new Promise<void>((resolve, reject) => {
    fakeAi.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });

  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }

  await mongoose.disconnect();
});

const call = (
  path: string,
  method = "GET",
  body?: unknown,
  cookie = ""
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

const cookies = (res: Response): string =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/**
 * Register, verify and authenticate a test user.
 */
async function signup(email: string): Promise<string> {
  const password = "Passw0rdOk";

  const res = await call(
    "/auth/register",
    "POST",
    {
      fullName: "Test User",
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    }
  );

  assert.equal(res.status, 201);

  const registration = await res.json();

  assert.equal(
    registration.verificationRequired,
    true
  );

  assert.ok(
    !cookies(res).includes("access="),
    "Unverified users must not receive authentication cookies"
  );

  const message = verificationEmails.get(
    email.toLowerCase()
  );

  assert.ok(
    message,
    "Verification email was not captured"
  );

  const match =
    /(?:[#?&])token=([\w-]+)/.exec(message);

  assert.ok(
    match,
    "Verification email must contain a token"
  );

  const verification = await call(
    "/auth/verify-email",
    "POST",
    {
      token: match[1],
    }
  );

  assert.equal(verification.status, 200);

  const verified = await verification.json();

  assert.equal(verified.verified, true);

  const login = await call(
    "/auth/login",
    "POST",
    {
      email,
      password,
    }
  );

  assert.equal(login.status, 200);

  const jar = cookies(login);

  assert.ok(
    jar.includes("access="),
    "Verified login must provide authentication cookies"
  );

  return jar;
}

// --------------------------------------------------
// Profile management
// --------------------------------------------------

test("profile save, partial update and completion", async () => {
  const jar = await signup("a@example.com");

  assert.equal(
    (await call(
      "/profile",
      "PUT",
      {
        phone: "123",
        skills: [
          {
            name: "SQL",
            level: 2,
          },
        ],
      },
      jar
    )).status,
    200
  );

  assert.equal(
    (await call(
      "/profile",
      "PATCH",
      { location: "Pune" },
      jar
    )).status,
    200
  );

  const data = (
    await (
      await call("/profile", "GET", undefined, jar)
    ).json()
  ) as {
    profile: {
      phone: string;
      location: string;
      skills: unknown[];
    };
  };

  assert.deepEqual(
    [
      data.profile.phone,
      data.profile.location,
      data.profile.skills.length,
    ],
    ["123", "Pune", 1]
  );

  assert.equal(
    (await call(
      "/profile",
      "PATCH",
      {
        skills: [
          {
            name: "SQL",
            level: 9,
          },
        ],
      },
      jar
    )).status,
    422
  );

  const done = (
    await (
      await call(
        "/profile/completion",
        "GET",
        undefined,
        jar
      )
    ).json()
  ) as { percent: number };

  assert.ok(
    done.percent > 0 && done.percent < 100
  );
});

// --------------------------------------------------
// Upload validation
// --------------------------------------------------

test("rejects uploads that are not PDF or DOCX", async () => {
  const jar = await signup("b@example.com");

  const form = new FormData();

  form.append(
    "resume",
    new Blob(["plain text"]),
    "resume.pdf"
  );

  const res = await fetch(
    url + "/profile/resume-upload",
    {
      method: "POST",
      headers: {
        cookie: jar,
      },
      body: form,
    }
  );

  assert.equal(res.status, 422);
});

// --------------------------------------------------
// Career and skill gap
// --------------------------------------------------

test("roles, skill gap, dashboard and user isolation", async () => {
  const jar = await signup("c@example.com");

  assert.equal(
    (await call(
      "/skill-gap/analyze",
      "POST",
      {},
      jar
    )).status,
    422
  );

  assert.equal(
    (await call(
      "/career/preferences",
      "POST",
      { roles: ["Astronaut"] },
      jar
    )).status,
    422
  );

  assert.equal(
    (await call(
      "/career/preferences",
      "POST",
      { roles: ["Data Analyst"] },
      jar
    )).status,
    200
  );

  assert.equal(
    (await call(
      "/skill-gap/analyze",
      "POST",
      {},
      jar
    )).status,
    201
  );

  const overview = (
    await (
      await call(
        "/dashboard/overview",
        "GET",
        undefined,
        jar
      )
    ).json()
  ) as {
    readiness: {
      role: string;
    };
  };

  assert.equal(
    overview.readiness.role,
    "Data Analyst"
  );

  const other = await signup("d@example.com");

  const latest = (
    await (
      await call(
        "/skill-gap/latest",
        "GET",
        undefined,
        other
      )
    ).json()
  ) as { analysis: unknown };

  assert.equal(latest.analysis, null);
});

// --------------------------------------------------
// Resume draft
// --------------------------------------------------

test("resume draft reflects the saved profile", async () => {
  const jar = await signup("e@example.com");

  assert.equal(
    (await call(
      "/profile",
      "PATCH",
      { summary: "Hello" },
      jar
    )).status,
    200
  );

  const data = (
    await (
      await call(
        "/resume/draft",
        "GET",
        undefined,
        jar
      )
    ).json()
  ) as {
    draft: {
      summary: string;
    };
  };

  assert.equal(data.draft.summary, "Hello");
});

// --------------------------------------------------
// Encrypted pictures and resume drive
// --------------------------------------------------

test("profile photo and resume drive belong to their owner", async () => {
  const jar = await signup("f@example.com");

  assert.equal(
    (await call(
      "/profile/picture",
      "GET",
      undefined,
      jar
    )).status,
    204
  );

  const upload = (
    bytes: Uint8Array<ArrayBuffer>
  ) => {
    const form = new FormData();

    form.append(
      "picture",
      new Blob([bytes]),
      "me.png"
    );

    return fetch(
      url + "/profile/picture",
      {
        method: "POST",
        headers: {
          cookie: jar,
        },
        body: form,
      }
    );
  };

  assert.equal(
    (await upload(
      new TextEncoder().encode("not an image")
    )).status,
    422
  );

  // Small PNG image fixture.
  const png = Uint8Array.from(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=",
      "base64"
    )
  );

  assert.equal(
    (await upload(png)).status,
    201
  );

  const downloadedPicture = await call(
    "/profile/picture",
    "GET",
    undefined,
    jar
  );

  assert.equal(
    downloadedPicture.status,
    200
  );

  assert.equal(
    downloadedPicture.headers.get("content-type"),
    "image/png"
  );

  // Verify encryption does not alter downloaded content.
  assert.deepEqual(
    Buffer.from(await downloadedPicture.arrayBuffer()),
    Buffer.from(png)
  );

  assert.equal(
    (await call(
      "/profile/picture",
      "DELETE",
      undefined,
      jar
    )).status,
    204
  );

  assert.equal(
    (await call(
      "/resume/generate",
      "POST",
      {},
      jar
    )).status,
    200
  );

  const list = (
    await (
      await call(
        "/profile/resumes",
        "GET",
        undefined,
        jar
      )
    ).json()
  ) as {
    resumes: {
      _id: string;
      kind: string;
    }[];
  };

  assert.ok(list.resumes.length > 0);

  assert.equal(
    list.resumes[0].kind,
    "generated"
  );

  const file =
    `/profile/resumes/${list.resumes[0]._id}/file`;

  const download = await call(
    file,
    "GET",
    undefined,
    jar
  );

  assert.equal(download.status, 200);

  assert.equal(
    await download.text(),
    "%PDF-1.4 stand-in"
  );

  const other = await signup("g@example.com");

  assert.equal(
    (await call(
      file,
      "GET",
      undefined,
      other
    )).status,
    404
  );

  assert.equal(
    (await call(
      `/profile/resumes/${list.resumes[0]._id}`,
      "DELETE",
      undefined,
      jar
    )).status,
    204
  );
});

// --------------------------------------------------
// Dashboard task management
// --------------------------------------------------

test("tasks can be completed, edited and deleted only by their owner", async () => {
  const jar = await signup("t@example.com");

  const created = await call(
    "/dashboard/tasks",
    "POST",
    {
      title: "Revise SQL",
      body: "joins",
      dueAt: new Date(
        Date.now() + 3600_000
      ).toISOString(),
    },
    jar
  );

  const made = (
    await created.json()
  ) as {
    item: {
      _id: string;
    };
  };

  assert.ok(made.item?._id);

  const path =
    `/dashboard/tasks/${made.item._id}`;

  const other = await signup("u@example.com");

  assert.equal(
    (await call(
      path,
      "PATCH",
      { done: true },
      other
    )).status,
    404
  );

  assert.equal(
    (await call(
      path,
      "PATCH",
      { done: true },
      jar
    )).status,
    200
  );

  const count = async (since: Date) =>
    ((
      await (
        await call(
          `/dashboard/tasks?since=${since.toISOString()}`,
          "GET",
          undefined,
          jar
        )
      ).json()
    ) as {
      items: unknown[];
    }).items.length;

  assert.equal(
    await count(
      new Date(Date.now() - 3600_000)
    ),
    1
  );

  assert.equal(
    await count(
      new Date(Date.now() + 3600_000)
    ),
    0
  );

  assert.equal(
    (await call(
      path,
      "DELETE",
      undefined,
      jar
    )).status,
    204
  );
});

// --------------------------------------------------
// Authentication enforcement
// --------------------------------------------------

test("private routes need a login", async () => {
  const paths = [
    "/profile",
    "/dashboard/overview",
    "/career/preferences",
    "/github/history",
  ];

  for (const path of paths) {
    assert.equal(
      (await call(path)).status,
      401
    );
  }
});
