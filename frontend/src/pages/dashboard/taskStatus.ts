export interface Task { _id: string; title: string; body?: string; dueAt?: string | null; readAt?: string | null }
export type Status = "critical" | "overdue" | "pending" | "done";
export const CRITICAL_HOURS = 24;

export function startOfDay(now: Date): Date { return new Date(now.getFullYear(), now.getMonth(), now.getDate()); }

export function statusOf(task: Task, now: Date): Status {
  if (task.readAt) return "done";
  if (!task.dueAt) return "pending";
  const left = new Date(task.dueAt).getTime() - now.getTime();
  return left < 0 ? "overdue" : left <= CRITICAL_HOURS * 3600_000 ? "critical" : "pending";
}

const ORDER: Status[] = ["overdue", "critical", "pending", "done"];
/** Completed tasks disappear at the next local midnight. Most urgent first. */
export function arrange(tasks: Task[], now: Date): Task[] {
  const due = (t: Task) => (t.dueAt ? new Date(t.dueAt).getTime() : Number.MAX_SAFE_INTEGER);
  return tasks.filter((t) => !t.readAt || new Date(t.readAt) >= startOfDay(now))
    .sort((a, b) => ORDER.indexOf(statusOf(a, now)) - ORDER.indexOf(statusOf(b, now)) || due(a) - due(b));
}

/** Value for a datetime-local input, in local time. */
export function toInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
