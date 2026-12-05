import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton } from "../../components/common";

interface Overview {
  user: { fullName: string };
  profile: { percent: number; sufficient: boolean; sections: { name: string; percent: number }[] };
  careerRoles: string[];
  readiness: { percent: number; role: string; basis: { roleCoverage: number; profileCompletion: number; bestProjectScore: number } } | null;
  learningFocus: { skill: string; priority: string }[];
  evaluations: { _id: string; repository: string; overallScore: number }[];
  resumeCount: number;
  activities: { _id: string; action: string; createdAt: string }[];
  reminders: { _id: string; title: string; dueAt?: string }[];
}
const Bar = ({ value }: { value: number }) => <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${value}%` }} /></div>;

export function Dashboard() {
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const overview = useQuery({ queryKey: ["overview"], queryFn: async () => (await api.get<Overview>("/dashboard/overview")).data });
  const refresh = () => client.invalidateQueries({ queryKey: ["overview"] });
  const add = useMutation({ mutationFn: () => api.post("/dashboard/notifications", { title, dueAt: due || undefined }), onSuccess: () => { setTitle(""); setDue(""); return refresh(); } });
  const done = useMutation({ mutationFn: (id: string) => api.patch(`/dashboard/notifications/${id}/read`), onSuccess: refresh });
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(overview.error)}</p><button className="btn-primary" onClick={() => overview.refetch()}>Try again</button></div>;
  const d = overview.data;
  const submit = (e: FormEvent) => { e.preventDefault(); if (title.trim()) add.mutate(); };
  const failure = add.error ?? done.error;
  return (
    <div className="space-y-4">
      <div><p className="text-xs font-bold uppercase tracking-widest text-brand-600">Evoltrixa · Placement readiness platform</p><h1 className="text-2xl font-bold">Welcome, {d.user.fullName.split(" ")[0]}</h1><p className="text-sm text-slate-500">Your placement preparation at a glance.</p></div>
      <Card title={`Profile completion: ${d.profile.percent}%`}>
        <Bar value={d.profile.percent} />
        {!d.profile.sufficient && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Complete at least 50% for better personalization. Upload a resume or fill in your profile.</p>}
        <div className="mt-3 flex flex-wrap gap-2"><Link to="/profile" className="btn-secondary">Edit profile</Link><Link to="/profile/import" className="btn-primary">Upload resume</Link></div>
        <div className="mt-3 flex flex-wrap gap-2">{d.profile.sections.map((s) => <span key={s.name} className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">{s.name} {s.percent}%</span>)}</div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Placement readiness">{d.readiness ? (<><p className="text-3xl font-bold text-brand-600">{d.readiness.percent}%</p><p className="text-sm text-slate-500">For {d.readiness.role}. Role coverage {d.readiness.basis.roleCoverage}%, profile {d.readiness.basis.profileCompletion}%, best project {d.readiness.basis.bestProjectScore}. A project indicator, not a hiring prediction.</p></>) : <Empty text="Shown after your first skill gap analysis." />}</Card>
        <Card title="Prioritized career roles">{d.careerRoles.length ? <ol className="list-decimal space-y-1 pl-5 text-sm">{d.careerRoles.map((r) => <li key={r}>{r}</li>)}</ol> : <><Empty text="No career roles selected yet." /><Link className="btn-secondary mt-3" to="/careers">Discover roles</Link></>}</Card>
        <Card title="Current learning focus">{d.learningFocus.length ? <ul className="space-y-1 text-sm">{d.learningFocus.map((s) => <li key={s.skill} className="flex justify-between gap-2"><span>{s.skill}</span><span className="capitalize text-slate-500">{s.priority}</span></li>)}</ul> : <><Empty text="No skill gap analysis yet." /><Link className="btn-secondary mt-3" to="/skill-gap">Analyze skills</Link></>}</Card>
        <Card title="To-do and deadlines" className="md:col-span-2">
          <form onSubmit={submit} className="mb-3 flex flex-col gap-2 sm:flex-row">
            <input className="input" aria-label="Task" placeholder="Add a task" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="input sm:w-44" aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <button className="btn-primary" disabled={add.isPending || !title.trim()}>Add</button>
          </form>
          {failure && <p role="alert" className="mb-2 text-sm text-red-600">{errorMessage(failure)}</p>}
          {d.reminders.length ? <ul className="divide-y divide-slate-100">{d.reminders.map((r) => <li key={r._id} className="flex items-center gap-3 py-2 text-sm"><span className="min-w-0 flex-1 break-words">{r.title}</span>{r.dueAt && <time className="text-slate-500">{new Date(r.dueAt).toLocaleDateString()}</time>}<button aria-label={`Mark ${r.title} done`} className="btn-secondary px-3" disabled={done.isPending} onClick={() => done.mutate(r._id)}><Check size={16} /></button></li>)}</ul> : <Empty text="Nothing pending." />}
        </Card>
        <Card title="Resume status"><p className="text-sm">{d.resumeCount ? `${d.resumeCount} uploaded resume(s).` : "No resume uploaded."}</p></Card>
        <Card title="Project evaluations">{d.evaluations.length ? <ul className="space-y-1 text-sm">{d.evaluations.map((e) => <li key={e._id} className="flex justify-between gap-2"><span className="truncate">{e.repository}</span><b>{e.overallScore}</b></li>)}</ul> : <Empty text="No repositories evaluated yet." />}</Card>
        <Card title="Recent activity">{d.activities.length ? <ul className="space-y-1 text-sm">{d.activities.map((a) => <li key={a._id} className="flex justify-between gap-2"><span className="capitalize">{a.action.replace(/_/g, " ")}</span><time className="text-slate-500">{new Date(a.createdAt).toLocaleDateString()}</time></li>)}</ul> : <Empty text="No activity yet." />}</Card>
        <Card title="Focused job descriptions"><Empty text="Coming Soon with the Job Compatibility Analyzer." /></Card>
      </div>
    </div>
  );
}
