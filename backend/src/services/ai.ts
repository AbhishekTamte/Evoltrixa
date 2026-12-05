import { env } from "../config/env";
import { ApiError } from "../middleware/errors";

async function send(path: string, body: string | Uint8Array<ArrayBuffer>, type: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(env.AI_SERVICE_URL + path, {
      method: "POST", body, signal: AbortSignal.timeout(240_000),
      headers: { "content-type": type, "x-service-key": env.AI_SERVICE_KEY },
    });
  } catch {
    throw new ApiError(503, "ai_unavailable", "The AI service is not reachable. Make sure it is running.");
  }
  if (res.ok) return res;
  const detail = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
  // 401 and 5xx are server-side problems, except GitHub failures which carry a useful message.
  if (detail?.error && res.status !== 401 && res.status !== 500) throw new ApiError(res.status, detail.error.code, detail.error.message);
  throw new ApiError(503, "ai_unavailable", "The AI service could not process the request.");
}

export async function aiJson<T>(path: string, payload: unknown): Promise<T> {
  return (await send(path, JSON.stringify(payload), "application/json")).json() as Promise<T>;
}
export async function aiFile<T>(path: string, data: Buffer): Promise<T> {
  return (await send(path, new Uint8Array(data), "application/octet-stream")).json() as Promise<T>;
}
export async function aiPdf(path: string, payload: unknown): Promise<Buffer> {
  return Buffer.from(await (await send(path, JSON.stringify(payload), "application/json")).arrayBuffer());
}
