import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, Compass, FileCheck2, FileText, Github, Map, Target } from "lucide-react";
import { Logo } from "../../components/common";

const modules = [
  { icon: Compass, title: "Career Role Discovery", text: "Explained role recommendations based on your profile." },
  { icon: Target, title: "Skill Gap Analyzer", text: "See matched, partial and missing skills for the roles you choose." },
  { icon: Github, title: "GitHub & Project Evaluator", text: "A transparent rubric that lists what was actually inspected." },
  { icon: FileText, title: "Resume Auto-Fill and Builder", text: "Review extracted details and generate a clean PDF." },
  { icon: Map, title: "Adaptive Career Roadmap", text: "A personalized learning path.", soon: true },
  { icon: CalendarDays, title: "Study Planner", text: "Daily priorities, reminders and deadlines.", soon: true },
  { icon: FileCheck2, title: "Job Compatibility Analyzer", text: "Compare your resume with a job description.", soon: true },
];
const steps = ["Create your profile or upload a resume.", "Choose and prioritize the career roles that interest you.", "Find your skill gaps and show evidence through projects."];

export function Home() {
  return (
    <div id="home">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm font-medium">
          <div className="mr-auto"><Logo /></div>
          <a href="#home">Home</a><a href="#features">Features</a><a href="#about">About</a><Link to="/login">Login</Link><Link to="/signup" className="btn-primary">Get Started</Link>
        </nav>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">Plan your career with <span className="text-brand-600">clear evidence</span></h1>
          <p className="mt-4 text-lg text-slate-600">Evoltrixa helps students discover suitable roles, understand skill gaps and evaluate their projects.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link to="/signup" className="btn-primary">Get Started <ArrowRight size={16} /></Link><a href="#features" className="btn-secondary">Explore Features</a></div>
        </motion.div>
        <div className="card" aria-label="Illustration of the dashboard">
          <p className="mb-4 text-xs font-semibold uppercase text-slate-400">Illustrative preview</p>
          {["w-4/5", "w-3/5", "w-2/5"].map((w) => <div key={w} className="mb-4"><div className="mb-2 h-3 w-24 rounded bg-slate-200" /><div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full bg-brand-500 ${w}`} /></div></div>)}
          <div className="grid grid-cols-3 gap-3">{["bg-brand-50", "bg-violet-50", "bg-teal-50"].map((c) => <div key={c} className={`h-20 rounded-xl ${c}`} />)}</div>
        </div>
      </section>
      <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
        <h2 className="mb-6 text-2xl font-bold">Platform features</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{modules.map(({ icon: Icon, title, text, soon }) => (
          <motion.article key={title} whileHover={{ y: -3 }} className="card"><Icon className="mb-3 text-brand-600" /><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-600">{text}</p>{soon && <span className="mt-3 inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Coming Soon</span>}</motion.article>))}</div>
      </section>
      <section id="about" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
        <h2 className="mb-3 text-2xl font-bold">About Evoltrixa</h2>
        <p className="max-w-3xl text-slate-600">One student profile drives recommendations, skill analysis and project feedback. Scores show their reasoning, and inferred skills are kept separate from the ones you state yourself.</p>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">{steps.map((s, i) => <li key={s} className="card"><span className="font-bold text-brand-600">0{i + 1}</span><p className="mt-2 text-sm">{s}</p></li>)}</ol>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-12"><div className="rounded-3xl bg-brand-600 p-8 text-center text-white"><h2 className="text-2xl font-bold">Start building your placement profile</h2><Link to="/signup" className="btn mt-5 bg-white text-brand-700">Create account</Link></div></section>
      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">Evoltrixa: AI-Powered Career Guidance and Placement Readiness Platform</footer>
    </div>
  );
}
