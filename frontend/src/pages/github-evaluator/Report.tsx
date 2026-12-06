import { FixGuidance, Security } from "./Security";

export interface Finding { file: string; line: number; severity: "high" | "medium" | "low"; message: string; kind?: string; category?: string; cwe?: string }
export interface RepoReport {
  repository: string; overall_score: number; description?: string; pushed_at?: string;
  dimensions: Record<string, { score: number | null; weight: number }>;
  languages: Record<string, number>; technologies: string[]; strengths: string[]; weaknesses: string[]; recommendations: string[];
  checks?: { dimension: string; passed: boolean; points: number; detail: string }[];
  metrics?: { lines_inspected: number; max_complexity: number | null; documented_functions_percent: number | null; comment_percent: number; test_files: number; readme_words: number; high: number; medium: number; low: number };
  findings?: Finding[];
  files?: { path: string; lines: number; max_complexity: number; findings: number }[];
  ai_review?: { model: string; summary: string; discarded: number; points: { file: string; quote: string; comment: string; kind: string }[] } | null;
  inspected: { readme: boolean; file_tree_entries: number; manifests: string[]; source_files: string[]; source_files_total: number };
  coverage_note: string; notes: string[];
  security?: { categories: Record<string, number>; areas_checked: string[]; limit: string };
  dependencies?: { status: string; message: string; vulnerable: { name: string; version: string; ecosystem: string; manifest: string; advisories: string[] }[] };
  activity?: { commits_sampled: number; more_exist: boolean; active_days: number; authors: number; first: string; last: string };
  duplicates?: { first: string; second: string }[];
}
const NAMES: Record<string, [string, string]> = {
  security: ["Security", "Pattern findings and known dependency advisories."],
  documentation: ["Documentation quality", "README content, setup and usage notes, licence."],
  organization: ["Code organization", "Source grouped into folders and ignore rules."],
  technology: ["Technology usage", "Number of technologies detected, up to four. It measures breadth, not skill."],
  structure: ["Project structure", "Dependency manifests and no committed dependency folders or secrets files."],
  implementation: ["Implementation evidence", "Amount of source code. It does not judge correctness."],
  maintainability: ["Maintainability", "Tests, CI and density of static analysis findings."],
};
const SEVERITY = { high: "bg-red-50 text-red-700", medium: "bg-amber-50 text-amber-800", low: "bg-slate-100 text-slate-600" };
const tone = (v: number) => (v >= 75 ? "#10b981" : v >= 50 ? "#6366f1" : "#f59e0b");

