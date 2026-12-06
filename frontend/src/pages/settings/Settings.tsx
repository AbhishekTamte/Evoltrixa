import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/auth";
import { api, errorMessage } from "../../services/api";
import { Card } from "../../components/common";
import { PasswordFields, passwordProblem } from "../auth/PasswordFields";

const GOOGLE: Record<string, string> = { connected: "Google is now connected.", cancelled: "Connecting Google was cancelled.", in_use: "That Google account is linked to another user.", failed: "Connecting Google did not work. Try again.", unavailable: "Google login is not set up on this server." };
const EMPTY = { password: "", confirmPassword: "" };

export function Settings() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const result = params.get("google") ?? "";
  const providers = useQuery({ queryKey: ["providers"], queryFn: async () => (await api.get<{ google: boolean }>("/auth/providers")).data });
  // The connection state may have just changed on Google's side of the redirect.
  const session = useQuery({ queryKey: ["session-fresh"], gcTime: 0, queryFn: async () => (await api.get<{ user: { google?: boolean } | null }>("/auth/session")).data.user });
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState(EMPTY);
  const change = useMutation({ mutationFn: () => api.post("/auth/change-password", { currentPassword: current, ...next }), onSuccess: () => { setCurrent(""); setNext(EMPTY); } });
  const connect = useMutation({ mutationFn: async () => { await api.get("/auth/me"); window.location.assign("/api/auth/google/link"); } });
  const submit = (e: FormEvent) => { e.preventDefault(); if (current && !passwordProblem(next)) change.mutate(); };
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Account settings</h1>
      <Card title="Account"><p className="text-sm">{user?.fullName}</p><p className="mb-3 text-sm text-slate-500">{user?.email}</p><Link className="btn-secondary" to="/profile/edit">Edit profile</Link></Card>
      <Card title="Change password">
        <form onSubmit={submit} className="max-w-md space-y-3">
          <label className="block text-sm font-medium">Current password<input className="input mt-1" type="password" autoComplete="current-password" maxLength={200} value={current} onChange={(e) => { setCurrent(e.target.value); change.reset(); }} /></label>
          <PasswordFields value={next} onChange={setNext} />
          {change.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(change.error)}</p>}
          {change.isSuccess && <p role="status" className="text-sm text-emerald-700">Password changed. Other devices were signed out.</p>}
          <button className="btn-primary" disabled={change.isPending || !current || Boolean(passwordProblem(next))}>Change password</button>
          <p className="text-xs text-slate-500">Signed up with Google, or forgot it? <Link className="text-brand-600 underline" to="/forgot-password">Get a reset link</Link>.</p>
        </form>
      </Card>
      <Card title="Google sign-in">
        {GOOGLE[result] && <p role="status" className="mb-3 text-sm">{GOOGLE[result]}</p>}
        {session.data?.google ? <p className="text-sm text-emerald-700">Connected.</p>
          : providers.data?.google ? <button className="btn-secondary" disabled={connect.isPending} onClick={() => connect.mutate()}>Connect Google</button>
          : <p className="text-sm text-slate-500">Google login is not set up on this server.</p>}
        {connect.isError && <p role="alert" className="mt-2 text-sm text-red-600">{errorMessage(connect.error)}</p>}
      </Card>
    </div>
  );
}
