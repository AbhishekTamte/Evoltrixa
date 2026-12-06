import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, CheckCircle2, Compass, FileCheck2, FileText, Github, Map, ShieldCheck, Sparkles, Target } from "lucide-react";
import { Navbar } from "./Navbar";

const modules = [
  { icon: Compass, title: "Career Role Discovery", text: "Explained role recommendations based on your profile.", color: "from-indigo-500 to-blue-500" },
  { icon: Target, title: "Skill Gap Analyzer", text: "See matched, partial and missing skills for the roles you choose.", color: "from-violet-500 to-fuchsia-500" },
  { icon: Github, title: "GitHub & Project Evaluator", text: "A transparent rubric with security checks that lists what was inspected.", color: "from-slate-700 to-indigo-600" },
  { icon: FileText, title: "Resume Auto-Fill and Builder", text: "Review extracted details and generate a clean PDF.", color: "from-teal-500 to-emerald-500" },
  { icon: Map, title: "Adaptive Career Roadmap", text: "A personalized learning path.", color: "from-amber-500 to-orange-500", soon: true },
  { icon: CalendarDays, title: "Study Planner", text: "Daily priorities, reminders and deadlines.", color: "from-sky-500 to-cyan-500", soon: true },
  { icon: FileCheck2, title: "Job Compatibility Analyzer", text: "Compare your resume with a job description.", color: "from-pink-500 to-rose-500", soon: true },
];
const steps = ["Create your profile or upload a resume.", "Choose and prioritize the career roles that interest you.", "Find your skill gaps and show evidence through projects."];
const reasons = [
  { icon: Sparkles, title: "Explained results", text: "Every score shows what it is made of." },
  { icon: ShieldCheck, title: "You stay in control", text: "Resume details are saved only after you approve them." },
  { icon: CheckCircle2, title: "Honest evidence", text: "Inferred skills are kept apart from the ones you state." },
];
const reveal = { initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.5 } };

export function Home() {
  return (
    <div id="home" className="overflow-x-clip">
      <Navbar />
      <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 lg:grid-cols-2 lg:py-24">
        <div className="blob -left-24 top-8 h-72 w-72 bg-indigo-300/50" />
        <div className="blob right-0 top-40 h-72 w-72 bg-fuchsia-300/40" style={{ animationDelay: "-3s" }} />
        <div className="blob bottom-0 left-1/3 h-64 w-64 bg-teal-300/40" style={{ animationDelay: "-6s" }} />
        <motion.div className="relative" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-white/80 px-4 py-1.5 text-xs font-semibold text-brand-700 shadow-sm"><Sparkles size={14} />Career guidance and placement readiness</span>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">Plan your career with <span className="gradient-text">clear evidence</span></h1>
          <p className="mt-5 text-lg text-slate-600">Evoltrixa helps students discover suitable roles, understand skill gaps and evaluate their projects.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link to="/signup" className="btn-primary">Get Started <ArrowRight size={16} /></Link><a href="#features" className="btn-secondary">Explore Features</a></div>
        </motion.div>
        <motion.div className="relative" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.15 }}>
          <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} className="card p-6" aria-label="Illustration of the dashboard">
            <p className="mb-5 text-xs font-semibold uppercase tracking-widest text-slate-400">Illustrative preview</p>
            {["w-4/5", "w-3/5", "w-2/5"].map((w, i) => <div key={w} className="mb-5"><div className="mb-2 h-3 w-28 rounded bg-slate-200" /><div className="h-2.5 rounded-full bg-slate-100"><div className={`bar h-2.5 ${w}`} style={{ animationDelay: `${0.5 + i * 0.2}s` }} /></div></div>)}
            <div className="grid grid-cols-3 gap-3">{["from-indigo-500 to-violet-500", "from-violet-500 to-fuchsia-500", "from-teal-500 to-cyan-500"].map((c) => <div key={c} className={`h-24 rounded-2xl bg-gradient-to-br opacity-90 ${c}`} />)}</div>
          </motion.div>
        </motion.div>
      </section>
      <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14">
        <motion.h2 {...reveal} className="mb-8 text-center text-3xl font-bold">Everything you need to <span className="gradient-text">get ready</span></motion.h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{modules.map(({ icon: Icon, title, text, color, soon }) => (
          <motion.div key={title} {...reveal}><article className="card group h-full">
            <span className={`mb-4 inline-grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition duration-300 group-hover:rotate-6 group-hover:scale-110 ${color}`}><Icon size={22} /></span>
            <h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-600">{text}</p>
            {soon && <span className="mt-3 inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Coming Soon</span>}
          </article></motion.div>))}</div>
      </section>
      <section id="about" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14">
        <motion.div {...reveal}><h2 className="mb-3 text-3xl font-bold">How Evoltrixa helps you</h2><p className="max-w-3xl text-slate-600">One student profile drives recommendations, skill analysis and project feedback.</p></motion.div>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">{steps.map((s, i) => <motion.li key={s} {...reveal} className="card"><span className="gradient-text text-3xl font-extrabold">0{i + 1}</span><p className="mt-3 text-sm">{s}</p></motion.li>)}</ol>
        <div className="mt-8 grid gap-5 md:grid-cols-3">{reasons.map(({ icon: Icon, title, text }) => <motion.div key={title} {...reveal} className="flex gap-3"><span className="brand-gradient grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"><Icon size={19} /></span><span><b className="block text-sm">{title}</b><span className="text-sm text-slate-600">{text}</span></span></motion.div>)}</div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14"><motion.div {...reveal} className="banner text-center"><div className="blob -right-10 -top-16 h-56 w-56 bg-white/25" /><h2 className="relative text-2xl font-bold sm:text-3xl">Start building your placement profile</h2><Link to="/signup" className="btn relative mt-6 bg-white text-brand-700 shadow-lg hover:scale-105">Create account <ArrowRight size={16} /></Link></motion.div></section>
      <footer className="border-t border-white bg-white/60 px-4 py-8 text-center text-sm text-slate-500">Evoltrixa: AI-Powered Career Guidance and Placement Readiness Platform</footer>
    </div>
  );
}
