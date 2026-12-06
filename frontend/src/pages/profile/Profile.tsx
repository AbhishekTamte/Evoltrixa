import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Eye, Plus, Trash2, Upload } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton } from "../../components/common";
import { EntryField, ListInput } from "./inputs";
import { PhotoEditor } from "./PhotoEditor";
import { clean, DOMAINS, SECTIONS, TEXT_KEYS, toDraft, type Item, type ProfileDraft, type ProfileResponse, type Skill, type TextKey } from "./model";

interface Completion { percent: number; sections: { name: string; percent: number }[] }
const LABELS: Record<TextKey, string> = { headline: "Headline (shown under your name; leave blank to generate it)", phone: "Phone", location: "Location", linkedinUrl: "LinkedIn URL", githubUrl: "GitHub URL", portfolioUrl: "Portfolio URL", summary: "Professional summary" };
const LIMITS: Record<TextKey, number> = { headline: 160, phone: 30, location: 200, linkedinUrl: 300, githubUrl: 300, portfolioUrl: 300, summary: 2000 };

export function useProfile() {
  // Not cached after leaving the page, so the editor always starts from saved data.
  return useQuery({ queryKey: ["profile"], gcTime: 0, refetchOnWindowFocus: false, queryFn: async () => (await api.get<ProfileResponse>("/profile")).data });
}

export function Profile() {
  const query = useProfile();
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(query.error)}</p><button className="btn-primary" onClick={() => query.refetch()}>Try again</button></div>;
  return <Editor initial={toDraft(query.data)} email={query.data.email} />;
}

function Editor({ initial, email }: { initial: ProfileDraft; email: string }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const completion = useQuery({ queryKey: ["completion"], queryFn: async () => (await api.get<Completion>("/profile/completion")).data });
  const save = useMutation({
    mutationFn: (value: ProfileDraft) => api.put("/profile", value),
    onSuccess: async () => { setDirty(false); await Promise.all([client.invalidateQueries({ queryKey: ["completion"] }), client.invalidateQueries({ queryKey: ["overview"] }), client.invalidateQueries({ queryKey: ["me"] }), client.invalidateQueries({ queryKey: ["skill-groups"] })]); },
  });
  const update = (changes: Partial<ProfileDraft>) => { setDraft((d) => ({ ...d, ...changes })); setDirty(true); save.reset(); };
  const submit = () => { const next = clean(draft); setDraft(next); save.mutate(next); };
  const setSkill = (i: number, changes: Partial<Skill>) => update({ skills: draft.skills.map((s, n) => (n === i ? { ...s, ...changes } : s)) });

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold">Edit profile</h1>
        {!dirty && <Link to="/profile" className="btn-secondary"><Eye size={16} />View profile</Link>}
        {dirty ? <span className="text-sm text-amber-700">Save your changes before importing a resume.</span>
          : <Link to="/profile/import" className="btn-primary"><Upload size={16} />Fetch from resume</Link>}
      </div>
      <PhotoEditor name={draft.fullName} />
      {completion.data && (
        <Card title={`Saved profile: ${completion.data.percent}% complete`}>
          <div className="flex flex-wrap gap-2">{completion.data.sections.map((s) => <span key={s.name} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">{s.percent === 100 ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Circle size={14} />}{s.name} {s.percent}%</span>)}</div>
        </Card>
      )}
      <>
        <Card title="Personal information">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Full name<input className="input mt-1" maxLength={100} value={draft.fullName} onChange={(e) => update({ fullName: e.target.value })} /></label>
            <label className="text-sm font-medium">Email<input className="input mt-1 bg-slate-50" value={email} readOnly /></label>
            {TEXT_KEYS.map((key) => <EntryField key={key} field={{ key, label: LABELS[key], max: LIMITS[key], kind: key === "summary" ? "area" : undefined }} value={draft[key]} onChange={(v) => update({ [key]: String(v) })} />)}
          </div>
        </Card>
        <Card title="Skills">
          <div className="space-y-3">
            {!draft.skills.length && <Empty text="Add skills to unlock career recommendations." />}
            {draft.skills.map((s, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[2fr_1.5fr_1.5fr_1fr_auto]">
                <input className="input" aria-label="Skill name" placeholder="Skill" maxLength={80} value={s.name} onChange={(e) => setSkill(i, { name: e.target.value })} />
                <select className="input" aria-label="Skill group" value={DOMAINS.includes(s.category) ? s.category : ""} onChange={(e) => setSkill(i, { category: e.target.value })}>
                  <option value="">Group: automatic</option>{DOMAINS.map((d) => <option key={d}>{d}</option>)}
                </select>
                <select className="input" aria-label="Proficiency" value={s.level ?? ""} onChange={(e) => setSkill(i, { level: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Level not stated</option><option value="1">Beginner</option><option value="2">Intermediate</option><option value="3">Advanced</option><option value="4">Expert</option>
                </select>
                <input className="input" aria-label="Years" placeholder="Years" type="number" min={0} max={60} step={0.5} value={s.years ?? ""} onChange={(e) => setSkill(i, { years: e.target.value === "" ? null : Number(e.target.value) })} />
                <button className="btn-secondary px-3" aria-label={`Remove ${s.name || "skill"}`} onClick={() => update({ skills: draft.skills.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>
              </div>
            ))}
            <button className="btn-secondary" onClick={() => update({ skills: [...draft.skills, { name: "", category: "", level: null, years: null }] })}><Plus size={16} />Add skill</button>
          </div>
        </Card>
        <Card title="Interests">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Interests (comma separated)<div className="mt-1"><ListInput label="Interests" value={draft.interests} onChange={(interests) => update({ interests })} /></div></label>
            <label className="text-sm font-medium">Preferred domains (comma separated)<div className="mt-1"><ListInput label="Preferred domains" value={draft.preferredDomains} onChange={(preferredDomains) => update({ preferredDomains })} /></div></label>
          </div>
        </Card>
        {SECTIONS.map(({ key, title, fields }) => {
          const rows = draft[key];
          const replace = (next: Item[]) => update({ [key]: next });
          return (
            <Card key={key} title={title}>
              <div className="space-y-3">
                {!rows.length && <Empty text="Nothing added yet. This section is optional." />}
                {rows.map((row, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 p-3">
                    <div className="grid gap-3 sm:grid-cols-2">{fields.map((f) => <EntryField key={f.key} field={f} value={row[f.key] ?? ""} onChange={(v) => replace(rows.map((r, n) => (n === i ? { ...r, [f.key]: v } : r)))} />)}</div>
                    <button className="btn-secondary mt-3" onClick={() => replace(rows.filter((_, n) => n !== i))}><Trash2 size={16} />Remove</button>
                  </div>
                ))}
                <button className="btn-secondary" onClick={() => replace([...rows, Object.fromEntries(fields.map((f) => [f.key, f.kind === "list" || f.kind === "lines" ? [] : ""]))])}><Plus size={16} />Add entry</button>
              </div>
            </Card>
          );
        })}
      </>
      <div className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-200 bg-white p-3 lg:left-72">
        <p role="status" className={`min-w-0 flex-1 text-sm ${save.isError ? "text-red-600" : "text-slate-500"}`}>{save.isError ? errorMessage(save.error) : save.isSuccess ? "Profile saved." : dirty ? "Unsaved changes" : ""}</p>
        <button className="btn-primary" disabled={!dirty || save.isPending} onClick={submit}>{save.isPending ? "Saving" : "Save profile"}</button>
      </div>
    </div>
  );
}
