import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const send = useMutation({ mutationFn: async () => (await api.post<{ delivery: "email" | "console" }>("/auth/forgot-password", { email })).data });
  const submit = (e: FormEvent) => { e.preventDefault(); send.mutate(); };
  return (
    <AuthShell>
      <form onSubmit={submit} className="card space-y-4 sm:p-8">
        <h1 className="gradient-text text-2xl font-bold">Forgot password</h1>
        {send.data ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{send.data.delivery === "email"
          ? "If an account exists for that address, a reset link has been sent. It works for 30 minutes."
          : "Email sending is not set up. If the account exists, the reset link is printed in the backend window of this computer."}</p>
          : (<>
            <p className="text-sm text-slate-600">Enter your account email to get a link for choosing a new password.</p>
            <label className="block text-sm font-medium">Email<input className="input mt-1" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {send.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(send.error)}</p>}
            <button className="btn-primary w-full" disabled={send.isPending || !email}>{send.isPending ? "Please wait" : "Send reset link"}</button>
          </>)}
        <p className="text-center text-sm"><Link className="font-semibold text-brand-600" to="/login">Back to log in</Link></p>
      </form>
    </AuthShell>
  );
}
