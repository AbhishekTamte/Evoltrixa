"""Section parsers. They only cut up text that is in the document."""
import re
from app.shared import taxonomy
from .layout import BULLET

MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?"
DATE = rf"(?:{MONTH}\s+)?(?:19|20)\d{{2}}"
RANGE = rf"{DATE}\s*(?:[-–—]|to)\s*(?:{DATE}|Present|Current|Now)"
SCORE = r"(?i)(?:c?gpa|sgpa|percentage|grade|score)\s*[:\-]?\s*(?:\d+(?:\.\d+)?(?:\s*/\s*\d+)?%?|[A-O][+]?(?![a-z]))|\d{2}(?:\.\d+)?\s*%"
DEGREE = r"(?i)\b(b\.?\s?tech\b|b\.e\.|be\b|bachelor|master|m\.?tech|m\.e\.|b\.?sc|m\.?sc|bca|mca|bba|mba|diploma|ph\.?d|class\s*\d+|ssc|hsc)"
SCHOOL = r"(?i)university|college|institute|school|board|academy"

def strip_bullet(line: str) -> str:
    return BULLET.sub("", line).strip()

def split_list(value: str) -> list[str]:
    """Splits on commas and similar, but not inside brackets."""
    parts, depth, cur = [], 0, ""
    for ch in value:
        depth += (ch == "(") - (ch == ")")
        if ch in ",;|•" and depth <= 0:
            parts.append(cur); cur = ""
        else:
            cur += ch
    return [p.strip(" .") for p in [*parts, cur] if p.strip(" .")]

def skill_tokens(line: str, bold: str) -> list[str]:
    line = strip_bullet(line)
    if ":" in line[:45]:
        line = line.split(":", 1)[1]
    elif bold and len(bold) < len(line) and "," not in bold:
        line = line[len(bold):]
    tokens = []
    for token in split_list(line):
        m = re.fullmatch(r"(.+?)\s*\((.+)\)", token)
        inner = split_list(m[2]) if m else []
        # "SQL (MySQL)" is two skills; "Training (30 hours)" is not.
        if m and all(taxonomy.normalize(i) in taxonomy.skills() for i in inner):
            tokens += [m[1], *inner]
        else:
            tokens.append(token)
    return [t for t in tokens if len(t) <= 40 and len(t.split()) <= 5]

def groups(rows: list[tuple[str, str]]) -> list[dict]:
    """An entry is header lines followed by bullets."""
    out, cur = [], None
    for line, bold in rows:
        if not line:
            cur = None
            continue
        if BULLET.match(line):
            if cur is None:
                cur = {"head": [], "bullets": []}; out.append(cur)
            cur["bullets"].append(strip_bullet(line))
        else:
            if cur is None or cur["bullets"]:
                cur = {"head": [], "bullets": []}; out.append(cur)
            cur["head"].append((line, bold))
    return out

def experience(rows) -> list[dict]:
    out = []
    for g in groups(rows):
        lines = [l for l, _ in g["head"]] or g["bullets"][:1]
        title, bold = lines[0], g["head"][0][1] if g["head"] else ""
        found = re.search(RANGE, " ".join(lines), re.I)
        duration = found[0] if found else ""
        head = title.replace(duration, "").strip(" |,-–—") if duration else title
        role, company = head, ""
        if bold and head.startswith(bold) and len(bold) < len(head):
            role, company = bold, head[len(bold):]
        elif m := re.split(r"\s+(?:\||@|at|[-–—])\s+", head, maxsplit=1):
            if len(m) == 2: role, company = m
        rest = [l.replace(duration, "").strip(" |,-–—") if duration else l for l in lines[1:]]
        if not company and rest: company = rest.pop(0)
        description = " ".join([*rest, *g["bullets"]]).strip()
        out.append({"title": role.strip(" |,-–—"), "company": company.strip(" |,-–—"), "duration": duration,
                    "description": description, "confidence": 0.7 if company and duration else 0.5})
    return out

