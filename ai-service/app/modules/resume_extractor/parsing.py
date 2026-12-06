
"""Section parsers. They only extract and structure information present in the document."""

import re

from app.shared import taxonomy
from .layout import BULLET


MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?"
DATE = rf"(?:{MONTH}\s+)?(?:19|20)\d{{2}}"
RANGE = rf"{DATE}\s*(?:[-–—]|to)\s*(?:{DATE}|Present|Current|Now)"

SCORE = (
    r"(?i)(?:c?gpa|sgpa|percentage|grade|score)\s*[:\-]?\s*"
    r"(?:\d+(?:\.\d+)?(?:\s*/\s*\d+)?%?|[A-O][+]?(?![a-z]))"
    r"|\d{2}(?:\.\d+)?\s*%"
)


DEGREE = (
    r"(?i)(?<!\w)(?:"
    r"b\.?\s?tech\.?|b\.?\s?e\.?|bachelor|"
    r"m\.?\s?tech\.?|m\.?\s?e\.?|master|"
    r"b\.?\s?sc\.?|m\.?\s?sc\.?|"
    r"bca|mca|bba|mba|diploma|"
    r"ph\.?\s?d\.?|"
    r"class\s*\d+(?:st|nd|rd|th)?|"
    r"ssc|hsc"
    r")(?!\w)"
)

SCHOOL = (
    r"(?i)\b(university|college|institute|school|board|academy)\b"
)


def strip_bullet(line: str) -> str:
    """Remove a leading bullet marker."""
    return BULLET.sub("", line).strip()


def split_list(value: str) -> list[str]:
    """Split comma-like separators without splitting inside brackets."""
    parts = []
    depth = 0
    current = ""

    for char in value:
        if char == "(":
            depth += 1
        elif char == ")":
            depth = max(0, depth - 1)

        if char in ",;|•" and depth == 0:
            parts.append(current)
            current = ""
        else:
            current += char

    parts.append(current)

    return [
        part.strip(" .")
        for part in parts
        if part.strip(" .")
    ]


def skill_tokens(line: str, bold: str) -> list[str]:
    """Extract individual skills from a skill-section line."""
    line = strip_bullet(line)

    if ":" in line[:45]:
        line = line.split(":", 1)[1]

    elif bold and len(bold) < len(line) and "," not in bold:
        if line.startswith(bold):
            line = line[len(bold):]

    tokens = []

    for token in split_list(line):
        match = re.fullmatch(r"(.+?)\s*\((.+)\)", token)
        inner = split_list(match[2]) if match else []

        # Example: SQL (MySQL) -> SQL, MySQL.
        # Example: Training (30 hours) remains unchanged.
        if (
            match
            and inner
            and all(
                taxonomy.normalize(item) in taxonomy.skills()
                for item in inner
            )
        ):
            tokens.extend([match[1].strip(), *inner])
        else:
            tokens.append(token)

    return [
        token
        for token in tokens
        if len(token) <= 40 and len(token.split()) <= 5
    ]


def groups(rows: list[tuple[str, str]]) -> list[dict]:
    """Group header lines and their following bullet points."""
    output = []
    current = None

    for line, bold in rows:
        if not line:
            current = None
            continue

        if BULLET.match(line):
            if current is None:
                current = {"head": [], "bullets": []}
                output.append(current)

            current["bullets"].append(strip_bullet(line))

        else:
            if current is None or current["bullets"]:
                current = {"head": [], "bullets": []}
                output.append(current)

            current["head"].append((line, bold))

    return output


def experience(rows) -> list[dict]:
    """Extract experience entries."""
    output = []

    for group in groups(rows):
        lines = [line for line, _ in group["head"]]

        if not lines:
            lines = group["bullets"][:1]

        if not lines:
            continue

        title = lines[0]
        bold = group["head"][0][1] if group["head"] else ""

        found = re.search(RANGE, " ".join(lines), re.I)
        duration = found[0] if found else ""

        head = title.replace(duration, "").strip(" |,-–—") if duration else title

        role = head
        company = ""

        if bold and head.startswith(bold) and len(bold) < len(head):
            role = bold
            company = head[len(bold):].strip(" |,-–—")

        else:
            match = re.split(
                r"\s+(?:\||@|at|[-–—])\s+",
                head,
                maxsplit=1,
                flags=re.I,
            )

            if len(match) == 2:
                role, company = match

        rest = [
            line.replace(duration, "").strip(" |,-–—") if duration else line
            for line in lines[1:]
        ]

        if not company and rest:
            company = rest.pop(0)

        description = " ".join(
            [*rest, *group["bullets"]]
        ).strip()

        output.append({
            "title": role.strip(" |,-–—"),
            "company": company.strip(" |,-–—"),
            "duration": duration,
            "description": description,
            "confidence": 0.7 if company and duration else 0.5,
        })

    return output


