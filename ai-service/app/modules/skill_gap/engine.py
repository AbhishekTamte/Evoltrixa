from app.shared import taxonomy

LEVELS = {1: "beginner", 2: "intermediate", 3: "advanced", 4: "expert"}

def compare(spec: dict, have: dict) -> tuple[str, str]:
    name, target = spec["skill"], spec["level"]
    item = have.get(name)
    if item and item["source"] == "implied":
        return "partial", f"Implied by {item['where'][0]}. Add it to your skills with a level to confirm."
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
        role = known[name]
        core_names = {c["skill"] for c in taxonomy.core_of(role)}
        for r in rows:
            r["core"] = r["skill"] in core_names
        def covered(kind):
            items = [r for r in rows if r["kind"] == kind]
            total = sum(r["importance"] for r in items)
            return sum(r["importance"] * taxonomy.credit(have.get(r["skill"]), r["level"]) for r in items) / total if total else 0.0
        has_preferred = any(r["kind"] == "preferred" for r in rows)
        base = 0.85 * covered("required") + 0.15 * covered("preferred") if has_preferred else covered("required")
        core, missing = taxonomy.core_strength(role, have)
        value = base * (0.2 + 0.8 * core)
        signature = taxonomy.core_of(role)[0]["skill"]
        if signature not in have:
            value = min(value, 0.10)
        percent = round(100 * value, 1)
        if signature not in have:
            verdict = f"Not ready: you show no {signature}, the defining skill of this role."
        elif missing:
            verdict = f"Major gap: core skill(s) {', '.join(missing)} not found."
        elif percent >= 75:
            verdict = "Strong match on the mapped skills."
        elif percent >= 45:
            verdict = "Developing: core skills present, with gaps to close."
        else:
            verdict = "Early stage: build depth in the core skills."
        for skill in missing:
            if skill in gaps: gaps[skill]["score"] += 3 / (1 + 0.25 * rank)
        reports.append({"role": name, "coverage": percent, "verdict": verdict, "core_missing": missing, "skills": rows})
    priorities = []
    for skill, g in sorted(gaps.items(), key=lambda kv: (-kv[1]["score"], kv[0])):
        action = (f"Learn the basics of {skill}, then build a small project that uses it." if g["status"] == "missing"
                  else f"Practise {skill} further and record your proficiency with project evidence.")
        priorities.append({"skill": skill, "status": g["status"], "roles": g["roles"], "score": round(g["score"], 2),
                           "priority": "high" if g["score"] >= 4 else "medium" if g["score"] >= 2 else "low",
                           "recommendation": action})
    return {"roles": reports, "common_skills": [{"skill": s, "roles": r} for s, r in demand.items() if len(r) > 1],
            "priorities": priorities}
