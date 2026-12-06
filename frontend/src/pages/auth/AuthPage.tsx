import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth, type User } from "../../context/auth";
import { api, errorMessage } from "../../services/api";
import { AuthShell } from "./AuthShell";

const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "Google login is not set up on this server.", google_expired: "The Google sign-in took too long. Try again.",
  google_cancelled: "Google sign-in was cancelled.", google_failed: "Google sign-in did not work. Try again.",
  google_link_required: "An account with this email already exists. Log in with your password, then connect Google in Account settings.",
};

const email = z.string().trim().email("Enter a valid email");
const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password") });
const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name"), email,
  password: z.string().min(8, "Use at least 8 characters").max(72).regex(/[a-z]/, "Add a lower case letter").regex(/[A-Z]/, "Add an upper case letter").regex(/\d/, "Add a number"),
  confirmPassword: z.string(), acceptTerms: z.boolean().refine((v) => v, "You must accept the terms"),
}).refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

interface Values { fullName: string; email: string; password: string; confirmPassword: string; acceptTerms: boolean }
const strength = (p: string) => [p.length >= 8, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p) || p.length >= 14].filter(Boolean).length;

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const { user, signIn } = useAuth();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState(GOOGLE_ERRORS[params.get("error") ?? ""] ?? "");
  const providers = useQuery({ queryKey: ["providers"], queryFn: async () => (await api.get<{ google: boolean }>("/auth/providers")).data });
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(signup ? signupSchema : loginSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "", acceptTerms: false },
  });
  if (user) return <Navigate to="/dashboard" replace />;
  const submit = handleSubmit(async (values) => {
    setProblem("");
    try { signIn((await api.post<{ user: User }>(signup ? "/auth/register" : "/auth/login", values)).data.user); }
    catch (error) { setProblem(errorMessage(error)); }
  });
  const field = (name: "fullName" | "email" | "password" | "confirmPassword", label: string, type = "text") => (
    <label className="block text-sm font-medium">{label}
      <input type={type} className="input mt-1" aria-invalid={Boolean(errors[name])} {...register(name)} />
      {errors[name] && <span className="mt-1 block text-xs text-red-600">{errors[name]?.message}</span>}
    </label>
  );
  const score = strength(watch("password"));
  return (
    <AuthShell>
        <form onSubmit={submit} noValidate className="card space-y-4 sm:p-8">
          <h1 className="gradient-text text-2xl font-bold">{signup ? "Create your account" : "Welcome back"}</h1>
          {signup && field("fullName", "Full name")}
          {field("email", "Email", "email")}
          {field("password", "Password", "password")}
          {!signup && <p className="text-right text-sm"><Link className="font-medium text-brand-600" to="/forgot-password">Forgot password?</Link></p>}
          {signup && (<>
            <div aria-label={`Password strength ${score} of 4`} className="flex gap-1">{[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded ${n <= score ? (score < 3 ? "bg-amber-400" : "bg-emerald-500") : "bg-slate-200"}`} />)}</div>
            {field("confirmPassword", "Confirm password", "password")}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" {...register("acceptTerms")} />I agree to use this project responsibly and to the storage of the data I enter.</label>
            {errors.acceptTerms && <span className="block text-xs text-red-600">{errors.acceptTerms.message}</span>}
          </>)}
          {problem && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{problem}</p>}
          <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? "Please wait" : signup ? "Sign up" : "Log in"}</button>
          {providers.data?.google && (<>
            <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
            <a className="btn-secondary w-full" href="/api/auth/google"><span aria-hidden className="gradient-text text-lg font-extrabold">G</span>Continue with Google</a>
          </>)}
          <p className="text-center text-sm text-slate-500">{signup ? "Already registered? " : "New here? "}<Link className="font-semibold text-brand-600" to={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Create an account"}</Link></p>
        </form>
    </AuthShell>
  );
}
