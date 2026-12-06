import { useState, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { Avatar, usePicture } from "../../components/common/Avatar";

export function PhotoEditor({ name }: { name: string }) {
  const client = useQueryClient();
  const picture = usePicture();
  const [problem, setProblem] = useState("");
  const done = () => client.invalidateQueries({ queryKey: ["picture"] });
  const upload = useMutation({ mutationFn: (file: File) => { const form = new FormData(); form.append("picture", file); return api.post("/profile/picture", form); }, onSuccess: done });
  const remove = useMutation({ mutationFn: () => api.delete("/profile/picture"), onSuccess: done });
  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setProblem("The photo is larger than 2 MB.");
    setProblem(""); remove.reset(); upload.mutate(file);
  };
  const failure = problem || (upload.error && errorMessage(upload.error)) || (remove.error && errorMessage(remove.error));
  return (
    <section className="card flex flex-wrap items-center gap-4">
      <Avatar name={name} className="h-20 w-20 text-2xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <label className="btn-secondary cursor-pointer"><Camera size={16} />{upload.isPending ? "Uploading" : picture.data ? "Change photo" : "Add photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={upload.isPending} onChange={choose} /></label>
          {picture.data && <button className="btn-secondary" disabled={remove.isPending} onClick={() => remove.mutate()}><Trash2 size={16} />Remove</button>}
        </div>
        <p className="text-xs text-slate-500">JPG, PNG or WebP, up to 2 MB.</p>
        {failure && <p role="alert" className="text-sm text-red-600">{failure}</p>}
      </div>
    </section>
  );
}
