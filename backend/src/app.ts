import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env";
import { ApiError, errorHandler } from "./middleware/errors";
import { authRouter } from "./routes/auth";
import { profileRouter } from "./routes/profile";
import { moduleRouter } from "./routes/modules";
import { dashboardRouter } from "./routes/dashboard";

export function createApp(): express.Express {
  const app = express();

  app.set(
    "trust proxy",
    env.TRUST_PROXY === 0 ? false : env.TRUST_PROXY
  );

  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser());
  // CSRF defence in addition to SameSite=Strict: reject state changes from other origins.
  app.use((req, _res, next) => {
    const origin = req.get("origin");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && origin !== env.FRONTEND_URL)
      return next(new ApiError(403, "bad_origin", "Request origin is not allowed."));
    next();
  });
  app.get("/api/health", (_req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ status: up ? "ok" : "degraded", database: up ? "connected" : "disconnected" });
  });
  app.use("/api/auth", authRouter());
  app.use("/api/profile", profileRouter());
  app.use("/api/dashboard", dashboardRouter());
  app.use("/api", moduleRouter());
  app.use((_req, _res, next) => next(new ApiError(404, "not_found", "Route not found.")));
  app.use(errorHandler);
  return app;
}
