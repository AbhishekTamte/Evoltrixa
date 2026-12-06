
import type { ReactNode } from "react";
import { Logo } from "../../components/common";

export function AuthShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">

      {/* Authentication content */}

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">

        <div
          className="w-full max-w-md"
          style={{
            animation: "rise .25s ease-out backwards",
          }}
        >

          {/* Brand logo */}

          <div className="mb-8 flex justify-center">
            <Logo />
          </div>

          {/* Login, signup or recovery form */}

          {children}

        </div>

      </main>

      {/* Authentication footer */}

      <footer className="px-4 py-5 text-center text-xs text-muted">
        Evoltrixa · Career Guidance and Placement Readiness
      </footer>

    </div>
  );
}
