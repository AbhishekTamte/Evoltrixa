"""Evaluates a public repository through the GitHub REST API. Repository code is never executed."""
import base64, json, logging, os, re, time, urllib.error, urllib.request
from collections import OrderedDict
from . import analysis, review, security
from urllib.parse import quote
from app.shared import taxonomy

log = logging.getLogger(__name__)

MAX_BYTES, MAX_FILE_SIZE = 3_000_000, 150_000

def file_budget() -> int:
    # Each file costs one API request; unauthenticated clients get few per hour.
    return 40 if os.getenv("GITHUB_TOKEN") else 15
CODE_EXT = (".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".go", ".c", ".cpp", ".rs", ".rb", ".php")
WEIGHTS = {"documentation": 0.20, "organization": 0.12, "technology": 0.08, "structure": 0.12,
           "implementation": 0.18, "maintainability": 0.15, "security": 0.15}

class GitHubError(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code, self.status = code, status

def parse_url(url: str) -> tuple[str, str]:
    m = re.fullmatch(r"https://(?:www\.)?github\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9._-]{1,100}?)(?:\.git)?/?", url.strip())
    if not m or m[2] in (".", ".."):
        raise GitHubError("invalid_url", "Enter a URL like https://github.com/owner/repository", 422)
    return m[1], m[2]

CACHE_SECONDS, CACHE_ENTRIES = 900, 600
_cache: "OrderedDict[str, tuple[float, object]]" = OrderedDict()

def http_fetch(path: str):
    """GitHub GET with a short cache, so evaluating a repository again does not spend the request limit."""
    hit = _cache.get(path)
    if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
        return hit[1]
    data = request_github(path)
    _cache[path] = (time.monotonic(), data)
    _cache.move_to_end(path)
    while len(_cache) > CACHE_ENTRIES:
        _cache.popitem(last=False)
    return data

def limit_message(headers) -> str:
    try:
        minutes = max(1, int((int(headers.get("x-ratelimit-reset")) - time.time()) // 60) + 1)
        when = f" It resets in about {minutes} minute(s)."
    except (TypeError, ValueError):
        when = ""
    hint = "" if os.getenv("GITHUB_TOKEN") else " Add GITHUB_TOKEN to ai-service/.env and restart to get 5000 requests per hour."
    return f"GitHub rate limit reached.{when}{hint}"

def rate_status() -> dict:
    """Checking the limit does not count against it."""
    data = request_github("/rate_limit")["resources"]["core"]
    return {"token": bool(os.getenv("GITHUB_TOKEN")), "limit": data["limit"], "remaining": data["remaining"], "reset": data["reset"],
            "per_repository": file_budget() + 12}

def request_github(path: str):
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
            raise GitHubError("rate_limited", limit_message(e.headers), 429) from e
        if e.code == 401:
            raise GitHubError("bad_token", "GitHub rejected GITHUB_TOKEN. Create a new token or remove it from ai-service/.env.", 502) from e
        if e.code == 404:
            raise GitHubError("not_found", "Repository not found. If it is private, authentication is required.", 404) from e
        if e.code == 409:
            raise GitHubError("empty_repository", "The repository is empty.", 422) from e
        raise GitHubError("github_error", f"GitHub returned HTTP {e.code}.", 502) from e
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        raise GitHubError("unreachable", "Could not read a response from GitHub.", 502) from e

def evaluate(url: str, fetch=http_fetch, osv=security.osv_query) -> dict:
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
    manifests = [f for f in files if f["path"].split("/")[-1] in ("package.json", "requirements.txt", "pyproject.toml", "pom.xml", "go.mod", "Dockerfile") and not re.search(r"(^|/)(node_modules|vendor)/", f["path"])][:8]
    workflows = [f for f in files if f["path"].startswith(".github/workflows/")][:3]
    sample = analysis.choose([f for f in source if f.get("size", 0) <= MAX_FILE_SIZE], file_budget())
    texts = {}
    for f in manifests + workflows + sample:
        obj = optional(f"{base}/contents/{quote(f['path'])}", None, f["path"])
        if obj: texts[f["path"]] = decode(obj)
    inspected = [f["path"] for f in sample if f["path"] in texts]
    reports = [analysis.analyze_file(p, texts[p]) for p in inspected]
    extra = security.scan_paths(paths)
    for f in manifests + workflows:
        if f["path"] in texts and f["path"] not in inspected:
            extra += security.scan_text(f["path"], texts[f["path"]])
    findings = sorted([f for r in reports for f in r["findings"]] + extra, key=lambda f: analysis.ORDER[f["severity"]])
    deps = security.dependencies({f["path"]: texts[f["path"]] for f in manifests if f["path"] in texts}, osv)
    commits = optional(f"{base}/commits?per_page=100", [], "Commit history")
    dates = [c.get("commit", {}).get("author", {}).get("date", "") for c in commits] if isinstance(commits, list) else []
    activity = {"commits_sampled": len(dates), "more_exist": len(dates) == 100,
                "active_days": len({d[:10] for d in dates if d}), "first": min(filter(None, dates), default="")[:10], "last": max(filter(None, dates), default="")[:10],
                "authors": len({c.get("commit", {}).get("author", {}).get("name") for c in commits}) if dates else 0}
    issues = [f"{f['file']}{':' + str(f['line']) if f['line'] else ''}: {f['message']}" for f in findings]
    metrics = analysis.summarize(reports, paths, readme)
    # Maintainability density is based on code quality; security is scored separately.
    severity = [f["severity"] for f in findings if f["kind"] not in ("security", "secret")]
    quality = metrics | {k: severity.count(k) for k in ("high", "medium", "low")}
    metrics |= {k: sum(f["severity"] == k for f in findings) for k in ("high", "medium", "low")}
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
            (has(r"^\.github/workflows/"), 20, "CI workflow present", "No CI workflow", "Add a CI workflow")]) + analysis.quality_points(quality))
    else:
        scores["maintainability"] = None
        notes.append("No source file contents were inspected, so maintainability is not scored.")
    if inspected:
        scores["security"] = security.score(findings, deps)
    else:
        scores["security"] = None
        notes.append("No source contents were inspected, so security is not scored.")
    secure = [f for f in findings if f["kind"] in ("security", "secret")]
    if deps["vulnerable"]:
        weaknesses.append(f"{len(deps['vulnerable'])} dependencies have known security advisories")
        advice.append("Upgrade the dependencies listed with advisories and test again.")
    if secure:
        weaknesses.append(f"{len(secure)} potential security issue(s) found")
    scored = {k: v for k, v in scores.items() if v is not None}
    overall = round(sum(WEIGHTS[k] * v for k, v in scored.items()) / sum(WEIGHTS[k] for k in scored), 1)
    advice = list(dict.fromkeys(analysis.advice(findings) + advice))
    result = {"repository": f"{owner}/{repo}", "overall_score": overall,
            "description": meta.get("description") or "", "stars": meta.get("stargazers_count", 0), "pushed_at": meta.get("pushed_at") or "",
            "checks": checklist, "metrics": metrics, "findings": findings[:150], "dependencies": deps, "activity": activity,
            "security": {"issues": len(secure), "high": sum(f["severity"] == "high" for f in secure),
                         "categories": {c: sum(f["category"] == c for f in secure) for c in sorted({f["category"] for f in secure})},
                         "areas_checked": ["Committed secrets and sensitive files", "Injection patterns", "Unsafe deserialization", "Weak cryptography",
                                           "Transport security", "Security configuration", "Container and workflow settings", "Pinned dependency advisories"],
                         "limit": "Pattern-based checks on inspected files only. It is not a penetration test, and no findings does not mean secure."},
            "duplicates": analysis.duplicates({p: texts[p] for p in inspected if not analysis.TEST.search(p)}),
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
