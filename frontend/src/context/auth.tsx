import { createContext, useContext, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { api } from "../services/api";

export interface User { id: string; fullName: string; email: string }
interface Auth { user: User | null; loading: boolean; failed: boolean; signIn(user: User): void; signOut(): Promise<void> }
const Context = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], retry: false, staleTime: Infinity, queryFn: async () => {
    try { return (await api.get<{ user: User }>("/auth/me")).data.user; }
    catch (error) { if (axios.isAxiosError(error) && error.response?.status === 401) return null; throw error; }
  } });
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
