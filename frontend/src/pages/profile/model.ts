export type Item = Record<string, string | string[]>;
export interface Skill { name: string; category: string; level: number | null; years: number | null }
export const TEXT_KEYS = ["headline", "phone", "location", "linkedinUrl", "githubUrl", "portfolioUrl", "summary"] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type ListKey = "education" | "experience" | "projects" | "certifications" | "activities";

export type ProfileDraft = Record<TextKey, string> & Record<ListKey, Item[]> & {
  fullName: string; skills: Skill[]; interests: string[]; preferredDomains: string[];
};
export interface ProfileResponse { fullName: string; email: string; profile: Partial<Omit<ProfileDraft, "fullName">> | null }

export interface Field { key: string; label: string; kind?: "area" | "list" | "lines"; max: number }
const f = (key: string, label: string, max = 200, kind?: Field["kind"]): Field => ({ key, label, max, kind });

export const SECTIONS: { key: ListKey; title: string; fields: Field[] }[] = [
  { key: "education", title: "Education", fields: [f("institution", "Institution"), f("degree", "Degree"), f("branch", "Branch / specialization"),
    f("currentYear", "Current academic year", 20), f("graduationYear", "Graduation year", 10), f("score", "CGPA / percentage", 30), f("coursework", "Relevant coursework (comma separated)", 100, "list")] },
  { key: "experience", title: "Experience", fields: [f("company", "Company"), f("role", "Role"), f("employmentType", "Employment type", 50), f("duration", "Duration", 100),
    f("description", "Description", 3000, "area"), f("responsibilities", "Responsibilities (one per line)", 500, "lines")] },
  { key: "projects", title: "Projects", fields: [f("name", "Project name"), f("role", "Your role"), f("technologies", "Technologies (comma separated)", 100, "list"),
    f("githubUrl", "GitHub URL", 300), f("liveUrl", "Live URL", 300), f("description", "Description", 3000, "area")] },
  { key: "certifications", title: "Certifications", fields: [f("name", "Certification name"), f("organization", "Issuing organization"), f("issueDate", "Issue date", 30), f("credentialUrl", "Credential URL", 300)] },
  { key: "activities", title: "Extracurricular activities", fields: [f("activity", "Activity"), f("organization", "Organization"), f("role", "Role"),
    f("description", "Description", 2000, "area"), f("achievements", "Achievements", 1000, "area")] },
];

export const text = (v: unknown): string => (typeof v === "string" ? v : "");
export const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function toDraft(data: ProfileResponse): ProfileDraft {
  const p = data.profile ?? {};
  const items = (key: ListKey): Item[] => (p[key] ?? []).map((raw) => Object.fromEntries(
    SECTIONS.find((s) => s.key === key)!.fields.map((x) => [x.key, x.kind === "list" || x.kind === "lines" ? texts(raw[x.key]) : text(raw[x.key])])));
  return {
    fullName: data.fullName,
    headline: text(p.headline), phone: text(p.phone), location: text(p.location), linkedinUrl: text(p.linkedinUrl), githubUrl: text(p.githubUrl), portfolioUrl: text(p.portfolioUrl), summary: text(p.summary),
    skills: (p.skills ?? []).map((s) => ({ name: s.name, category: text(s.category), level: s.level ?? null, years: s.years ?? null })),
    interests: p.interests ?? [], preferredDomains: p.preferredDomains ?? [],
    education: items("education"), experience: items("experience"), projects: items("projects"), certifications: items("certifications"), activities: items("activities"),
  };
}

const filled = (item: Item) => Object.values(item).some((v) => (Array.isArray(v) ? v.length > 0 : v.trim() !== ""));
/** Removes rows the user added but left blank. */
export function clean(d: ProfileDraft): ProfileDraft {
  return { ...d, skills: d.skills.filter((s) => s.name.trim()), education: d.education.filter(filled), experience: d.experience.filter(filled),
    projects: d.projects.filter(filled), certifications: d.certifications.filter(filled), activities: d.activities.filter(filled) };
}

/** Must match DOMAINS in the AI service (app/shared/domains.py). */
export const DOMAINS = ["Programming Languages", "Web Development", "Databases", "AI and Machine Learning", "Data Analytics",
  "Cloud and DevOps", "Core Computer Science", "Tools and Platforms", "Mobile Development",
  "Security and Networking", "Embedded and IoT", "Design", "Business and Management", "Soft Skills", "Other"];
