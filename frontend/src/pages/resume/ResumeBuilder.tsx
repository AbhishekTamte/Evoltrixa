import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Download, Eye } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton, Skeleton } from "../../components/common";
import { PdfPages } from "./PdfPages";
import { LISTS, payload, prepare, SECTIONS, type Draft, type ListName, type Section } from "./model";

const TEMPLATES = [["classic", "Classic", "Serif, black. Traditional."], ["modern", "Modern", "Sans serif with an indigo accent."], ["compact", "Compact", "Smaller text to fit more."]] as const;

export function ResumeBuilder() {
  const query = useQuery({ queryKey: ["resume-draft"], gcTime: 0, refetchOnWindowFocus: false, queryFn: async () => (await api.get<{ draft: Draft }>("/resume/draft")).data.draft });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(query.error)}</p><button className="btn-primary" onClick={() => query.refetch()}>Try again</button></div>;
  return <Builder initial={prepare(query.data)} />;
}

async function createPdf(body: unknown): Promise<Blob> {
  try {
    return (await api.post<Blob>("/resume/generate", body, { responseType: "blob" })).data;
  } catch (error) {
    // Error details arrive as a blob too.
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      const detail = await error.response.data.text().then((t) => JSON.parse(t) as { error?: { message?: string } }).catch(() => null);
      if (detail?.error?.message) throw new Error(detail.error.message);
    }
    throw new Error(errorMessage(error));
  }
}

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Builder({ initial }: { initial: Draft }) {
  const [draft, setDraft] = useState(initial);
  const [template, setTemplate] = useState<string>("classic");
  const [sections, setSections] = useState<Section[]>([...SECTIONS]);
  const [autoFit, setAutoFit] = useState(true);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const client = useQueryClient();
  const preview = useMutation({ mutationFn: async (body: unknown) => (await api.post<{ pages: string[]; notes?: string[] }>("/resume/preview", body)).data });
  const download = useMutation({ mutationFn: createPdf, onSuccess: (blob) => { saveFile(blob, filename); return client.invalidateQueries({ queryKey: ["resumes"] }); } });
  // Any edit makes the shown preview out of date, so it is removed.
  const stale = () => { preview.reset(); download.reset(); };
  const change = (c: Partial<Draft>) => { setDraft((d) => ({ ...d, ...c })); stale(); };
  const include = (key: string, on: boolean) => { setExcluded((old) => { const next = new Set(old); if (on) next.delete(key); else next.add(key); return next; }); stale(); };
  const text = (label: string, value: string, onChange: (v: string) => void, max: number, area = false) => (
    <label className={`block min-w-0 text-sm font-medium ${area ? "sm:col-span-2" : ""}`}>{label}
      {area ? <textarea className="input mt-1 min-h-28 py-2" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} /> : <input className="input mt-1" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
  const patch = <K extends "experience" | "projects" | "education">(key: K, i: number, c: Partial<Draft[K][number]>) => change({ [key]: draft[key].map((r, n) => (n === i ? { ...r, ...c } : r)) } as Partial<Draft>);
  const entry = (name: ListName, i: number, title: string, body: ReactNode) => (
    <div key={i} className="rounded-xl border border-slate-200 p-3">
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 shrink-0" checked={!excluded.has(`${name}:${i}`)} onChange={(e) => include(`${name}:${i}`, e.target.checked)} /><span className="min-w-0 break-words">{title || "Untitled"}</span></label>
      {!excluded.has(`${name}:${i}`) && body}
    </div>
  );
  const body: Record<ListName, ReactNode> = {
    skills: <div className="flex flex-wrap gap-2">{draft.skills.map((s, i) => <label key={i} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm"><input type="checkbox" checked={!excluded.has(`skills:${i}`)} onChange={(e) => include(`skills:${i}`, e.target.checked)} />{s.name}</label>)}</div>,
    experience: draft.experience.map((e, i) => entry("experience", i, e.role || e.company, <div className="mt-2 grid gap-3 sm:grid-cols-2">{text("Role", e.role, (v) => patch("experience", i, { role: v }), 300)}{text("Company", e.company, (v) => patch("experience", i, { company: v }), 300)}{text("Duration", e.duration, (v) => patch("experience", i, { duration: v }), 100)}{text("Bullet points (one per line)", e.description, (v) => patch("experience", i, { description: v }), 8000, true)}</div>)),
    projects: draft.projects.map((p, i) => entry("projects", i, p.name, <div className="mt-2 grid gap-3 sm:grid-cols-2">{text("Name", p.name, (v) => patch("projects", i, { name: v }), 300)}{text("GitHub URL", p.github_url, (v) => patch("projects", i, { github_url: v }), 300)}{text("Bullet points (one per line)", p.description, (v) => patch("projects", i, { description: v }), 3000, true)}</div>)),
    education: draft.education.map((e, i) => entry("education", i, e.degree || e.institution, <div className="mt-2 grid gap-3 sm:grid-cols-2">{text("Degree", e.degree, (v) => patch("education", i, { degree: v }), 300)}{text("Branch", e.branch, (v) => patch("education", i, { branch: v }), 300)}{text("Institution", e.institution, (v) => patch("education", i, { institution: v }), 300)}{text("Graduation year", e.graduation_year, (v) => patch("education", i, { graduation_year: v }), 10)}{text("Score", e.score, (v) => patch("education", i, { score: v }), 30)}</div>)),
    certifications: draft.certifications.map((c, i) => entry("certifications", i, c, <div className="mt-2">{text("Text", c, (v) => change({ certifications: draft.certifications.map((x, n) => (n === i ? v : x)) }), 600)}</div>)),
    activities: draft.activities.map((c, i) => entry("activities", i, c.slice(0, 60), <div className="mt-2 grid">{text("Text", c, (v) => change({ activities: draft.activities.map((x, n) => (n === i ? v : x)) }), 3500, true)}</div>)),
  };
  const request = () => payload(draft, excluded, template, sections, autoFit);
  const filename = `${draft.full_name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "My"} Resume.pdf`;

  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">Resume Builder</h1><p className="text-sm text-slate-500">Built from your saved profile. Edits here affect only this PDF. <Link className="text-brand-600 underline" to="/profile/edit">Edit profile</Link></p></div>
      <Card title="Layout"><div className="grid gap-3 sm:grid-cols-3">{TEMPLATES.map(([id, name, note]) => <button key={id} aria-pressed={template === id} onClick={() => { setTemplate(id); stale(); }} className={`rounded-xl border p-4 text-left ${template === id ? "border-brand-500 ring-2 ring-brand-100" : "border-slate-200"}`}><span className="block font-semibold">{name}</span><span className="text-xs text-slate-500">{note}</span></button>)}</div>
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-5 w-5 shrink-0" checked={autoFit} onChange={(e) => { setAutoFit(e.target.checked); stale(); }} />Fit content to the layout automatically</label>
        <p className="text-xs text-slate-500">Picks the most relevant sentences and entries for your top target role without rewriting anything. Compact aims for one page. All layouts are single column.</p></Card>
      <Card title="Sections to include"><div className="flex flex-wrap gap-2">{SECTIONS.map((s) => <label key={s} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm capitalize"><input type="checkbox" checked={sections.includes(s)} onChange={(e) => { setSections(SECTIONS.filter((x) => (x === s ? e.target.checked : sections.includes(x)))); stale(); }} />{s}</label>)}</div></Card>
      <Card title="Heading and summary"><div className="grid gap-3 sm:grid-cols-2">
        {text("Full name", draft.full_name, (v) => change({ full_name: v }), 100)}{text("Headline", draft.headline, (v) => change({ headline: v }), 160)}{text("Phone", draft.phone, (v) => change({ phone: v }), 30)}{text("Location", draft.location, (v) => change({ location: v }), 200)}
        {text("Links (separate with spaces)", draft.links.join(" "), (v) => change({ links: v.split(" ") }), 1500)}{text("Summary", draft.summary, (v) => change({ summary: v }), 2000, true)}</div></Card>
      {LISTS.filter((name) => sections.includes(name)).map((name) => <Card key={name} title={name[0].toUpperCase() + name.slice(1)}>{draft[name].length ? <div className="space-y-3">{body[name]}</div> : <Empty text="Nothing in your profile for this section." />}</Card>)}
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={preview.isPending || !draft.full_name.trim()} onClick={() => preview.mutate(request())}><Eye size={16} />{preview.isPending ? "Creating" : "Create preview"}</button>
          <button className="btn-secondary" disabled={download.isPending || !draft.full_name.trim()} onClick={() => download.mutate(request())}><Download size={16} />{download.isPending ? "Preparing" : "Download PDF"}</button>
        </div>
        {preview.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(preview.error)}</p>}
        {download.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{download.error.message}</p>}
        {download.isSuccess && <p role="status" className="text-sm text-emerald-700">Downloaded. A copy is in the resume drive on <Link className="underline" to="/profile">your profile</Link>.</p>}
        {preview.isPending ? <Skeleton className="h-96" /> : preview.data ? <>{(preview.data.notes?.length ?? 0) > 0 && <div className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900"><b>Fitted to this layout.</b><ul className="list-disc pl-5">{preview.data.notes!.map((n) => <li key={n}>{n}</li>)}</ul></div>}<PdfPages pages={preview.data.pages} /></> : <p className="text-sm text-slate-500">Create a preview to check the pages before downloading.</p>}
      </section>
    </div>
  );
}
