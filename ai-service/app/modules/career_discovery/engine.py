from app.shared import taxonomy
from app.shared.embeddings import similarity

WEIGHTS = {"required_skills": 0.55, "preferred_skills": 0.15, "text_similarity": 0.10,
           "interests": 0.10, "education": 0.05, "experience_evidence": 0.05}

def credit(item, target: int) -> float:
    if not item:
        return 0.0
    if item["source"] == "inferred":
        return 0.4
    if item["level"] is None:
        return 0.6
    return min(1.0, item["level"] / target)

def recommend(profile, limit: int = 6) -> dict:
    have = taxonomy.evidence(profile)
    interests = [*profile.interests, *profile.preferred_domains]
    if not have and not interests:
        return {"status": "insufficient_profile", "recommendations": [],
                "message": "Add skills, projects or interests to get recommendations."}
    roles = taxonomy.roles()
    query = " ".join([profile.summary, *interests, *have,
                      *(f"{p.name} {p.description}" for p in profile.projects)])
    docs = [" ".join([r["name"], r["description"], *r["projectTypes"], *(s["skill"] for s in r["skills"])]) for r in roles]
    sims, method = similarity(query, docs)
    education = " ".join(f"{e.degree} {e.branch}" for e in profile.education).lower()
    results = []
    for role, sim in zip(roles, sims):
        def coverage(kind):
            items = [s for s in role["skills"] if s["kind"] == kind]
            total = sum(s["importance"] for s in items)
            return sum(s["importance"] * credit(have.get(s["skill"]), s["level"]) for s in items) / total if total else 0.0
        words = role["name"].lower()
        liked = [i for i in interests if i.strip() and (i.lower() in f"{words} {role['description'].lower()}" or words in i.lower())]
        role_skills = {s["skill"] for s in role["skills"]}
        used = [k for k, v in have.items() if k in role_skills and any(w != "skills list" for w in v["where"])]
        parts = {"required_skills": coverage("required"), "preferred_skills": coverage("preferred"),
                 "text_similarity": sim, "interests": 1.0 if liked else 0.0,
                 "education": 1.0 if any(k in education for k in role["education"]) else 0.0,
                 "experience_evidence": min(1.0, len(used) / 3)}
        matched = sorted(role_skills & have.keys())
        reasons = []
        if matched: reasons.append(f"You show {len(matched)} of {len(role_skills)} mapped skills.")
        if liked: reasons.append(f"Matches your interest in {', '.join(liked)}.")
        if parts["education"]: reasons.append("Your field of study is relevant.")
        if used: reasons.append(f"Projects, experience or certifications mention {', '.join(sorted(used)[:5])}.")
        results.append({
            "role": role["name"], "description": role["description"],
            "score": round(100 * sum(WEIGHTS[k] * v for k, v in parts.items()), 1),
            "breakdown": {k: {"value": round(v, 3), "weight": WEIGHTS[k]} for k, v in parts.items()},
            "reasons": reasons,
            "skills_possessed": [{"skill": s, "source": have[s]["source"]} for s in matched],
            "skills_required": [s["skill"] for s in role["skills"] if s["kind"] == "required"],
            "skills_preferred": [s["skill"] for s in role["skills"] if s["kind"] == "preferred"]})
    results = [r for r in results if r["reasons"]]
    results.sort(key=lambda r: (-r["score"], r["role"]))
    return {"status": "ok" if results else "no_match", "similarity_method": method, "recommendations": results[:limit]}
