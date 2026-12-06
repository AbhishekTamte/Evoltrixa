import { useState, type ReactNode } from "react";
import { Avatar } from "../../components/common/Avatar";
import { text, texts, type Item, type ProfileDraft } from "./model";

const LEVELS = ["", "Beginner", "Intermediate", "Advanced", "Expert"];
const sentences = (value: string) => value.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
const href = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

const ExternalLink = ({ url, label }: { url: string; label: string }) =>
  href(url) ? <a className="font-medium text-brand-600 underline-offset-2 hover:underline" href={url} target="_blank" rel="noreferrer">{label}</a> : null;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-slate-200 px-5 py-5 sm:px-8">
    <h3 className="mb-4 text-xs font-bold uppercase tracking-widest text-brand-700">{title}</h3>
    {children}
  </section>
);

const Chips = ({ items }: { items: string[] }) => (
  <ul className="flex flex-wrap gap-2">{items.map((x, i) => <li key={i} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{x}</li>)}</ul>
);

const More = ({ open, onClick, label }: { open: boolean; onClick(): void; label: string }) => <button className="mt-1 text-sm font-semibold text-brand-600" aria-expanded={open} onClick={onClick}>{open ? "Show less" : label}</button>;

function LongText({ text: value }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = value.length > 240;
  return <div><p className={`whitespace-pre-line text-sm leading-relaxed text-slate-700 ${long && !open ? "line-clamp-3" : ""}`}>{value}</p>{long && <More open={open} onClick={() => setOpen(!open)} label="See more" />}</div>;
}

function Bullets({ items }: { items: string[] }) {
  const [open, setOpen] = useState(false);
  return <div><ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-slate-700 marker:text-slate-400">{(open ? items : items.slice(0, 2)).map((b, i) => <li key={i}>{b}</li>)}</ul>
    {items.length > 2 && <More open={open} onClick={() => setOpen(!open)} label={`Show ${items.length - 2} more`} />}</div>;
}

