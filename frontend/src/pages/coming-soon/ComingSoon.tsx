import { Clock } from "lucide-react";

export const ComingSoon = ({ title, text }: { title: string; text: string }) => (
  <div className="card mx-auto max-w-xl py-12 text-center">
    <span className="brand-gradient mx-auto mb-4 grid h-16 w-16 animate-pulse place-items-center rounded-2xl text-white"><Clock size={30} /></span>
    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Coming Soon</span>
    <h1 className="mt-4 text-2xl font-bold">{title}</h1><p className="mt-2 text-slate-600">{text}</p>
  </div>
);
