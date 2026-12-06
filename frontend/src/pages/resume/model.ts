export interface Draft {
  full_name: string; headline: string; email: string; phone: string; location: string; links: string[]; summary: string;
  skills: { name: string; level: number | null }[];
  experience: { company: string; role: string; duration: string; description: string }[];
  projects: { name: string; description: string; technologies: string[]; github_url: string }[];
  education: { institution: string; degree: string; branch: string; graduation_year: string; score: string; coursework: string[] }[];
  certifications: string[]; activities: string[];
}
export const SECTIONS = ["summary", "skills", "experience", "projects", "education", "certifications", "activities"] as const;
export type Section = (typeof SECTIONS)[number];
export const LISTS = ["skills", "experience", "projects", "education", "certifications", "activities"] as const;
export type ListName = (typeof LISTS)[number];

/** One line per sentence, so each becomes an editable bullet. */
export const toLines = (text: string) => text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean).join("\n");

export function prepare(d: Draft): Draft {
  return { ...d, experience: d.experience.map((e) => ({ ...e, description: toLines(e.description) })), projects: d.projects.map((p) => ({ ...p, description: toLines(p.description) })) };
}

/** What is sent to the server: only ticked entries. Email always comes from the account. */
export function payload(d: Draft, excluded: Set<string>, template: string, sections: Section[], autoFit = true) {
  const keep = <T,>(name: ListName, rows: T[]) => rows.filter((_, i) => !excluded.has(`${name}:${i}`));
  return { template, sections, autoFit, overrides: {
    full_name: d.full_name, headline: d.headline, phone: d.phone, location: d.location, links: d.links.filter(Boolean).slice(0, 5), summary: d.summary,
    skills: keep("skills", d.skills), experience: keep("experience", d.experience), projects: keep("projects", d.projects),
    education: keep("education", d.education), certifications: keep("certifications", d.certifications), activities: keep("activities", d.activities),
  } };
}
