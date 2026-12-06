import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => { fn(req, res).catch(next); };

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const send = (status: number, code: string, message: string) => void res.status(status).json({ error: { code, message } });
  if (error instanceof ApiError) return send(error.status, error.code, error.message);
  if (error instanceof ZodError) return send(422, "validation_error", error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  if (error?.type === "entity.parse.failed") return send(400, "invalid_json", "The request body is not valid JSON.");
  if (error?.type === "entity.too.large") return send(413, "too_large", "The request body is too large.");
  if (error instanceof mongoose.Error.MongooseServerSelectionError || error?.name === "MongoNetworkError")
    return send(503, "database_unavailable", "The database is unavailable. Try again shortly.");
  if (error?.name === "MulterError")
    return error.code === "LIMIT_FILE_SIZE" ? send(413, "too_large", "The file is too large (resumes up to 5 MB, photos up to 2 MB).") : send(422, "invalid_upload", "Upload exactly one file.");
  // Log without request bodies, which may contain passwords.
  console.error(JSON.stringify({ level: "error", method: req.method, path: req.path, message: error?.message }));
  return send(500, "internal_error", "Something went wrong.");
};
