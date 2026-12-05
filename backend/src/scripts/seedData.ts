import { readFileSync } from "node:fs";
import path from "node:path";
import { CareerRole, CareerRoleSkill, SkillTaxonomy } from "../models";

const datasets = path.resolve(__dirname, "../../../ai-service/datasets");
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(datasets, file), "utf8")) as T;

interface Named { name: string }
interface Mapping { role: string; skills: { skill: string; kind: "required" | "preferred"; importance: number; level: number }[] }

/** Upserts by natural key, so running it again never creates duplicates. */
export async function seed(): Promise<void> {
  const skills = read<Named[]>("skills/skills.json");
  const roles = read<Named[]>("career_roles/roles.json");
  const rows = read<Mapping[]>("career_role_skills/mappings.json").flatMap((m) => m.skills.map((s) => ({ role: m.role, ...s })));
  await SkillTaxonomy.bulkWrite(skills.map((s) => ({ updateOne: { filter: { name: s.name }, update: { $set: s }, upsert: true } })));
  await CareerRole.bulkWrite(roles.map((r) => ({ updateOne: { filter: { name: r.name }, update: { $set: r }, upsert: true } })));
  await CareerRoleSkill.bulkWrite(rows.map((r) => ({ updateOne: { filter: { role: r.role, skill: r.skill }, update: { $set: r }, upsert: true } })));
  console.log(`Seeded ${skills.length} skills, ${roles.length} roles, ${rows.length} role-skill mappings.`);
}
