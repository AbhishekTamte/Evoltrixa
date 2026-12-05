import { Router } from "express";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { requireAuth } from "../middleware/session";
import { ActivityLog, GithubEvaluation, Notification, Resume, SkillGapAnalysis, UserCareerPreference } from "../models";
import { completion, loadProfile } from "../services/profile";
import { page } from "./modules";

const reminder = z.object({ title: z.string().trim().min(1).max(200), body: z.string().max(1000).default(""), dueAt: z.coerce.date().optional() });
const id = z.string().regex(/^[a-f\d]{24}$/i, "is not a valid id");
interface Gap { roles?: { role: string; coverage: number }[]; priorities?: { skill: string; priority: string }[] }

export function dashboardRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/overview", asyncRoute(async (_req, res) => {
    const userId: string = res.locals.userId;
    const [{ user }, profile, prefs, gap, evaluations, best, resumes, activities, reminders] = await Promise.all([
      loadProfile(userId), completion(userId), UserCareerPreference.findOne({ userId }),
      SkillGapAnalysis.findOne({ userId }).sort({ createdAt: -1 }),
      GithubEvaluation.find({ userId }).select("repository overallScore createdAt").sort({ createdAt: -1 }).limit(5),
      GithubEvaluation.findOne({ userId }).sort({ overallScore: -1 }),
      Resume.countDocuments({ userId }), ActivityLog.find({ userId }).sort({ createdAt: -1 }).limit(8),
      Notification.find({ userId, readAt: null }).sort({ dueAt: 1 }).limit(10),
    ]);
    const result = gap?.result as Gap | undefined;
    const top = result?.roles?.[0];
    // Project indicator, not a hiring prediction. Not shown until a skill gap analysis exists.
    const readiness = top ? { percent: Math.round(0.5 * top.coverage + 0.25 * profile.percent + 0.25 * (best?.overallScore ?? 0)),
      role: top.role, basis: { roleCoverage: top.coverage, profileCompletion: profile.percent, bestProjectScore: best?.overallScore ?? 0 } } : null;
    res.json({ user, profile, careerRoles: prefs?.roles.map((r) => r.name) ?? [], readiness,
      learningFocus: result?.priorities?.slice(0, 5) ?? [], evaluations, resumeCount: resumes, activities, reminders });
  }));

  router.get("/activities", asyncRoute(async (req, res) => {
    const q = page.parse(req.query);
    res.json({ items: await ActivityLog.find({ userId: res.locals.userId }).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit), ...q });
  }));
  router.get("/notifications", asyncRoute(async (_req, res) => {
    res.json({ items: await Notification.find({ userId: res.locals.userId }).sort({ createdAt: -1 }).limit(50) });
  }));
  router.post("/notifications", asyncRoute(async (req, res) => {
    res.status(201).json({ item: await Notification.create({ ...reminder.parse(req.body), userId: res.locals.userId }) });
  }));
  router.patch("/notifications/:id/read", asyncRoute(async (req, res) => {
    const item = await Notification.findOneAndUpdate({ _id: id.parse(req.params.id), userId: res.locals.userId }, { readAt: new Date() }, { new: true });
    if (!item) throw new ApiError(404, "not_found", "Notification not found.");
    res.json({ item });
  }));
  return router;
}
