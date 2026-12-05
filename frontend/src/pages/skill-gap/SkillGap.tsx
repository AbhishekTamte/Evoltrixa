import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Target } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton, Skeleton } from "../../components/common";
import { GapReport, type GapResult } from "./GapReport";

interface Analysis { _id: string; roles: string[]; result: GapResult; createdAt: string }

export function SkillGap() {
  const client = useQueryClient();
  const [chosen, setChosen] = useState<string | null>(null);
  const data = useQuery({ queryKey: ["skill-gap"], queryFn: async () => {
    const [p, h] = await Promise.all([api.get<{ roles: string[] }>("/career/preferences"), api.get<{ items: Analysis[] }>("/skill-gap/history")]);
    return { roles: p.data.roles, history: h.data.items };
  } });
  const analyze = useMutation({ mutationFn: () => api.post("/skill-gap/analyze"), onSuccess: async () => { setChosen(null); await Promise.all([client.invalidateQueries({ queryKey: ["skill-gap"] }), client.invalidateQueries({ queryKey: ["overview"] })]); } });
  if (data.isPending) return <PageSkeleton />;
  if (data.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(data.error)}</p><button className="btn-primary" onClick={() => data.refetch()}>Try again</button></div>;
  const { roles, history } = data.data;
  const shown = history.find((a) => a._id === chosen) ?? history[0];
  const outdated = history[0] && history[0].roles.join("|") !== roles.join("|");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-2xl font-bold">Skill Gap Analyzer</h1><p className="text-sm text-slate-500">{roles.length ? `Selected roles: ${roles.join(", ")}` : "No career roles selected."}</p></div>
        {roles.length ? <button className="btn-primary" disabled={analyze.isPending} onClick={() => analyze.mutate()}><Target size={16} />{history.length ? "Reanalyze" : "Analyze my skills"}</button>
          : <Link className="btn-primary" to="/careers">Choose career roles</Link>}
      </div>
      {analyze.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(analyze.error)}</p>}
      {outdated && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Your selected roles changed since the latest analysis. Reanalyze to update it.</p>}
      {analyze.isPending ? <div role="status" aria-label="Analyzing" className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-80" /></div>
        : shown ? <GapReport key={shown._id} result={shown.result} /> : <Empty text="No analysis yet. Select roles, then run your first analysis." />}
      {history.length > 1 && <Card title="Previous analyses"><ul className="space-y-2">{history.map((a) => (
        <li key={a._id}><button aria-pressed={a._id === shown?._id} onClick={() => setChosen(a._id)} className={`w-full rounded-xl border p-3 text-left text-sm ${a._id === shown?._id ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>{new Date(a.createdAt).toLocaleString()}<span className="block text-slate-500">{a.roles.join(", ")}</span></button></li>))}</ul></Card>}
    </div>
  );
}
