import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole, CheckCircle2, ArrowLeft } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";
import { PasswordFields, passwordProblem } from "./PasswordFields";

export function ResetPassword() {
  const token = new URLSearchParams(useLocation().hash.slice(1)).get("token") ?? "";
  const client = useQueryClient();
  const [value, setValue] = useState({ password: "", confirmPassword: "" });
  const reset = useMutation({ mutationFn: () => api.post("/auth/reset-password", { token, ...value }), onSuccess: () => client.setQueryData(["me"], null) });
  const submit = (e: FormEvent) => { e.preventDefault(); if (!passwordProblem(value)) reset.mutate(); };
  return (
    <AuthShell>
      <form onSubmit={submit} className="card space-y-5 sm:p-8">
        <div className="space-y-3">
          <span className="brand-gradient grid h-12 w-12 place-items-center rounded-lg text-white">
            {reset.isSuccess ? <CheckCircle2 size={24} strokeWidth={1.8} /> : <LockKeyhole size={24} strokeWidth={1.8} />}
          </span>
          <h1 className="gradient-text text-2xl font-bold tracking-tight">Choose a new password</h1>
        </div>
        {reset.isSuccess ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-800">Your password was changed. Log in with the new one.</p>
          : !token ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700">This link is incomplete. Ask for a new one.</p>
          : (<>
            <p className="text-sm leading-relaxed text-slate-600">Enter and confirm your new password.</p>
            <PasswordFields value={value} onChange={setValue} />
            {reset.isError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700">{errorMessage(reset.error)}</p>}
            <button type="submit" className="btn-primary w-full" disabled={reset.isPending || Boolean(passwordProblem(value))}>{reset.isPending ? "Please wait" : "Change password"}</button>
          </>)}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          <Link className="inline-flex items-center gap-2 font-medium text-brand-600 transition-colors hover:text-brand-700" to="/login"><ArrowLeft size={16} strokeWidth={1.8} />Log in</Link>
          <Link className="font-medium text-brand-600 transition-colors hover:text-brand-700" to="/forgot-password">New link</Link>
        </div>
      </form>
    </AuthShell>
  );
}
