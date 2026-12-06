"""Static analysis of repository files. Text is parsed, never executed."""
import ast, json, re, warnings
from collections import Counter
from . import security

ORDER = {"high": 0, "medium": 1, "low": 2}
CATEGORY = {"secret": ("Secrets", "CWE-798"), "errors": ("Error handling", "CWE-396")}
ENTRY = re.compile(r"(?i)(^|/)(main|app|index|server|manage|views|models|routes?|api)\.\w+$")
TEST = re.compile(r"(?i)(^|/)(tests?|__tests__|spec)/|\.(test|spec)\.\w+$|(^|/)test_[^/]*$|Tests?\.java$")
SECRET = [(r"(?i)(api[_-]?key|secret|password|passwd|token)\w*\s*[:=]\s*['\"](?!<|\$|\{|your|change|example|x{4})[^'\"\s]{10,}['\"]", "possible hard-coded credential"),
          (r"AKIA[0-9A-Z]{16}", "what looks like an AWS access key"), (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "a private key"),
          (r"gh[pousr]_[A-Za-z0-9]{36}", "what looks like a GitHub token")]
ADVICE = {"secret": "Move credentials into environment variables and rotate any that were committed.",
          "security": "Replace risky calls with safe alternatives and validate all input.",
          "complexity": "Split complex or very long functions into smaller, named steps.",
          "errors": "Catch specific exceptions and report failures.",
          "syntax": "Fix files that cannot be parsed.",
          "size": "Break very large files into modules.",
          "style": "Apply a formatter and remove leftover debugging or TODO notes."}
IMPORTS = {"flask": "Flask", "django": "Django", "fastapi": "FastAPI", "pandas": "Pandas", "numpy": "NumPy", "sklearn": "Scikit-learn",
           "tensorflow": "TensorFlow", "keras": "TensorFlow", "torch": "PyTorch", "xgboost": "XGBoost", "cv2": "Computer Vision",
           "spacy": "Natural Language Processing", "nltk": "Natural Language Processing", "boto3": "AWS", "pymongo": "MongoDB", "streamlit": "Streamlit",
           "react": "React", "express": "Express.js", "mongoose": "MongoDB", "next": "Next.js", "tailwindcss": "Tailwind CSS"}

def choose(files: list[dict], budget: int) -> list[dict]:
    """A spread of entry points, tests and the larger files from different folders."""
    ranked = sorted(files, key=lambda f: (not ENTRY.search(f["path"]), -f.get("size", 0), f["path"]))
    tests = [f for f in ranked if TEST.search(f["path"])][:max(1, budget // 5)]
    picked, per_folder = list(tests), Counter()
    for limit in (4, 10_000):
        for f in ranked:
            folder = f["path"].rpartition("/")[0]
            if len(picked) < budget and f not in picked and not TEST.search(f["path"]) and per_folder[folder] < limit:
                picked.append(f); per_folder[folder] += 1
    return picked

def complexity(node) -> int:
    """McCabe-style count of decision points."""
    total, stack = 1, list(ast.iter_child_nodes(node))
    while stack:
        n = stack.pop()
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)): continue
        if isinstance(n, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.IfExp, ast.comprehension, ast.match_case)): total += 1
        if isinstance(n, ast.BoolOp): total += len(n.values) - 1
        stack += ast.iter_child_nodes(n)
    return total