def projects(rows) -> tuple[list[dict], list[str]]:
    """Extract project names, GitHub links, descriptions and technologies."""
    output = []
    warnings = []

    for group in groups(rows):
        lines = [line for line, _ in group["head"]]

        if not lines:
            lines = group["bullets"][:1]

        if not lines:
            continue

        name = lines[0]
        url = ""
        technologies = []
        extra = []

        github_match = re.search(
            r"(?i)\s*[|–—-]?\s*git\s?hub\s*:\s*(.+)$",
            name,
        )

        if github_match:
            name = name[:github_match.start()].strip()
            repo = github_match[1].strip()

            if re.fullmatch(
                r"(?:https?://)?(?:www\.)?(?:github\.com/)?[\w.-]+/[\w.-]+/?",
                repo,
            ):
                cleaned_repo = re.sub(
                    r"^(https?://)?(www\.)?(github\.com/)?",
                    "",
                    repo,
                    flags=re.I,
                ).rstrip("/")

                url = f"https://github.com/{cleaned_repo}"

            else:
                warnings.append(
                    f"Check the GitHub link for '{name}': "
                    f"it could not be read exactly ({repo})."
                )

        for line in lines[1:]:
            match = re.match(
                r"(?i)(?:tech(?:nologies|\s?stack)?|tools|built with)\s*:\s*(.+)",
                line,
            )

            if match:
                technologies.extend(split_list(match[1]))
            else:
                extra.append(line)

        description = " ".join(
            [*extra, *group["bullets"]]
        ).strip()

        inferred = taxonomy.find_in_text(
            f"{name} {description}"
        )

        output.append({
            "name": name.strip(" |-–—"),
            "github_url": url,
            "description": description,
            "technologies": technologies or inferred,
            "confidence": 0.75 if technologies else 0.5,
        })

    return output, warnings


def education(rows) -> list[dict]:
    """Extract education, institution, degree, branch, year and score."""
    entries = []
    current = []

    for line, _ in rows:
        line = strip_bullet(line)

        starts = bool(
            re.match(rf"(?i)(?:{RANGE}|{DATE})\b", line)
        )

        has_year = any(
            re.search(r"(?:19|20)\d{2}", item)
            for item in current
        )

        has_degree = any(
            re.search(DEGREE, item)
            for item in current
        )

        if (
            not line
            or (current and starts and has_year)
            or (current and re.search(DEGREE, line) and has_degree)
        ):
            if current:
                entries.append(current)

            current = []

        if line:
            current.append(line)

    if current:
        entries.append(current)

    output = []

    for raw in entries:
        joined = " | ".join(raw)

        years = re.findall(r"(?:19|20)\d{2}", joined)
        score = re.search(SCORE, joined)

        text = joined

        for pattern in (RANGE, SCORE.replace("(?i)", ""), DATE):
            text = re.sub(pattern, "", text, flags=re.I)

        parts = [
            (
                part.strip(" -–—:()")
                if not part.strip().endswith(")")
                else part.strip(" -–—:")
            )
            for part in re.split(r"[|,]", text)
        ]

        parts = [part for part in parts if part]

        degree = next(
            (part for part in parts if re.search(DEGREE, part)),
            "",
        )

        institution_parts = [
            part
            for part in parts
            if part != degree and re.search(SCHOOL, part)
        ]

        institution = ", ".join(institution_parts)

        branch = ""

        if degree:
            match = re.match(r"(.+?)\s+in\s+(.+)", degree, re.I)

            if match:
                degree = match[1].strip()
                branch = match[2].strip()

        output.append({
            "institution": institution,
            "degree": degree,
            "branch": branch,
            "graduation_year": max(years) if years else "",
            "score": score[0] if score else "",
            "raw": raw,
            "confidence": 0.8 if degree and institution else 0.5,
        })

    return output


def is_activity(line: str) -> bool:
    """Identify extracurricular and leadership-related entries."""
    has_activity = bool(
        re.search(
            r"(?i)\b(lead|leader|member|committee|volunteer|president|"
            r"secretary|coordinator|organi[sz]ed|club|captain|winner|award)\b",
            line,
        )
    )

    is_training = bool(
        re.search(
            r"(?i)\b(certificat\w+|course|training)\b",
            line,
        )
    )

    return has_activity and not is_training


def certification(line: str) -> dict:
    """Extract certification name, organization and issue date."""
    parts = split_list(
        re.sub(r"\s+[-–—|]\s+", ", ", line)
    )

    date = next(
        (
            part
            for part in parts[1:]
            if re.fullmatch(DATE, part, re.I)
        ),
        "",
    )

    rest = [part for part in parts if part != date]

    return {
        "name": rest[0] if rest else line,
        "organization": ", ".join(rest[1:]),
        "issueDate": date,
    }


def activity(line: str) -> dict:
    """Extract activity role, group, organization and description."""
    head, colon, description = line.partition(":")

    if not colon:
        head = line
        description = ""

    parts = split_list(head)

    role = ""
    group = head.strip(" .")

    if len(parts) > 1 and is_activity(parts[0]):
        role = parts[0]
        group = ", ".join(parts[1:])

    organization = (
        group
        if re.search(
            r"(?i)\b(association|club|society|chapter|council|committee|"
            r"foundation|ngo|college|institute|university)\b",
            group,
        )
        else ""
    )

    return {
        "activity": group,
        "role": role,
        "organization": organization,
        "description": description.strip(),
    }
