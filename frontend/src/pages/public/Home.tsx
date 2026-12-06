
import { Link } from "react-router-dom";

import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  FileCheck2,
  FileText,
  Github,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";

import { Navbar } from "./Navbar";

/* Platform modules */

const modules = [
  {
    icon: Compass,
    title: "Career Role Discovery",
    text: "Explained role recommendations based on your profile.",
  },
  {
    icon: Target,
    title: "Skill Gap Analyzer",
    text: "See matched, partial and missing skills for the roles you choose.",
  },
  {
    icon: Github,
    title: "GitHub & Project Evaluator",
    text: "A transparent rubric with security checks that lists what was inspected.",
  },
  {
    icon: FileText,
    title: "Resume Auto-Fill and Builder",
    text: "Review extracted details and generate a clean PDF.",
  },
  {
    icon: Map,
    title: "Adaptive Career Roadmap",
    text: "A personalized learning path.",
    soon: true,
  },
  {
    icon: CalendarDays,
    title: "Study Planner",
    text: "Daily priorities, reminders and deadlines.",
    soon: true,
  },
  {
    icon: FileCheck2,
    title: "Job Compatibility Analyzer",
    text: "Compare your resume with a job description.",
    soon: true,
  },
];

/* Getting started steps */

const steps = [
  {
    title: "Create your profile",
    text: "Create your profile or upload a resume.",
  },
  {
    title: "Discover career roles",
    text: "Choose and prioritize the career roles that interest you.",
  },
  {
    title: "Build your readiness",
    text: "Find your skill gaps and show evidence through projects.",
  },
];

/* Platform benefits */

const reasons = [
  {
    icon: Sparkles,
    title: "Explained results",
    text: "Every score shows what it is made of.",
  },
  {
    icon: ShieldCheck,
    title: "You stay in control",
    text: "Resume details are saved only after you approve them.",
  },
  {
    icon: CheckCircle2,
    title: "Honest evidence",
    text: "Inferred skills are kept apart from the ones you state.",
  },
];

/* Static illustrative dashboard */

