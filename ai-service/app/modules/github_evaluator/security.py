"""Security checks over inspected text and file names, plus known-vulnerability lookup through OSV.dev.
Pattern checks can raise false alarms and miss real problems: no findings does not mean secure."""
import json, os, re, urllib.request

CODE = (".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".go", ".php", ".rb", ".c", ".cpp")
# (extensions or None for any, pattern, severity, category, CWE, message)
RULES = [
    ((".py",), r"\bverify\s*=\s*False", "high", "Transport security", "CWE-295", "TLS certificate verification is disabled"),
    ((".py",), r"\bpickle\.loads?\(", "medium", "Unsafe deserialization", "CWE-502", "pickle can run code when loading untrusted data"),
    ((".py",), r"\byaml\.load\((?![^)]*SafeLoader)", "high", "Unsafe deserialization", "CWE-502", "yaml.load without a safe loader"),
    ((".py",), r"\bhashlib\.(md5|sha1)\(", "medium", "Weak cryptography", "CWE-327", "MD5 or SHA-1 is unsuitable for security purposes"),
    ((".py",), r"\bDEBUG\s*=\s*True|\.run\([^)]*debug\s*=\s*True", "medium", "Security configuration", "CWE-489", "Debug mode is enabled in code"),
    ((".py",), r"ALLOWED_HOSTS\s*=\s*\[\s*['\"]\*", "medium", "Security configuration", "CWE-16", "All hosts are allowed"),
    ((".py",), r"@csrf_exempt", "medium", "Access control", "CWE-352", "CSRF protection is disabled for a view"),
    ((".py",), r"\bos\.system\(", "medium", "Injection", "CWE-78", "Shell command execution with os.system"),
    ((".js", ".ts", ".jsx", ".tsx"), r"rejectUnauthorized\s*:\s*false", "high", "Transport security", "CWE-295", "TLS certificate verification is disabled"),
    ((".js", ".ts"), r"createHash\(\s*['\"](md5|sha1)['\"]", "medium", "Weak cryptography", "CWE-327", "MD5 or SHA-1 is unsuitable for security purposes"),
    ((".js", ".ts"), r"\bcors\(\s*\)|origin\s*:\s*['\"]\*['\"]", "medium", "Security configuration", "CWE-942", "Cross-origin requests are allowed from any site"),
    ((".js", ".ts", ".jsx", ".tsx"), r"localStorage\.setItem\(\s*['\"][^'\"]*(token|jwt|password)", "medium", "Data exposure", "CWE-922", "Sensitive value stored in localStorage"),
    ((".js", ".ts"), r"\.(query|execute)\(\s*`[^`]*\$\{", "high", "Injection", "CWE-89", "SQL built from a template string"),
    ((".js", ".ts"), r"\bexec(Sync)?\(\s*(`[^`]*\$\{|[^)]*\+)", "high", "Injection", "CWE-78", "Command built from variables"),
    ((".php",), r"\$_(GET|POST|REQUEST)\b.*\b(mysqli?_query|eval|system|exec)\b|\b(mysqli?_query|eval|system|exec)\b.*\$_(GET|POST|REQUEST)", "high", "Injection", "CWE-74", "Request data reaches a dangerous function"),
    ((".java",), r"MessageDigest\.getInstance\(\s*\"(MD5|SHA-?1)\"", "medium", "Weak cryptography", "CWE-327", "MD5 or SHA-1 is unsuitable for security purposes"),

    # Path traversal: request-controlled filesystem paths.
    (
        (".js", ".ts", ".jsx", ".tsx"),
        r"\b(?:fs(?:\.promises)?\.)?(?:readFile(?:Sync)?|writeFile(?:Sync)?|createReadStream|createWriteStream|unlink(?:Sync)?|readdir(?:Sync)?|stat(?:Sync)?)\s*\([^;\n]*?\b(?:req|request)\.(?:query|params|body)\b",
        "high",
        "Path traversal",
        "CWE-22",
        "Request-controlled filesystem path may allow access outside the intended directory"
    ),
    (
        (".js", ".ts", ".jsx", ".tsx"),
        r"\b(?:res|response)\.(?:sendFile|download)\s*\([^;\n]*?\b(?:req|request)\.(?:query|params|body)\b",
        "high",
        "Path traversal",
        "CWE-22",
        "Request-controlled file download path requires directory containment validation"
    ),
    (
        (".py",),
        r"\b(?:open|os\.remove|os\.unlink|os\.listdir|send_file|FileResponse)\s*\([^;\n]*?\brequest\.(?:args|form|values|query_params|path_params|GET|POST)\b",
        "high",
        "Path traversal",
        "CWE-22",
        "Untrusted request data is used in a filesystem path"
    ),

]
SENSITIVE = re.compile(r"(?i)(^|/)(\.env(\.(local|prod|production|development))?|id_rsa|id_ed25519|credentials\.json|serviceaccount[^/]*\.json|[^/]+\.(pem|p12|pfx|keystore|jks))$")

def finding(file, line, severity, category, cwe, message, kind="security"):
    return {"file": file, "line": line, "severity": severity, "category": category, "cwe": cwe, "message": message, "kind": kind}

def scan_text(path: str, text: str) -> list[dict]:
    out = []
    name = path.rsplit("/", 1)[-1]
    for number, line in enumerate(text.splitlines(), 1):
        if len(line) > 1000 or re.match(r"\s*(#|//|\*)", line):
            continue
        for extensions, pattern, severity, category, cwe, message in RULES:
            if path.endswith(extensions) and re.search(pattern, line):
                out.append(finding(path, number, severity, category, cwe, message))
        if name == "Dockerfile" and re.match(r"(?i)\s*FROM\s+(?!scratch)(\S+:latest|[^\s:@]+)(\s|$)", line):
            out.append(finding(path, number, "low", "Supply chain", "CWE-1357", "Base image version is not pinned"))
        if path.startswith(".github/workflows/") and "pull_request_target" in line:
            out.append(finding(path, number, "medium", "Supply chain", "CWE-829", "pull_request_target workflows can expose secrets if they run fork code"))
    if name == "Dockerfile" and not re.search(r"(?mi)^\s*USER\s+(?!root)\S+", text):
        out.append(finding(path, 0, "low", "Security configuration", "CWE-250", "Container runs as root (no non-root USER)"))
    return out

def scan_paths(paths: list[str]) -> list[dict]:
    return [finding(p, 0, "high", "Secrets", "CWE-538", "Sensitive file is committed to the repository", "secret")
            for p in paths if SENSITIVE.search(p) and not re.search(r"(^|/)(node_modules|test|tests|fixtures)/", p)]

def pinned(manifests: dict[str, str]) -> list[dict]:
    """Only exact versions can be checked reliably."""
    found = {}
    for path, text in manifests.items():
        name = path.rsplit("/", 1)[-1]
        if name == "requirements.txt":
            for m in re.finditer(r"(?m)^\s*([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*==\s*([0-9][\w.+!-]*)", text):
                found[("PyPI", m[1].lower(), m[2])] = path
        elif name == "package.json":
            try:
                data = json.loads(text)
                for section in ("dependencies", "devDependencies"):
                    for package, version in data.get(section, {}).items():
                        if re.fullmatch(r"\d+\.\d+\.\d+(-[\w.]+)?", str(version)):
                            found[("npm", package, version)] = path
            except (ValueError, TypeError, AttributeError):
                pass
    return [{"ecosystem": e, "name": n, "version": v, "manifest": p} for (e, n, v), p in found.items()][:100]

def osv_query(packages: list[dict]) -> list[list[str]]:
    payload = {"queries": [{"package": {"ecosystem": p["ecosystem"], "name": p["name"]}, "version": p["version"]} for p in packages]}
    request = urllib.request.Request("https://api.osv.dev/v1/querybatch", json.dumps(payload).encode(), {"content-type": "application/json", "User-Agent": "evoltrixa"})
    with urllib.request.urlopen(request, timeout=20) as response:
        results = json.loads(response.read(2_000_000))["results"]
    return [[v["id"] for v in r.get("vulns", [])] for r in results]

def dependencies(manifests: dict[str, str], query=osv_query) -> dict:
    packages = pinned(manifests)
    if not packages:
        return {"status": "nothing_to_check", "checked": 0, "vulnerable": [], "message": "No exactly pinned versions were found, so known vulnerabilities could not be checked."}
    if os.getenv("OSV_DISABLED"):
        return {"status": "disabled", "checked": 0, "vulnerable": [], "message": "Dependency lookup is disabled."}
    try:
        results = query(packages)
        if len(results) != len(packages):
            raise ValueError("unexpected response")
    except Exception:
        return {"status": "unavailable", "checked": 0, "vulnerable": [], "message": "The vulnerability database could not be reached. Dependencies were not checked."}
    bad = [p | {"advisories": ids[:10]} for p, ids in zip(packages, results) if ids]
    return {"status": "checked", "checked": len(packages), "vulnerable": bad, "message": f"{len(packages)} pinned packages were checked against OSV.dev; {len(bad)} have known advisories."}

def score(findings: list[dict], deps: dict) -> int:
    cost = {"high": 25, "medium": 8, "low": 2}
    total = sum(cost[f["severity"]] for f in findings if f["kind"] in ("security", "secret")) + 10 * len(deps["vulnerable"])
    return max(0, 100 - total)
