
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, Profile, Resume, User } from "../models";
import { aiFile, aiJson } from "../services/ai";
import { discard, readStored, store } from "../services/files";
import { aiProfile, completion } from "../services/profile";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
});

const photo = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
});

const MAX_UPLOADS = 20;

const TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

/**
 * Detect image type using file signatures instead
 * of trusting the filename or declared MIME type.
 */
function imageType(data: Buffer): keyof typeof TYPES | null {
  if (data.subarray(0, 3).toString("hex") === "ffd8ff") {
    return "jpg";
  }

  if (
    data.subarray(0, 8).toString("hex") ===
    "89504e470d0a1a0a"
  ) {
    return "png";
  }

  if (
    data.subarray(0, 4).toString() === "RIFF" &&
    data.subarray(8, 12).toString() === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

/**
 * Detect supported resume formats.
 * Detailed document structure validation is performed
 * by the AI service during extraction.
 */
function resumeType(data: Buffer): "pdf" | "docx" | null {
  if (data.subarray(0, 5).toString() === "%PDF-") {
    return "pdf";
  }

  if (data.subarray(0, 4).toString("hex") === "504b0304") {
    return "docx";
  }

  return null;
}

function isMissingFile(error: unknown): boolean {
  return (
    (error as NodeJS.ErrnoException)?.code === "ENOENT"
  );
}

const t = (max = 200) =>
  z.string().trim().max(max).default("");

const url = z.string()
  .trim()
  .max(300)
  .refine(
    (v) => v === "" || /^https?:\/\/\S+$/i.test(v),
    "must start with http:// or https://"
  )
  .default("");

const list = (max = 50) =>
  z.array(
    z.string().trim().min(1).max(100)
  ).max(max).default([]);

const many = <T extends z.ZodRawShape>(shape: T) =>
  z.array(z.object(shape)).max(30).default([]);

const profileSchema = z.object({
  headline: t(160),
  phone: t(30),
  location: t(),
  summary: t(2000),
  linkedinUrl: url,
  githubUrl: url,
  portfolioUrl: url,

  skills: z.array(z.object({
    name: z.string().trim().min(1).max(80),
    category: t(),
    level: z.number().int().min(1).max(4).nullish(),
    years: z.number().min(0).max(60).nullish(),
  })).max(200).default([]),

  interests: list(),
  preferredDomains: list(),

  education: many({
    institution: t(),
    degree: t(),
    branch: t(),
    currentYear: t(20),
    graduationYear: t(10),
    score: t(30),
    coursework: list(),
  }),

  experience: many({
    company: t(),
    role: t(),
    employmentType: t(50),
    duration: t(100),
    description: t(3000),
    responsibilities: z.array(
      z.string().max(500)
    ).max(20).default([]),
  }),

  projects: many({
    name: t(),
    description: t(3000),
    technologies: list(),
    githubUrl: url,
    liveUrl: url,
    role: t(),
  }),

  certifications: many({
    name: t(),
    organization: t(),
    issueDate: t(30),
    credentialUrl: url,
  }),

  activities: many({
    activity: t(),
    organization: t(),
    role: t(),
    description: t(2000),
    achievements: t(1000),
  }),
});

const nameSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
});

const objectId = z.string().regex(
  /^[a-f\d]{24}$/i,
  "is not a valid id"
);

async function save(
  userId: string,
  body: unknown,
  partial: boolean
) {
  // Zod 4 requires both key and value schemas.
  const input = z.record(
    z.string(),
    z.unknown()
  ).parse(body);

  const { fullName } = nameSchema.parse(input);

  const parsed: Record<string, unknown> =
    profileSchema.parse(input);

  // PATCH changes only fields explicitly provided.
  const changes = partial
    ? Object.fromEntries(
        Object.entries(parsed).filter(
          ([key]) => Object.hasOwn(input, key)
        )
      )
    : parsed;

  const doc =
    (await Profile.findOne({ userId })) ??
    new Profile({ userId });

  doc.set(changes);
  await doc.save();

  if (fullName) {
    await User.updateOne(
      { _id: userId },
      { fullName }
    );
  }

  await ActivityLog.create({
    userId,
    action: "profile_updated",
  });

  return doc;
}

