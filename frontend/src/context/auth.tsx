import { createContext, useContext, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../services/api";

export interface User { id: string; fullName: string; email: string; google?: boolean }
interface SessionInfo { user: User | null; canRefresh: boolean }

async function currentUser(): Promise<User | null> {
  const check = async () => (await api.get<SessionInfo>("/auth/session")).data;
  const first = await check();
  if (first.user || !first.canRefresh) return first.user;
  // The short-lived login expired but can be renewed.
  try { await api.post("/auth/refresh"); } catch { return null; }
  return (await check()).user;
}
interface Auth { user: User | null; loading: boolean; failed: boolean; signIn(user: User): void; signOut(): Promise<void> }
const Context = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], retry: false, staleTime: Infinity, queryFn: currentUser });
  const value: Auth = {
    user: me.data ?? null, loading: me.isPending, failed: me.isError,
    signIn: (user) => {
      // Drop any previous account's data, but keep the "me" query: this provider is subscribed to it.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      client.setQueryData(["me"], user);
    },
    signOut: async () => { await api.post("/auth/logout"); client.clear(); window.location.replace("/"); },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth(): Auth {
  const value = useContext(Context);
  if (!value) throw new Error("AuthProvider is missing");
  return value;
}
