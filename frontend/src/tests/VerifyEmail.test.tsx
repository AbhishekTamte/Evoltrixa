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
import { StrictMode } from "react";
import { VerifyEmail } from "../pages/auth/VerifyEmail";
import { afterEach } from "vitest";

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

afterEach(() => window.history.replaceState(null, "", "/"));
function verify(token = "", query = false) { window.history.replaceState(null, "", `/verify-email${token ? (query ? "?" : "#") + "token=" + token : ""}`); return mount(<StrictMode><VerifyEmail /></StrictMode>); }
describe("Email verification", () => {
  it("rejects missing token", async () => { verify(); expect(await screen.findByRole("alert")).toHaveTextContent("missing or invalid"); expect(api.post).not.toHaveBeenCalled(); });
  it("rejects malformed token", async () => { verify("invalid"); expect(await screen.findByRole("alert")).toHaveTextContent("missing or invalid"); expect(api.post).not.toHaveBeenCalled(); });
  it("verifies a hash token once even in StrictMode", async () => { const token = "a".repeat(64); vi.mocked(api.post).mockResolvedValue({ data: { verified: true, message: "Verified" } }); verify(token); expect(await screen.findByText("Email verified!")).toBeInTheDocument(); expect(api.post).toHaveBeenCalledTimes(1); expect(api.post).toHaveBeenCalledWith("/auth/verify-email", { token }); expect(window.location.hash).toBe(""); });
  it("supports query tokens", async () => { vi.mocked(api.post).mockResolvedValue({ data: { verified: true, message: "Verified" } }); verify("b".repeat(64), true); expect(await screen.findByText("Email verified!")).toBeInTheDocument(); expect(window.location.search).toBe(""); });
  it("shows expired-token errors", async () => { vi.mocked(api.post).mockRejectedValue(new Error("Token expired")); verify("c".repeat(64)); expect(await screen.findByRole("alert")).toHaveTextContent("Token expired"); });
  it("does not show success for verified:false", async () => { vi.mocked(api.post).mockResolvedValue({ data: { verified: false } }); verify("d".repeat(64)); expect(await screen.findByRole("alert")).toHaveTextContent("could not be completed"); });
});
