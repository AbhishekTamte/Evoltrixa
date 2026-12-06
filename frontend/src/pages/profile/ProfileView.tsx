import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { PageSkeleton } from "../../components/common";
import { ProfilePreview, type SkillGroup } from "./ProfilePreview";
import { ResumeDrive } from "./ResumeDrive";
import { toDraft } from "./model";
import { useProfile } from "./Profile";

export function ProfileView() {
  const query = useProfile();
  const groups = useQuery({ queryKey: ["skill-groups"], gcTime: 0, retry: false, queryFn: async () => (await api.get<{ groups: SkillGroup[] }>("/profile/skill-groups")).data.groups });
  const completion = useQuery({ queryKey: ["completion"], queryFn: async () => (await api.get<{ percent: number }>("/profile/completion")).data });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <div role="alert" className="card"><p className="mb-3">{errorMessage(query.error)}</p><button className="btn-primary" onClick={() => query.refetch()}>Try again</button></div>;
  const draft = toDraft(query.data);
  const percent = completion.data?.percent;
  return (
    <div className="space-y-4">
      <ProfilePreview draft={draft} email={query.data.email} groups={groups.data}
        action={<Link to="/profile/edit" className="btn-primary"><Pencil size={16} />Edit profile</Link>} />
      {percent !== undefined && percent < 100 && <div className="card mx-auto max-w-3xl">
        <div className="mb-2 flex justify-between text-sm font-medium"><span>Profile {percent}% complete</span><Link className="text-brand-600 underline" to="/profile/edit">Complete it</Link></div>
        <div className="h-2 rounded-full bg-slate-100"><div className="bar h-2" style={{ width: `${percent}%` }} /></div>
      </div>}
      <ResumeDrive />
    </div>
  );
}
