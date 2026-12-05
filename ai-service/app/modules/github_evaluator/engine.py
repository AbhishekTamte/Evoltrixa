"""Evaluates a public repository through the GitHub REST API. Repository code is never executed."""
import base64, json, logging, os, re, urllib.error, urllib.request
from . import analysis, review
from urllib.parse import quote
from app.shared import taxonomy

log = logging.getLogger(__name__)

MAX_BYTES, MAX_FILE_SIZE = 3_000_000, 150_000

def file_budget() -> int:
    # Each file costs one API request; unauthenticated clients get few per hour.
    return 40 if os.getenv("GITHUB_TOKEN") else 15
CODE_EXT = (".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".go", ".c", ".cpp", ".rs", ".rb", ".php")
WEIGHTS = {"documentation": 0.25, "organization": 0.15, "technology": 0.10, "structure": 0.15,
           "implementation": 0.20, "maintainability": 0.15}

class GitHubError(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code, self.status = code, status

def parse_url(url: str) -> tuple[str, str]:
    m = re.fullmatch(r"https://(?:www\.)?github\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9._-]{1,100}?)(?:\.git)?/?", url.strip())
    if not m or m[2] in (".", ".."):
        raise GitHubError("invalid_url", "Enter a URL like https://github.com/owner/repository", 422)
    return m[1], m[2]

def http_fetch(path: str):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "evoltrixa"}
    if os.getenv("GITHUB_TOKEN"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    try:
        with urllib.request.urlopen(urllib.request.Request("https://api.github.com" + path, headers=headers), timeout=15) as res:
            body = res.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise GitHubError("too_large", "GitHub response exceeds the size limit.", 413)
        return json.loads(body)
    except urllib.error.HTTPError as e:
        if e.code == 429 or (e.code == 403 and e.headers.get("x-ratelimit-remaining") == "0"):
            raise GitHubError("rate_limited", "GitHub rate limit reached. Retry later or set GITHUB_TOKEN.", 429) from e
        if e.code == 404:
            raise GitHubError("not_found", "Repository not found. If it is private, authentication is required.", 404) from e
        if e.code == 409:
            raise GitHubError("empty_repository", "The repository is empty.", 422) from e
        raise GitHubError("github_error", f"GitHub returned HTTP {e.code}.", 502) from e
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        raise GitHubError("unreachable", "Could not read a response from GitHub.", 502) from e

def evaluate(url: str, fetch=http_fetch) -> dict:
    owner, repo = parse_url(url)
    base = f"/repos/{owner}/{repo}"
    meta = fetch(base)
    if meta.get("private"):
        raise GitHubError("private", "This repository is private; authentication is required.", 403)
    notes = []
    def optional(path, default, label):
        try:
            return fetch(path)
        except GitHubError as e:
            if e.code == "rate_limited": raise
            notes.append(f"{label} not inspected: {e}")
            return default
    def decode(obj):
        return base64.b64decode(obj.get("content", "")).decode("utf-8", "replace")
    # The tree is essential: without it there is nothing honest to score.
    tree = fetch(f"{base}/git/trees/{quote(meta['default_branch'], safe='')}?recursive=1")
    files = [t for t in tree.get("tree", []) if t["type"] == "blob"]
    if tree.get("truncated"): notes.append("GitHub truncated the file tree.")
    languages = optional(f"{base}/languages", {}, "Languages")
    readme_obj = optional(f"{base}/readme", None, "README")
    readme = decode(readme_obj) if readme_obj else ""
    paths = [f["path"] for f in files]
    vendored = re.compile(r"(^|/)(node_modules|vendor|dist|build|venv|\.venv)/|\.min\.js$")
    source = [f for f in files if f["path"].endswith(CODE_EXT) and not vendored.search(f["path"])]
    manifests = [f for f in files if f["path"].split("/")[-1] in ("package.json", "requirements.txt", "pyproject.toml", "pom.xml", "go.mod", "Dockerfile")][:4]
    sample = analysis.choose([f for f in source if f.get("size", 0) <= MAX_FILE_SIZE], file_budget())
    texts = {}
    for f in manifests + sample:
        obj = optional(f"{base}/contents/{quote(f['path'])}", None, f["path"])
        if obj: texts[f["path"]] = decode(obj)
    inspected = [f["path"] for f in sample if f["path"] in texts]
    reports = [analysis.analyze_file(p, texts[p]) for p in inspected]
    findings = sorted((f for r in reports for f in r["findings"]), key=lambda f: analysis.ORDER[f["severity"]])
    issues = [f"{f['file']}{':' + str(f['line']) if f['line'] else ''}: {f['message']}" for f in findings]
    metrics = analysis.summarize(reports, paths, readme)
    manifest_texts = {f["path"]: texts[f["path"]] for f in manifests if f["path"] in texts}
    imported = analysis.technologies(manifest_texts, {p: texts[p] for p in inspected})
    tech = sorted(set(languages) | set(taxonomy.find_in_text(" ".join(manifest_texts.values()))) | set(imported))
    if any(p.endswith("Dockerfile") for p in paths): tech = sorted(set(tech) | {"Docker"})
    has = lambda rx: any(re.search(rx, p, re.I) for p in paths)
    strengths, weaknesses, advice, checklist = [], [], [], []
    def score(dimension, checks):
        total = 0
        for ok, points, good, bad, fix in checks:
            checklist.append({"dimension": dimension, "passed": bool(ok), "points": points, "detail": good if ok else bad})
            if ok: total += points; strengths.append(good)
            else: weaknesses.append(bad); advice.append(fix)
        return total
    scores = {
        "documentation": score("documentation", [
            (len(readme) > 200, 40, "README has meaningful content", "README is missing or very short", "Write a README explaining the purpose of the project"),
            (bool(re.search(r"(?i)\b(install|setup|getting started)", readme)), 25, "Setup is documented", "No setup instructions found", "Add installation steps"),
            (bool(re.search(r"(?i)\b(usage|example|run)\b", readme)), 20, "Usage is documented", "No usage section found", "Add usage examples"),
            (has(r"^(license|licence)"), 15, "Licence file present", "No licence file", "Add a licence")]),
        "organization": score("organization", [
            (any("/" in f["path"] for f in source), 60, "Source is grouped into folders", "No source files inside folders", "Group source files by responsibility"),
            (has(r"^\.gitignore$"), 40, ".gitignore present", "No .gitignore", "Add a .gitignore")]),
        "technology": min(100, 25 * len(tech)),
        "structure": score("structure", [
            (bool(manifests), 60, "Dependency or build manifest present", "No dependency manifest found", "Declare dependencies in a manifest"),
            (not has(r"(^|/)(node_modules|venv|__pycache__)/|(^|/)\.env$"), 40, "No committed dependency folders or .env", "Dependency folders or .env are committed", "Remove them and rotate any exposed secrets")]),
        "implementation": min(100, round(len(source) * 5 + sum(f.get("size", 0) for f in source) / 1000)),
    }
    if inspected:
        scores["maintainability"] = max(0, score("maintainability", [
            (has(r"(^|/)(tests?|__tests__)/|\.(test|spec)\.|(^|/)test_"), 50, "Test files present", "No test files found", "Add automated tests"),
            (has(r"^\.github/workflows/"), 20, "CI workflow present", "No CI workflow", "Add a CI workflow")]) + analysis.quality_points(metrics))
    else:
        scores["maintainability"] = None
        notes.append("No source file contents were inspected, so maintainability is not scored.")
    scored = {k: v for k, v in scores.items() if v is not None}
    overall = round(sum(WEIGHTS[k] * v for k, v in scored.items()) / sum(WEIGHTS[k] for k in scored), 1)
    advice = list(dict.fromkeys(analysis.advice(findings) + advice))
    result = {"repository": f"{owner}/{repo}", "overall_score": overall,
            "description": meta.get("description") or "", "stars": meta.get("stargazers_count", 0), "pushed_at": meta.get("pushed_at") or "",
            "checks": checklist, "metrics": metrics, "findings": findings[:80],
            "files": [{k: v for k, v in r.items() if k != "findings"} | {"findings": len(r["findings"])} for r in reports],
            "dimensions": {k: {"score": v, "weight": WEIGHTS[k]} for k, v in scores.items()},
            "languages": languages, "technologies": tech, "strengths": strengths, "weaknesses": weaknesses,
            "recommendations": advice, "static_analysis_issues": issues[:50], "ai_review": None,
            "inspected": {"metadata": True, "readme": bool(readme), "file_tree_entries": len(paths),
                          "manifests": [f["path"] for f in manifests if f["path"] in texts],
                          "source_files": inspected, "source_files_total": len(source)},
            "coverage_note": f"{len(inspected)} of {len(source)} source files were inspected by static checks. Nothing was executed.",
            "notes": notes}
    if review.enabled() and inspected:
        try:
            result["ai_review"] = review.review(readme, {p: texts[p] for p in inspected})
        except Exception as exc:
            log.warning("AI review failed: %s", exc)
            notes.append("The local AI review could not be completed; the scored analysis is unaffected.")
    return result
