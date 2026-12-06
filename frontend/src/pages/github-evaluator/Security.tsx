import type { Finding, RepoReport } from "./Report";

const TONE = { high: "bg-red-50 text-red-700", medium: "bg-amber-50 text-amber-800", low: "bg-slate-100 text-slate-600" };

export function Security({ report: r }: { report: RepoReport }) {
  if (!r.security) return <p className="card text-sm text-slate-500">This evaluation was made before security analysis was added. Evaluate the repository again.</p>;
  const issues = (r.findings ?? []).filter((f: Finding) => f.kind === "security" || f.kind === "secret");
  const categories = Object.keys(r.security.categories);
  const score = r.dimensions.security?.score;
  const deps = r.dependencies;
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Security analysis</h3><p className="text-xs text-slate-500">{r.security.limit}</p></div>
        <p className="text-right"><b className="text-2xl">{score ?? "n/a"}</b><span className="block text-xs text-slate-500">security score</span></p>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">{(["high", "medium", "low"] as const).map((s) => (
        <div key={s} className={`rounded-xl p-3 ${TONE[s]}`}><p className="text-xl font-bold">{issues.filter((f) => f.severity === s).length}</p><p className="text-xs capitalize">{s}</p></div>))}</div>
      {categories.length ? categories.map((c) => (
        <details key={c} open className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold">{c} ({r.security!.categories[c]})</summary>
          <ul className="mt-2 divide-y divide-slate-100">{issues.filter((f) => f.category === c).map((f, i) => (
            <li key={i} className="flex gap-3 py-2 text-sm"><span className={`h-fit shrink-0 rounded-full px-2 text-xs font-semibold capitalize ${TONE[f.severity]}`}>{f.severity}</span>
              <span className="min-w-0"><span className="block">{f.message}</span><span className="block break-all text-xs text-slate-500">{f.file}{f.line ? `, line ${f.line}` : ""}{f.cwe ? ` · ${f.cwe}` : ""}</span></span></li>))}</ul>
        </details>)) : <p className="rounded-xl bg-slate-50 p-3 text-sm">No security patterns matched in the inspected files.</p>}
      {deps && (<div><h4 className="mb-1 text-sm font-semibold">Dependencies</h4>
        <p className={`text-sm ${deps.status === "unavailable" ? "text-amber-800" : "text-slate-600"}`}>{deps.message}</p>
        <ul className="mt-2 space-y-2">{deps.vulnerable.map((d) => (
          <li key={`${d.name}${d.version}`} className="rounded-xl border border-red-100 p-3 text-sm"><b>{d.name} {d.version}</b> <span className="text-slate-500">({d.ecosystem}, {d.manifest})</span>
            <span className="mt-1 flex flex-wrap gap-2">{d.advisories.map((a) => <a key={a} className="text-xs text-brand-600 underline" href={`https://osv.dev/vulnerability/${encodeURIComponent(a)}`} target="_blank" rel="noreferrer">{a}</a>)}</span></li>))}</ul>
      </div>)}
      <details className="text-sm"><summary className="cursor-pointer font-medium">Areas checked</summary><ul className="mt-2 list-disc pl-5 text-slate-600">{r.security.areas_checked.map((a) => <li key={a}>{a}</li>)}</ul></details>
    </section>
  );
}

export const FixGuidance = () => (
  <section aria-disabled="true" className="card border-dashed">
    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Coming Soon</span>
    <h3 className="mt-3 font-semibold">Detailed fix guidance</h3>
    <p className="text-sm text-slate-600">Step-by-step fixes with corrected code examples for each finding will be added later.</p>
    <button className="btn-secondary mt-3" disabled>View detailed fixes</button>
  </section>
);
