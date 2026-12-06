
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Trash2, ShieldAlert } from "lucide-react";
import { useAuth } from "../../context/auth";
import { api, errorMessage } from "../../services/api";
import { Card } from "../../components/common";
import { PasswordFields, passwordProblem } from "../auth/PasswordFields";

const GOOGLE: Record<string, string> = {
  connected: "Google is now connected.",
  cancelled: "Connecting Google was cancelled.",
  in_use: "That Google account is linked to another user.",
  failed: "Connecting Google did not work. Try again.",
  unavailable: "Google login is not set up on this server.",
};

const EMPTY = {
  password: "",
  confirmPassword: "",
};

export function Settings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();

  const result = params.get("google") ?? "";

  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: async () =>
      (await api.get<{ google: boolean }>("/auth/providers")).data,
  });

  // The connection state may have changed after Google's redirect.
  const session = useQuery({
    queryKey: ["session-fresh"],
    gcTime: 0,
    queryFn: async () =>
      (await api.get<{
        user: { google?: boolean } | null;
      }>("/auth/session")).data.user,
  });

  // Password management.
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState(EMPTY);

  // Account deletion.
  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  const change = useMutation({
    mutationFn: () =>
      api.post("/auth/change-password", {
        currentPassword: current,
        ...next,
      }),

    onSuccess: () => {
      setCurrent("");
      setNext(EMPTY);
    },
  });

  const connect = useMutation({
    mutationFn: async () => {
      await api.get("/auth/me");
      window.location.assign("/api/auth/google/link");
    },
  });

  const removeAccount = useMutation({
    mutationFn: async () => {
      await api.delete("/auth/account", {
        data: {
          currentPassword: deletePassword,
          confirmation: deleteConfirmation,
        },
      });
    },

    onSuccess: () => {
      setDeletePassword("");
      setDeleteConfirmation("");

      // Remove cached personal data.
      queryClient.clear();

      // Reload the application with authentication cookies cleared.
      // This also clears the in-memory authentication context.
      window.location.replace("/");
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();

    if (current && !passwordProblem(next)) {
      change.mutate();
    }
  };

  const submitDelete = (e: FormEvent) => {
    e.preventDefault();

    if (
      removeAccount.isPending ||
      !deletePassword ||
      deleteConfirmation !== "DELETE"
    ) {
      return;
    }

    removeAccount.mutate();
  };

  const closeDelete = () => {
    if (removeAccount.isPending) return;

    setShowDelete(false);
    setDeletePassword("");
    setDeleteConfirmation("");
    removeAccount.reset();
  };

  return (
    <div className="space-y-4">

      <h1 className="text-2xl font-bold">
        Account settings
      </h1>

      {/* Account information */}

      <Card title="Account">
        <p className="text-sm">
          {user?.fullName}
        </p>

        <p className="mb-3 text-sm text-slate-500">
          {user?.email}
        </p>

        <Link
          className="btn-secondary"
          to="/profile/edit"
        >
          Edit profile
        </Link>
      </Card>

      {/* Password management */}

      <Card title="Change password">
        <form
          onSubmit={submit}
          className="max-w-md space-y-3"
        >
          <label className="block text-sm font-medium">
            Current password

            <input
              className="input mt-1"
              type="password"
              autoComplete="current-password"
              maxLength={200}
              value={current}
              onChange={(e) => {
                setCurrent(e.target.value);
                change.reset();
              }}
            />
          </label>

          <PasswordFields
            value={next}
            onChange={setNext}
          />

          {change.isError && (
            <p
              role="alert"
              className="text-sm text-red-600"
            >
              {errorMessage(change.error)}
            </p>
          )}

          {change.isSuccess && (
            <p
              role="status"
              className="text-sm text-emerald-700"
            >
              Password changed. Other devices were signed out.
            </p>
          )}

          <button
            type="submit"
            className="btn-primary"
            disabled={
              change.isPending ||
              !current ||
              Boolean(passwordProblem(next))
            }
          >
            {change.isPending
              ? "Changing password..."
              : "Change password"}
          </button>

          <p className="text-xs text-slate-500">
            Signed up with Google, or forgot it?{" "}

            <Link
              className="text-brand-600 underline"
              to="/forgot-password"
            >
              Get a reset link
            </Link>
            .
          </p>
        </form>
      </Card>

      {/* Google sign-in */}

      <Card title="Google sign-in">

        {GOOGLE[result] && (
          <p
            role="status"
            className="mb-3 text-sm"
          >
            {GOOGLE[result]}
          </p>
        )}

        {session.data?.google ? (
          <p className="text-sm text-emerald-700">
            Connected.
          </p>
        ) : providers.data?.google ? (
          <button
            type="button"
            className="btn-secondary"
            disabled={connect.isPending}
            onClick={() => connect.mutate()}
          >
            Connect Google
          </button>
        ) : (
          <p className="text-sm text-slate-500">
            Google login is not set up on this server.
          </p>
        )}

        {connect.isError && (
          <p
            role="alert"
            className="mt-2 text-sm text-red-600"
          >
            {errorMessage(connect.error)}
          </p>
        )}

      </Card>

      {/* Permanent account deletion */}

      <section
        className="card space-y-4 border border-red-200"
        aria-labelledby="danger-zone-title"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert
            size={21}
            className="shrink-0 text-red-600"
          />

          <h2
            id="danger-zone-title"
            className="text-lg font-semibold text-red-700"
          >
            Danger Zone
          </h2>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div>
            <h3 className="text-sm font-semibold">
              Delete your account
            </h3>

            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Permanently delete your Evoltrixa account
              and all associated personal data.
              This action cannot be undone.
            </p>
          </div>

          {!showDelete && (
            <button
              type="button"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
              onClick={() => setShowDelete(true)}
            >
              <Trash2 size={17} />
              Delete account
            </button>
          )}

        </div>

        {showDelete && (
          <div className="space-y-4 rounded-xl border border-red-200 bg-red-50/50 p-4 sm:p-5">

            <div className="flex items-start gap-3">

              <AlertTriangle
                size={23}
                className="mt-0.5 shrink-0 text-red-600"
              />

              <div>
                <h3 className="font-semibold text-red-800">
                  Permanently delete your account?
                </h3>

                <p className="mt-1 text-sm leading-relaxed text-red-700">
                  Once deleted, your account and associated
                  personal data cannot be recovered.
                </p>
              </div>

            </div>

            <div className="rounded-xl border border-red-100 bg-white p-4">

              <p className="mb-2 text-sm font-semibold text-slate-700">
                The following data will be removed:
              </p>

              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
                <li>Account and personal profile</li>
                <li>Uploaded and generated resumes</li>
                <li>Profile pictures and stored files</li>
                <li>Career preferences and recommendations</li>
                <li>Skill gap analysis reports</li>
                <li>GitHub evaluation reports</li>
                <li>Notifications and activity history</li>
                <li>Active sessions and authentication tokens</li>
              </ul>

            </div>

            <form
              onSubmit={submitDelete}
              className="space-y-4"
              aria-busy={removeAccount.isPending}
            >

              <label className="block text-sm font-medium">
                Enter your current password

                <input
                  type="password"
                  className="input mt-1"
                  autoComplete="current-password"
                  maxLength={200}
                  placeholder="Current password"
                  value={deletePassword}
                  disabled={removeAccount.isPending}
                  required
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    removeAccount.reset();
                  }}
                />
              </label>

              <p className="text-xs leading-relaxed text-slate-500">
                If you signed up using Google and do not have
                a password, use{" "}

                <Link
                  to="/forgot-password"
                  className="font-medium text-brand-600 underline"
                >
                  Forgot password
                </Link>

                {" "}to create one before deleting your account.
              </p>

              <label className="block text-sm font-medium">

                Type{" "}
                <span className="font-bold text-red-700">
                  DELETE
                </span>
                {" "}to confirm

                <input
                  type="text"
                  className="input mt-1"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={6}
                  placeholder="DELETE"
                  value={deleteConfirmation}
                  disabled={removeAccount.isPending}
                  required
                  onChange={(e) => {
                    setDeleteConfirmation(e.target.value);
                    removeAccount.reset();
                  }}
                />

              </label>

              {removeAccount.isError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-white p-3 text-sm text-red-700"
                >
                  {errorMessage(removeAccount.error)}
                </p>
              )}

              {removeAccount.isPending && (
                <p
                  role="status"
                  className="text-sm text-red-700"
                >
                  Deleting your account and associated data.
                  Do not close or refresh this page.
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  className="btn-secondary"
                  disabled={removeAccount.isPending}
                  onClick={closeDelete}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={
                    removeAccount.isPending ||
                    !deletePassword ||
                    deleteConfirmation !== "DELETE"
                  }
                >
                  <Trash2 size={17} />

                  {removeAccount.isPending
                    ? "Deleting account..."
                    : "Permanently delete account"}
                </button>

              </div>

            </form>

          </div>
        )}

      </section>

    </div>
  );
}
