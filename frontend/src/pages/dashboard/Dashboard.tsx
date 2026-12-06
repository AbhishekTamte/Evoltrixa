import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton } from "../../components/common";
import { Tasks } from "./Tasks";
import { nextSteps } from "./nextSteps";
import type { Overview } from "./types";
import { useTasks } from "./useTasks";

const Bar = ({ value }: { value: number }) => <div className="h-2 rounded-full bg-slate-100"><div className="bar h-2" style={{ width: `${value}%` }} /></div>;
const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

export function Dashboard() {
  const overview = useQuery({ queryKey: ["overview"], queryFn: async () => (await api.get<Overview>("/dashboard/overview")).data });
  const skills = useQuery({ queryKey: ["skill-groups"], retry: false, queryFn: async () => (await api.get<{ groups: { domain: string; skills: unknown[] }[] }>("/profile/skill-groups")).data.groups });
  const tasks = useTasks();
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(overview.error)}</p><button className="btn-primary" onClick={() => overview.refetch()}>Try again</button></div>;
  const d = overview.data;
  const steps = nextSteps(d, tasks.tasks, tasks.now);
  const groups = [...(Array.isArray(skills.data) ? skills.data : [])].sort((a, b) => b.skills.length - a.skills.length).slice(0, 6);
  const most = groups[0]?.skills.length ?? 1;
  const change = d.trend.length > 1 ? Math.round((d.trend[d.trend.length - 1].coverage - d.trend[0].coverage) * 10) / 10 : null;
  return (
    <div className="space-y-4">
      <div className="banner">
        <div className="blob -right-8 -top-20 h-60 w-60 bg-white/25" />
        <div className="blob -bottom-24 right-1/3 h-52 w-52 bg-teal-200/30" style={{ animationDelay: "-4s" }} />
        <p className="relative text-xs font-bold uppercase tracking-widest text-white/80">Evoltrixa · Placement readiness platform</p>
        <h1 className="relative mt-2 text-2xl font-bold sm:text-3xl">{greeting(tasks.now.getHours())}, {d.user.fullName.split(" ")[0]}</h1>
        <p className="relative text-sm text-white/80">{d.careerRoles[0] ? `Your top target: ${d.careerRoles[0]}.` : "Pick a target role to personalize your preparation."}</p>
      </div>
      {d.profile.percent <= 90 && <Card title={`Profile completion: ${d.profile.percent}%`}>
        <Bar value={d.profile.percent} />
        <div className="mt-3 flex flex-wrap gap-2">{d.profile.sections.filter((s) => s.percent < 100).map((s) => <span key={s.name} className="rounded-full bg-amber-50 px-3 py-1 text-xs capitalize text-amber-800">{s.name} {s.percent}%</span>)}</div>
        <div className="mt-3 flex flex-wrap gap-2"><Link to="/profile/edit" className="btn-secondary">Edit profile</Link><Link to="/profile/import" className="btn-primary">Fetch from resume</Link></div>
      </Card>}
      {steps.length > 0 && <Card title="Your next steps"><ul className="grid gap-2 sm:grid-cols-2">{steps.map((s) => (
        <li key={s.text} className="flex flex-col gap-2 rounded-xl border border-brand-100 bg-gradient-to-br from-white to-indigo-50 p-3 text-sm"><span>{s.text}</span>
          {s.to.startsWith("#") ? <a className="mt-auto flex items-center gap-1 font-semibold text-brand-600" href={s.to}>{s.action}<ArrowRight size={14} /></a>
            : <Link className="mt-auto flex items-center gap-1 font-semibold text-brand-600" to={s.to}>{s.action}<ArrowRight size={14} /></Link>}</li>))}</ul></Card>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Placement readiness">{d.readiness ? (<><p className="gradient-text text-4xl font-extrabold">{d.readiness.percent}%</p><p className="text-sm font-medium">{d.readiness.role}</p>{d.readiness.verdict && <p className="text-sm text-slate-600">{d.readiness.verdict}</p>}
          <p className="mt-2 text-xs text-slate-500">Role coverage {d.readiness.basis.roleCoverage}% (weight 60), profile {d.readiness.basis.profileCompletion}% (15), your best project {d.readiness.basis.bestProjectScore} (25). An indicator, not a hiring prediction.</p></>) : <Empty text="Shown after your first skill gap analysis." />}</Card>
        <Card title="Progress on your top role">{d.trend.length > 1 ? (<>
          <div className="flex h-28 items-end gap-1" role="img" aria-label={`Coverage over your last ${d.trend.length} analyses`}>{d.trend.map((p) => <div key={p.at} title={`${new Date(p.at).toLocaleDateString()}: ${p.coverage}%`} className="brand-gradient min-w-0 flex-1 rounded-t" style={{ height: `${Math.max(4, p.coverage)}%` }} />)}</div>
          <p className="mt-2 text-sm text-slate-600">{change! > 0 ? `Up ${change} points` : change! < 0 ? `Down ${Math.abs(change!)} points` : "No change"} across your last {d.trend.length} analyses.</p></>) : <Empty text="Run the skill gap analysis again after improving your skills to see progress." />}</Card>
        <Card title="Best-fit roles">{d.matches.length ? <ul className="space-y-3">{d.matches.map((m) => <li key={m.role}><div className="mb-1 flex justify-between text-sm"><span>{m.role}</span><b>{m.score}</b></div><Bar value={m.score} /></li>)}</ul> : <><Empty text="No recommendations yet." /><Link className="btn-secondary mt-3" to="/careers">Get recommendations</Link></>}</Card>
        <div id="tasks" className="min-w-0 scroll-mt-20 md:col-span-2 [&>section]:h-full"><Tasks state={tasks} /></div>
        <Card title="Your skill mix">{groups.length ? <ul className="space-y-2">{groups.map((g) => <li key={g.domain}><div className="mb-1 flex justify-between text-sm"><span>{g.domain}</span><b>{g.skills.length}</b></div><Bar value={(100 * g.skills.length) / most} /></li>)}</ul> : <Empty text="Add skills to see where your strengths are." />}</Card>
        <Card title="Current learning focus">{d.learningFocus.length ? <ul className="space-y-1 text-sm">{d.learningFocus.map((s) => <li key={s.skill} className="flex justify-between gap-2"><span>{s.skill}</span><span className="capitalize text-slate-500">{s.priority}</span></li>)}</ul> : <><Empty text="No skill gap analysis yet." /><Link className="btn-secondary mt-3" to="/skill-gap">Analyze skills</Link></>}</Card>
        <Card title="Project evaluations">{d.evaluations.length ? <ul className="space-y-2 text-sm">{d.evaluations.map((e) => <li key={e._id} className="flex justify-between gap-2"><span className="min-w-0 break-all">{e.repository}{!e.own && <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-500">not counted</span>}</span><b>{e.overallScore}</b></li>)}</ul> : <Empty text="No repositories evaluated yet." />}
          {d.evaluations.some((e) => !e.own) && <p className="mt-2 text-xs text-slate-500">Only repositories under the GitHub account in your profile count toward readiness.</p>}</Card>
        <Card title="Resume drive"><p className="text-sm">{d.resumes.uploaded} uploaded, {d.resumes.generated} created here.</p><Link className="btn-secondary mt-3" to="/profile">Open drive</Link></Card>
        <Card title="Recent activity">{d.activities.length ? <ul className="space-y-1 text-sm">{d.activities.map((a) => <li key={a._id} className="flex justify-between gap-2"><span className="capitalize">{a.action.replace(/_/g, " ")}</span><time className="text-slate-500">{new Date(a.createdAt).toLocaleDateString()}</time></li>)}</ul> : <Empty text="No activity yet." />}</Card>
        <Card title="Focused job descriptions"><Empty text="Coming Soon with the Job Compatibility Analyzer." /></Card>
      </div>
    </div>
  );
}
