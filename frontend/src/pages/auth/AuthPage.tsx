import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail, CheckCircle2, ArrowLeft } from "lucide-react";
import { useAuth, type User } from "../../context/auth";
import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";

const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "Google login is not set up on this server.",
  google_expired: "The Google sign-in took too long. Try again.",
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in did not work. Try again.",
  google_link_required:
    "An account with this email already exists. Log in with your password, then connect Google in Account settings.",
};

const email = z.string().trim().email("Enter a valid email");

const loginSchema = z.object({
  fullName: z.string(),
  email,
  password: z.string().min(1, "Enter your password"),
  confirmPassword: z.string(),
  acceptTerms: z.boolean(),
});

const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name"),
  email,
  password: z.string()
    .min(8, "Use at least 8 characters")
    .max(72)
    .regex(/[a-z]/, "Add a lower case letter")
    .regex(/[A-Z]/, "Add an upper case letter")
    .regex(/\d/, "Add a number"),
  confirmPassword: z.string(),
  acceptTerms: z.boolean().refine(
    (v) => v,
    "You must accept the terms"
  ),
}).refine(
  (v) => v.password === v.confirmPassword,
  {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  }
);

type Values = z.infer<typeof signupSchema>;

interface RegistrationResponse {
  verificationRequired: boolean;
  email: string;
  delivery?: string;
  message?: string;
}

interface ResendResponse {
  message?: string;
  delivery?: string;
}

const strength = (p: string) => [
  p.length >= 8,
  /[a-z]/.test(p) && /[A-Z]/.test(p),
  /\d/.test(p),
  /[^A-Za-z0-9]/.test(p) || p.length >= 14,
].filter(Boolean).length;

function getErrorCode(error: unknown): string {
  const response = error as {
    response?: {
      data?: {
        code?: string;
        error?: string | { code?: string };
      };
    };
  };

  const data = response?.response?.data;

  if (typeof data?.code === "string") {
    return data.code;
  }

  if (typeof data?.error === "string") {
    return data.error;
  }

  if (typeof data?.error === "object") {
    return data.error?.code ?? "";
  }

  return "";
}

