import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, Skeleton } from "../../components/common";
import { Report, type RepoReport } from "./Report";
import { RateLimit } from "./RateLimit";

interface Summary { _id: string; repository: string; overallScore: number; createdAt: string }
interface Evaluation { _id: string; report: RepoReport }
const URL_PATTERN = /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/?$/;

export function GithubEvaluator() {
  const client = useQueryClient();
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const history = useQuery({ queryKey: ["github", page], queryFn: async () => (await api.get<{ items: Summary[]; total: number; limit: number }>("/github/history", { params: { page } })).data });
  const current = selected ?? history.data?.items[0]?._id ?? null;
  const detail = useQuery({ queryKey: ["github-report", current], enabled: Boolean(current), queryFn: async () => (await api.get<{ evaluation: Evaluation }>(`/github/${current}`)).data.evaluation });
  const evaluate = useMutation({ mutationFn: async (target: string) => (await api.post<{ evaluation: Evaluation }>("/github/evaluate", { url: target })).data.evaluation,
    onSettled: () => client.invalidateQueries({ queryKey: ["github-limit"] }),
    onSuccess: async (e) => { client.setQueryData(["github-report", e._id], e); setSelected(e._id); setPage(1); await Promise.all([client.invalidateQueries({ queryKey: ["github"] }), client.invalidateQueries({ queryKey: ["overview"] })]); } });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const target = url.trim();
    if (!URL_PATTERN.test(target)) return setInvalid("Enter a URL like https://github.com/owner/repository");
    setInvalid(""); evaluate.mutate(target);
  };
  const problem = invalid || (evaluate.error && errorMessage(evaluate.error));
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">GitHub & Project Evaluator</h1><p className="text-sm text-slate-500">Evaluate a public repository. Its code is read and analyzed, never executed.</p></div>
      <form onSubmit={submit} noValidate className="card flex flex-col gap-3 sm:flex-row">
        <input className="input" type="url" aria-label="Repository URL" placeholder="https://github.com/owner/repository" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={evaluate.isPending}><Search size={16} />{evaluate.isPending ? "Analyzing" : "Evaluate"}</button>
      </form>
      <RateLimit />
      {problem && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{problem}</p>}
      {evaluate.isPending || (current && detail.isPending) ? <div role="status" aria-label="Analyzing repository" className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-64" /><Skeleton className="h-40" /></div>
        : detail.isError ? <p role="alert" className="card text-sm text-red-600">{errorMessage(detail.error)}</p>
        : detail.data ? <Report report={detail.data.report} /> : <Empty text="No evaluations yet. Paste a public repository URL above." />}
      <Card title="Evaluation history">
        {history.isPending ? <Skeleton className="h-20" /> : history.isError ? <p role="alert" className="text-sm text-red-600">{errorMessage(history.error)}</p> : !history.data.items.length ? <Empty text="Nothing saved yet." /> : (<>
          <ul className="space-y-2">{history.data.items.map((h) => <li key={h._id}><button aria-pressed={h._id === current} onClick={() => setSelected(h._id)} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm ${h._id === current ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.repository}</span><span className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleString()}</span></span><b>{h.overallScore}</b></button></li>)}</ul>
          {history.data.total > history.data.limit && <div className="mt-3 flex gap-2"><button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</button><button className="btn-secondary" disabled={page * history.data.limit >= history.data.total} onClick={() => setPage(page + 1)}>Older</button></div>}
        </>)}
      </Card>
    </div>
  );
}