def projects(rows) -> tuple[list[dict], list[str]]:
    out, warnings = [], []
    for g in groups(rows):
        lines = [l for l, _ in g["head"]] or g["bullets"][:1]
        name, url, techs, extra = lines[0], "", [], []
        if m := re.search(r"(?i)\s*[|–—-]?\s*git\s?hub\s*:\s*(.+)$", name):
            name, repo = name[:m.start()], m[1].strip()
            if re.fullmatch(r"(?:https?://)?(?:github\.com/)?[\w.-]+/[\w.-]+", repo):
                url = "https://github.com/" + re.sub(r"^(https?://)?(github\.com/)?", "", repo)
            else:
                warnings.append(f"Check the GitHub link for '{name.strip()}': it could not be read exactly ({repo}).")
        for line in lines[1:]:
            if m := re.match(r"(?i)(?:tech(?:nologies|\s?stack)?|tools|built with)\s*:\s*(.+)", line):
                techs += split_list(m[1])
            else:
                extra.append(line)
        description = " ".join([*extra, *g["bullets"]]).strip()
        out.append({"name": name.strip(" |-–—"), "github_url": url, "description": description,
                    "technologies": techs or taxonomy.find_in_text(f"{name} {description}"), "confidence": 0.75 if techs else 0.5})
    return out, warnings

def education(rows) -> list[dict]:
    entries, cur = [], []
    for line, _ in rows:
        line = strip_bullet(line)
        starts = bool(re.match(rf"(?i)(?:{RANGE}|{DATE})\b", line))
        has_year = any(re.search(r"(?:19|20)\d{2}", l) for l in cur)
        if not line or (cur and starts and has_year) or (cur and re.search(DEGREE, line) and any(re.search(DEGREE, l) for l in cur)):
            if cur: entries.append(cur)
            cur = []
        if line: cur.append(line)
    if cur: entries.append(cur)
    out = []
    for raw in entries:
        joined = " | ".join(raw)
        years = re.findall(r"(?:19|20)\d{2}", joined)
        score = re.search(SCORE, joined)
        text = joined
        for pattern in (RANGE, SCORE.replace("(?i)", ""), DATE):
            text = re.sub(pattern, "", text, flags=re.I)
        parts = [p.strip(" -–—:()") if not p.strip().endswith(")") else p.strip(" -–—:") for p in re.split(r"[|,]", text)]
        parts = [p for p in parts if p]
        degree = next((p for p in parts if re.search(DEGREE, p)), "")
        institution = ", ".join(p for p in parts if p != degree and re.search(SCHOOL, p))
        branch = ""
        if m := re.match(r"(.+?)\s+in\s+(.+)", degree):
            degree, branch = m[1], m[2]
        out.append({"institution": institution, "degree": degree, "branch": branch, "graduation_year": max(years) if years else "",
                    "score": score[0] if score else "", "raw": raw, "confidence": 0.8 if degree and institution else 0.5})
    return out

def is_activity(line: str) -> bool:
    return bool(re.search(r"(?i)\b(lead|leader|member|committee|volunteer|president|secretary|coordinator|organi[sz]ed|club|captain|winner|award)\b", line)) \
        and not re.search(r"(?i)\b(certificat\w+|course|training)\b", line)

def certification(line: str) -> dict:
    """"Name, Organization, Month Year" into separate fields."""
    parts = split_list(re.sub(r"\s+[-–—|]\s+", ", ", line))
    date = next((p for p in parts[1:] if re.fullmatch(DATE, p, re.I)), "")
    rest = [p for p in parts if p != date]
    return {"name": rest[0] if rest else line, "organization": ", ".join(rest[1:]), "issueDate": date}

def activity(line: str) -> dict:
    """"Role, Group: what was done" into separate fields."""
    head, colon, description = line.partition(":")
    if not colon:
        head, description = line, ""
    parts = split_list(head)
    role, group = "", head.strip(" .")
    if len(parts) > 1 and is_activity(parts[0]):
        role, group = parts[0], ", ".join(parts[1:])
    organization = group if re.search(r"(?i)\b(association|club|society|chapter|council|committee|foundation|ngo|college|institute|university)\b", group) else ""
    return {"activity": group, "role": role, "organization": organization, "description": description.strip()}
