import { ApiError } from "../middleware/errors";
import { Profile, User } from "../models";

type Text = string | null | undefined;
export interface ProfileData {
  headline?: Text; phone?: Text; location?: Text; summary?: Text; linkedinUrl?: Text; githubUrl?: Text; portfolioUrl?: Text;
  skills?: { name: string; level?: number | null; category?: Text }[];
  interests?: string[]; preferredDomains?: string[];
  education?: { institution?: Text; degree?: Text; branch?: Text; graduationYear?: Text; score?: Text; coursework?: string[] }[];
  experience?: { company?: Text; role?: Text; duration?: Text; description?: Text; responsibilities?: string[] }[];
  projects?: { name?: Text; description?: Text; technologies?: string[]; githubUrl?: Text }[];
  certifications?: { name?: Text; organization?: Text }[];
  activities?: { activity?: Text; organization?: Text; role?: Text; description?: Text }[];
}

export async function loadProfile(userId: string): Promise<{ user: { fullName: string; email: string }; profile: ProfileData }> {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, "unauthorized", "Please log in.");
  const profile = (await Profile.findOne({ userId }).lean()) as unknown as ProfileData | null;
  return { user: { fullName: user.fullName, email: user.email }, profile: profile ?? {} };
}

/** The shape expected by the AI service. */
export async function aiProfile(userId: string) {
  const { user, profile: p } = await loadProfile(userId);
  const s = (v: Text) => v ?? "";
  const join = (...v: Text[]) => v.filter(Boolean).join(" - ");
  return {
    full_name: user.fullName, headline: s(p.headline), email: user.email, phone: s(p.phone), location: s(p.location), summary: s(p.summary),
    links: [p.linkedinUrl, p.githubUrl, p.portfolioUrl].filter((v): v is string => Boolean(v)),
    skills: (p.skills ?? []).map((k) => ({ name: k.name, level: k.level ?? null, category: s(k.category) })),
    interests: p.interests ?? [], preferred_domains: p.preferredDomains ?? [],
    education: (p.education ?? []).map((e) => ({ institution: s(e.institution), degree: s(e.degree), branch: s(e.branch),
      graduation_year: s(e.graduationYear), score: s(e.score), coursework: e.coursework ?? [] })),
    experience: (p.experience ?? []).map((e) => ({ company: s(e.company), role: s(e.role), duration: s(e.duration),
      description: [e.description, ...(e.responsibilities ?? [])].filter(Boolean).join(" ") })),
    projects: (p.projects ?? []).map((x) => ({ name: s(x.name), description: s(x.description), technologies: x.technologies ?? [], github_url: s(x.githubUrl) })),
    certifications: (p.certifications ?? []).map((c) => join(c.name, c.organization)).filter(Boolean),
    activities: (p.activities ?? []).map((a) => join(a.activity, a.role, a.organization, a.description)).filter(Boolean),
  };
}

export const SUFFICIENT = 50;

/** Weights total 100. Personal details earn partial credit; skills need three entries for full credit. */
export async function completion(userId: string) {
  const { profile: p } = await loadProfile(userId);
  const personal = [p.phone, p.location, p.summary, p.linkedinUrl || p.githubUrl || p.portfolioUrl];
  const any = (list?: unknown[]) => (list?.length ? 1 : 0);
  const sections = ([
    ["personal", 20, personal.filter(Boolean).length / personal.length],
    ["skills", 25, Math.min(1, (p.skills?.length ?? 0) / 3)],
    ["education", 20, any(p.education)], ["projects", 15, any(p.projects)], ["experience", 10, any(p.experience)],
    ["certifications", 5, any(p.certifications)], ["activities", 5, any(p.activities)],
  ] as [string, number, number][]).map(([name, weight, done]) => ({ name, weight, percent: Math.round(done * 100) }));
  const percent = Math.round(sections.reduce((sum, x) => sum + (x.weight * x.percent) / 100, 0));
  return { percent, sufficient: percent >= SUFFICIENT, sections };
}
