import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../services/api";
import { Skeleton } from "../../components/common";

interface Role { name: string; description: string; required: string[] }

export function AllRoles({ selected, onToggle }: { selected: string[]; onToggle(role: string): void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = useQuery({ queryKey: ["all-roles"], enabled: open, queryFn: async () => (await api.get<{ roles: Role[] }>("/career/roles")).data.roles });
  const term = search.trim().toLowerCase();
  const shown = (query.data ?? []).filter((r) => `${r.name} ${r.description} ${r.required.join(" ")}`.toLowerCase().includes(term));
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">All career roles</h2><p className="text-sm text-slate-500">Pick any role, even one that was not recommended. Up to 12.</p></div>
        <button className="btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide roles" : "Browse all roles"}</button></div>
      {open && (<div className="mt-4 space-y-3">
        <input className="input" aria-label="Search roles" placeholder="Search by role or skill" value={search} onChange={(e) => setSearch(e.target.value)} />
        {query.isPending ? <Skeleton className="h-40" /> : query.isError ? <p role="alert" className="text-sm text-red-600">{errorMessage(query.error)}</p> : (
          <ul className="grid max-h-96 gap-2 overflow-y-auto md:grid-cols-2">{shown.map((r) => (
            <li key={r.name}><label className="flex h-full cursor-pointer gap-3 rounded-xl border border-slate-200 p-3">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={selected.includes(r.name)} disabled={!selected.includes(r.name) && selected.length >= 12} onChange={() => onToggle(r.name)} />
              <span className="min-w-0"><span className="block text-sm font-semibold">{r.name}</span><span className="block text-xs text-slate-600">{r.description}</span><span className="mt-1 block text-xs text-slate-400">{r.required.join(", ")}</span></span></label></li>))}
            {!shown.length && <li className="text-sm text-slate-500">No roles match your search.</li>}</ul>)}
      </div>)}
    </section>
  );
}
