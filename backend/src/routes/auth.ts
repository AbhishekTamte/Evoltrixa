import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { clearCookies, hashToken, requireAuth, rotateSession, startSession } from "../middleware/session";
import { ActivityLog, Profile, Session, User } from "../models";

const email = z.string().trim().toLowerCase().email().max(200);
// bcrypt only uses the first 72 bytes, so longer passwords are rejected.
const password = z.string().min(8)
  .refine((p) => Buffer.byteLength(p) <= 72, "is too long")
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), "needs upper case, lower case and a number");

const registerBody = z.object({
  fullName: z.string().trim().min(2).max(100), email, password, confirmPassword: z.string(),
  acceptTerms: z.literal(true),
}).refine((b) => b.password === b.confirmPassword, { path: ["confirmPassword"], message: "does not match" });
const loginBody = z.object({ email, password: z.string().min(1).max(200) });

const publicUser = (u: { _id: unknown; fullName: string; email: string }) => ({ id: String(u._id), fullName: u.fullName, email: u.email });
// Compared against when the email is unknown, so both failures take similar time.
const dummyHash = bcrypt.hashSync("not-a-real-password", 12);

export function authRouter(): Router {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
    message: { error: { code: "rate_limited", message: "Too many attempts. Try again later." } } });

  router.post("/register", limiter, asyncRoute(async (req, res) => {
    const body = registerBody.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 12);
    let user;
    try {
      user = await User.create({ fullName: body.fullName, email: body.email, passwordHash, termsAcceptedAt: new Date() });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ApiError(409, "email_taken", "An account with this email already exists.");
      throw error;
    }
    await Profile.create({ userId: user._id });
    await ActivityLog.create({ userId: user._id, action: "account_created" });
    await startSession(res, String(user._id));
    res.status(201).json({ user: publicUser(user) });
  }));

  router.post("/login", limiter, asyncRoute(async (req, res) => {
    const body = loginBody.parse(req.body);
    const user = await User.findOne({ email: body.email }).select("+passwordHash");
    const ok = await bcrypt.compare(body.password, user?.passwordHash ?? dummyHash);
    if (!user?.passwordHash || !ok) throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
    await startSession(res, String(user._id));
    res.json({ user: publicUser(user) });
  }));

  router.post("/refresh", asyncRoute(async (req, res) => {
    await rotateSession(res, req.cookies?.refresh);
    res.status(204).end();
  }));

  router.post("/logout", asyncRoute(async (req, res) => {
    const token: string | undefined = req.cookies?.refresh;
    if (token) {
      const session = await Session.findOne({ tokenHash: hashToken(token) });
      if (session) await Session.updateMany({ familyId: session.familyId }, { revokedAt: new Date() });
    }
    clearCookies(res);
    res.status(204).end();
  }));

  router.get("/me", requireAuth, asyncRoute(async (_req, res) => {
    const user = await User.findById(res.locals.userId);
    if (!user) throw new ApiError(401, "unauthorized", "Please log in.");
    res.json({ user: publicUser(user) });
  }));

  return router;
}
