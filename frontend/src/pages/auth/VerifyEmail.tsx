
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  CheckCircle2,
  XCircle,
  ArrowRight,
} from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";

type VerificationStatus = "loading" | "success" | "error";

interface VerificationResponse {
  verified: boolean;
  message: string;
}

const verificationRequests = new Map<
  string,
  Promise<VerificationResponse>
>();

function verifyToken(token: string) {
  const existing = verificationRequests.get(token);

  if (existing) {
    return existing;
  }

  const request = api
    .post<VerificationResponse>("/auth/verify-email", {
      token,
    })
    .then((response) => response.data);

  verificationRequests.set(token, request);

  return request;
}

export function VerifyEmail() {
  const [token] = useState(() => {
    const hashParams = new URLSearchParams(
      window.location.hash.slice(1)
    );

    const queryParams = new URLSearchParams(
      window.location.search
    );

    return (
      hashParams.get("token") ||
      queryParams.get("token") ||
      ""
    );
  });

  const [status, setStatus] =
    useState<VerificationStatus>("loading");

  const [message, setMessage] = useState(
    "We are verifying your email address."
  );

  useEffect(() => {
    let active = true;

    if (!token || !/^[a-fA-F0-9]{64}$/.test(token)) {
      setStatus("error");
      setMessage(
        "The verification link is missing or invalid. Please request a new verification email."
      );

      return;
    }

    verifyToken(token)
      .then((response) => {
        if (!active) return;

        if (response.verified) {
          setStatus("success");
          setMessage(
            response.message ||
            "Your email has been verified successfully. You can now log in."
          );

          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname
          );
        } else {
          setStatus("error");
          setMessage(
            "Email verification could not be completed. Please request a new verification email."
          );
        }
      })
      .catch((error) => {
        if (!active) return;

        setStatus("error");
        setMessage(errorMessage(error));
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <AuthShell>
      <div
        className="card space-y-5 text-center sm:p-8"
        aria-live="polite"
        aria-busy={status === "loading"}
      >
        {status === "loading" && (
          <>
            <div className="brand-gradient mx-auto grid h-12 w-12 place-items-center rounded-lg text-white">
              <Mail size={24} strokeWidth={1.8} />
            </div>

            <h1 className="gradient-text text-2xl font-bold tracking-tight">
              Verifying your email
            </h1>

            <p className="text-sm leading-relaxed text-slate-600">
              {message}
            </p>

            <div className="space-y-3">
              <div className="skeleton mx-auto h-3 w-4/5 rounded" />
              <div className="skeleton mx-auto h-3 w-3/5 rounded" />
              <div className="skeleton h-11 w-full rounded-lg" />
            </div>
          </>
        )}

        {status === "success" && (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={26} strokeWidth={1.8} />
            </div>

            <h1 className="gradient-text text-2xl font-bold tracking-tight">
              Email verified!
            </h1>

            <p className="text-sm leading-relaxed text-slate-600">
              {message}
            </p>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-700">
              Your Evoltrixa account is now active.
              You are ready to begin your career journey.
            </div>

            <Link
              to="/login"
              replace
              className="btn-primary w-full"
            >
              Continue to login
              <ArrowRight size={17} />
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600">
              <XCircle size={26} strokeWidth={1.8} />
            </div>

            <h1 className="gradient-text text-2xl font-bold tracking-tight">
              Verification unsuccessful
            </h1>

            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-700"
            >
              {message}
            </p>

            <p className="text-sm leading-relaxed text-slate-600">
              The verification link may have expired,
              already been used, or become invalid.
              Return to the login page to request a new
              verification email.
            </p>

            <Link
              to="/login"
              replace
              className="btn-primary w-full"
            >
              Back to login
              <ArrowRight size={17} />
            </Link>

            <Link
              to="/signup"
              replace
              className="block border-t border-line pt-4 text-sm font-medium text-brand-600 transition-colors hover:text-brand-700"
            >
              Create a new account
            </Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}
