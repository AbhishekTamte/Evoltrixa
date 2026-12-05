from app.shared import taxonomy

LEVELS = {1: "beginner", 2: "intermediate", 3: "advanced", 4: "expert"}

def compare(spec: dict, have: dict) -> tuple[str, str]:
    name, target = spec["skill"], spec["level"]
    item = have.get(name)
    if item and item["source"] == "inferred":
        return "partial", f"Inferred from {', '.join(item['where'])}; proficiency unverified."
    if item:
        if item["level"] is None:
            return "partial", "Listed without a proficiency level."
        if item["level"] >= target:
            return "matched", f"Your {LEVELS[item['level']]} level meets the suggested {LEVELS[target]}."
        return "partial", f"Your level is {LEVELS[item['level']]}; suggested is {LEVELS[target]}."
    near = [r for r in taxonomy.skills()[name]["related"] if r in have]
    if near:
        return "missing", f"Not found. Your related skill(s) {', '.join(near)} may help you learn it."
    return "missing", "Not found in your profile."

def analyze(profile, selected: list[str]) -> dict:
    """selected is in priority order, highest first."""
    known = {r["name"]: r for r in taxonomy.roles()}
    selected = list(dict.fromkeys(selected))
    unknown = [r for r in selected if r not in known]
    if unknown:
        raise ValueError(f"Unknown career role(s): {', '.join(unknown)}")
    if not selected:
        raise ValueError("Select at least one career role first.")
    have = taxonomy.evidence(profile)
    reports, gaps, demand = [], {}, {}
    for rank, name in enumerate(selected):
        rows = []
        for spec in known[name]["skills"]:
            status, why = compare(spec, have)
            rows.append({**spec, "status": status, "explanation": why})
            if spec["kind"] == "required":
                demand.setdefault(spec["skill"], []).append(name)
            if status != "matched":
                g = gaps.setdefault(spec["skill"], {"score": 0.0, "roles": [], "status": status})
                factor = (1.0 if status == "missing" else 0.5) * (1.0 if spec["kind"] == "required" else 0.6)
                g["score"] += spec["importance"] * factor / (1 + 0.25 * rank)
                g["roles"].append(name)
        total = sum(r["importance"] for r in rows)
        value = {"matched": 1.0, "partial": 0.5, "missing": 0.0}
        reports.append({"role": name, "coverage": round(100 * sum(r["importance"] * value[r["status"]] for r in rows) / total, 1),
                        "skills": rows})
    priorities = []
    for skill, g in sorted(gaps.items(), key=lambda kv: (-kv[1]["score"], kv[0])):
        action = (f"Learn the basics of {skill}, then build a small project that uses it." if g["status"] == "missing"
                  else f"Practise {skill} further and record your proficiency with project evidence.")
        priorities.append({"skill": skill, "status": g["status"], "roles": g["roles"], "score": round(g["score"], 2),
                           "priority": "high" if g["score"] >= 4 else "medium" if g["score"] >= 2 else "low",
                           "recommendation": action})
    return {"roles": reports, "common_skills": [{"skill": s, "roles": r} for s, r in demand.items() if len(r) > 1],
            "priorities": priorities}
