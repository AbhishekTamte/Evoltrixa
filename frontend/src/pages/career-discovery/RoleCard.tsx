export interface Recommendation {
  role: string; description: string; score: number;
  breakdown: Record<string, { value: number; weight: number }>;
  reasons: string[]; skills_possessed: { skill: string; source: "explicit" | "inferred" }[];
  skills_required: string[]; skills_preferred: string[];
}
const FACTORS: Record<string, string> = { required_skills: "Required skills", preferred_skills: "Preferred skills", text_similarity: "Profile text similarity", interests: "Interests", education: "Education", experience_evidence: "Project and experience evidence" };

export function RoleCard({ item, rank, onToggle }: { item: Recommendation; rank: number; onToggle(): void }) {
  const have = new Map(item.skills_possessed.map((s) => [s.skill, s.source]));
  const chip = (skill: string) => {
    const source = have.get(skill);
    const style = source === "explicit" ? "bg-emerald-50 text-emerald-800" : source ? "bg-amber-50 text-amber-800" : "border border-slate-200 text-slate-600";
    return <li key={skill} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${style}`}>{skill}{source === "inferred" ? " (inferred)" : ""}</li>;
  };
  return (
    <article className={`card flex min-w-0 flex-col gap-4 ${rank ? "border-brand-500 ring-2 ring-brand-100" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="font-semibold">{item.role}</h3><p className="text-sm text-slate-600">{item.description}</p></div>
        <div className="shrink-0 text-right"><p className="text-2xl font-bold text-brand-600">{item.score}</p><p className="text-xs text-slate-500">out of 100</p></div>
      </div>
      <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${item.score}%` }} /></div>
      <ul className="list-disc space-y-1 pl-4 text-sm text-slate-700">{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <div><p className="mb-2 text-xs font-bold uppercase text-slate-500">Required skills</p><ul className="flex flex-wrap gap-2">{item.skills_required.map(chip)}</ul></div>
      <div><p className="mb-2 text-xs font-bold uppercase text-slate-500">Preferred skills</p><ul className="flex flex-wrap gap-2">{item.skills_preferred.map(chip)}</ul></div>
      <details className="text-sm"><summary className="cursor-pointer font-medium">How this score was calculated</summary>
        <ul className="mt-2 space-y-1 text-slate-600">{Object.entries(item.breakdown).map(([key, b]) => <li key={key} className="flex justify-between gap-3"><span>{FACTORS[key] ?? key}</span><span>{(b.value * b.weight * 100).toFixed(1)} / {Math.round(b.weight * 100)}</span></li>)}</ul>
      </details>
      <button className={`mt-auto ${rank ? "btn-secondary" : "btn-primary"}`} aria-pressed={rank > 0} onClick={onToggle}>{rank ? `Selected as priority ${rank}. Remove` : "Select this role"}</button>
    </article>
  );
}
