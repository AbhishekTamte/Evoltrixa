import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
      <form onSubmit={submit} className="card space-y-4 sm:p-8">
        <h1 className="gradient-text text-2xl font-bold">Choose a new password</h1>
        {reset.isSuccess ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Your password was changed. Log in with the new one.</p>
          : !token ? <p role="alert" className="text-sm text-red-700">This link is incomplete. Ask for a new one.</p>
          : (<>
            <PasswordFields value={value} onChange={setValue} />
            {reset.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(reset.error)}</p>}
            <button className="btn-primary w-full" disabled={reset.isPending || Boolean(passwordProblem(value))}>{reset.isPending ? "Please wait" : "Change password"}</button>
          </>)}
        <p className="flex justify-between text-sm"><Link className="font-semibold text-brand-600" to="/login">Log in</Link><Link className="text-brand-600" to="/forgot-password">New link</Link></p>
      </form>
    </AuthShell>
  );
}