def analyze_file(path: str, text: str) -> dict:
    lines, found = text.splitlines(), []
    def add(severity, kind, message, line=0):
        category, cwe = CATEGORY.get(kind, ("Code quality", ""))
        if kind == "security":
            category, cwe = ("Injection", "CWE-89" if "SQL" in message else "CWE-78" if "shell" in message else "CWE-79" if "HTML" in message else "CWE-95")
        found.append({"file": path, "line": line, "severity": severity, "kind": kind, "category": category, "cwe": cwe, "message": message})
    is_test = bool(TEST.search(path))
    for number, line in enumerate(lines, 1):
        for pattern, what in SECRET:
            if not is_test and re.search(pattern, line): add("high", "secret", f"Contains {what}", number)
    if not is_test:
        found += security.scan_text(path, text)
    comments = sum(bool(re.match(r"\s*(#|//|/\*|\*)", l)) for l in lines)
    long_lines = sum(len(l) > 120 for l in lines)
    if long_lines > 5: add("low", "style", f"{long_lines} lines are longer than 120 characters")
    todo = sum(bool(re.search(r"(#|//|/\*)\s*(TODO|FIXME|HACK)\b", l)) for l in lines)
    if todo: add("low", "style", f"{todo} TODO or FIXME note(s)")
    if len(lines) > 500: add("medium", "size", f"File has {len(lines)} lines")
    functions, worst, documented = 0, 0, 0
    if path.endswith(".py"):
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                tree = ast.parse(text)
            for n in ast.walk(tree):
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    functions += 1; documented += bool(ast.get_docstring(n))
                    score = complexity(n); worst = max(worst, score)
                    if score > 10: add("medium", "complexity", f"Function '{n.name}' has complexity {score}", n.lineno)
                    elif n.end_lineno - n.lineno > 80: add("medium", "complexity", f"Function '{n.name}' is over 80 lines", n.lineno)
                elif isinstance(n, ast.ExceptHandler) and n.type is None:
                    add("medium", "errors", "bare except hides errors", n.lineno)
                elif isinstance(n, ast.Call):
                    name = n.func.id if isinstance(n.func, ast.Name) else getattr(n.func, "attr", "")
                    if isinstance(n.func, ast.Name) and name in ("eval", "exec"): add("high", "security", f"Use of {name}()", n.lineno)
                    if any(k.arg == "shell" and getattr(k.value, "value", None) is True for k in n.keywords): add("high", "security", "Subprocess call with shell=True", n.lineno)
                    if name == "execute" and n.args and isinstance(n.args[0], (ast.JoinedStr, ast.BinOp)): add("high", "security", "SQL built by string formatting", n.lineno)
        except (SyntaxError, ValueError, RecursionError, MemoryError):
            add("medium", "syntax", "Could not be parsed as Python 3")
    elif re.search(r"\.[jt]sx?$", path):
        for number, line in enumerate(lines, 1):
            if re.search(r"(?<![.\w])eval\s*\(", line): add("high", "security", "Use of eval()", number)
            if "dangerouslySetInnerHTML" in line or re.search(r"\.innerHTML\s*=", line): add("medium", "security", "Raw HTML injection point", number)
            if re.search(r"catch\s*(\([^)]*\))?\s*\{\s*\}", line): add("medium", "errors", "Empty catch block", number)
        logs = sum("console.log(" in l for l in lines)
        if logs > 5: add("low", "style", f"{logs} console.log calls")
    return {"path": path, "lines": len(lines), "comment_ratio": round(comments / max(1, len(lines)), 3), "is_test": is_test,
            "functions": functions, "documented_functions": documented, "max_complexity": worst, "findings": found}

def summarize(reports: list[dict], paths: list[str], readme: str) -> dict:
    total = sum(r["lines"] for r in reports)
    functions = sum(r["functions"] for r in reports)
    severity = Counter(f["severity"] for r in reports for f in r["findings"])
    return {"lines_inspected": total, "python_functions": functions,
            "documented_functions_percent": round(100 * sum(r["documented_functions"] for r in reports) / functions) if functions else None,
            "max_complexity": max((r["max_complexity"] for r in reports), default=0) if functions else None,
            "comment_percent": round(100 * sum(r["comment_ratio"] * r["lines"] for r in reports) / total, 1) if total else 0,
            "test_files": sum(bool(TEST.search(p)) for p in paths), "readme_words": len(readme.split()),
            "high": severity["high"], "medium": severity["medium"], "low": severity["low"]}

def quality_points(m: dict) -> int:
    """Up to 30 points, reduced by finding density so large projects are not punished for size."""
    weighted = 10 * m["high"] + 3 * m["medium"] + m["low"]
    per_thousand = weighted / max(1.0, m["lines_inspected"] / 1000)
    return max(0, round(30 - per_thousand))

def advice(findings: list[dict]) -> list[str]:
    return [ADVICE[f["kind"]] for f in findings]

def duplicates(sources: dict[str, str], window: int = 8) -> list[dict]:
    """Identical runs of meaningful lines appearing in more than one place."""
    seen, out, reported = {}, [], set()
    for path, text in sources.items():
        rows = [(n, " ".join(l.split())) for n, l in enumerate(text.splitlines(), 1)]
        rows = [(n, l) for n, l in rows if len(l) > 3 and not re.match(r"(import|from|#|//|\*|\}|\))", l)]
        for i in range(len(rows) - window + 1):
            key = "\n".join(l for _, l in rows[i:i + window])
            first = seen.setdefault(key, (path, rows[i][0]))
            pair = (first[0], path)
            if first != (path, rows[i][0]) and pair not in reported:
                reported.add(pair)
                out.append({"first": f"{first[0]}:{first[1]}", "second": f"{path}:{rows[i][0]}"})
    return out[:20]

def technologies(manifests: dict[str, str], sources: dict[str, str]) -> list[str]:
    modules = set()
    for path, text in manifests.items():
        if path.endswith("package.json"):
            try:
                data = json.loads(text)
                modules |= {*data.get("dependencies", {}), *data.get("devDependencies", {})}
            except (ValueError, TypeError, AttributeError):
                pass
        elif path.endswith("requirements.txt"):
            modules |= {re.split(r"[<>=~!\[; ]", l.strip())[0].lower().replace("scikit-learn", "sklearn") for l in text.splitlines() if l.strip()}
    for path, text in sources.items():
        if path.endswith(".py"):
            for source, listed in re.findall(r"(?m)^\s*(?:from\s+([A-Za-z_]\w*)|import\s+([^#\n;]+))", text):
                modules |= {source} if source else {part.split()[0].split(".")[0] for part in listed.split(",") if part.strip()}
        else:
            modules |= set(re.findall(r"(?:from\s+|require\()\s*['\"]([a-z0-9-]+)", text))
    return sorted({IMPORTS[m] for m in modules if m in IMPORTS})
