
"""Rebuild logical lines from PDFs, including two-column layouts."""
import re
from statistics import median

BULLET = re.compile(r"^[•▪●◦‣\-\*–]\s+")


def join(a: str, b: str) -> str:
    if re.search(r"[a-z]-$", a) and b[:1].islower():
        return a[:-1] + b
    return f"{a} {b}"


def underscores(line: dict, rules: list[dict]) -> str:
    """Restore LaTeX underscores sometimes represented as short rules."""
    text = line["text"]
    chars = [c for c in line["chars"] if c["text"].strip()]
    positions = [i for i, ch in enumerate(text) if not ch.isspace()]

    if len(positions) != len(chars):
        return text

    found = []
    for n in range(1, len(chars)):
        a, b = chars[n - 1], chars[n]
        if any(
            r["x0"] >= a["x1"] - 0.6
            and r["x1"] <= b["x0"] + 0.6
            and 1 < r["x1"] - r["x0"] < 7
            and abs(r["bottom"] - a["bottom"]) < 4
            for r in rules
        ):
            found.append((positions[n - 1], positions[n]))

    for left, right in reversed(found):
        text = text[:left + 1] + "_" + text[right:]

    return text


def label(line: dict, text: str) -> str:
    """Find a leading column label or bold text."""
    chars = [c for c in line["chars"] if c["text"].strip()]

    count = next(
        (
            n for n in range(1, len(chars))
            if chars[n]["x0"] - chars[n - 1]["x1"]
            > 0.9 * chars[n]["size"]
        ),
        0,
    )

    if not count:
        bold = re.compile(r"(?i)bold|black|heavy|bx\d|cmb")
        count = next(
            (n for n, c in enumerate(chars)
             if not bold.search(c["fontname"])),
            0,
        )

    end = seen = 0
    while end < len(text) and seen < count:
        seen += not text[end].isspace()
        end += 1

    return text[:end].strip()


def split_columns(
    line: dict,
    rules: list[dict],
) -> list[tuple[str, float, float, dict]]:
    """Split a PDF text line when two distant columns were merged."""
    chars = line.get("chars", [])
    visible = [c for c in chars if c["text"].strip()]

    if len(visible) < 2:
        segment = {**line, "text": line["text"].strip(), "chars": chars}
        return [(segment["text"], segment.get("x0", 0), segment.get("top", 0), segment)]

    font_size = median(c["size"] for c in visible)
    gap_limit = max(18, font_size * 2)

    groups = []
    current = []
    previous = None

    for char in chars:
        if (
            not char["text"].isspace()
            and previous is not None
            and char["x0"] - previous["x1"] > gap_limit
        ):
            if current:
                groups.append(current)
            current = []

        current.append(char)

        if not char["text"].isspace():
            previous = char

    if current:
        groups.append(current)

    if len(groups) == 1:
        segment = {
            **line,
            "text": underscores(line, rules).strip(),
            "chars": chars,
        }
        return [(segment["text"], segment["x0"], segment.get("top", 0), segment)]

    result = []

    for group in groups:
        text = "".join(c["text"] for c in group).strip()
        if not text:
            continue

        segment = {
            **line,
            "text": text,
            "chars": group,
            "x0": min(c["x0"] for c in group),
            "x1": max(c["x1"] for c in group),
        }

        text = underscores(segment, rules).strip()
        segment["text"] = text

        result.append((
            text,
            segment["x0"],
            segment.get("top", 0),
            segment,
        ))

    return result


def pdf_lines(pdf) -> list[tuple[str, str]]:
    """Read columns independently and merge wrapped bullet lines."""
    out = []

    for page in pdf.pages:
        rules = [*page.lines, *page.rects]
        entries = []

        for line in page.extract_text_lines(
            x_tolerance=1.5,
            strip=True,
            return_chars=True,
        ):
            if not line["text"].strip():
                continue

            for text, x0, top, segment in split_columns(line, rules):
                if text:
                    entries.append((text, x0, top, segment))

        # Cluster lines by horizontal starting position.
        columns = []

        for entry in sorted(entries, key=lambda item: item[1]):
            text, x0, top, segment = entry

            column = next(
                (c for c in columns if abs(c["anchor"] - x0) < 70),
                None,
            )

            if column is None:
                column = {"anchor": x0, "entries": []}
                columns.append(column)

            column["entries"].append(entry)

        # Process each column top-to-bottom, left-to-right.
        for column in sorted(columns, key=lambda c: c["anchor"]):
            column_start = len(out)

            for text, x0, top, segment in sorted(
                column["entries"],
                key=lambda item: (item[2], item[1]),
            ):
                prefix = label(segment, text)

                # Preserve PDF character-code bullet recovery.
                text = re.sub(r"^\(cid:\d+\)\s*", "• ", text)

                # Never merge a line with a bullet from another column.
                prev = out[-1] if len(out) > column_start else None

                if (
                    prev
                    and BULLET.match(prev[0])
                    and not BULLET.match(text)
                    and x0 > prev[2] + 3
                ):
                    prev[0] = join(prev[0], text)
                else:
                    out.append([text, prefix, x0])

    return [(text, bold) for text, bold, _ in out]
