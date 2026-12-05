import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, RefreshCw, X } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, PageSkeleton, Skeleton } from "../../components/common";
import { AllRoles } from "./AllRoles";
import { RoleCard, type Recommendation } from "./RoleCard";

interface Result { status: string; message?: string; similarity_method?: string; recommendations: Recommendation[] }
interface Saved { result: Result | null; generatedAt: string | null; roles: string[] }

export function CareerDiscovery() {
  const query = useQuery({ queryKey: ["career"], refetchOnWindowFocus: false, gcTime: 0, queryFn: async (): Promise<Saved> => {
    const [r, p] = await Promise.all([api.get<{ result: Result | null; generatedAt: string | null }>("/career/recommendations"), api.get<{ roles: string[] }>("/career/preferences")]);
    return { ...r.data, roles: p.data.roles };
  } });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(query.error)}</p><button className="btn-primary" onClick={() => query.refetch()}>Try again</button></div>;
  return <Discovery saved={query.data} />;
}

function Discovery({ saved }: { saved: Saved }) {
  const client = useQueryClient();
  const [result, setResult] = useState(saved.result);
  const [stored, setStored] = useState(saved.roles);
  const [roles, setRoles] = useState(saved.roles);
  const recommend = useMutation({ mutationFn: async () => (await api.post<{ result: Result }>("/career/recommend")).data.result,
    onSuccess: (r) => { setResult(r); return client.invalidateQueries({ queryKey: ["overview"] }); } });
  const save = useMutation({ mutationFn: async (next: string[]) => (await api.post<{ roles: string[] }>("/career/preferences", { roles: next })).data.roles,
    onSuccess: (r) => { setStored(r); return client.invalidateQueries({ queryKey: ["overview"] }); } });
  const dirty = roles.join("|") !== stored.join("|");
  const change = (next: string[]) => { setRoles(next); save.reset(); };
  const toggle = (role: string) => change(roles.includes(role) ? roles.filter((r) => r !== role) : [...roles, role].slice(0, 12));
  const move = (i: number, by: number) => { const next = [...roles]; [next[i], next[i + by]] = [next[i + by], next[i]]; change(next); };
  const problem = recommend.error ?? save.error;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-2xl font-bold">Career Role Discovery</h1><p className="text-sm text-slate-500">Recommendations from your saved profile. Refresh after you change it.</p></div>
        <button className="btn-primary" disabled={recommend.isPending} onClick={() => recommend.mutate()}><RefreshCw size={16} />{result ? "Refresh recommendations" : "Get recommendations"}</button>
      </div>
      {problem && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage(problem)}</p>}
      <Card title="Your prioritized roles">
        {roles.length ? <ol className="space-y-2">{roles.map((r, i) => (
          <li key={r} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{i + 1}</span><span className="min-w-0 flex-1 text-sm font-medium">{r}</span>
            <button className="btn-secondary px-3" aria-label={`Move ${r} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button className="btn-secondary px-3" aria-label={`Move ${r} down`} disabled={i === roles.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            <button className="btn-secondary px-3" aria-label={`Remove ${r}`} onClick={() => toggle(r)}><X size={16} /></button>
          </li>))}</ol> : <Empty text="Select roles from your recommendations. The first one has the highest priority." />}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate(roles)}>{save.isPending ? "Saving" : "Save priorities"}</button>
          {!dirty && stored.length > 0 && <Link className="btn-secondary" to="/skill-gap">Analyze skill gaps</Link>}
          <span role="status" className="text-sm text-slate-500">{dirty ? "Unsaved changes" : save.isSuccess ? "Priorities saved." : ""}</span>
        </div>
      </Card>
      <AllRoles selected={roles} onToggle={toggle} />
      {recommend.isPending ? <div role="status" aria-label="Finding roles" className="grid gap-4 lg:grid-cols-2">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-80" />)}</div>
        : !result ? <Empty text="No recommendations yet. Add skills or interests to your profile, then select Get recommendations." />
        : !result.recommendations.length ? <div className="card"><p className="mb-3 text-sm">{result.message ?? "No matching roles yet. Add more skills or interests."}</p><Link className="btn-primary" to="/profile">Update profile</Link></div>
        : <>
          <p className="text-xs text-slate-500">Scores are a project rubric, not a prediction. Text similarity method: {result.similarity_method}.</p>
          <div className="grid items-start gap-4 lg:grid-cols-2">{result.recommendations.map((item) => <RoleCard key={item.role} item={item} rank={roles.indexOf(item.role) + 1} onToggle={() => toggle(item.role)} />)}</div>
        </>}
    </div>
  );
}
