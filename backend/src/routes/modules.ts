import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, CareerRecommendation, CareerRole, CareerRoleSkill, GithubEvaluation, SkillGapAnalysis, UserCareerPreference } from "../models";
import { aiJson, aiPdf } from "../services/ai";
import { keepGenerated } from "../services/files";
import { aiProfile } from "../services/profile";
import { MongoRateLimitStore } from "../services/rateLimit";

export const page = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(10) });
const preferences = z.object({ roles: z.array(z.string().min(1).max(100)).max(12) });
const github = z.object({ url: z.string().min(1).max(300) });
const s = (max = 300) => z.string().max(max).default("");
const rows = <T extends z.ZodRawShape>(shape: T) => z.array(z.object(shape)).max(30).optional();
const resume = z.object({ template: z.enum(["classic", "modern", "compact"]).default("classic"),
  sections: z.array(z.enum(["summary", "skills", "experience", "projects", "education", "certifications", "activities"])).optional(),
  autoFit: z.boolean().default(true),
  // Optional edits for this PDF only; the saved profile is not changed.
  overrides: z.object({
    full_name: z.string().max(100).optional(), headline: z.string().max(160).optional(), phone: z.string().max(30).optional(), location: z.string().max(200).optional(),
    links: z.array(s()).max(5).optional(), summary: z.string().max(2000).optional(),
    skills: z.array(z.object({ name: z.string().min(1).max(80), level: z.number().int().min(1).max(4).nullable().default(null), category: s(200) })).max(200).optional(),
    experience: rows({ company: s(), role: s(), duration: s(100), description: s(8000) }),
    projects: rows({ name: s(), description: s(3000), technologies: z.array(s(100)).max(50).default([]), github_url: s() }),
    education: rows({ institution: s(), degree: s(), branch: s(), graduation_year: s(10), score: s(30), coursework: z.array(s(100)).max(50).default([]) }),
    certifications: z.array(s(600)).max(30).optional(), activities: z.array(s(3500)).max(30).optional(),
  }).default({}) });
const log = (userId: string, action: string, detail = "") => ActivityLog.create({ userId, action, detail });

