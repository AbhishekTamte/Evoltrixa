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
vi.mock("../context/auth", () => ({ useAuth: () => ({ user: { id: "student-1", fullName: "Test Student", email: "student@example.com" } }) }));
import { Settings } from "../pages/settings/Settings";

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

describe("Account security settings", () => {
  it("shows the current account", () => { mount(<Settings />); expect(screen.getByText(student.email)).toBeInTheDocument(); });
  it("requires current password for password changes", () => { mount(<Settings />); fill(/^New password$/, "Passw0rdOk"); fill(/^Confirm new password$/, "Passw0rdOk"); expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled(); });
  it("submits a password change", async () => { vi.mocked(api.post).mockResolvedValue({ status: 204 }); mount(<Settings />); fill(/^Current password$/, "OldPass123"); fill(/^New password$/, "Passw0rdOk"); fill(/^Confirm new password$/, "Passw0rdOk"); click("Change password"); expect(await screen.findByRole("status")).toHaveTextContent("Password changed"); expect(api.post).toHaveBeenCalledWith("/auth/change-password", { currentPassword: "OldPass123", password: "Passw0rdOk", confirmPassword: "Passw0rdOk" }); });
  it("requires exact deletion confirmation and password", () => { mount(<Settings />); click("Delete account"); const button = screen.getByRole("button", { name: "Permanently delete account" }); expect(button).toBeDisabled(); fill(/^Enter your current password$/, "Passw0rdOk"); fill(/Type DELETE to confirm/, "delete"); expect(button).toBeDisabled(); fill(/Type DELETE to confirm/, "DELETE"); expect(button).toBeEnabled(); expect(api.delete).not.toHaveBeenCalled(); });
  it("clears deletion inputs on cancel", () => { mount(<Settings />); click("Delete account"); fill(/^Enter your current password$/, "Passw0rdOk"); fill(/Type DELETE to confirm/, "DELETE"); click("Cancel"); click("Delete account"); expect(screen.getByPlaceholderText("DELETE")).toHaveValue(""); expect(screen.getByLabelText(/^Enter your current password$/)).toHaveValue(""); });
  it("sends deletion request and displays server rejection", async () => { vi.mocked(api.delete).mockRejectedValue(new Error("Incorrect password")); mount(<Settings />); click("Delete account"); fill(/^Enter your current password$/, "WrongPass123"); fill(/Type DELETE to confirm/, "DELETE"); click("Permanently delete account"); expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect password"); expect(api.delete).toHaveBeenCalledWith("/auth/account", { data: { currentPassword: "WrongPass123", confirmation: "DELETE" } }); });
});
