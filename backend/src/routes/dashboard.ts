import { Router } from "express";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, CareerRecommendation, GithubEvaluation, Notification, Resume, SkillGapAnalysis, UserCareerPreference } from "../models";
import { completion, loadProfile } from "../services/profile";
import { page } from "./modules";
import { githubOwner, isOwnRepository } from "../services/readiness";

const due = z.coerce.date().nullable().optional();
const newTask = z.object({ title: z.string().trim().min(1).max(200), body: z.string().trim().max(1000).default(""), dueAt: due });
const taskChange = z.object({ title: z.string().trim().min(1).max(200).optional(), body: z.string().trim().max(1000).optional(), dueAt: due, done: z.boolean().optional() });
const since = z.object({ since: z.coerce.date().optional() });
const id = z.string().regex(/^[a-f\d]{24}$/i, "is not a valid id");
interface Gap { roles?: { role: string; coverage: number; verdict?: string; core_missing?: string[] }[]; priorities?: { skill: string; priority: string }[] }

export function dashboardRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/overview", asyncRoute(async (_req, res) => {
    const userId: string = res.locals.userId;
    const [{ user, profile: saved }, profile, prefs, history, evaluations, resumes, activities, recommendation] = await Promise.all([
      loadProfile(userId), completion(userId), UserCareerPreference.findOne({ userId }),
      SkillGapAnalysis.find({ userId }).sort({ createdAt: -1 }).limit(20),
      GithubEvaluation.find({ userId }).select("repository overallScore createdAt").sort({ createdAt: -1 }).limit(30),
      Resume.find({ userId }).select("kind").lean(), ActivityLog.find({ userId }).sort({ createdAt: -1 }).limit(6),
      CareerRecommendation.findOne({ userId }),
    ]);
    const result = history[0]?.result as Gap | undefined;
    const top = result?.roles?.[0];
    // Only repositories under the user's own GitHub account count as their evidence.
    const owner = githubOwner(saved.githubUrl);
    const projects = evaluations.map((e) => ({ _id: String(e._id), repository: String(e.repository), overallScore: Number(e.overallScore), own: isOwnRepository(String(e.repository), owner) }));
    const best = Math.max(0, ...projects.filter((p) => p.own).map((p) => p.overallScore));
    // Project indicator, not a hiring prediction. Not shown until a skill gap analysis exists.
    const readiness = top ? { percent: Math.round(0.6 * top.coverage + 0.15 * profile.percent + 0.25 * best),
      role: top.role, verdict: top.verdict ?? "", coreMissing: top.core_missing ?? [], basis: { roleCoverage: top.coverage, profileCompletion: profile.percent, bestProjectScore: best } } : null;
    // Earlier analyses of the same role made with the current scoring (which always has a verdict).
    const trend = top ? history.map((h) => ({ at: h.get("createdAt") as Date, role: (h.result as Gap).roles?.find((r) => r.role === top.role) }))
      .filter((h) => h.role?.verdict).slice(0, 8).reverse().map((h) => ({ at: h.at, coverage: h.role!.coverage })) : [];
    const matches = ((recommendation?.result as { recommendations?: { role: string; score: number }[] } | undefined)?.recommendations ?? []).slice(0, 3).map((r) => ({ role: r.role, score: r.score }));
    res.json({ user, profile, githubOwner: owner, careerRoles: prefs?.roles.map((r) => r.name) ?? [], readiness, trend, matches,
      learningFocus: result?.priorities?.slice(0, 5) ?? [], evaluations: projects.slice(0, 5), ownProjects: projects.filter((p) => p.own).length,
      resumes: { uploaded: resumes.filter((r) => r.kind !== "generated").length, generated: resumes.filter((r) => r.kind === "generated").length }, activities });
  }));

  // Open tasks, plus tasks completed since the caller's local midnight.
  router.get("/tasks", asyncRoute(async (req, res) => {
    const from = since.parse(req.query).since ?? new Date(Date.now() - 24 * 3600_000);
    const items = await Notification.find({ userId: res.locals.userId, $or: [{ readAt: null }, { readAt: { $gte: from } }] }).sort({ createdAt: -1 }).limit(100);
    res.json({ items });
  }));
  router.post("/tasks", asyncRoute(async (req, res) => {
    res.status(201).json({ item: await Notification.create({ ...newTask.parse(req.body), userId: res.locals.userId }) });
  }));
  router.patch("/tasks/:id", asyncRoute(async (req, res) => {
    const { done, ...fields } = taskChange.parse(req.body);
    const item = await Notification.findOne({ _id: id.parse(req.params.id), userId: res.locals.userId });
    if (!item) throw new ApiError(404, "not_found", "Task not found.");
    item.set({ ...fields, ...(done === undefined ? {} : { readAt: done ? new Date() : null }) });
    await item.save();
    res.json({ item });
  }));
  router.delete("/tasks/:id", asyncRoute(async (req, res) => {
    const item = await Notification.findOneAndDelete({ _id: id.parse(req.params.id), userId: res.locals.userId });
    if (!item) throw new ApiError(404, "not_found", "Task not found.");
    res.status(204).end();
  }));

  router.get("/activities", asyncRoute(async (req, res) => {
    const q = page.parse(req.query);
    res.json({ items: await ActivityLog.find({ userId: res.locals.userId }).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit), ...q });
  }));
  return router;
}
