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
import { App } from "../App";
import { Outlet } from "react-router-dom";
const state = vi.hoisted(() => ({ user: null as null | { id: string; fullName: string; email: string }, loading: false, failed: false }));
vi.mock("../context/auth", () => ({ useAuth: () => state }));
vi.mock("../components/layout/AppLayout", () => ({ AppLayout: () => <Outlet /> }));
vi.mock("../pages/public/Home", () => ({ Home: () => <div>Public home fixture</div> }));
vi.mock("../pages/auth/AuthPage", () => ({ AuthPage: () => <div>Login fixture</div> }));
vi.mock("../pages/dashboard/Dashboard", () => ({ Dashboard: () => <div>Dashboard fixture</div> }));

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

beforeEach(() => { state.user = null; state.loading = false; state.failed = false; });
describe("Application route guards", () => {
  it("redirects visitors away from protected dashboard", async () => { mount(<App />, "/dashboard"); expect(await screen.findByText("Login fixture")).toBeInTheDocument(); expect(screen.getByTestId("location")).toHaveTextContent("/login"); });
  it("shows loading before authentication resolves", () => { state.loading = true; mount(<App />, "/dashboard"); expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument(); });
  it("shows backend error rather than redirecting", () => { state.failed = true; mount(<App />, "/dashboard"); expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server"); });
  it("allows authenticated users into dashboard", () => { state.user = student; mount(<App />, "/dashboard"); expect(screen.getByText("Dashboard fixture")).toBeInTheDocument(); });
  it("redirects signed-in users from home", async () => { state.user = student; mount(<App />); expect(await screen.findByText("Dashboard fixture")).toBeInTheDocument(); });
  it("shows public home for visitors", () => { mount(<App />); expect(screen.getByText("Public home fixture")).toBeInTheDocument(); });
  it("shows not found for unknown paths", () => { mount(<App />, "/not-a-route"); expect(screen.getByText("Page not found.")).toBeInTheDocument(); });
});
