import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Card, Empty, Skeleton } from "../../components/common";

interface Stored { _id: string; originalName: string; kind?: "uploaded" | "generated"; size?: number; createdAt: string }

async function download(r: Stored) {
  const blob = (await api.get<Blob>(`/profile/resumes/${r._id}/file`, { responseType: "blob" })).data;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: r.originalName });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ResumeDrive() {
  const client = useQueryClient();
  const [problem, setProblem] = useState("");
  const resumes = useQuery({ queryKey: ["resumes"], queryFn: async () => (await api.get<{ resumes: Stored[] }>("/profile/resumes")).data.resumes });
  const refresh = () => client.invalidateQueries({ queryKey: ["resumes"] });
  const upload = useMutation({ mutationFn: (file: File) => { const form = new FormData(); form.append("resume", file); return api.post("/profile/resume-upload", form); }, onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.delete(`/profile/resumes/${id}`), onSuccess: refresh });
  const get = useMutation({ mutationFn: download });
  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) return setProblem("Choose a PDF or DOCX file.");
    if (file.size > 5 * 1024 * 1024) return setProblem("The file is larger than 5 MB.");
    setProblem(""); upload.mutate(file);
  };
  const error = upload.error ?? remove.error ?? get.error;
  const failure = problem || (error && errorMessage(error));
  const group = (title: string, rows: Stored[], empty: string) => (
    <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h3>
      {rows.length ? <ul className="space-y-2">{rows.map((r) => (
        <li key={r._id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2">
          <FileText size={18} className="shrink-0 text-brand-600" />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{r.originalName}</p>
            <p className="text-xs text-slate-500">{new Date(r.createdAt).toLocaleDateString()}{r.size ? ` · ${Math.ceil(r.size / 1024)} KB` : ""}</p></div>
          <button className="btn-secondary px-3" aria-label={`Download ${r.originalName}`} disabled={get.isPending} onClick={() => get.mutate(r)}><Download size={16} /></button>
          <button className="btn-secondary px-3" aria-label={`Delete ${r.originalName}`} disabled={remove.isPending} onClick={() => { if (window.confirm(`Delete ${r.originalName}?`)) remove.mutate(r._id); }}><Trash2 size={16} /></button>
        </li>))}</ul> : <Empty text={empty} />}
    </div>
  );
  return (
    <Card title="Resume drive" className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="btn-secondary cursor-pointer"><Upload size={16} />{upload.isPending ? "Uploading" : "Upload resume"}<input type="file" accept=".pdf,.docx" className="sr-only" disabled={upload.isPending} onChange={choose} /></label>
        <Link className="btn-secondary" to="/resume"><FileText size={16} />Build a new one</Link>
      </div>
      {failure && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{failure}</p>}
      {resumes.isPending ? <Skeleton className="h-20" /> : resumes.isError ? <p role="alert" className="text-sm text-red-600">{errorMessage(resumes.error)}</p> : <div className="space-y-4">
        {group("Uploaded by you", resumes.data.filter((r) => r.kind !== "generated"), "No uploaded resumes yet.")}
        {group("Created on Evoltrixa", resumes.data.filter((r) => r.kind === "generated"), "PDFs you download from the Resume Builder appear here.")}
      </div>}
      <p className="mt-3 text-xs text-slate-500">Only you can access these files.</p>
    </Card>
  );
}