const Points = ({ title, items, empty }: { title: string; items: string[]; empty: string }) => (
  <section className="card min-w-0"><h3 className="mb-3 font-semibold">{title}</h3>
    {items.length ? <ul className="list-disc space-y-1.5 pl-4 text-sm text-slate-700">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-sm text-slate-500">{empty}</p>}</section>
);

export function Report({ report: r }: { report: RepoReport }) {
  const total = Object.values(r.languages).reduce((a, b) => a + b, 0);
  const m = r.metrics;
  const stats: [string, string | number][] = m ? [["Lines inspected", m.lines_inspected], ["Highest complexity", m.max_complexity ?? "n/a"], ["Documented functions", m.documented_functions_percent === null ? "n/a" : `${m.documented_functions_percent}%`], ["Comment lines", `${m.comment_percent}%`], ["Test files", m.test_files], ["README words", m.readme_words]] : [];
  return (
    <div className="space-y-4">
      <section className="card flex flex-col items-center gap-5 sm:flex-row">
        <div role="img" aria-label={`Overall score ${r.overall_score} out of 100`} className="grid h-32 w-32 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${tone(r.overall_score)} ${r.overall_score * 3.6}deg, #f1f5f9 0deg)` }}>
          <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center"><span><b className="block text-3xl">{r.overall_score}</b><span className="text-xs text-slate-500">out of 100</span></span></div>
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <h2 className="break-words text-xl font-bold"><a className="hover:underline" href={`https://github.com/${r.repository}`} target="_blank" rel="noreferrer">{r.repository}</a></h2>
          {r.description && <p className="text-sm text-slate-600">{r.description}</p>}
          <p className="mt-2 text-sm text-slate-500">{r.coverage_note}</p>
          {r.pushed_at && <p className="text-xs text-slate-400">Last push: {new Date(r.pushed_at).toLocaleDateString()}</p>}
        </div>
      </section>
      <section className="card"><h3 className="mb-4 font-semibold">Evaluation rubric</h3>
        <div className="grid gap-4 md:grid-cols-2">{Object.entries(r.dimensions).map(([key, d]) => (
          <div key={key} className="rounded-xl border border-slate-200 p-3">
            <p className="flex justify-between gap-2 text-sm font-semibold"><span>{NAMES[key]?.[0] ?? key}</span><span>{d.score === null ? "Not scored" : d.score}</span></p>
            <div className="my-2 h-2 rounded-full bg-slate-100">{d.score !== null && <div className="h-2 rounded-full" style={{ width: `${d.score}%`, background: tone(d.score) }} />}</div>
            <p className="text-xs text-slate-500">{NAMES[key]?.[1]} Weight {Math.round(d.weight * 100)}%.</p>
            <ul className="mt-2 space-y-1 text-xs">{r.checks?.filter((c) => c.dimension === key).map((c, i) => <li key={i} className={c.passed ? "text-emerald-700" : "text-amber-800"}>{c.passed ? "✓" : "✗"} {c.detail} ({c.points} points)</li>)}</ul>
          </div>))}</div>
      </section>
      {stats.length > 0 && <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{stats.map(([label, value]) => <div key={label} className="card p-4"><p className="text-xl font-bold">{value}</p><p className="text-xs text-slate-500">{label}</p></div>)}</section>}
      <section className="card"><h3 className="mb-3 font-semibold">Technologies and languages</h3>
        <ul className="mb-4 flex flex-wrap gap-2">{r.technologies.map((t) => <li key={t} className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">{t}</li>)}{!r.technologies.length && <li className="text-sm text-slate-500">None detected.</li>}</ul>
        {total > 0 && <ul className="space-y-2">{Object.entries(r.languages).map(([name, bytes]) => <li key={name} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-2 text-xs"><span className="truncate">{name}</span><span className="h-2 rounded-full bg-slate-100"><span className="block h-2 rounded-full bg-brand-500" style={{ width: `${(100 * bytes) / total}%` }} /></span><span className="text-right text-slate-500">{((100 * bytes) / total).toFixed(1)}%</span></li>)}</ul>}
      </section>
      <div className="grid gap-4 lg:grid-cols-3"><Points title="Strengths" items={r.strengths} empty="No strengths detected by the checks." /><Points title="Weaknesses" items={r.weaknesses} empty="No weaknesses detected by the checks." /><Points title="How to improve" items={r.recommendations} empty="No recommendations." /></div>
      <FixGuidance />
      <Security report={r} />
      {r.activity && r.activity.commits_sampled > 0 && <section className="card"><h3 className="mb-2 font-semibold">Development activity</h3>
        <p className="text-sm text-slate-700">{r.activity.commits_sampled}{r.activity.more_exist ? " or more" : ""} commits on {r.activity.active_days} different days by {r.activity.authors} author name(s), from {r.activity.first} to {r.activity.last}{r.activity.more_exist ? " (latest 100 commits)" : ""}. Not part of the score.</p></section>}
      {r.duplicates && r.duplicates.length > 0 && <section className="card"><h3 className="mb-2 font-semibold">Repeated code blocks</h3><ul className="space-y-1 break-all text-xs text-slate-600">{r.duplicates.map((d, i) => <li key={i}>{d.first} repeats at {d.second}</li>)}</ul></section>}
      {r.findings && <section className="card"><h3 className="mb-1 font-semibold">All code findings</h3>
        <p className="mb-3 text-xs text-slate-500">{m ? `${m.high} high, ${m.medium} medium, ${m.low} low. ` : ""}Automated checks can raise false alarms, so confirm each one.</p>
        {r.findings.length ? <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">{r.findings.map((f, i) => <li key={i} className="flex gap-3 py-2 text-sm"><span className={`h-fit shrink-0 rounded-full px-2 text-xs font-semibold capitalize ${SEVERITY[f.severity]}`}>{f.severity}</span><span className="min-w-0"><span className="block">{f.message}</span><span className="block break-all text-xs text-slate-500">{f.file}{f.line ? `, line ${f.line}` : ""}</span></span></li>)}</ul> : <p className="text-sm text-slate-500">No issues found in the inspected files.</p>}
      </section>}
      {r.ai_review && <section className="card border-violet-200"><h3 className="font-semibold">Local AI review</h3>
        <p className="mb-3 text-xs text-slate-500">Model {r.ai_review.model}. Opinion only; it does not change the score. {r.ai_review.discarded} unsupported comment(s) were discarded.</p>
        {r.ai_review.summary && <p className="mb-3 text-sm">{r.ai_review.summary}</p>}
        <ul className="space-y-3">{r.ai_review.points.map((p, i) => <li key={i} className="rounded-xl border border-slate-200 p-3 text-sm"><p><b className="capitalize">{p.kind}:</b> {p.comment}</p><pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs">{p.quote}</pre><p className="mt-1 break-all text-xs text-slate-500">{p.file}</p></li>)}</ul>
      </section>}
      <details className="card text-sm"><summary className="cursor-pointer font-semibold">What was actually inspected</summary>
        <p className="mt-3">README: {r.inspected.readme ? "yes" : "no"}. File names: {r.inspected.file_tree_entries}. Manifests: {r.inspected.manifests.join(", ") || "none"}.</p>
        <ul className="mt-2 space-y-1 text-xs text-slate-600">{r.inspected.source_files.map((p) => { const f = r.files?.find((x) => x.path === p); return <li key={p} className="break-all">{p}{f ? ` (${f.lines} lines, ${f.findings} findings)` : ""}</li>; })}</ul>
        {r.notes.map((n) => <p key={n} className="mt-2 text-amber-800">{n}</p>)}
      </details>
    </div>
  );
}
