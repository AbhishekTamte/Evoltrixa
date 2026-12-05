"""Rebuilds logical lines from a PDF using word positions, column gaps and fonts."""
import re

BULLET = re.compile(r"^[•▪●◦‣\-\*–]\s+")

def join(a: str, b: str) -> str:
    # A trailing hyphen followed by a lower case letter is a word split across lines.
    return a[:-1] + b if re.search(r"[a-z]-$", a) and b[:1].islower() else f"{a} {b}"

def underscores(line: dict, rules: list[dict]) -> str:
    """LaTeX often draws "_" as a short rule rather than a character; put it back."""
    text, chars = line["text"], [c for c in line["chars"] if c["text"].strip()]
    positions = [i for i, ch in enumerate(text) if not ch.isspace()]
    if len(positions) != len(chars):
        return text
    found = []
    for n in range(1, len(chars)):
        a, b = chars[n - 1], chars[n]
        if any(r["x0"] >= a["x1"] - 0.6 and r["x1"] <= b["x0"] + 0.6 and 1 < r["x1"] - r["x0"] < 7
               and abs(r["bottom"] - a["bottom"]) < 4 for r in rules):
            found.append((positions[n - 1], positions[n]))
    for left, right in reversed(found):
        text = text[:left + 1] + "_" + text[right:]
    return text

def label(line: dict, text: str) -> str:
    """The leading column (text before a wide gap), or else the leading bold run."""
    chars = [c for c in line["chars"] if c["text"].strip()]
    count = next((n for n in range(1, len(chars)) if chars[n]["x0"] - chars[n - 1]["x1"] > 0.9 * chars[n]["size"]), 0)
    if not count:
        bold = re.compile(r"(?i)bold|black|heavy|bx\d|cmb")
        count = next((n for n, c in enumerate(chars) if not bold.search(c["fontname"])), 0)
    end = seen = 0
    while end < len(text) and seen < count:
        seen += not text[end].isspace()
        end += 1
    return text[:end].strip()

def pdf_lines(pdf) -> list[tuple[str, str]]:
    """Returns (line, leading label). Wrapped bullet lines are merged into their bullet."""
    out: list[list] = []
    for page in pdf.pages:
        rules = [*page.lines, *page.rects]
        for line in page.extract_text_lines(x_tolerance=1.5, strip=True, return_chars=True):
            # Some fonts expose the bullet glyph only as "(cid:N)".
            raw = line["text"].strip()
            prefix = label(line, raw)
            text = re.sub(r"^\(cid:\d+\)\s*", "• ", underscores(line, rules).strip())
            prev = out[-1] if out else None
            if prev and BULLET.match(prev[0]) and not BULLET.match(text) and line["x0"] > prev[2] + 3:
                prev[0] = join(prev[0], text)
            else:
                out.append([text, prefix, line["x0"]])
    return [(t, b) for t, b, _ in out]
