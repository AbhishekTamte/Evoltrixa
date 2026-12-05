import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

export const api = axios.create({ baseURL: "/api", withCredentials: true });

let refreshing: Promise<unknown> | null = null;
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  const skip = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"].includes(config?.url ?? "");
  if (error.response?.status !== 401 || !config || config.retried || skip) throw error;
  config.retried = true;
  // One shared refresh: each refresh token can only be used once.
  refreshing ??= api.post("/auth/refresh").finally(() => { refreshing = null; });
  try { await refreshing; } catch { throw error; }
  return api(config);
});

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError<{ error?: { message?: string } }>(error))
    return error.response?.data?.error?.message ?? "Cannot reach the server. Check that the backend is running.";
  return "Something went wrong.";
}