export function AuthPage({
  mode,
}: {
  mode: "login" | "signup";
}) {
  const signup = mode === "signup";
  const { user, signIn } = useAuth();
  const [params] = useSearchParams();

  const [problem, setProblem] = useState(
    GOOGLE_ERRORS[params.get("error") ?? ""] ?? ""
  );

  const [pendingEmail, setPendingEmail] = useState("");
  const [pendingDelivery, setPendingDelivery] = useState("");
  const [notice, setNotice] = useState("");
  const [resending, setResending] = useState(false);
  const [resendUntil, setResendUntil] = useState(0);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");

  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: async () =>
      (await api.get<{ google: boolean }>("/auth/providers")).data,
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(signup ? signupSchema : loginSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const score = strength(watch("password"));

  const submit = handleSubmit(async (values) => {
    setProblem("");
    setNotice("");
    setUnverifiedEmail("");

    try {
      if (signup) {
        const response = await api.post<RegistrationResponse>(
          "/auth/register",
          values
        );

        if (!response.data.verificationRequired) {
          setProblem(
            "The server did not return the expected verification response."
          );
          return;
        }

        setPendingEmail(
          response.data.email || values.email.trim().toLowerCase()
        );

        setPendingDelivery(response.data.delivery ?? "");
        setResendUntil(Date.now() + 60_000);
        return;
      }

      const response = await api.post<{ user: User }>(
        "/auth/login",
        {
          email: values.email,
          password: values.password,
        }
      );

      signIn(response.data.user);

    } catch (error) {
      const code = getErrorCode(error);

      if (
        !signup &&
        (
          code === "email_not_verified" ||
          code === "email_unverified" ||
          code === "verification_required"
        )
      ) {
        setUnverifiedEmail(
          values.email.trim().toLowerCase()
        );

        setProblem(
          "Please verify your email address before logging in."
        );

        return;
      }

      setProblem(errorMessage(error));
    }
  });

  async function resendVerification(address: string) {
    if (!address || resending) return;

    if (Date.now() < resendUntil) {
      setProblem(
        "Please wait a minute before requesting another verification email."
      );
      return;
    }

    setResending(true);
    setProblem("");
    setNotice("");

    try {
      const response = await api.post<ResendResponse>(
        "/auth/resend-verification",
        { email: address }
      );

      setNotice(
        response.data.message ||
        "If your account requires verification, a new verification email has been sent."
      );

      if (response.data.delivery) {
        setPendingDelivery(response.data.delivery);
      }

      setResendUntil(Date.now() + 60_000);

    } catch (error) {
      setProblem(errorMessage(error));

    } finally {
      setResending(false);
    }
  }

  const field = (
    name: "fullName" | "email" | "password" | "confirmPassword",
    label: string,
    type = "text"
  ) => (
    <label className="block text-sm font-medium text-ink">
      {label}

      <input
        type={type}
        className={`input mt-1.5 ${errors[name] ? "border-red-400" : ""}`}
        aria-invalid={Boolean(errors[name])}
        autoComplete={
          name === "fullName"
            ? "name"
            : name === "email"
              ? "email"
              : signup
                ? "new-password"
                : "current-password"
        }
        {...register(name)}
      />

      {errors[name] && (
        <span className="mt-1 block text-xs text-red-600">
          {errors[name]?.message}
        </span>
      )}
    </label>
  );

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  if (signup && pendingEmail) {
    return (
      <AuthShell>
        <div className="card space-y-5 text-center p-6 sm:p-8">

          <div className="brand-gradient mx-auto grid h-12 w-12 place-items-center rounded-lg text-white">
            <Mail size={24} strokeWidth={1.8} />
          </div>

          <h1 className="gradient-text mx-auto text-2xl font-semibold tracking-tight">
            Check your email
          </h1>

          <p className="text-sm leading-relaxed text-slate-500">
            Your account has been created. Verify your email
            address to activate your account and start using
            Evoltrixa.
          </p>

          <div className="break-all rounded-lg border border-line bg-canvas p-3 text-sm font-medium text-ink">
            {pendingEmail}
          </div>

          <div className="space-y-3 rounded-lg border border-line bg-canvas p-4 text-left text-sm text-slate-600">

            <div className="flex items-start gap-2">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-brand-600"
              />
              <span>Open your email inbox.</span>
            </div>

            <div className="flex items-start gap-2">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-brand-600"
              />
              <span>Find the Evoltrixa verification email.</span>
            </div>

            <div className="flex items-start gap-2">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-brand-600"
              />
              <span>Click the verification link and log in.</span>
            </div>

          </div>

          {import.meta.env.DEV &&
            ["console", "development", "log"].includes(
              pendingDelivery
            ) && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-800">
                Development mode: Check the backend terminal
                for the email verification link.
              </p>
            )}

          {problem && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {problem}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
            >
              {notice}
            </p>
          )}

          <p className="text-xs text-slate-500">
            Didn't receive the email? Check your spam or junk
            folder. You can request another email after one minute.
          </p>

          <button
            type="button"
            className="btn-secondary w-full"
            disabled={resending}
            onClick={() => resendVerification(pendingEmail)}
          >
            {resending
              ? "Sending verification email..."
              : "Resend verification email"}
          </button>

          <Link
            to="/login"
            className="btn-primary w-full"
          >
            Continue to login
          </Link>

          <button
            type="button"
            className="mx-auto flex items-center justify-center gap-2 text-sm font-medium text-brand-600 hover:underline"
            onClick={() => {
              setPendingEmail("");
              setPendingDelivery("");
              setProblem("");
              setNotice("");
            }}
          >
            <ArrowLeft size={16} />
            Back to signup
          </button>

        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form
        onSubmit={submit}
        noValidate
        className="card space-y-4 p-6 sm:p-8"
      >
        <h1 className="gradient-text mx-auto text-2xl font-semibold tracking-tight">
          {signup ? "Create your account" : "Welcome back"}
        </h1>

        <p className="text-center text-sm leading-relaxed text-muted">
          {signup
            ? "Create a profile to start preparing for your career."
            : "Enter your details to access your account."}
        </p>

        {signup && field("fullName", "Full name")}

        {field("email", "Email", "email")}

        {field("password", "Password", "password")}

        {!signup && (
          <p className="text-right text-sm">
            <Link
              className="font-medium text-brand-600 hover:underline"
              to="/forgot-password"
            >
              Forgot password?
            </Link>
          </p>
        )}

        {signup && (
          <>
            <div
              aria-label={`Password strength ${score} of 4`}
              className="flex gap-1"
            >
              {[1, 2, 3, 4].map((n) => (
                <span
                  key={n}
                  className={`h-1.5 flex-1 rounded ${
                    n <= score
                      ? score < 3
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                      : "bg-slate-200"
                  }`}
                />
              ))}
            </div>

            {field(
              "confirmPassword",
              "Confirm password",
              "password"
            )}

            <label className="flex items-start gap-2 text-sm leading-relaxed text-slate-600">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-brand-600"
                {...register("acceptTerms")}
              />

              I agree to use this project responsibly and to
              the storage of the data I enter.
            </label>

            {errors.acceptTerms && (
              <span className="block text-xs text-red-600">
                {errors.acceptTerms.message}
              </span>
            )}
          </>
        )}

        {problem && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {problem}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          >
            {notice}
          </p>
        )}

        {!signup && unverifiedEmail && (
          <div className="space-y-3 rounded-lg border border-brand-100 bg-brand-50 p-4">

            <div className="flex items-center gap-2 text-sm font-semibold text-brand-700">
              <Mail size={18} />
              Email verification required
            </div>

            <p className="text-xs text-slate-600">
              Verify your registered email address to access
              your account.
            </p>

            <button
              type="button"
              className="btn-secondary w-full"
              disabled={resending}
              onClick={() =>
                resendVerification(unverifiedEmail)
              }
            >
              {resending
                ? "Sending..."
                : "Resend verification email"}
            </button>

          </div>
        )}

        <button
          type="submit"
          className="btn-primary w-full"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Please wait"
            : signup
              ? "Sign up"
              : "Log in"}
        </button>

        {providers.data?.google && (
          <>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              or
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <a
              className="btn-secondary w-full"
              href="/api/auth/google"
            >
              <span
                aria-hidden
                className="gradient-text text-lg font-semibold"
              >
                G
              </span>
              Continue with Google
            </a>
          </>
        )}

        <p className="text-center text-sm text-slate-500">
          {signup
            ? "Already registered? "
            : "New here? "}

          <Link
            className="font-semibold text-brand-600 hover:underline"
            to={signup ? "/login" : "/signup"}
          >
            {signup ? "Log in" : "Create an account"}
          </Link>
        </p>

      </form>
    </AuthShell>
  );
}
