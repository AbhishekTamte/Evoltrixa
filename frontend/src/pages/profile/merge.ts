import { SECTIONS, text, texts, type Item, type ListKey, type ProfileDraft, type TextKey } from "./model";

interface Found { value: string; confidence: number }
interface FoundSkill { name: string; type?: string; confidence: number }
export interface Extraction {
  extraction_method: string;
  personal: Record<"full_name" | "email" | "phone" | "location" | "linkedin" | "github", Found>;
  summary: Found;
  skills: FoundSkill[]; inferred_skills: FoundSkill[];
  education: Record<string, unknown>[]; experience: Record<string, unknown>[]; projects: Record<string, unknown>[];
  certifications: string[]; activities: string[]; warnings: string[];
  certification_details?: Record<string, unknown>[]; activity_details?: Record<string, unknown>[];
}

export interface TextChoice { key: TextKey | "fullName"; label: string; value: string; current: string; confidence: number; use: boolean; max: number }
export interface SkillChoice { name: string; category: string; inferred: boolean; confidence: number; use: boolean; level: number | null }
export interface EntryChoice { section: ListKey; item: Item; duplicate: boolean; use: boolean }
export interface Review { texts: TextChoice[]; skills: SkillChoice[]; entries: EntryChoice[] }

const withScheme = (v: string) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v);
const identity: Record<ListKey, string[]> = { education: ["institution", "degree"], experience: ["company", "role"], projects: ["name"], certifications: ["name"], activities: ["activity"] };
const idOf = (section: ListKey, item: Item) => identity[section].map((k) => text(item[k]).trim().toLowerCase()).join("|");

function shape(section: ListKey, raw: Record<string, unknown>): Item {
  return Object.fromEntries(SECTIONS.find((s) => s.key === section)!.fields.map((f) =>
    [f.key, f.kind === "list" || f.kind === "lines" ? texts(raw[f.key]).map((v) => v.slice(0, f.max)).slice(0, f.kind === "lines" ? 20 : 50) : text(raw[f.key]).slice(0, f.max)]));
}

/** Turns an extraction into suggestions. Anything that would replace or repeat saved data starts unticked. */
export function buildReview(x: Extraction, current: ProfileDraft): Review {
  const p = x.personal;
  const candidates: [TextChoice["key"], string, Found, number, string?][] = [
    ["fullName", "Full name", p.full_name, 100], ["phone", "Phone", p.phone, 30], ["location", "Location", p.location, 200],
    ["linkedinUrl", "LinkedIn URL", p.linkedin, 300, withScheme(p.linkedin.value)], ["githubUrl", "GitHub URL", p.github, 300, withScheme(p.github.value)],
    ["summary", "Professional summary", x.summary, 2000],
  ];
  const textChoices = candidates.map(([key, label, found, max, override]) => {
    const value = (override ?? found.value).slice(0, max);
    return { key, label, value, current: current[key], confidence: found.confidence, use: current[key] === "", max };
  }).filter((c) => c.value && c.value !== c.current);

  const have = new Set(current.skills.map((s) => s.name.toLowerCase()));
  const skill = (s: FoundSkill, inferred: boolean): SkillChoice => ({ name: s.name.slice(0, 80), inferred, level: null, confidence: s.confidence,
    category: s.type === "non-technical" ? "Non-technical" : s.type === "technical" ? "Technical" : "", use: !inferred && s.confidence >= 0.8 });
  const skills = [...x.skills.map((s) => skill(s, false)), ...x.inferred_skills.map((s) => skill(s, true))].filter((s) => !have.has(s.name.toLowerCase()));

  const raw: Record<ListKey, Record<string, unknown>[]> = {
    education: x.education.map((e) => ({ ...e, graduationYear: e.graduation_year })), projects: x.projects.map((p) => ({ ...p, githubUrl: p.github_url })), experience: x.experience.map((e) => ({ role: e.title, company: e.company, duration: e.duration, description: e.description })),
    certifications: x.certification_details ?? x.certifications.map((name) => ({ name })),
    activities: x.activity_details ?? x.activities.map((activity) => ({ activity })),
  };
  const entries = SECTIONS.flatMap(({ key }) => {
    const known = new Set(current[key].map((i) => idOf(key, i)));
    return raw[key].map((r) => {
      const item = shape(key, r);
      // If nothing recognisable was found, keep the original lines for the user to sort out.
      if (key === "education" && !item.institution && !item.degree) item.institution = texts(r.raw).join(", ").slice(0, 200);
      const duplicate = known.has(idOf(key, item));
      return { section: key, item, duplicate, use: !duplicate };
    });
  });
  return { texts: textChoices, skills, entries };
}

/** Only ticked suggestions are applied. Existing rows are never removed. */
export function applyReview(current: ProfileDraft, review: Review): Partial<ProfileDraft> {
  const changes: Partial<ProfileDraft> = {};
  for (const c of review.texts) if (c.use && c.value.trim()) changes[c.key] = c.value.trim();
  const skills = review.skills.filter((s) => s.use && s.name.trim());
  if (skills.length) changes.skills = [...current.skills, ...skills.map((s) => ({ name: s.name.trim(), category: s.category, level: s.level, years: null }))].slice(0, 200);
  for (const { key } of SECTIONS) {
    const added = review.entries.filter((e) => e.section === key && e.use).map((e) => e.item);
    if (added.length) changes[key] = [...current[key], ...added].slice(0, 30);
  }
  return changes;
}
