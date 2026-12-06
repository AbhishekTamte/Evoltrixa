import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2 text-lg font-bold">
    <span className="brand-gradient grid h-9 w-9 place-items-center rounded-xl text-white shadow-lg shadow-brand-500/30"><Sparkles size={18} /></span>Evoltrixa
  </Link>
);
export const Skeleton = ({ className = "" }: { className?: string }) => <div aria-hidden className={`skeleton ${className}`} />;
export const PageSkeleton = () => (
  <div className="space-y-4 p-4" role="status" aria-label="Loading">
    <Skeleton className="h-24" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((n) => <Skeleton key={n} className="h-40" />)}</div>
  </div>
);
export const Card = ({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`card min-w-0 ${className}`}><h2 className="mb-3 font-semibold">{title}</h2>{children}</section>
);
export const Empty = ({ text }: { text: string }) => <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">{text}</p>;
