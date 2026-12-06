import { useState } from "react";

type Status = "matched" | "partial" | "missing";
export interface GapResult {
  roles: { role: string; coverage: number; verdict?: string; core_missing?: string[]; skills: { skill: string; core?: boolean; kind: string; status: Status; explanation: string }[] }[];
  common_skills: { skill: string; roles: string[] }[];
  priorities: { skill: string; status: Status; roles: string[]; priority: "high" | "medium" | "low"; recommendation: string }[];
}
const STYLE: Record<string, string> = { matched: "bg-emerald-50 text-emerald-800", partial: "bg-amber-50 text-amber-800", missing: "bg-red-50 text-red-700", high: "bg-red-50 text-red-700", medium: "bg-amber-50 text-amber-800", low: "bg-slate-100 text-slate-600" };
const Badge = ({ value }: { value: string }) => <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STYLE[value]}`}>{value}</span>;

export function GapReport({ result }: { result: GapResult }) {
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState<Status | "all">("all");
  const role = result.roles[active] ?? result.roles[0];
  if (!role) return null;
  const count = (s: Status) => role.skills.filter((x) => x.status === s).length;
  const rows = role.skills.filter((s) => filter === "all" || s.status === filter);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{result.roles.map((r, i) => (
        <button key={r.role} aria-pressed={i === active} onClick={() => setActive(i)} className={`card text-left ${i === active ? "border-brand-500 ring-2 ring-brand-100" : ""}`}>
          <span className="flex justify-between gap-2"><span className="font-semibold">{r.role}</span><span className="font-bold text-brand-600">{r.coverage}%</span></span>
          <span className="mt-3 block h-2 rounded-full bg-slate-100"><span className="bar block h-2" style={{ width: `${r.coverage}%` }} /></span>
          {r.verdict && <span className={`mt-2 block text-xs ${r.core_missing?.length ? "text-red-700" : "text-slate-500"}`}>{r.verdict}</span>}
        </button>))}</div>
      <section className="card">
        <h2 className="mb-3 font-semibold">{role.role}: skill comparison</h2>
        <div className="mb-3 flex flex-wrap gap-2">{(["all", "matched", "partial", "missing"] as const).map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)} className={`min-h-11 rounded-xl px-4 text-sm font-medium capitalize ${filter === s ? "bg-brand-600 text-white" : "bg-slate-100"}`}>{s} ({s === "all" ? role.skills.length : count(s)})</button>))}</div>
        <ul className="divide-y divide-slate-100">{rows.map((s) => (
          <li key={s.skill} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
            <span className="text-sm font-medium sm:w-52">{s.skill}<span className="ml-2 text-xs font-normal text-slate-400">{s.core ? "core" : s.kind}</span></span>
            <span className="min-w-0 flex-1 text-sm text-slate-600">{s.explanation}</span><span><Badge value={s.status} /></span>
          </li>))}</ul>
        {!rows.length && <p className="py-3 text-sm text-slate-500">No skills in this group.</p>}
      </section>
      <section className="card"><h2 className="mb-3 font-semibold">Learning priorities</h2>
        {result.priorities.length ? <ol className="space-y-3">{result.priorities.slice(0, 10).map((p) => (
          <li key={p.skill} className="rounded-xl border border-slate-200 p-3"><div className="flex justify-between gap-2"><span className="font-medium">{p.skill}</span><Badge value={p.priority} /></div>
            <p className="mt-1 text-sm text-slate-700">{p.recommendation}</p><p className="mt-1 text-xs text-slate-500">Needed for: {p.roles.join(", ")}</p></li>))}</ol>
          : <p className="text-sm text-slate-500">No gaps found for the selected roles.</p>}
      </section>
      {result.common_skills.length > 0 && <section className="card"><h2 className="mb-3 font-semibold">Skills required by several of your roles</h2>
        <ul className="flex flex-wrap gap-2">{result.common_skills.map((c) => <li key={c.skill} title={c.roles.join(", ")} className="rounded-lg bg-brand-50 px-3 py-1 text-sm text-brand-700">{c.skill} · {c.roles.length} roles</li>)}</ul></section>}
    </div>
  );
}
