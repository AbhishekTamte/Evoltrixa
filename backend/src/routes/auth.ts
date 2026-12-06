import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { ApiError, asyncRoute } from "../middleware/errors";
import { clearCookies, hashToken, requireAuth, rotateSession, startSession } from "../middleware/session";
import { ActivityLog, PasswordResetToken, Profile, Session, User } from "../models";
import { env } from "../config/env";
import { authorizationUrl, google, randomToken, readIdentity } from "../services/google";
import { mailer } from "../services/mail";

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
const matching = { path: ["confirmPassword"], message: "does not match" };
const resetBody = z.object({ token: z.string().min(20).max(200), password, confirmPassword: z.string() }).refine((b) => b.password === b.confirmPassword, matching);
const changeBody = z.object({ currentPassword: z.string().min(1).max(200), password, confirmPassword: z.string() }).refine((b) => b.password === b.confirmPassword, matching);
const RESET_MINUTES = 30;
// A separate key, so this short-lived cookie can never be used as a login token.
const oauthKey = () => `${env.JWT_SECRET}:oauth`;
const oauthCookie = { httpOnly: true, sameSite: "lax" as const, secure: env.NODE_ENV === "production", path: "/api/auth/google" };

const publicUser = (u: { _id: unknown; fullName: string; email: string; googleId?: string | null }) => ({ id: String(u._id), fullName: u.fullName, email: u.email, google: Boolean(u.googleId) });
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

  // Answers "who is signed in" without an error status, so visitors do not see failed requests.
  router.get("/session", asyncRoute(async (req, res) => {
    let user = null;
    // requireAuth calls back with an error when there is no valid login; that simply means "nobody".
    await new Promise<void>((done) => { void requireAuth(req, res, () => done()); });
    if (res.locals.userId) user = await User.findById(res.locals.userId);
    res.set("cache-control", "no-store").json({ user: user ? publicUser(user) : null, canRefresh: !user && Boolean(req.cookies?.refresh) });
  }));

  router.get("/providers", (_req, res) => { res.json({ google: google.configured(), email: mailer.configured() }); });

  router.post("/forgot-password", limiter, asyncRoute(async (req, res) => {
    const body = z.object({ email }).parse(req.body);
    if (!mailer.configured() && env.NODE_ENV === "production") throw new ApiError(503, "mail_unavailable", "Password reset email is not configured.");
    const user = await User.findOne({ email: body.email });
    if (user) {
      const token = randomToken();
      await PasswordResetToken.deleteMany({ userId: user._id });
      await PasswordResetToken.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) });
      // The token is in the URL fragment, which browsers do not send to servers or in referrers. Not awaited, so timing reveals nothing.
      void mailer.send(user.email, "Reset your Evoltrixa password",
        `Open this link within ${RESET_MINUTES} minutes to choose a new password:\n${env.FRONTEND_URL}/reset-password#token=${token}\n\nIf you did not ask for this, ignore this message.`)
        .catch((e: Error) => console.error(JSON.stringify({ level: "error", message: `Reset email failed: ${e.message}` })));
    }
    // The same answer whether or not the account exists.
    res.json({ delivery: mailer.configured() ? "email" : "console" });
  }));

  router.post("/reset-password", limiter, asyncRoute(async (req, res) => {
    const body = resetBody.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 12);
    const used = await PasswordResetToken.findOneAndUpdate({ tokenHash: hashToken(body.token), usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
    if (!used) throw new ApiError(400, "invalid_token", "This reset link is invalid or has expired. Ask for a new one.");
    await User.updateOne({ _id: used.userId }, { passwordHash });
    await Session.updateMany({ userId: used.userId }, { revokedAt: new Date() });
    await ActivityLog.create({ userId: used.userId, action: "password_reset" });
    clearCookies(res);
    res.status(204).end();
  }));

  router.post("/change-password", limiter, requireAuth, asyncRoute(async (req, res) => {
    const body = changeBody.parse(req.body);
    const user = await User.findById(res.locals.userId).select("+passwordHash");
    if (!user?.passwordHash) throw new ApiError(422, "no_password", "This account has no password yet. Use Forgot password to create one.");
    if (!(await bcrypt.compare(body.currentPassword, user.passwordHash))) throw new ApiError(422, "wrong_password", "The current password is incorrect.");
    await User.updateOne({ _id: user._id }, { passwordHash: await bcrypt.hash(body.password, 12) });
    // Signs out every other device.
    await Session.updateMany({ userId: user._id }, { revokedAt: new Date() });
    await startSession(res, String(user._id));
    await ActivityLog.create({ userId: user._id, action: "password_changed" });
    res.status(204).end();
  }));

  const begin = (res: Response, link?: string) => {
    const state = randomToken(), verifier = randomToken();
    res.cookie("oauth", jwt.sign({ state, verifier, link }, oauthKey(), { expiresIn: 600, algorithm: "HS256" }), { ...oauthCookie, maxAge: 600_000 });
    res.redirect(authorizationUrl(state, verifier));
  };
  const back = (res: Response, path: string) => res.redirect(`${env.FRONTEND_URL}${path}`);
  router.get("/google", limiter, (_req, res) => { if (!google.configured()) back(res, "/login?error=google_unavailable"); else begin(res); });
  router.get("/google/link", limiter, requireAuth, (_req, res) => { if (!google.configured()) back(res, "/settings?google=unavailable"); else begin(res, res.locals.userId); });

  router.get("/google/callback", limiter, asyncRoute(async (req, res) => {
    res.clearCookie("oauth", oauthCookie);
    let saved: { state: string; verifier: string; link?: string };
    try { saved = jwt.verify(req.cookies?.oauth ?? "", oauthKey(), { algorithms: ["HS256"] }) as typeof saved; }
    catch { back(res, "/login?error=google_expired"); return; }
    const { code, state } = req.query;
    if (typeof code !== "string" || state !== saved.state) { back(res, saved.link ? "/settings?google=cancelled" : "/login?error=google_cancelled"); return; }
    try {
      const who = readIdentity(await google.exchange(code, saved.verifier));
      let user = await User.findOne({ googleId: who.sub });
      if (saved.link) {
        if (user && String(user._id) !== saved.link) { back(res, "/settings?google=in_use"); return; }
        await User.updateOne({ _id: saved.link }, { googleId: who.sub });
        back(res, "/settings?google=connected");
        return;
      }
      if (!user) {
        // An existing password account is never taken over silently: its owner connects Google from settings.
        if (await User.exists({ email: who.email })) { back(res, "/login?error=google_link_required"); return; }
        user = await User.create({ fullName: who.name.length > 1 ? who.name : who.email, email: who.email, googleId: who.sub, termsAcceptedAt: new Date() });
        await Profile.create({ userId: user._id });
        await ActivityLog.create({ userId: user._id, action: "account_created", detail: "google" });
      }
      await startSession(res, String(user._id));
      back(res, "/dashboard");
    } catch (error) {
      console.error(JSON.stringify({ level: "error", message: `Google sign-in failed: ${(error as Error).message}` }));
      back(res, saved.link ? "/settings?google=failed" : "/login?error=google_failed");
    }
  }));

  router.get("/me", requireAuth, asyncRoute(async (_req, res) => {
    const user = await User.findById(res.locals.userId);
    if (!user) throw new ApiError(401, "unauthorized", "Please log in.");
    res.json({ user: publicUser(user) });
  }));

  return router;
}