function Entry({ title, subtitle, aside, badge, bullets, children }: { title: string; subtitle?: string; aside?: string; badge?: string; bullets?: string[]; children?: ReactNode }) {
  return (
    <article className="relative border-l-2 border-brand-100 pl-4">
      <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand-500" />
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h4 className="font-semibold leading-snug">{title}</h4>
          {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {badge && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">{badge}</span>}
          {aside && <span className="text-xs font-medium text-slate-500">{aside}</span>}
        </div>
      </div>
      {bullets && bullets.length > 0 && <Bullets items={bullets} />}
      {children && <div className="mt-2 space-y-2">{children}</div>}
    </article>
  );
}

export interface SkillGroup { domain: string; skills: { name: string; level: number | null }[] }

/** One-line description built only from saved details. */
function headline(d: ProfileDraft): string {
  const job = d.experience[0], study = d.education[0];
  const part = (a: unknown, b: unknown, joiner: string) => [text(a), text(b)].filter(Boolean).join(joiner);
  return [study ? part(study.degree, study.branch, " in ") : "", job ? part(job.role, job.company, " at ") : ""].filter(Boolean).join(" · ");
}

export function ProfilePreview({ draft, email, groups: detected, action }: { draft: ProfileDraft; email: string; groups?: SkillGroup[]; action?: ReactNode }) {
  // Grouped by the AI service; a plain list is shown if it is not running.
  const groups: SkillGroup[] = detected ?? (draft.skills.length ? [{ domain: "Skills", skills: draft.skills.filter((x) => x.name.trim()) }] : []);
  const t = (item: Item, key: string) => text(item[key]).trim();
  const links = [[draft.linkedinUrl, "LinkedIn"], [draft.githubUrl, "GitHub"], [draft.portfolioUrl, "Portfolio"]] as const;
  const interests = [...draft.interests, ...draft.preferredDomains];

  return (
    <div className="mx-auto max-w-3xl overflow-hidden break-words rounded-2xl border border-slate-200 bg-white shadow-card">
      <header>
        <div aria-hidden className="brand-gradient h-28 sm:h-36" />
        <div className="px-5 pb-6 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="-mt-12 rounded-full bg-white p-1 sm:-mt-14"><Avatar name={draft.fullName} className="h-24 w-24 text-3xl sm:h-28 sm:w-28" /></div>
            {action && <div className="pt-3">{action}</div>}
          </div>
          <h1 className="mt-3 text-2xl font-bold">{draft.fullName}</h1>
          {(draft.headline || headline(draft)) && <p className="text-sm font-medium text-slate-700">{draft.headline || headline(draft)}</p>}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">{[draft.location, email, draft.phone].filter(Boolean).map((v) => <span key={v}>{v}</span>)}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 text-sm">{links.map(([url, label]) => <ExternalLink key={label} url={url} label={label} />)}</p>
        </div>
      </header>
      {draft.summary && <Section title="Summary"><LongText text={draft.summary} /></Section>}
      {groups.length > 0 && <Section title="Skills"><div className="space-y-3">{groups.map((g) => (
        <div key={g.domain} className="grid gap-2 sm:grid-cols-[12rem_1fr]"><p className="text-sm font-semibold">{g.domain}</p>
          <Chips items={g.skills.map((x) => (x.level ? `${x.name} · ${LEVELS[x.level]}` : x.name))} /></div>))}</div></Section>}
      {draft.experience.length > 0 && <Section title="Experience"><div className="space-y-5">{draft.experience.map((e, i) => (
        <Entry key={i} title={t(e, "role") || t(e, "company")} subtitle={[t(e, "role") ? t(e, "company") : "", t(e, "employmentType")].filter(Boolean).join(" · ")} aside={t(e, "duration")}
          bullets={[...sentences(t(e, "description")), ...texts(e.responsibilities)]} />))}</div></Section>}
      {draft.projects.length > 0 && <Section title="Projects"><div className="space-y-5">{draft.projects.map((p, i) => (
        <Entry key={i} title={t(p, "name")} subtitle={t(p, "role")} bullets={sentences(t(p, "description"))}>
          {texts(p.technologies).length > 0 && <Chips items={texts(p.technologies)} />}
          <p className="flex gap-4 text-sm"><ExternalLink url={t(p, "githubUrl")} label="View code" /><ExternalLink url={t(p, "liveUrl")} label="Live demo" /></p>
        </Entry>))}</div></Section>}
      {draft.education.length > 0 && <Section title="Education"><div className="space-y-5">{draft.education.map((e, i) => (
        <Entry key={i} title={[t(e, "degree"), t(e, "branch")].filter(Boolean).join(" in ") || t(e, "institution")} subtitle={t(e, "degree") || t(e, "branch") ? t(e, "institution") : ""}
          badge={t(e, "score")} aside={[t(e, "currentYear"), t(e, "graduationYear")].filter(Boolean).join(" · ")}>
          {texts(e.coursework).length > 0 && <Chips items={texts(e.coursework)} />}
        </Entry>))}</div></Section>}
      {draft.certifications.length > 0 && <Section title="Certifications"><div className="space-y-4">{draft.certifications.map((c, i) => (
        <Entry key={i} title={t(c, "name")} subtitle={t(c, "organization")} aside={t(c, "issueDate")}><p className="text-sm"><ExternalLink url={t(c, "credentialUrl")} label="View credential" /></p></Entry>))}</div></Section>}
      {draft.activities.length > 0 && <Section title="Activities and leadership"><div className="space-y-4">{draft.activities.map((a, i) => {
        const title = t(a, "role") || t(a, "activity") || t(a, "organization");
        const subtitle = [...new Set([t(a, "activity"), t(a, "organization")])].filter((v) => v && v !== title).join(" · ");
        return <Entry key={i} title={title} subtitle={subtitle} bullets={[...sentences(t(a, "description")), ...sentences(t(a, "achievements"))]} />;
      })}</div></Section>}
      {interests.length > 0 && <Section title="Interests and domains"><Chips items={interests} /></Section>}
    </div>
  );
}
