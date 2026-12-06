import { createHash, randomBytes } from "node:crypto";
import { env } from "../config/env";
import { ApiError } from "../middleware/errors";

export const redirectUri = () => `${env.FRONTEND_URL}/api/auth/google/callback`;

export function authorizationUrl(state: string, verifier: string): string {
  const query = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(), response_type: "code", scope: "openid email profile",
    state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", prompt: "select_account" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}
export const randomToken = () => randomBytes(32).toString("base64url");

export const google = {
  configured: () => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  /** Swaps the one-time code for an ID token, directly with Google over TLS. */
  async exchange(code: string, verifier: string): Promise<string> {
    const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", signal: AbortSignal.timeout(15_000),
      body: new URLSearchParams({ code, code_verifier: verifier, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri(), grant_type: "authorization_code" }) });
    const data = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
    if (!res.ok || !data?.id_token) throw new ApiError(502, "google_failed", `Google rejected the sign-in (${data?.error ?? res.status}).`);
    return data.id_token;
  },
};

export interface Identity { sub: string; email: string; name: string }
/** The token came straight from Google's token endpoint over TLS (OpenID Connect 3.1.3.7), so its claims are checked here. */
export function readIdentity(idToken: string): Identity {
  const claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) as Record<string, unknown>;
  const valid = ["accounts.google.com", "https://accounts.google.com"].includes(String(claims.iss)) && claims.aud === env.GOOGLE_CLIENT_ID
    && Number(claims.exp) * 1000 > Date.now() && (claims.email_verified === true || claims.email_verified === "true") && claims.sub && claims.email;
  if (!valid) throw new ApiError(401, "google_failed", "The Google account could not be verified.");
  const email = String(claims.email).toLowerCase();
  return { sub: String(claims.sub), email, name: String(claims.name || email.split("@")[0]).slice(0, 100) };
}
