import { Link } from "react-router-dom";
import { useAuth } from "../../context/auth";
import { Card } from "../../components/common";

export function Settings() {
  const { user } = useAuth();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Account settings</h1>
      <Card title="Account"><p className="text-sm">{user?.fullName}</p><p className="mb-3 text-sm text-slate-500">{user?.email}</p><Link className="btn-secondary" to="/profile">Edit profile</Link></Card>
      <Card title="Password"><p className="text-sm text-slate-500">Password change and reset are not available yet.</p></Card>
    </div>
  );
}
