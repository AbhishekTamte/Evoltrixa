import { useState, type ChangeEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSearch, Trash2 } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton, Skeleton } from "../../components/common";
import { EntryField } from "./inputs";
import { applyReview, buildReview, type EntryChoice, type Extraction, type Review, type SkillChoice, type TextChoice } from "./merge";
import { SECTIONS, toDraft, type ProfileDraft } from "./model";
import { useProfile } from "./Profile";

interface Stored { _id: string; originalName: string }
const LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];

export function ResumeImport() {
  const profile = useProfile();
  if (profile.isPending) return <PageSkeleton />;
  if (profile.isError) return <p role="alert" className="card">{errorMessage(profile.error)}</p>;
  return <Importer current={toDraft(profile.data)} />;
}

function Importer({ current }: { current: ProfileDraft }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [review, setReview] = useState<Review | null>(null);
  const [info, setInfo] = useState<string[]>([]);
  const [fileProblem, setFileProblem] = useState("");
  const resumes = useQuery({ queryKey: ["resumes"], queryFn: async () => (await api.get<{ resumes: Stored[] }>("/profile/resumes")).data.resumes });
  const refresh = () => client.invalidateQueries({ queryKey: ["resumes"] });
  const extract = useMutation({
    mutationFn: async (source: File | string) => {
      let id = source;
      if (typeof source !== "string") {
        const form = new FormData();
        form.append("resume", source);
        id = (await api.post<{ resume: { id: string } }>("/profile/resume-upload", form)).data.resume.id;
        await refresh();
      }
      return (await api.post<{ extraction: Extraction }>("/profile/resume-extract", { resumeId: id })).data.extraction;
    },
    onMutate: () => setReview(null),
    onSuccess: (x) => {
      setReview(buildReview(x, current));
      setInfo([...(x.extraction_method === "ocr" ? ["Text was read with OCR, so check it carefully."] : []), ...x.warnings,
        ...(x.personal.email.value ? [`Email found: ${x.personal.email.value}. Your login email is not changed.`] : [])]);
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.delete(`/profile/resumes/${id}`), onSuccess: refresh });
  const save = useMutation({
    mutationFn: (changes: Partial<ProfileDraft>) => api.patch("/profile", changes),
    onSuccess: async () => { await client.invalidateQueries(); navigate("/profile"); },
  });
  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) return setFileProblem("Choose a PDF or DOCX file.");
    if (file.size > 5 * 1024 * 1024) return setFileProblem("The file is larger than 5 MB.");
    setFileProblem("");
    extract.mutate(file);
  };
  const setText = (i: number, c: Partial<TextChoice>) => setReview((r) => r && { ...r, texts: r.texts.map((x, n) => (n === i ? { ...x, ...c } : x)) });
  const setSkill = (i: number, c: Partial<SkillChoice>) => setReview((r) => r && { ...r, skills: r.skills.map((x, n) => (n === i ? { ...x, ...c } : x)) });
  const setEntry = (i: number, c: Partial<EntryChoice>) => setReview((r) => r && { ...r, entries: r.entries.map((x, n) => (n === i ? { ...x, ...c } : x)) });
  const changes = review ? applyReview(current, review) : {};
  const problem = fileProblem || (extract.error && errorMessage(extract.error)) || (remove.error && errorMessage(remove.error));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><h1 className="mr-auto text-2xl font-bold">Resume auto-fill</h1><Link className="btn-secondary" to="/profile/edit">Back to editing</Link></div>
      <Card title="Upload your resume">
        <p className="mb-3 text-sm text-slate-600">PDF or DOCX, up to 5 MB. Nothing is added to your profile until you approve it.</p>
        <input type="file" accept=".pdf,.docx" aria-label="Resume file" className="block w-full text-sm" disabled={extract.isPending} onChange={choose} />
        {problem && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{problem}</p>}
      </Card>
      <Card title="Uploaded resumes">
        {resumes.isPending ? <Skeleton className="h-12" /> : resumes.isError ? <p role="alert" className="text-sm text-red-600">{errorMessage(resumes.error)}</p> : resumes.data.length ? (
          <ul className="space-y-2">{resumes.data.map((r) => <li key={r._id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate">{r.originalName}</span>
            <button className="btn-secondary px-3" aria-label={`Extract ${r.originalName}`} disabled={extract.isPending} onClick={() => extract.mutate(r._id)}><FileSearch size={16} /></button>
            <button className="btn-secondary px-3" aria-label={`Delete ${r.originalName}`} disabled={remove.isPending} onClick={() => { if (window.confirm(`Delete ${r.originalName}?`)) remove.mutate(r._id); }}><Trash2 size={16} /></button></li>)}</ul>
        ) : <Empty text="No resumes uploaded." />}
      </Card>
      {extract.isPending && <div role="status" aria-label="Reading resume" className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>}
      {review && (<>
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"><b>Review everything before saving.</b> Automatic extraction can make mistakes. Only ticked items are added.{info.map((m) => <p key={m}>{m}</p>)}</div>
        {!review.texts.length && !review.skills.length && !review.entries.length && <Empty text="No new information was found in this resume." />}
        {review.texts.length > 0 && <Card title="Personal details"><div className="space-y-3">{review.texts.map((c, i) => (
          <div key={c.key} className="flex gap-3 rounded-xl border border-slate-200 p-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" aria-label={`Use ${c.label}`} checked={c.use} onChange={(e) => setText(i, { use: e.target.checked })} />
            <div className="min-w-0 flex-1"><EntryField field={{ key: c.key, label: `${c.label} (confidence ${Math.round(c.confidence * 100)}%)`, max: c.max, kind: c.key === "summary" ? "area" : undefined }} value={c.value} onChange={(v) => setText(i, { value: String(v) })} />
              {c.current && <p className="mt-1 break-words text-xs text-slate-500">Currently saved: {c.current}. Tick to replace it.</p>}</div>
          </div>))}</div></Card>}
        {review.skills.length > 0 && <Card title="Skills and proficiency">
          <p className="mb-3 text-sm text-slate-500">Tick the skills to add and set your level. Resumes rarely state proficiency, so it is never guessed. Inferred skills were mentioned in text but not listed as skills.</p>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select aria-label="Set level for all ticked skills" className="input sm:w-72" value="" onChange={(e) => { const level = Number(e.target.value); setReview((r) => r && { ...r, skills: r.skills.map((s) => (s.use ? { ...s, level } : s)) }); }}>
              <option value="" disabled>Set one level for all ticked skills</option>{LEVELS.map((l, n) => <option key={l} value={n + 1}>{l}</option>)}
            </select>
          </div>
          <ul className="grid gap-2 lg:grid-cols-2">{review.skills.map((s, i) => (
            <li key={s.name} className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${s.use ? "border-brand-500" : "border-slate-200"}`}>
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-5 w-5 shrink-0" checked={s.use} onChange={(e) => setSkill(i, { use: e.target.checked })} /><span className="break-words">{s.name}</span>
                <span className={`rounded-full px-2 text-xs font-normal ${s.inferred ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{s.inferred ? "inferred" : "listed"}</span></label>
              <select aria-label={`Proficiency for ${s.name}`} className="input w-40" value={s.level ?? ""} onChange={(e) => setSkill(i, { level: e.target.value ? Number(e.target.value) : null, use: true })}>
                <option value="">Level not set</option>{LEVELS.map((l, n) => <option key={l} value={n + 1}>{l}</option>)}
              </select>
            </li>))}</ul>
        </Card>}
        {SECTIONS.map((section) => review.entries.some((e) => e.section === section.key) && (
          <Card key={section.key} title={section.title}><div className="space-y-3">{review.entries.map((entry, i) => entry.section === section.key && (
            <div key={i} className="rounded-xl border border-slate-200 p-3">
              <label className="mb-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={entry.use} onChange={(e) => setEntry(i, { use: e.target.checked })} />Add this entry{entry.duplicate && <span className="font-normal text-amber-700">(looks already saved)</span>}</label>
              <div className="grid gap-3 sm:grid-cols-2">{section.fields.map((f) => <EntryField key={f.key} field={f} value={entry.item[f.key] ?? ""} onChange={(v) => setEntry(i, { item: { ...entry.item, [f.key]: v } })} />)}</div>
            </div>))}</div></Card>
        ))}
        {save.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(save.error)}</p>}
        <div className="flex flex-wrap gap-3"><button className="btn-primary" disabled={!Object.keys(changes).length || save.isPending} onClick={() => save.mutate(changes)}>{save.isPending ? "Saving" : "Save approved items"}</button><button className="btn-secondary" onClick={() => setReview(null)}>Discard</button></div>
      </>)}
    </div>
  );
}