function DashboardPreview() {
  const skills = [
    {
      name: "Programming",
      value: 80,
    },
    {
      name: "Web Development",
      value: 65,
    },
    {
      name: "Data Analytics",
      value: 45,
    },
  ];

  return (
    <div
      className="overflow-hidden rounded-xl border border-line bg-white shadow-elevated"
      aria-label="Illustration of the dashboard"
    >
      {/* Preview header */}

      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="brand-gradient grid h-8 w-8 place-items-center rounded-lg text-white">
            <Sparkles size={16} />
          </span>

          <span className="text-sm font-semibold text-ink">
            Evoltrixa
          </span>
        </div>

        <span className="text-[11px] text-muted">
          Illustrative preview
        </span>
      </div>

      {/* Preview content */}

      <div className="space-y-3 bg-canvas p-3 sm:p-4">
        <div>
          <h2 className="gradient-text text-lg font-semibold">
            Your career overview
          </h2>

          <p className="mt-1 text-xs text-muted">
            Track your progress in one place.
          </p>
        </div>

        {/* Statistics */}

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            {
              label: "Profile",
              value: "85%",
              icon: FileText,
            },
            {
              label: "Skills",
              value: "24",
              icon: Target,
            },
            {
              label: "Projects",
              value: "06",
              icon: Github,
            },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="min-w-0 rounded-lg border border-line bg-white p-2.5"
            >
              <Icon
                size={17}
                className="mb-1 text-brand-600"
              />

              <p className="text-xs text-muted">
                {label}
              </p>

              <p className="mt-1 text-lg font-semibold text-ink">
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* Skills */}

        <div className="rounded-lg border border-line bg-white p-3">
          <h3 className="mb-3 text-sm font-semibold text-ink">
            Skill overview
          </h3>

          <div className="space-y-2.5">
            {skills.map(({ name, value }) => (
              <div key={name}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    {name}
                  </span>

                  <span className="font-medium text-ink">
                    {value}%
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: `${value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Career recommendation */}

        <div className="flex items-center gap-3 rounded-lg border border-line bg-white p-2.5">
          <span className="brand-gradient grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white">
            <Compass size={18} />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">
              Recommended career
            </p>

            <p className="text-sm font-semibold text-ink">
              Software Developer
            </p>
          </div>

          <ArrowRight
            size={16}
            className="shrink-0 text-brand-600"
          />
        </div>
      </div>
    </div>
  );
}

/* Homepage */

export function Home() {
  return (
    <div
      id="home"
      className="overflow-x-clip bg-white"
    >
      <Navbar />

      {/* Hero section */}

      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-6">
          <div className="lg:pt-6">
            <div className="inline-flex items-center gap-2 rounded-md bg-brand-50 px-3 py-2 text-xs font-medium text-brand-700">
              <Sparkles size={15} />
              Career guidance and placement readiness
            </div>

            <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl lg:text-[52px]">
              Plan your career with{" "}
              <span className="gradient-text">
                clear evidence
              </span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-7 text-slate-600 sm:text-lg">
              Evoltrixa helps students discover suitable roles,
              understand skill gaps and evaluate their projects.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="btn-primary"
              >
                Get Started
                <ArrowRight size={17} />
              </Link>

              <a
                href="#features"
                className="btn-secondary"
              >
                Explore Features
              </a>
            </div>

            <p className="mt-5 text-xs text-muted">
              Built for students preparing for their careers.
            </p>
          </div>

          <DashboardPreview />
        </div>
      </section>

      {/* Features section */}

      <section
        id="features"
        className="scroll-mt-24 bg-canvas"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
          <div className="mb-8">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-600">
              Platform features
            </p>

            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Everything you need to{" "}
              <span className="gradient-text">
                get ready
              </span>
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              Discover career opportunities, understand your
              strengths and prepare for placements using a
              single platform.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map(
              ({
                icon: Icon,
                title,
                text,
                soon,
              }) => (
                <article
                  key={title}
                  className="card flex h-full flex-col"
                >
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${
                        soon
                          ? "bg-slate-100 text-slate-500"
                          : "brand-gradient text-white"
                      }`}
                    >
                      <Icon
                        size={21}
                        strokeWidth={1.8}
                      />
                    </span>

                    {soon && (
                      <span className="rounded-md border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-muted">
                        Coming Soon
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-ink">
                    {title}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {text}
                  </p>
                </article>
              )
            )}
          </div>
        </div>
      </section>

      {/* About and process */}

      <section
        id="about"
        className="scroll-mt-24 border-y border-line bg-white"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-600">
              How it works
            </p>

            <h2 className="gradient-text inline-block text-3xl font-semibold tracking-tight">
              How Evoltrixa helps you
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              One student profile drives recommendations,
              skill analysis and project feedback.
            </p>
          </div>

          {/* Process steps */}

          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map(({ title, text }, i) => (
              <li
                key={title}
                className="rounded-lg border border-line bg-white p-5"
              >
                <span className="gradient-text text-2xl font-semibold">
                  0{i + 1}
                </span>

                <h3 className="mt-3 font-semibold text-ink">
                  {title}
                </h3>

                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {text}
                </p>
              </li>
            ))}
          </ol>

          {/* Platform benefits */}

          <div className="mt-10 grid gap-6 border-t border-line pt-8 md:grid-cols-3">
            {reasons.map(
              ({ icon: Icon, title, text }) => (
                <div
                  key={title}
                  className="flex items-start gap-3"
                >
                  <span className="brand-gradient grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white">
                    <Icon
                      size={19}
                      strokeWidth={1.8}
                    />
                  </span>

                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      {title}
                    </h3>

                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {text}
                    </p>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      {/* Call to action */}

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="flex flex-col items-start justify-between gap-5 rounded-xl border border-brand-100 bg-brand-50 p-6 sm:p-8 md:flex-row md:items-center">
          <div>
            <h2 className="gradient-text text-2xl font-semibold tracking-tight">
              Start building your placement profile
            </h2>

            <p className="mt-2 text-sm text-slate-600">
              Take the next step towards your career goals.
            </p>
          </div>

          <Link
            to="/signup"
            className="btn-primary shrink-0"
          >
            Create account
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      {/* Footer */}

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-center sm:px-6 md:flex-row md:text-left">
          <span className="gradient-text text-base font-bold">
            Evoltrixa
          </span>

          <p className="text-xs leading-relaxed text-muted">
            AI-Powered Career Guidance and Placement
            Readiness Platform
          </p>

          <div className="flex items-center gap-4 text-xs text-slate-600">
            <a
              href="#features"
              className="hover:text-brand-600"
            >
              Features
            </a>

            <a
              href="#about"
              className="hover:text-brand-600"
            >
              About
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
