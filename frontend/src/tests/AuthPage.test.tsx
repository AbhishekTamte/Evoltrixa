import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api } from "../services/api";
vi.mock("../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  errorMessage: (e: unknown) => e instanceof Error ? e.message : "Request failed",
}));
const student = { id: "student-1", fullName: "Test Student", email: "student@example.com" };
const signIn = vi.hoisted(() => vi.fn());
vi.mock("../context/auth", () => ({ useAuth: () => ({ user: null, loading: false, failed: false, signIn, signOut: vi.fn() }) }));
import { AuthPage } from "../pages/auth/AuthPage";

function Location() {
  return (
    <div data-testid="location">
      {useLocation().pathname}
    </div>
  );
}
function mount(node: ReactNode, path = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{node}<Location /></MemoryRouter></QueryClientProvider>) };
}
function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function click(name: string | RegExp) { fireEvent.click(screen.getByRole("button", { name })); }
beforeEach(() => { vi.mocked(api.get).mockResolvedValue({ data: { google: false, user: null } }); });

function loginFields() { fill(/^Email$/, student.email); fill(/^Password$/, "Passw0rdOk"); }
function signupFields(confirm = "Passw0rdOk", accept = true) {
  fill(/^Full name$/, student.fullName); loginFields(); fill(/^Confirm password$/, confirm);
  if (accept) fireEvent.click(screen.getByRole("checkbox"));
}
describe("Authentication", () => {
  it("rejects empty login", async () => { mount(<AuthPage mode="login" />); click("Log in"); expect(await screen.findByText("Enter a valid email")).toBeInTheDocument(); expect(api.post).not.toHaveBeenCalled(); });
  it("signs in with valid credentials", async () => { vi.mocked(api.post).mockResolvedValue({ data: { user: student } }); mount(<AuthPage mode="login" />); loginFields(); click("Log in"); await waitFor(() => expect(signIn).toHaveBeenCalledWith(student)); expect(api.post).toHaveBeenCalledWith("/auth/login", { email: student.email, password: "Passw0rdOk" }); });
  it("shows rejected login", async () => { vi.mocked(api.post).mockRejectedValue(new Error("Invalid credentials")); mount(<AuthPage mode="login" />); loginFields(); click("Log in"); expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials"); expect(signIn).not.toHaveBeenCalled(); });
  it("allows unverified users to request another email", async () => { vi.mocked(api.post).mockRejectedValueOnce({ response: { data: { error: { code: "email_not_verified" } } } }).mockResolvedValueOnce({ data: { message: "Verification sent" } }); mount(<AuthPage mode="login" />); loginFields(); click("Log in"); expect(await screen.findByText("Email verification required")).toBeInTheDocument(); click("Resend verification email"); expect(await screen.findByRole("status")).toHaveTextContent("Verification sent"); expect(api.post).toHaveBeenLastCalledWith("/auth/resend-verification", { email: student.email }); });
  it("shows Google when enabled", async () => { vi.mocked(api.get).mockResolvedValue({ data: { google: true } }); mount(<AuthPage mode="login" />); expect(await screen.findByRole("link", { name: /Continue with Google/ })).toHaveAttribute("href", "/api/auth/google"); });
  it("shows OAuth errors", () => { mount(<AuthPage mode="login" />, "/login?error=google_cancelled"); expect(screen.getByRole("alert")).toHaveTextContent("Google sign-in was cancelled"); });
  it("rejects mismatched signup passwords", async () => { mount(<AuthPage mode="signup" />); signupFields("Different123"); click("Sign up"); expect(await screen.findByText("Passwords do not match")).toBeInTheDocument(); expect(api.post).not.toHaveBeenCalled(); });
  it("requires acceptance of terms", async () => { mount(<AuthPage mode="signup" />); signupFields("Passw0rdOk", false); click("Sign up"); expect(await screen.findByText("You must accept the terms")).toBeInTheDocument(); expect(api.post).not.toHaveBeenCalled(); });
  it("requires email verification after signup and enforces resend cooldown", async () => { vi.mocked(api.post).mockResolvedValue({ data: { verificationRequired: true, email: student.email, delivery: "email" } }); mount(<AuthPage mode="signup" />); signupFields(); click("Sign up"); expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument(); expect(screen.getByText(student.email)).toBeInTheDocument(); expect(signIn).not.toHaveBeenCalled(); click("Resend verification email"); expect(screen.getByRole("alert")).toHaveTextContent("Please wait a minute"); expect(api.post).toHaveBeenCalledTimes(1); });
});
