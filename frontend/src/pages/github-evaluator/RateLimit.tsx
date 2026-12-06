import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";

interface Limit { token: boolean; limit: number; remaining: number; reset: number; per_repository: number }

export function RateLimit() {
  const query = useQuery({ queryKey: ["github-limit"], retry: false, queryFn: async () => (await api.get<Limit>("/github/limit")).data });
  const d = query.data;
  if (!d) return null;
  const low = d.remaining < d.per_repository;
  return (
    <div className={`rounded-xl p-3 text-sm ${low ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-600"}`}>
      <p>GitHub requests left: <b>{d.remaining}</b> of {d.limit}. Resets at {new Date(d.reset * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. A new evaluation uses up to about {d.per_repository}.</p>
      {!d.token && <p className="mt-1">To evaluate many repositories, add a free GitHub token: put <code>GITHUB_TOKEN=your_token</code> in <code>ai-service/.env</code> and restart.</p>}
    </div>
  );
}
