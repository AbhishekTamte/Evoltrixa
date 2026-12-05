import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { CookieOptions, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { Session } from "../models";
import { ApiError } from "./errors";

const ACCESS_MS = 15 * 60 * 1000;
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const base: CookieOptions = { httpOnly: true, sameSite: "strict", secure: env.NODE_ENV === "production" };
const refreshPath = "/api/auth";

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export async function startSession(res: Response, userId: string, familyId: string = randomUUID()): Promise<void> {
  const refresh = randomBytes(48).toString("base64url");
  await Session.create({ userId, familyId, tokenHash: hashToken(refresh), expiresAt: new Date(Date.now() + REFRESH_MS) });
  const access = jwt.sign({ sid: familyId }, env.JWT_SECRET, { subject: userId, expiresIn: ACCESS_MS / 1000, algorithm: "HS256" });
  res.cookie("access", access, { ...base, maxAge: ACCESS_MS, path: "/api" });
  res.cookie("refresh", refresh, { ...base, maxAge: REFRESH_MS, path: refreshPath });
}

export function clearCookies(res: Response): void {
  res.clearCookie("access", { ...base, path: "/api" });
  res.clearCookie("refresh", { ...base, path: refreshPath });
}

/** Each refresh token works once. Reusing an old one revokes the whole login. */
export async function rotateSession(res: Response, token: string | undefined): Promise<void> {
  if (!token) throw new ApiError(401, "unauthorized", "Please log in.");
  const tokenHash = hashToken(token);
  const current = await Session.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: new Date() } }, { revokedAt: new Date() });
  if (!current) {
    const reused = await Session.findOne({ tokenHash });
    if (reused) await Session.updateMany({ familyId: reused.familyId }, { revokedAt: new Date() });
    clearCookies(res);
    throw new ApiError(401, "session_expired", "Your session has ended. Please log in again.");
  }
  await startSession(res, String(current.userId), current.familyId);
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    let claims: jwt.JwtPayload;
    try {
      claims = jwt.verify(req.cookies?.access ?? "", env.JWT_SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    } catch {
      throw new ApiError(401, "unauthorized", "Please log in.");
    }
    // Checked on every request so that logout takes effect immediately.
    const active = await Session.exists({ familyId: claims.sid, userId: claims.sub, revokedAt: null });
    if (!active) throw new ApiError(401, "unauthorized", "Please log in.");
    res.locals.userId = claims.sub;
    next();
  } catch (error) {
    next(error);
  }
};
