import { statusOf, type Task } from "./taskStatus";
import type { Overview } from "./types";

export interface Step { text: string; to: string; action: string }
/** Suggestions chosen from the user's own data, most useful first. */
export function nextSteps(d: Overview, tasks: Task[], now: Date): Step[] {
  const steps: Step[] = [];
  const add = (text: string, action: string, to: string) => steps.push({ text, action, to });
  const late = tasks.filter((t) => statusOf(t, now) === "overdue").length;
  const urgent = tasks.filter((t) => statusOf(t, now) === "critical").length;
  if (late || urgent) add([late ? `${late} task(s) past the deadline` : "", urgent ? `${urgent} due within 24 hours` : ""].filter(Boolean).join(", ") + ".", "See tasks", "#tasks");
  if (d.profile.percent <= 90) add(`Your profile is ${d.profile.percent}% complete.`, "Complete it", "/profile/edit");
  if (!d.careerRoles.length) add("Choose the roles you are aiming for.", "Discover roles", "/careers");
  else if (!d.readiness) add("Check how far you are from your target roles.", "Analyze skills", "/skill-gap");
  if (d.readiness?.coreMissing.length) add(`${d.readiness.role} needs ${d.readiness.coreMissing.join(", ")}. Start there, or re-order your target roles.`, "View gaps", "/skill-gap");
  else if (d.learningFocus[0]) add(`Highest priority skill to improve: ${d.learningFocus[0].skill}.`, "View gaps", "/skill-gap");
  if (!d.githubOwner) add("Add your GitHub link so your own projects can count toward readiness.", "Add link", "/profile/edit");
  else if (!d.ownProjects) add("Evaluate one of your own repositories.", "Evaluate", "/github");
  if (!d.resumes.generated) add("Create a resume from your profile.", "Build resume", "/resume");
  return steps.slice(0, 4);
}
