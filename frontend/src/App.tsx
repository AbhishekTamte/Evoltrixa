
import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/auth";
import { PageSkeleton } from "./components/common";
import { AppLayout } from "./components/layout/AppLayout";
import { Home } from "./pages/public/Home";
import { AuthPage } from "./pages/auth/AuthPage";
import { ForgotPassword } from "./pages/auth/ForgotPassword";
import { ResetPassword } from "./pages/auth/ResetPassword";
import { VerifyEmail } from "./pages/auth/VerifyEmail";
import { CareerDiscovery } from "./pages/career-discovery/CareerDiscovery";
import { SkillGap } from "./pages/skill-gap/SkillGap";
import { GithubEvaluator } from "./pages/github-evaluator/GithubEvaluator";
import { Settings } from "./pages/settings/Settings";
import { ResumeBuilder } from "./pages/resume/ResumeBuilder";
import { Dashboard } from "./pages/dashboard/Dashboard";
import { Profile } from "./pages/profile/Profile";
import { ProfileView } from "./pages/profile/ProfileView";
import { ResumeImport } from "./pages/profile/ResumeImport";
import { ComingSoon } from "./pages/coming-soon/ComingSoon";

function Private() {
  const { user, loading, failed } = useAuth();

  if (loading) return <PageSkeleton />;

  if (failed) {
    return (
      <p role="alert" className="p-6">
        Cannot reach the server. Check that the backend is
        running, then reload.
      </p>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

/** The marketing home page is for visitors; signed-in users go to their dashboard. */
function PublicHome() {
  const { user, loading } = useAuth();

  if (loading) return <PageSkeleton />;

  return user
    ? <Navigate to="/dashboard" replace />
    : <Home />;
}

export function App() {
  return (
    <Routes>

      {/* Public routes */}

      <Route path="/" element={<PublicHome />} />

      <Route
        path="/login"
        element={<AuthPage key="login" mode="login" />}
      />

      <Route
        path="/signup"
        element={<AuthPage key="signup" mode="signup" />}
      />

      <Route
        path="/forgot-password"
        element={<ForgotPassword />}
      />

      <Route
        path="/reset-password"
        element={<ResetPassword />}
      />

      <Route
        path="/verify-email"
        element={<VerifyEmail />}
      />

      {/* Protected application routes */}

      <Route element={<Private />}>
        <Route element={<AppLayout />}>

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

          <Route
            path="/profile"
            element={<ProfileView />}
          />

          <Route
            path="/profile/edit"
            element={<Profile />}
          />

          <Route
            path="/careers"
            element={<CareerDiscovery />}
          />

          <Route
            path="/skill-gap"
            element={<SkillGap />}
          />

          <Route
            path="/github"
            element={<GithubEvaluator />}
          />

          <Route
            path="/settings"
            element={<Settings />}
          />

          <Route
            path="/resume"
            element={<ResumeBuilder />}
          />

          <Route
            path="/profile/import"
            element={<ResumeImport />}
          />

          {/* Upcoming modules */}

          <Route
            path="/roadmap"
            element={
              <ComingSoon
                title="Adaptive Career Roadmap"
                text="A personalized learning roadmap that will adapt to your progress."
              />
            }
          />

          <Route
            path="/planner"
            element={
              <ComingSoon
                title="Study Planner & Daily Priorities"
                text="Daily planning, learning tasks, reminders and deadlines."
              />
            }
          />

          <Route
            path="/compatibility"
            element={
              <ComingSoon
                title="Resume & Job Compatibility Analyzer"
                text="Future comparison of your resume with job descriptions."
              />
            }
          />

        </Route>
      </Route>

      {/* Page not found */}

      <Route
        path="*"
        element={
          <div className="p-10 text-center">
            <p className="mb-4">Page not found.</p>
            <Link className="btn-primary" to="/">
              Go home
            </Link>
          </div>
        }
      />

    </Routes>
  );
}
