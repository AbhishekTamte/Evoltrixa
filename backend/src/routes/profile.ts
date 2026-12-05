import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, Profile, Resume, User } from "../models";
import { aiFile } from "../services/ai";
import { completion } from "../services/profile";

const storage = path.resolve(__dirname, "../../storage/resumes");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const t = (max = 200) => z.string().trim().max(max).default("");
const url = z.string().trim().max(300).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "must start with http:// or https://").default("");
const list = (max = 50) => z.array(z.string().trim().min(1).max(100)).max(max).default([]);
const many = <T extends z.ZodRawShape>(shape: T) => z.array(z.object(shape)).max(30).default([]);

const profileSchema = z.object({
  phone: t(30), location: t(), summary: t(2000), linkedinUrl: url, githubUrl: url, portfolioUrl: url,
  skills: z.array(z.object({ name: z.string().trim().min(1).max(80), category: t(), level: z.number().int().min(1).max(4).nullish(), years: z.number().min(0).max(60).nullish() })).max(200).default([]),
  interests: list(), preferredDomains: list(),
  education: many({ institution: t(), degree: t(), branch: t(), currentYear: t(20), graduationYear: t(10), score: t(30), coursework: list() }),
  experience: many({ company: t(), role: t(), employmentType: t(50), duration: t(100), description: t(3000), responsibilities: z.array(z.string().max(500)).max(20).default([]) }),
  projects: many({ name: t(), description: t(3000), technologies: list(), githubUrl: url, liveUrl: url, role: t() }),
  certifications: many({ name: t(), organization: t(), issueDate: t(30), credentialUrl: url }),
  activities: many({ activity: t(), organization: t(), role: t(), description: t(2000), achievements: t(1000) }),
});
const nameSchema = z.object({ fullName: z.string().trim().min(2).max(100).optional() });
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "is not a valid id");

async function save(userId: string, body: unknown, partial: boolean) {
  const input = z.record(z.unknown()).parse(body);
  const { fullName } = nameSchema.parse(input);
  const parsed: Record<string, unknown> = profileSchema.parse(input);
  // For PATCH, only touch fields the caller actually sent.
  const changes = partial ? Object.fromEntries(Object.entries(parsed).filter(([key]) => key in input)) : parsed;
  const doc = (await Profile.findOne({ userId })) ?? new Profile({ userId });
  doc.set(changes);
  await doc.save();
  if (fullName) await User.updateOne({ _id: userId }, { fullName });
  await ActivityLog.create({ userId, action: "profile_updated" });
  return doc;
}

async function ownResume(userId: string, id: unknown) {
  const resume = await Resume.findOne({ _id: objectId.parse(id), userId });
  if (!resume) throw new ApiError(404, "not_found", "Resume not found.");
  return resume;
}

export function profileRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", asyncRoute(async (_req, res) => {
    const user = await User.findById(res.locals.userId);
    const profile = await Profile.findOne({ userId: res.locals.userId });
    res.json({ fullName: user?.fullName, email: user?.email, profile });
  }));
  router.put("/", asyncRoute(async (req, res) => { res.json({ profile: await save(res.locals.userId, req.body, false) }); }));
  router.patch("/", asyncRoute(async (req, res) => { res.json({ profile: await save(res.locals.userId, req.body, true) }); }));
  router.get("/completion", asyncRoute(async (_req, res) => { res.json(await completion(res.locals.userId)); }));

  router.post("/resume-upload", upload.single("resume"), asyncRoute(async (req, res) => {
    const file = req.file;
    if (!file) throw new ApiError(422, "invalid_upload", "Choose a PDF or DOCX file.");
    // Check the content, not the file name. The AI service validates the structure during extraction.
    const isPdf = file.buffer.subarray(0, 5).toString() === "%PDF-";
    const isZip = file.buffer.subarray(0, 4).toString("hex") === "504b0304";
    if (!isPdf && !isZip) throw new ApiError(422, "invalid_resume", "Only PDF and DOCX files are supported.");
    await mkdir(storage, { recursive: true });
    const storedFile = `${randomUUID()}.${isPdf ? "pdf" : "docx"}`;
    await writeFile(path.join(storage, storedFile), file.buffer);
    const resume = await Resume.create({ userId: res.locals.userId, originalName: path.basename(file.originalname).slice(0, 255), storedFile });
    await ActivityLog.create({ userId: res.locals.userId, action: "resume_uploaded" });
    res.status(201).json({ resume: { id: String(resume._id), originalName: resume.originalName } });
  }));

  // Returns suggestions only. The profile changes when the user saves approved values with PATCH.
  router.post("/resume-extract", asyncRoute(async (req, res) => {
    const resume = await ownResume(res.locals.userId, req.body?.resumeId);
    const extraction = await aiFile<unknown>("/resume/extract", await readFile(path.join(storage, resume.storedFile)));
    resume.set({ extraction });
    await resume.save();
    res.json({ resumeId: String(resume._id), extraction });
  }));

  router.get("/resumes", asyncRoute(async (_req, res) => {
    res.json({ resumes: await Resume.find({ userId: res.locals.userId }).select("originalName createdAt").sort({ createdAt: -1 }) });
  }));
  router.delete("/resumes/:id", asyncRoute(async (req, res) => {
    const resume = await ownResume(res.locals.userId, req.params.id);
    await unlink(path.join(storage, resume.storedFile)).catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") throw e; });
    await resume.deleteOne();
    res.status(204).end();
  }));
  return router;
}
