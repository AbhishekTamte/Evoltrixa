export interface Overview {
  user: { fullName: string };
  profile: { percent: number; sufficient: boolean; sections: { name: string; percent: number }[] };
  githubOwner: string;
  careerRoles: string[];
  readiness: { percent: number; role: string; verdict: string; coreMissing: string[]; basis: { roleCoverage: number; profileCompletion: number; bestProjectScore: number } } | null;
  trend: { at: string; coverage: number }[];
  matches: { role: string; score: number }[];
  learningFocus: { skill: string; priority: string }[];
  evaluations: { _id: string; repository: string; overallScore: number; own: boolean }[];
  ownProjects: number;
  resumes: { uploaded: number; generated: number };
  activities: { _id: string; action: string; createdAt: string }[];
}
