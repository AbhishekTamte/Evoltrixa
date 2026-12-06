import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, Skeleton } from "../../components/common";
import { statusOf, toInput, type Status, type Task } from "./taskStatus";
import type { useTasks } from "./useTasks";

const BADGE: Record<Status, [string, string]> = { overdue: ["Not done", "bg-red-100 text-red-800"], critical: ["Critical", "bg-orange-100 text-orange-800"], pending: ["Pending", "bg-indigo-50 text-indigo-700"], done: ["Done", "bg-emerald-100 text-emerald-800"] };
const EMPTY = { title: "", body: "", due: "" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function Tasks({ state }: { state: ReturnType<typeof useTasks> }) {
  const { query, now, tasks } = state;
  const client = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["tasks"] });
  const reset = () => { setForm(EMPTY); setEditing(null); };
  const save = useMutation({
    mutationFn: () => { const body = { title: form.title, body: form.body, dueAt: form.due ? new Date(form.due).toISOString() : null };
      return editing ? api.patch(`/dashboard/tasks/${editing}`, body) : api.post("/dashboard/tasks", body); },
    onSuccess: () => { reset(); return refresh(); },
  });
  const toggle = useMutation({ mutationFn: (t: Task) => api.patch(`/dashboard/tasks/${t._id}`, { done: !t.readAt }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.delete(`/dashboard/tasks/${id}`), onSuccess: () => { reset(); return refresh(); } });
  const submit = (e: FormEvent) => { e.preventDefault(); if (form.title.trim()) save.mutate(); };
  const failure = save.error ?? toggle.error ?? remove.error;
  const count = (s: Status) => tasks.filter((t) => statusOf(t, now) === s).length;
  return (
    <Card title="Tasks and reminders">
      <form onSubmit={submit} className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem]">
        <input className="input" aria-label="Task title" placeholder={editing ? "Edit task" : "What needs doing?"} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input className="input" aria-label="Due date and time" type="datetime-local" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
        <textarea className="input min-h-16 py-2 sm:col-span-2" aria-label="Description" placeholder="Description (optional)" maxLength={1000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={save.isPending || !form.title.trim()}>{editing ? "Save task" : "Add task"}</button>{editing && <button type="button" className="btn-secondary" onClick={reset}>Cancel</button>}</div>
      </form>
      <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">{(["overdue", "critical", "pending", "done"] as const).map((s) => <span key={s} className={`rounded-full px-2.5 py-1 ${BADGE[s][1]}`}>{BADGE[s][0]}: {count(s)}</span>)}</div>
      {failure && <p role="alert" className="mb-2 text-sm text-red-600">{errorMessage(failure)}</p>}
      {query.isPending ? <Skeleton className="h-20" /> : query.isError ? <p role="alert" className="text-sm text-red-600">{errorMessage(query.error)}</p> : tasks.length ? (
        <ul className="max-h-96 space-y-2 overflow-y-auto">{tasks.map((t) => { const status = statusOf(t, now); return (
          <li key={t._id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
            <button aria-label={t.readAt ? `Reopen ${t.title}` : `Mark ${t.title} done`} className="btn-secondary px-3" disabled={toggle.isPending} onClick={() => toggle.mutate(t)}>{t.readAt ? <RotateCcw size={16} /> : <Check size={16} />}</button>
            <div className="min-w-0 flex-1">
              <p className={`break-words text-sm font-semibold ${status === "done" ? "text-slate-400 line-through" : ""}`}>{t.title}</p>
              {t.body && <p className="whitespace-pre-line break-words text-sm text-slate-600">{t.body}</p>}
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span className={`rounded-full px-2 py-0.5 font-semibold ${BADGE[status][1]}`}>{BADGE[status][0]}</span>{t.dueAt ? `Due ${when(t.dueAt)}` : "No deadline"}</p>
            </div>
            <button aria-label={`Edit ${t.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => { setEditing(t._id); setForm({ title: t.title, body: t.body ?? "", due: toInput(t.dueAt) }); }}><Pencil size={16} /></button>
            <button aria-label={`Delete ${t.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) remove.mutate(t._id); }}><Trash2 size={16} /></button>
          </li>); })}</ul>
      ) : <Empty text="No tasks. Add one above." />}
      <p className="mt-3 text-xs text-slate-500">Due within 24 hours counts as critical. Completed tasks stay until midnight.</p>
    </Card>
  );
}
