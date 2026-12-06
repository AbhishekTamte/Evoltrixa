import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { arrange, startOfDay, type Task } from "./taskStatus";

/** Re-evaluates statuses every 30 seconds, so deadlines and the midnight reset apply without reloading. */
export function useTasks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
  const since = startOfDay(now).toISOString();
  const query = useQuery({ queryKey: ["tasks", since], queryFn: async () => (await api.get<{ items: Task[] }>("/dashboard/tasks", { params: { since } })).data.items });
  return { query, now, tasks: arrange(query.data ?? [], now) };
}
