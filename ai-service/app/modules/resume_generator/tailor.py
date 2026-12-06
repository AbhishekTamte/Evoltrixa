"""Fits a profile to a layout. Extractive only: sentences and entries are selected, never rewritten, so nothing is invented.
Sentences are ranked with TextRank (PageRank over TF-IDF similarity), boosted for measurable results and target-role terms."""
import re
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from app.shared import taxonomy

LIMITS = {
    "classic": dict(summary_words=65, summary=3, skills=32, experience=4, projects=4, bullets=3, certifications=5, activities=3),
    "modern": dict(summary_words=50, summary=2, skills=28, experience=3, projects=3, bullets=3, certifications=4, activities=2),
    "compact": dict(summary_words=38, summary=2, skills=22, experience=2, projects=3, bullets=2, certifications=3, activities=0),
}

def sentences(text: str) -> list[str]:
    return [p.strip(" \u2022-") for p in re.split(r"\n+|(?<=[.!?])\s+(?=[A-Z])", text or "") if p.strip(" \u2022-")]

def rank(items: list[str], terms: set[str]) -> list[float]:
    n = len(items)
    if n < 2:
        return [1.0] * n
    try:
        matrix = TfidfVectorizer(stop_words="english").fit_transform(items)
        graph = (matrix @ matrix.T).toarray()
    except ValueError:  # nothing but stop words
        graph = np.zeros((n, n))
    np.fill_diagonal(graph, 0)
    totals = graph.sum(axis=1, keepdims=True)
    graph = np.divide(graph, totals, out=np.full_like(graph, 1 / n), where=totals > 0)
    score = np.full(n, 1 / n)
    for _ in range(40):
        score = 0.15 / n + 0.85 * graph.T @ score
    out = []
    for text, value in zip(items, score):
        hits = len(terms & set(taxonomy.find_in_text(text)))
        out.append(float(value) * n + (0.6 if re.search(r"\d", text) else 0) + 0.3 * min(hits, 3))
    return out

def pick(scores: list[float], count: int, first: bool = False) -> list[int]:
    order = sorted(range(len(scores)), key=lambda i: (-(scores[i] + (100 if first and i == 0 else 0)), i))
    return sorted(order[:count])

def summarize(text: str, words: int, count: int, terms: set[str]) -> str:
    parts = sentences(text)
    if len(parts) <= count and len(text.split()) <= words:
        return text
    scores = rank(parts, terms)
    chosen, used = [], 0
    # The opening sentence says who the person is, so it is always kept.
    for i in sorted(range(len(parts)), key=lambda i: (i != 0, -scores[i])):
        size = len(parts[i].split())
        if not chosen or (len(chosen) < count and used + size <= words):
            chosen.append(i); used += size
    return " ".join(parts[i] for i in sorted(chosen))

def bullets(text: str, count: int, terms: set[str]) -> str:
    parts = sentences(text)
    return "\n".join(parts[i] for i in pick(rank(parts, terms), count))

def fit(profile, template: str, role: str = "", tighten: int = 0):
    """Returns (a shortened copy, plain-language notes on what was left out)."""
    limit = dict(LIMITS[template])
    if tighten:
        for key, floor in (("summary_words", 25), ("skills", 16), ("experience", 1), ("projects", 2), ("bullets", 1), ("certifications", 1)):
            limit[key] = max(floor, limit[key] - tighten * (6 if key == "summary_words" else 3 if key == "skills" else 1))
        limit["activities"] = max(0, limit["activities"] - tighten)
    spec = next((r for r in taxonomy.roles() if r["name"] == role), None)
    terms = {s["skill"] for s in spec["skills"]} if spec else set()
    out, notes = profile.model_copy(deep=True), []

    out.summary = summarize(profile.summary, limit["summary_words"], limit["summary"], terms)
    if out.summary != profile.summary:
        notes.append(f"Summary shortened from {len(profile.summary.split())} to {len(out.summary.split())} words.")
    used = taxonomy.evidence(profile)
    if len(out.skills) > limit["skills"]:
        def value(s):
            name = taxonomy.normalize(s.name)
            return 3 * (name in terms) + (s.level or 0) / 4 + bool(used.get(name, {}).get("used"))
        keep = pick([value(s) for s in out.skills], limit["skills"])
        notes.append(f"{len(out.skills) - len(keep)} lower-priority skills left out.")
        out.skills = [out.skills[i] for i in keep]

    def entries(rows, count, label, text_of):
        if len(rows) <= count:
            return rows
        scores = []
        for i, row in enumerate(rows):
            text = text_of(row)
            scores.append(2 * len(terms & set(taxonomy.find_in_text(text))) + bool(re.search(r"\d", text)) - 0.1 * i)
        keep = pick(scores, count)
        if label:
            notes.append(f"{len(rows) - len(keep)} {label} left out.")
        return [rows[i] for i in keep]

    out.experience = entries(out.experience, limit["experience"], "experience entries", lambda e: f"{e.role} {e.description}")
    out.projects = entries(out.projects, limit["projects"], "projects", lambda p: " ".join([p.name, p.description, *p.technologies]))
    trimmed = 0
    for row in [*out.experience, *out.projects]:
        before = len(sentences(row.description))
        row.description = bullets(row.description, limit["bullets"], terms)
        trimmed += max(0, before - limit["bullets"])
    if trimmed:
        notes.append(f"{trimmed} less informative bullet points left out.")
    for key in ("certifications", "activities"):
        rows = getattr(out, key)
        if len(rows) > limit[key]:
            notes.append(f"{len(rows) - limit[key]} {key} left out.")
            setattr(out, key, entries(rows, limit[key], "", str) if limit[key] else [])
    if template != "classic":
        out.activities = [summarize(a, 30, 1, terms) for a in out.activities]
    for e in out.education:
        e.coursework = e.coursework[:6]
    if notes and spec:
        notes.insert(0, f"Content was prioritised for {role}.")
    return out, notes
