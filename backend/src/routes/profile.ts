import { readFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, Profile, Resume, User } from "../models";
import { aiFile, aiJson } from "../services/ai";
import { discard, filePath, store } from "../services/files";
import { aiProfile, completion } from "../services/profile";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const photo = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const MAX_UPLOADS = 20;
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Detects the image type from its first bytes; the file name and declared type are not trusted. */
function imageType(data: Buffer): keyof typeof TYPES | null {
  if (data.subarray(0, 3).toString("hex") === "ffd8ff") return "jpg";
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "png";
  if (data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

const t = (max = 200) => z.string().trim().max(max).default("");
const url = z.string().trim().max(300).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "must start with http:// or https://").default("");
const list = (max = 50) => z.array(z.string().trim().min(1).max(100)).max(max).default([]);
const many = <T extends z.ZodRawShape>(shape: T) => z.array(z.object(shape)).max(30).default([]);

const profileSchema = z.object({
  headline: t(160), phone: t(30), location: t(), summary: t(2000), linkedinUrl: url, githubUrl: url, portfolioUrl: url,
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
    if ((await Resume.countDocuments({ userId: res.locals.userId, kind: { $ne: "generated" } })) >= MAX_UPLOADS)
      throw new ApiError(422, "drive_full", `You can keep ${MAX_UPLOADS} uploaded resumes. Delete one first.`);
    const storedFile = await store("resumes", isPdf ? "pdf" : "docx", file.buffer);
    const resume = await Resume.create({ userId: res.locals.userId, originalName: path.basename(file.originalname).slice(0, 255), storedFile, size: file.size });
    await ActivityLog.create({ userId: res.locals.userId, action: "resume_uploaded" });
    res.status(201).json({ resume: { id: String(resume._id), originalName: resume.originalName } });
  }));

  // Returns suggestions only. The profile changes when the user saves approved values with PATCH.
  router.post("/resume-extract", asyncRoute(async (req, res) => {
    const resume = await ownResume(res.locals.userId, req.body?.resumeId);
    const extraction = await aiFile<unknown>("/resume/extract", await readFile(filePath("resumes", resume.storedFile)));
    resume.set({ extraction });
    await resume.save();
    res.json({ resumeId: String(resume._id), extraction });
  }));

  router.get("/resumes", asyncRoute(async (_req, res) => {
    res.json({ resumes: await Resume.find({ userId: res.locals.userId }).select("originalName kind size createdAt").sort({ createdAt: -1 }) });
  }));
  router.delete("/resumes/:id", asyncRoute(async (req, res) => {
    const resume = await ownResume(res.locals.userId, req.params.id);
    await discard("resumes", resume.storedFile);
    await resume.deleteOne();
    res.status(204).end();
  }));
  router.get("/resumes/:id/file", asyncRoute(async (req, res) => {
    const resume = await ownResume(res.locals.userId, req.params.id);
    const data = await readFile(filePath("resumes", resume.storedFile)).catch(() => { throw new ApiError(404, "file_missing", "The file is no longer available."); });
    res.attachment(resume.originalName || "resume.pdf").type(path.extname(resume.storedFile)).send(data);
  }));

  router.get("/skill-groups", asyncRoute(async (_req, res) => {
    res.json(await aiJson<unknown>("/skills/categorize", { profile: await aiProfile(res.locals.userId) }));
  }));

  router.post("/picture", photo.single("picture"), asyncRoute(async (req, res) => {
    const type = req.file && imageType(req.file.buffer);
    if (!req.file || !type) throw new ApiError(422, "invalid_image", "Choose a JPG, PNG or WebP image.");
    const name = await store("pictures", type, req.file.buffer);
    const doc = (await Profile.findOne({ userId: res.locals.userId })) ?? new Profile({ userId: res.locals.userId });
    const previous = doc.pictureFile;
    doc.set({ pictureFile: name });
    await doc.save();
    if (previous) await discard("pictures", previous);
    res.status(201).json({ ok: true });
  }));
  router.get("/picture", asyncRoute(async (_req, res) => {
    const name = (await Profile.findOne({ userId: res.locals.userId }))?.pictureFile;
    const data = name ? await readFile(filePath("pictures", name)).catch(() => null) : null;
    if (!name || !data) { res.status(204).end(); return; }
    res.set("cache-control", "private, no-store").type(path.extname(name)).send(data);
  }));
  router.delete("/picture", asyncRoute(async (_req, res) => {
    const doc = await Profile.findOne({ userId: res.locals.userId });
    if (doc?.pictureFile) { await discard("pictures", doc.pictureFile); doc.set({ pictureFile: "" }); await doc.save(); }
    res.status(204).end();
  }));
  return router;
}
