"""Hybrid ranking: specificity-weighted skill coverage, domain affinity learned from the profile's evidence,
text similarity, all gated by the role's defining skills."""
import math
from functools import lru_cache
from app.shared import taxonomy
from app.shared.embeddings import similarity

WEIGHTS = {"required_skills": 0.35, "preferred_skills": 0.10, "profile_focus": 0.20, "domain_match": 0.20,
           "text_similarity": 0.07, "interests": 0.05, "education": 0.03}
FAMILIES = {
    "data and AI": ["Data Analyst", "Data Scientist", "Machine Learning Engineer", "AI Engineer", "NLP Engineer", "Computer Vision Engineer",
                    "MLOps Engineer", "Data Engineer", "Business Intelligence Developer", "Business Analyst"],
    "software and web": ["Python Developer", "Backend Developer", "Full Stack Developer", "Frontend Developer", "Software Engineer", "Java Developer",
                         "C++ Developer", ".NET Developer", "PHP Developer", "MERN Stack Developer", "Blockchain Developer", "Game Developer", "Database Administrator"],
    "mobile and design": ["Android Developer", "iOS Developer", "Mobile App Developer", "UI/UX Designer"],
    "cloud and security": ["Cloud Engineer", "DevOps Engineer", "Site Reliability Engineer", "Cloud Architect", "Cybersecurity Analyst", "Security Engineer",
                           "Penetration Tester", "Network Engineer", "System Administrator"],
}
# Skills nearly every developer lists say little about direction.
GENERIC = {"Git", "VS Code", "Communication", "Teamwork", "Problem Solving"}

@lru_cache
def idf() -> dict:
    roles = taxonomy.roles()
    seen = {}
    for r in roles:
        for s in r["skills"]:
            seen[s["skill"]] = seen.get(s["skill"], 0) + 1
    return {k: math.log((len(roles) + 1) / (v + 1)) + 1 for k, v in seen.items()}

def strength(item) -> float:
    return (1.0 if item["source"] == "explicit" else 0.7) + (1.0 if item.get("used") else 0.0)

def affinity(have) -> dict:
    """Share of the profile's weighted evidence that belongs to each family, relative to the strongest."""
    roles = {r["name"]: r for r in taxonomy.roles()}
    totals = {}
    for family, names in FAMILIES.items():
        members = {}
        for n in names:
            for s in roles.get(n, {"skills": []})["skills"]:
                members[s["skill"]] = members.get(s["skill"], 0) + s["importance"]
        # A skill shared by several families is split between them by how central it is to each.
        totals[family] = {k: v / len(names) for k, v in members.items()}
    score = dict.fromkeys(FAMILIES, 0.0)
    for skill, item in have.items():
        if skill in GENERIC: continue
        share = {f: totals[f].get(skill, 0.0) for f in FAMILIES}
        if whole := sum(share.values()):
            for f, v in share.items():
                score[f] += strength(item) * idf()[skill] * v / whole
    best = max(score.values()) or 1.0
    return {f: v / best for f, v in score.items()}

def recommend(profile, limit: int = 6) -> dict:
    have = taxonomy.evidence(profile)
    interests = [*profile.interests, *profile.preferred_domains]
    if not have and not interests:
        return {"status": "insufficient_profile", "recommendations": [],
                "message": "Add skills, projects or interests to get recommendations."}
    roles = taxonomy.roles()
    query = " ".join([profile.summary, *interests, *have, *(f"{p.name} {p.description}" for p in profile.projects)])
    docs = [" ".join([r["name"], r["description"], *r["projectTypes"], *(s["skill"] for s in r["skills"])]) for r in roles]
    sims, method = similarity(query, docs)
    top_sim = max(sims, default=0) or 1.0
    education = " ".join(f"{e.degree} {e.branch}" for e in profile.education).lower()
    families = affinity(have)
    focus = []
    for role in roles:
        focus.append(sum(strength(have[s["skill"]]) * idf()[s["skill"]] * s["importance"] / 5
                         for s in role["skills"] if s["skill"] in have and s["skill"] not in GENERIC))
    top_focus = max(focus, default=0) or 1.0
    results = []
    for role, sim, focused in zip(roles, sims, focus):
        def coverage(kind):
            items = [s for s in role["skills"] if s["kind"] == kind]
            total = sum(s["importance"] * idf()[s["skill"]] for s in items)
            return sum(s["importance"] * idf()[s["skill"]] * taxonomy.credit(have.get(s["skill"]), s["level"]) for s in items) / total if total else 0.0
        words = role["name"].lower()
        liked = [i for i in interests if i.strip() and (i.lower() in f"{words} {role['description'].lower()}" or words in i.lower())]
        family = next((f for f, names in FAMILIES.items() if role["name"] in names), "")
        role_skills = {s["skill"] for s in role["skills"]}
        used = sorted(k for k, v in have.items() if k in role_skills and v["used"])
        parts = {"required_skills": coverage("required"), "preferred_skills": coverage("preferred"),
                 "profile_focus": focused / top_focus, "domain_match": families.get(family, 0.0),
                 "text_similarity": sim / top_sim, "interests": 1.0 if liked else 0.0,
                 "education": 1.0 if any(k in education for k in role["education"]) else 0.0}
        core, missing = taxonomy.core_strength(role, have)
        gate = 0.2 + 0.8 * core
        if taxonomy.core_of(role)[0]["skill"] not in have:
            gate = min(gate, 0.3)
        matched = sorted(role_skills & have.keys())
        reasons = []
        if matched: reasons.append(f"You show {len(matched)} of {len(role_skills)} mapped skills.")
        if used: reasons.append(f"Your projects, experience or certifications use {', '.join(used[:5])}.")
        if parts["domain_match"] >= 0.8: reasons.append(f"Your strongest evidence is in {family}.")
        if liked: reasons.append(f"Matches your interest in {', '.join(liked)}.")
        if not matched and not liked: continue
        score = 100 * gate * sum(WEIGHTS[k] * v for k, v in parts.items())
        results.append({
            "role": role["name"], "description": role["description"], "score": round(score, 1),
            "breakdown": {k: {"value": round(v, 3), "weight": WEIGHTS[k]} for k, v in parts.items()},
            "core_multiplier": round(gate, 2), "core_missing": missing,
            "reasons": reasons,
            "skills_possessed": [{"skill": s, "source": have[s]["source"]} for s in matched],
            "skills_required": [s["skill"] for s in role["skills"] if s["kind"] == "required"],
            "skills_preferred": [s["skill"] for s in role["skills"] if s["kind"] == "preferred"]})
    results.sort(key=lambda r: (-r["score"], r["role"]))
    return {"status": "ok" if results else "no_match", "similarity_method": method, "recommendations": results[:limit]}
