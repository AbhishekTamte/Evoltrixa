
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Mail, ArrowLeft, CheckCircle2 } from "lucide-react";

import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";

export function ForgotPassword() {
  const [email, setEmail] = useState("");

  const send = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          delivery: "email" | "console";
        }>("/auth/forgot-password", { email })
      ).data,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate();
  };

  return (
    <AuthShell>
      <form
        onSubmit={submit}
        className="card space-y-5 sm:p-8"
      >
        {/* Page heading */}

        <div className="space-y-3">
          <span className="brand-gradient grid h-12 w-12 place-items-center rounded-lg text-white">
            {send.data ? (
              <CheckCircle2 size={24} strokeWidth={1.8} />
            ) : (
              <Mail size={24} strokeWidth={1.8} />
            )}
          </span>

          <h1 className="gradient-text text-2xl font-bold tracking-tight">
            Forgot password
          </h1>
        </div>

        {send.data ? (
          /* Reset confirmation */

          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-800"
          >
            {send.data.delivery === "email"
              ? "If an account exists for that address, a reset link has been sent. It works for 30 minutes."
              : "Email sending is not set up. If the account exists, the reset link is printed in the backend window of this computer."}
          </p>
        ) : (
          <>
            {/* Instructions */}

            <p className="text-sm leading-relaxed text-slate-600">
              Enter your account email to get a link for
              choosing a new password.
            </p>

            {/* Email input */}

            <label className="block text-sm font-medium text-ink">
              Email

              <input
                className="input mt-1.5"
                type="email"
                autoComplete="email"
                placeholder="Enter your registered email"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            {/* Error message */}

            {send.isError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700"
              >
                {errorMessage(send.error)}
              </p>
            )}

            {/* Submit button */}

            <button
              type="submit"
              className="btn-primary w-full"
              disabled={send.isPending || !email}
            >
              {send.isPending
                ? "Please wait"
                : "Send reset link"}
            </button>
          </>
        )}

        {/* Back to login */}

        <div className="border-t border-line pt-4">
          <Link
            className="flex items-center justify-center gap-2 text-sm font-medium text-brand-600 transition-colors hover:text-brand-700"
            to="/login"
          >
            <ArrowLeft size={16} strokeWidth={1.8} />
            Back to log in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
