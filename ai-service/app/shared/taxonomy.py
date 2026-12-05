import json, re
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "datasets"
# Too ambiguous to detect in free prose; accepted only when listed as a skill.
LIST_ONLY = {"c", "r", "go", "ts", "node", "express", "rest", "torch", "networking", "algorithms",
             "swift", "unity", "spark", "oracle", "unreal"}

class DatasetError(RuntimeError):
    pass

def load(rel: str):
    try:
        data = json.loads((DATA / rel).read_text())
    except (OSError, ValueError) as exc:
        raise DatasetError(f"Reference dataset unavailable: {rel}") from exc
    if not data:
        raise DatasetError(f"Reference dataset is empty: {rel}")
    return data

@lru_cache
def skills():
    return {s["name"]: s for s in load("skills/skills.json")}

@lru_cache
def aliases():
    return {a.lower(): n for n, s in skills().items() for a in [n, *s["synonyms"]]}

@lru_cache
def roles():
    maps = {m["role"]: m["skills"] for m in load("career_role_skills/mappings.json")}
    return [{**r, "skills": maps[r["name"]]} for r in load("career_roles/roles.json")]

def normalize(name: str) -> str:
    key = " ".join(name.split()).lower()
    return aliases().get(key, " ".join(name.split()))

def find_in_text(text: str) -> list[str]:
    low, found = text.lower(), set()
    for alias, name in aliases().items():
        if alias not in LIST_ONLY and re.search(rf"(?<![\w+#]){re.escape(alias)}(?![\w+#])", low):
            found.add(name)
    return sorted(found)

def evidence(profile) -> dict:
    """Skill -> {source: explicit|inferred, level, where[]}. Inferred skills never get a level."""
    out = {}
    for s in profile.skills:
        out[normalize(s.name)] = {"source": "explicit", "level": s.level, "where": ["skills list"]}
    texts = [(f"project: {p.name}", " ".join([p.name, p.description, *p.technologies])) for p in profile.projects]
    texts += [(f"experience: {e.role}", f"{e.role} {e.description}") for e in profile.experience]
    texts += [("certification", c) for c in profile.certifications]
    for where, text in texts:
        for name in find_in_text(text):
            item = out.setdefault(name, {"source": "inferred", "level": None, "where": []})
            if where not in item["where"]:
                item["where"].append(where)
    return out
