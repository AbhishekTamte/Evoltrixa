
import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Compass,
  FileCheck2,
  FileText,
  Github,
  LayoutDashboard,
  Map,
  Menu,
  Target,
  User,
} from "lucide-react";

import { useAuth } from "../../context/auth";
import { errorMessage } from "../../services/api";
import { Logo } from "../common";
import { Sidebar, type NavItem } from "./Sidebar";

/* Navigation items */

const items: NavItem[] = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    to: "/dashboard",
  },
  {
    label: "My Profile",
    icon: User,
    to: "/profile",
  },
  {
    label: "Career Role Discovery",
    icon: Compass,
    to: "/careers",
  },
  {
    label: "Skill Gap Analyzer",
    icon: Target,
    to: "/skill-gap",
  },
  {
    label: "GitHub & Project Evaluator",
    icon: Github,
    to: "/github",
  },
  {
    label: "Resume Builder",
    icon: FileText,
    to: "/resume",
  },
  {
    label: "Adaptive Career Roadmap",
    icon: Map,
    tag: "Coming Soon",
  },
  {
    label: "Study Planner",
    icon: CalendarDays,
    tag: "Coming Soon",
  },
  {
    label: "Job Compatibility Analyzer",
    icon: FileCheck2,
    tag: "Coming Soon",
  },
];

/* Sidebar preference */

const KEY = "evoltrixa.sidebar";

const stored = () => {
  try {
    return localStorage.getItem(KEY) === "collapsed";
  } catch {
    return false;
  }
};

/* Application layout */

export function AppLayout() {
  const { user, signOut } = useAuth();

  const [collapsed, setCollapsed] = useState(stored);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("");

  const { pathname } = useLocation();

  const toggle = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(
          KEY,
          value ? "expanded" : "collapsed"
        );
      } catch {
        /* Preference only */
      }

      return !value;
    });

  const shared = {
    items,
    userName: user?.fullName ?? "",
    email: user?.email ?? "",

    onLogout: () => {
      signOut().catch((e) =>
        setProblem(errorMessage(e))
      );
    },
  };

  return (
    <div
      className={`min-h-screen bg-canvas transition-[padding] duration-200 motion-reduce:transition-none ${
        collapsed ? "lg:pl-[4.5rem]" : "lg:pl-64"
      }`}
    >
      {/* Desktop sidebar */}

      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white transition-[width] duration-200 motion-reduce:transition-none lg:block ${
          collapsed ? "w-[4.5rem]" : "w-64"
        }`}
      >
        <Sidebar
          {...shared}
          collapsed={collapsed}
          onToggle={toggle}
        />
      </aside>

      {/* Mobile header */}

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={open}
          className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-brand-600"
          onClick={() => setOpen(true)}
        >
          <Menu size={22} strokeWidth={1.8} />
        </button>

        <Logo />
      </header>

      {/* Mobile navigation drawer */}

      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setOpen(false)}
        >
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            transition={{
              duration: 0.2,
              ease: "easeOut",
            }}
            className="h-full w-72 max-w-[85vw] border-r border-line bg-white shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar
              {...shared}
              collapsed={false}
              onNavigate={() => setOpen(false)}
            />
          </motion.aside>
        </div>
      )}

      {/* Application error message */}

      {problem && (
        <p
          role="alert"
          className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {problem}
        </p>
      )}

      {/* Main page content */}

      <motion.main
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
        className="mx-auto w-full max-w-6xl p-4 sm:p-6"
      >
        <Outlet />
      </motion.main>
    </div>
  );
}