/**
 * Every resume operation checks ownership.
 */
async function ownResume(
  userId: string,
  id: unknown
) {
  const resume = await Resume.findOne({
    _id: objectId.parse(id),
    userId,
  });

  if (!resume) {
    throw new ApiError(
      404,
      "not_found",
      "Resume not found."
    );
  }

  return resume;
}

/**
 * Read and decrypt stored resumes.
 * Missing files and integrity failures remain distinct.
 */
async function readResume(name: string): Promise<Buffer> {
  try {
    return await readStored("resumes", name);
  } catch (error) {
    if (isMissingFile(error)) {
      throw new ApiError(
        404,
        "file_missing",
        "The file is no longer available."
      );
    }

    throw error;
  }
}

export function profileRouter(): Router {
  const router = Router();

  // All profile operations require authentication.
  router.use(requireAuth);

  // --------------------------------------------------
  // Profile information
  // --------------------------------------------------

  router.get("/", asyncRoute(async (_req, res) => {
    const user = await User.findById(
      res.locals.userId
    );

    const profile = await Profile.findOne({
      userId: res.locals.userId,
    });

    res.set("cache-control", "private, no-store");

    res.json({
      fullName: user?.fullName,
      email: user?.email,
      profile,
    });
  }));

  router.put("/", asyncRoute(async (req, res) => {
    res.json({
      profile: await save(
        res.locals.userId,
        req.body,
        false
      ),
    });
  }));

  router.patch("/", asyncRoute(async (req, res) => {
    res.json({
      profile: await save(
        res.locals.userId,
        req.body,
        true
      ),
    });
  }));

  router.get("/completion", asyncRoute(async (_req, res) => {
    res.json(
      await completion(res.locals.userId)
    );
  }));

  // --------------------------------------------------
  // Resume upload
  // --------------------------------------------------

  router.post(
    "/resume-upload",
    upload.single("resume"),
    asyncRoute(async (req, res) => {
      const file = req.file;

      if (!file || !file.buffer.length) {
        throw new ApiError(
          422,
          "invalid_upload",
          "Choose a PDF or DOCX file."
        );
      }

      const type = resumeType(file.buffer);

      if (!type) {
        throw new ApiError(
          422,
          "invalid_resume",
          "Only PDF and DOCX files are supported."
        );
      }

      const userId = res.locals.userId;

      const uploadedCount = await Resume.countDocuments({
        userId,
        kind: { $ne: "generated" },
      });

      if (uploadedCount >= MAX_UPLOADS) {
        throw new ApiError(
          422,
          "drive_full",
          `You can keep ${MAX_UPLOADS} uploaded resumes. Delete one first.`
        );
      }

      // store() performs malware scanning and encryption.
      const storedFile = await store(
        "resumes",
        type,
        file.buffer
      );

      let resume;

      try {
        resume = await Resume.create({
          userId,
          originalName: path.basename(
            file.originalname.replace(/\\/g, "/")
          ).slice(0, 255),
          storedFile,
          kind: "uploaded",
          size: file.size,
        });
      } catch (error) {
        // Remove orphan files if database creation fails.
        await discard("resumes", storedFile)
          .catch((cleanupError) => {
            console.error(JSON.stringify({
              level: "error",
              message: "Resume cleanup failed",
              detail: (cleanupError as Error).message,
            }));
          });

        throw error;
      }

      await ActivityLog.create({
        userId,
        action: "resume_uploaded",
      });

      res.status(201).json({
        resume: {
          id: String(resume._id),
          originalName: resume.originalName,
        },
      });
    })
  );

  // --------------------------------------------------
  // Resume extraction
  // --------------------------------------------------

  router.post(
    "/resume-extract",
    asyncRoute(async (req, res) => {
      const resume = await ownResume(
        res.locals.userId,
        req.body?.resumeId
      );

      // Decrypt only after ownership verification.
      const data = await readResume(
        resume.storedFile
      );

      const extraction = await aiFile<unknown>(
        "/resume/extract",
        data
      );

      resume.set({ extraction });

      await resume.save();

      res.set("cache-control", "private, no-store");

      res.json({
        resumeId: String(resume._id),
        extraction,
      });
    })
  );

  // --------------------------------------------------
  // Resume management
  // --------------------------------------------------

  router.get("/resumes", asyncRoute(async (_req, res) => {
    const resumes = await Resume.find({
      userId: res.locals.userId,
    })
      .select("originalName kind size createdAt")
      .sort({ createdAt: -1 });

    res.set("cache-control", "private, no-store");
    res.json({ resumes });
  }));

  router.delete(
    "/resumes/:id",
    asyncRoute(async (req, res) => {
      const resume = await ownResume(
        res.locals.userId,
        req.params.id
      );

      await discard(
        "resumes",
        resume.storedFile
      );

      await resume.deleteOne();

      res.status(204).end();
    })
  );

  // --------------------------------------------------
  // Secure resume download
  // --------------------------------------------------

  router.get(
    "/resumes/:id/file",
    asyncRoute(async (req, res) => {
      const resume = await ownResume(
        res.locals.userId,
        req.params.id
      );

      const data = await readResume(
        resume.storedFile
      );

      res
        .set("cache-control", "private, no-store")
        .set("X-Content-Type-Options", "nosniff")
        .attachment(
          resume.originalName || "resume.pdf"
        )
        .type(path.extname(resume.storedFile))
        .send(data);
    })
  );

  // --------------------------------------------------
  // Skill categorization
  // --------------------------------------------------

  router.get(
    "/skill-groups",
    asyncRoute(async (_req, res) => {
      const profile = await aiProfile(
        res.locals.userId
      );

      res.json(
        await aiJson<unknown>(
          "/skills/categorize",
          { profile }
        )
      );
    })
  );

  // --------------------------------------------------
  // Profile picture upload
  // --------------------------------------------------

  router.post(
    "/picture",
    photo.single("picture"),
    asyncRoute(async (req, res) => {
      const file = req.file;

      const type = file
        ? imageType(file.buffer)
        : null;

      if (!file || !type) {
        throw new ApiError(
          422,
          "invalid_image",
          "Choose a JPG, PNG or WebP image."
        );
      }

      const userId = res.locals.userId;

      const doc =
        (await Profile.findOne({ userId })) ??
        new Profile({ userId });

      const previous = doc.pictureFile;

      // Scan and encrypt the new picture.
      const name = await store(
        "pictures",
        type,
        file.buffer
      );

      try {
        doc.set({ pictureFile: name });

        await doc.save();
      } catch (error) {
        // Avoid orphan files on database failure.
        await discard("pictures", name)
          .catch((cleanupError) => {
            console.error(JSON.stringify({
              level: "error",
              message: "Picture cleanup failed",
              detail: (cleanupError as Error).message,
            }));
          });

        throw error;
      }

      // Delete the previous picture only after saving
      // the new picture reference successfully.
      if (previous) {
        await discard("pictures", previous)
          .catch((error) => {
            console.error(JSON.stringify({
              level: "error",
              message: "Previous picture cleanup failed",
              detail: (error as Error).message,
            }));
          });
      }

      res.status(201).json({
        ok: true,
      });
    })
  );

  // --------------------------------------------------
  // Secure profile picture access
  // --------------------------------------------------

  router.get(
    "/picture",
    asyncRoute(async (_req, res) => {
      const profile = await Profile.findOne({
        userId: res.locals.userId,
      });

      const name = profile?.pictureFile;

      if (!name) {
        res.status(204).end();
        return;
      }

      let data: Buffer;

      try {
        data = await readStored(
          "pictures",
          name
        );
      } catch (error) {
        if (isMissingFile(error)) {
          res.status(204).end();
          return;
        }

        // Do not hide encryption integrity failures.
        throw error;
      }

      res
        .set("cache-control", "private, no-store")
        .set("X-Content-Type-Options", "nosniff")
        .type(path.extname(name))
        .send(data);
    })
  );

  // --------------------------------------------------
  // Remove profile picture
  // --------------------------------------------------

  router.delete(
    "/picture",
    asyncRoute(async (_req, res) => {
      const doc = await Profile.findOne({
        userId: res.locals.userId,
      });

      if (doc?.pictureFile) {
        await discard(
          "pictures",
          doc.pictureFile
        );

        doc.set({
          pictureFile: "",
        });

        await doc.save();
      }

      res.status(204).end();
    })
  );

  return router;
}
