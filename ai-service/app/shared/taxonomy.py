import json, re
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "datasets"
# Too ambiguous to detect in free prose; accepted only when listed as a skill.
LIST_ONLY = {"c", "r", "go", "ts", "node", "express", "rest", "torch", "networking", "algorithms",
             "swift", "unity", "spark", "oracle", "unreal",
             "regression", "classification", "model evaluation", "s3", "rds"}
# Using the skill on the left is reasonable (but unverified) evidence of those on the right.
IMPLIES = {"Scikit-learn": ["Machine Learning", "Python"], "XGBoost": ["Machine Learning"], "Feature Engineering": ["Machine Learning"],
           "TensorFlow": ["Deep Learning", "Machine Learning"], "PyTorch": ["Deep Learning", "Machine Learning", "Python"],
           "Pandas": ["Python"], "NumPy": ["Python"], "Django": ["Python"], "Flask": ["Python"], "FastAPI": ["Python"], "Streamlit": ["Python"],
           "Power BI": ["Data Visualization"], "Tableau": ["Data Visualization"], "DAX": ["Power BI"], "Exploratory Data Analysis": ["Statistics"],
           "React": ["JavaScript"], "Node.js": ["JavaScript"], "Spring Boot": ["Java"], "MySQL": ["SQL"], "PostgreSQL": ["SQL"],
           "AWS Lambda": ["AWS"], "DynamoDB": ["AWS"], "Laravel": ["PHP"]}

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
    """Skill -> {source: explicit|implied|inferred, level, where[], used}. Only stated skills get a level."""
    out = {}
    for s in profile.skills:
        name = normalize(s.name)
        old = out.get(name)
        level = max(filter(None, [s.level, old and old["level"]]), default=None)
        out[name] = {"source": "explicit", "level": level, "where": ["skills list"], "used": False}
    texts = [(f"project: {p.name}", " ".join([p.name, p.description, *p.technologies])) for p in profile.projects]
    texts += [(f"experience: {e.role}", f"{e.role} {e.description}") for e in profile.experience]
    texts += [("certification", c) for c in profile.certifications]
    for where, text in texts:
        for name in find_in_text(text):
            item = out.setdefault(name, {"source": "inferred", "level": None, "where": [], "used": False})
            item["used"] = True
            if where not in item["where"]:
                item["where"].append(where)
    for base, item in list(out.items()):
        for name in IMPLIES.get(base, []):
            other = out.get(name)
            if not other:
                out[name] = {"source": "implied", "level": None, "where": [base], "used": item["used"]}
            elif other["source"] == "inferred":
                other.update(source="implied", where=[base, *other["where"]])
    return out

CREDIT = {"explicit": 0.7, "implied": 0.6, "inferred": 0.45}

def credit(item, target: int) -> float:
    """How far the evidence goes toward the suggested level, 0..1."""
    if not item:
        return 0.0
    if item["level"] is None:
        # Use in a project or job is stronger than a bare mention.
        return CREDIT[item["source"]] + (0.1 if item.get("used") else 0.0)
    return min(1.0, item["level"] / target)

def core_of(role) -> list[dict]:
    """Defining skills: the role's first required skill plus any other of top importance."""
    required = [s for s in role["skills"] if s["kind"] == "required"]
    return [required[0], *(s for s in required[1:] if s["importance"] >= 5)]

def core_strength(role, have) -> tuple[float, list[str]]:
    core = core_of(role)
    values = [credit(have.get(s["skill"]), s["level"]) for s in core]
    # The first (signature) skill counts double.
    return (values[0] * 2 + sum(values[1:])) / (len(values) + 1), [s["skill"] for s in core if s["skill"] not in have]
