
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

/* Brand Logo */

export const Logo = () => (
  <Link
    to="/"
    className="inline-flex items-center gap-2.5"
  >
    <span className="brand-gradient grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white">
      <Sparkles size={19} strokeWidth={1.8} />
    </span>

    <span className="gradient-text text-xl font-bold tracking-tight">
      Evoltrixa
    </span>
  </Link>
);

/* Skeleton Loading */

export const Skeleton = ({
  className = "",
}: {
  className?: string;
}) => (
  <div
    aria-hidden
    className={`skeleton ${className}`}
  />
);

/* Full Page Skeleton */

export const PageSkeleton = () => (
  <div
    className="space-y-5 p-4"
    role="status"
    aria-label="Loading"
  >
    <Skeleton className="h-24" />

    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <Skeleton
          key={n}
          className="h-40"
        />
      ))}
    </div>
  </div>
);

/* Reusable Card */

export const Card = ({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) => (
  <section className={`card min-w-0 ${className}`}>
    <h2 className="mb-4 text-base font-semibold tracking-tight text-ink">
      {title}
    </h2>

    {children}
  </section>
);

/* Empty State */

export const Empty = ({
  text,
}: {
  text: string;
}) => (
  <p className="rounded-lg border border-dashed border-line bg-canvas px-4 py-5 text-center text-sm leading-relaxed text-muted">
    {text}
  </p>
);
