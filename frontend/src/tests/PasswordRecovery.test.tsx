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
import { ForgotPassword } from "../pages/auth/ForgotPassword";
import { ResetPassword } from "../pages/auth/ResetPassword";
import { passwordProblem } from "../pages/auth/PasswordFields";

function Location() {
  return (
    <div data-testid="location">
      {useLocation().pathname}
    </div>
  );
}
function mount(node: ReactNode, path = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{node}<Location /></MemoryRouter></QueryClientProvider>) };
}
function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function click(name: string | RegExp) { fireEvent.click(screen.getByRole("button", { name })); }
beforeEach(() => { vi.mocked(api.get).mockResolvedValue({ data: { google: false, user: null } }); });

describe("Password rules", () => {
  it.each(["Short1", "lowercase1", "UPPERCASE1", "NoNumbers"])("rejects %s", password => expect(passwordProblem({ password, confirmPassword: password })).not.toBe(""));
  it("rejects mismatch", () => expect(passwordProblem({ password: "Passw0rdOk", confirmPassword: "Different1" })).toBe("Passwords do not match."));
  it("accepts valid password", () => expect(passwordProblem({ password: "Passw0rdOk", confirmPassword: "Passw0rdOk" })).toBe(""));
});
describe("Password recovery", () => {
  it("disables empty reset request", () => { mount(<ForgotPassword />); expect(screen.getByRole("button", { name: "Send reset link" })).toBeDisabled(); });
  it("requests reset without exposing account existence", async () => { vi.mocked(api.post).mockResolvedValue({ data: { delivery: "email" } }); mount(<ForgotPassword />); fill(/^Email$/, student.email); click("Send reset link"); expect(await screen.findByRole("status")).toHaveTextContent("If an account exists"); expect(api.post).toHaveBeenCalledWith("/auth/forgot-password", { email: student.email }); });
  it("reports reset-request errors", async () => { vi.mocked(api.post).mockRejectedValue(new Error("Unavailable")); mount(<ForgotPassword />); fill(/^Email$/, student.email); click("Send reset link"); expect(await screen.findByRole("alert")).toHaveTextContent("Unavailable"); });
  it("rejects missing reset token", () => { mount(<ResetPassword />); expect(screen.getByRole("alert")).toHaveTextContent("link is incomplete"); });
  it("blocks mismatched reset passwords", () => { mount(<ResetPassword />, "/reset-password#token=test-token"); fill(/^New password$/, "Passw0rdOk"); fill(/^Confirm new password$/, "Different1"); expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled(); });

  it("submits valid reset and clears cached user", async () => {
    vi.mocked(api.post).mockResolvedValue({
      status: 204,
    });

    const { client } = mount(
      <ResetPassword />,
      "/reset-password#token=test-token"
    );

    client.setQueryData(["me"], student);

    expect(client.getQueryData(["me"])).toEqual(student);

    fill(/^New password$/, "Passw0rdOk");
    fill(/^Confirm new password$/, "Passw0rdOk");

    click("Change password");

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Your password was changed"
      );

      expect(client.getQueryData(["me"])).toBeNull();
    });

    expect(api.post).toHaveBeenCalledTimes(1);

    expect(api.post).toHaveBeenCalledWith(
      "/auth/reset-password",
      {
        token: "test-token",
        password: "Passw0rdOk",
        confirmPassword: "Passw0rdOk",
      }
    );
  });

});
