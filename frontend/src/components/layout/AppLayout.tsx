import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarDays, Compass, FileCheck2, FileText, Github, LayoutDashboard, Map, Menu, Target, User } from "lucide-react";
import { useAuth } from "../../context/auth";
import { errorMessage } from "../../services/api";
import { Logo } from "../common";
import { Sidebar, type NavItem } from "./Sidebar";

// `to` is only set for pages that exist.
const items: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/dashboard" },
  { label: "My Profile", icon: User, to: "/profile" },
  { label: "Career Role Discovery", icon: Compass, to: "/careers" },
  { label: "Skill Gap Analyzer", icon: Target, to: "/skill-gap" },
  { label: "GitHub & Project Evaluator", icon: Github, to: "/github" },
  { label: "Resume Builder", icon: FileText, to: "/resume" },
  { label: "Adaptive Career Roadmap", icon: Map, tag: "Coming Soon" },
  { label: "Study Planner", icon: CalendarDays, tag: "Coming Soon" },
  { label: "Job Compatibility Analyzer", icon: FileCheck2, tag: "Coming Soon" },
];
const KEY = "evoltrixa.sidebar";
const stored = () => { try { return localStorage.getItem(KEY) === "collapsed"; } catch { return false; } };

export function AppLayout() {
  const { user, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(stored);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const { pathname } = useLocation();
  const toggle = () => setCollapsed((value) => {
    try { localStorage.setItem(KEY, value ? "expanded" : "collapsed"); } catch { /* preference only */ }
    return !value;
  });
  const shared = { items, userName: user?.fullName ?? "", email: user?.email ?? "", onLogout: () => { signOut().catch((e) => setProblem(errorMessage(e))); } };
  return (
    <div className={`min-h-screen transition-[padding] duration-200 ${collapsed ? "lg:pl-[4.5rem]" : "lg:pl-64"}`}>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-brand-100 bg-gradient-to-b from-white via-white to-indigo-50 transition-[width] duration-200 lg:block ${collapsed ? "w-[4.5rem]" : "w-64"}`}>
        <Sidebar {...shared} collapsed={collapsed} onToggle={toggle} />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur lg:hidden">
        <button aria-label="Open menu" className="p-2" onClick={() => setOpen(true)}><Menu /></button><Logo />
      </header>
      {open && (
        <div className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden" onClick={() => setOpen(false)}>
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} className="h-full w-72 max-w-[85vw] bg-white" onClick={(e) => e.stopPropagation()}>
            <Sidebar {...shared} collapsed={false} onNavigate={() => setOpen(false)} />
          </motion.aside>
        </div>
      )}
      {problem && <p role="alert" className="m-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{problem}</p>}
      <motion.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-6xl p-4 sm:p-6"><Outlet /></motion.main>
    </div>
  );
}