export function moduleRouter(): Router {
  const router = Router();
  const auth = requireAuth;
  const heavy = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,

    store: new MongoRateLimitStore("modules"),

    message: {
      error: {
        code: "rate_limited",
        message: "Too many requests. Wait a minute.",
      },
    },
  });
  router.post("/career/recommend", auth, heavy, asyncRoute(async (_req, res) => {
    const userId: string = res.locals.userId;
    const result = await aiJson<unknown>("/career/recommend", { profile: await aiProfile(userId), limit: 12 });
    await CareerRecommendation.updateOne({ userId }, { result }, { upsert: true });
    await log(userId, "career_recommendations_refreshed");
    res.json({ result });
  }));
  router.get("/career/recommendations", auth, asyncRoute(async (_req, res) => {
    const saved = await CareerRecommendation.findOne({ userId: res.locals.userId });
    res.json({ result: saved?.result ?? null, generatedAt: saved?.get("updatedAt") ?? null });
  }));
  router.get("/career/roles", auth, asyncRoute(async (_req, res) => {
    const [roles, skills] = await Promise.all([CareerRole.find().select("name description").sort({ name: 1 }).lean(), CareerRoleSkill.find({ kind: "required" }).select("role skill").lean()]);
    res.json({ roles: roles.map((r) => ({ name: r.name, description: r.description ?? "", required: skills.filter((s) => s.role === r.name).map((s) => s.skill) })) });
  }));
  router.get("/career/preferences", auth, asyncRoute(async (_req, res) => {
    const saved = await UserCareerPreference.findOne({ userId: res.locals.userId });
    res.json({ roles: saved?.roles.map((r) => r.name) ?? [] });
  }));
  router.post("/career/preferences", auth, asyncRoute(async (req, res) => {
    const names = [...new Set(preferences.parse(req.body).roles)];
    if ((await CareerRole.countDocuments({ name: { $in: names } })) !== names.length) throw new ApiError(422, "unknown_role", "One or more roles are unknown.");
    await UserCareerPreference.updateOne({ userId: res.locals.userId }, { roles: names.map((name, i) => ({ name, priority: i + 1 })) }, { upsert: true });
    await log(res.locals.userId, "career_preferences_saved", names.join(", "));
    res.json({ roles: names });
  }));

  router.post("/skill-gap/analyze", auth, heavy, asyncRoute(async (_req, res) => {
    const userId: string = res.locals.userId;
    const saved = await UserCareerPreference.findOne({ userId });
    const roles = saved?.roles.map((r) => String(r.name)) ?? [];
    if (!roles.length) throw new ApiError(422, "no_roles", "Select at least one career role first.");
    const result = await aiJson<unknown>("/skill-gap/analyze", { profile: await aiProfile(userId), roles });
    const analysis = await SkillGapAnalysis.create({ userId, roles, result });
    await log(userId, "skill_gap_analyzed", roles.join(", "));
    res.status(201).json({ analysis });
  }));
  router.get("/skill-gap/latest", auth, asyncRoute(async (_req, res) => {
    res.json({ analysis: await SkillGapAnalysis.findOne({ userId: res.locals.userId }).sort({ createdAt: -1 }) });
  }));
  router.get("/skill-gap/history", auth, asyncRoute(async (req, res) => {
    const q = page.parse(req.query);
    res.json({ items: await SkillGapAnalysis.find({ userId: res.locals.userId }).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit),
      total: await SkillGapAnalysis.countDocuments({ userId: res.locals.userId }), ...q });
  }));

  router.post("/github/evaluate", auth, heavy, asyncRoute(async (req, res) => {
    const userId: string = res.locals.userId;
    const report = await aiJson<{ repository: string; overall_score: number }>("/github/evaluate", github.parse(req.body));
    const evaluation = await GithubEvaluation.create({ userId, repository: report.repository, overallScore: report.overall_score, report });
    await log(userId, "repository_evaluated", report.repository);
    res.status(201).json({ evaluation });
  }));
  router.get("/github/limit", auth, asyncRoute(async (_req, res) => { res.json(await aiJson<unknown>("/github/limit", {})); }));
  router.get("/github/history", auth, asyncRoute(async (req, res) => {
    const q = page.parse(req.query);
    res.json({ items: await GithubEvaluation.find({ userId: res.locals.userId }).select("repository overallScore createdAt").sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit),
      total: await GithubEvaluation.countDocuments({ userId: res.locals.userId }), ...q });
  }));
  router.get("/github/:id", auth, asyncRoute(async (req, res) => {
    const id = z.string().regex(/^[a-f\d]{24}$/i, "is not a valid id").parse(req.params.id);
    const evaluation = await GithubEvaluation.findOne({ _id: id, userId: res.locals.userId });
    if (!evaluation) throw new ApiError(404, "not_found", "Evaluation not found.");
    res.json({ evaluation });
  }));

  router.get("/resume/draft", auth, asyncRoute(async (_req, res) => { res.json({ draft: await aiProfile(res.locals.userId) }); }));
  router.get("/resume/templates", auth, (_req, res) => { res.json({ templates: ["classic", "modern", "compact"] }); });
  const pdfRequest = async (userId: string, input: unknown) => {
    const body = resume.parse(input);
    const profile = { ...(await aiProfile(userId)), ...body.overrides };
    const target = (await UserCareerPreference.findOne({ userId }))?.roles[0]?.name ?? "";
    return { profile, template: body.template, sections: body.sections ?? null, auto_fit: body.autoFit, target_role: String(target) };
  };
  // Page images for on-screen preview. Nothing is saved.
  router.post("/resume/preview", auth, heavy, asyncRoute(async (req, res) => {
    res.json(await aiJson<{ pages: string[]; notes: string[] }>("/resume/preview", await pdfRequest(res.locals.userId, req.body)));
  }));
  router.post("/resume/generate", auth, heavy, asyncRoute(async (req, res) => {
    const userId: string = res.locals.userId;
    const request = await pdfRequest(userId, req.body);
    const pdf = await aiPdf("/resume/generate", request);
    const date = new Date().toISOString().slice(0, 10);
    await keepGenerated(userId, `Resume ${request.template} ${date}.pdf`, pdf);
    await log(userId, "resume_generated", request.template);
    res.type("application/pdf").attachment("resume.pdf").send(pdf);
  }));
  return router;
}
