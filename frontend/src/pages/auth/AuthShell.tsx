import type { ReactNode } from "react";
import { Logo } from "../../components/common";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-4">
      <div className="blob -left-20 top-10 h-80 w-80 bg-indigo-300/60" />
      <div className="blob -right-16 bottom-10 h-80 w-80 bg-fuchsia-300/50" style={{ animationDelay: "-4s" }} />
      <div className="blob bottom-1/3 left-1/4 h-56 w-56 bg-teal-300/40" style={{ animationDelay: "-6s" }} />
      <div className="relative w-full max-w-md" style={{ animation: "rise .5s backwards" }}>
        <div className="mb-6 flex justify-center"><Logo /></div>
        {children}
      </div>
    </div>
  );
}
