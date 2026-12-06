
"""Resume extraction: layout-aware rules, optionally refined by a local model.

Copies only text present in the document; unknown fields stay empty.
Everything returned is a suggestion that the user must review before it is saved.
"""

import io
import logging
import os
import re
import shutil
import zipfile

import docx
import pdfplumber

from app.shared import taxonomy
from app.shared.pdfium_lock import PDFIUM_LOCK
from . import llm, parsing
from .layout import pdf_lines


log = logging.getLogger(__name__)

MAX_FILE = 5 * 1024 * 1024
MAX_PAGES = 10


HEADINGS = {
    "summary": (
        r"(professional )?summary|objective|profile|about me|"
        r"career summary|career objective|professional profile"
    ),
    "skills": (
        r"(technical |key |core )?skills( summary)?|technologies|"
        r"technical proficiencies|technical expertise|areas of expertise|"
        r"areas of strength|competencies|technical competencies"
    ),
    "soft_skills": (
        r"(soft|non[- ]technical) skills|personal skills"
    ),
    "education": (
        r"education(al qualifications?)?|academics?|"
        r"academic background|educational background|"
        r"academic qualifications"
    ),
    "experience": (
        r"(work |professional )?experience|internships?|"
        r"employment( history)?|work history|professional background"
    ),
    "projects": (
        r"(academic |personal |key )?projects|"
        r"selected work|selected projects|project portfolio|"
        r"academic projects"
    ),
    "certifications": (
        r"certifications?|certificates|courses|"
        r"professional certifications|licenses"
    ),
    "activities": (
        r"(extra[- ]?curricular )?activities|achievements|awards|"
        r"extracurriculars?|leadership|positions of responsibility|"
        r"volunteering"
    ),
}


class ResumeError(ValueError):
    pass


def read_rows(data: bytes) -> tuple[list[tuple[str, str]], str]:
    """Return (line, leading bold text) pairs."""
    if not data:
        raise ResumeError("The file is empty.")

    if len(data) > MAX_FILE:
        raise ResumeError("The file is larger than 5 MB.")

    try:
        if data.startswith(b"%PDF-"):
            with pdfplumber.open(io.BytesIO(data)) as pdf:
                if len(pdf.pages) > MAX_PAGES:
                    raise ResumeError(
                        f"Resumes are limited to {MAX_PAGES} pages."
                    )

                rows = pdf_lines(pdf)

            if len("".join(text for text, _ in rows)) >= 40:
                return rows, "pdf_text"

            return [
                (line, "")
                for line in ocr(data).splitlines()
            ], "ocr"

        if data.startswith(b"PK"):
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                if "word/document.xml" not in archive.namelist():
                    raise ResumeError(
                        "This is not a DOCX document."
                    )

                total_size = sum(
                    item.file_size
                    for item in archive.infolist()
                )

                if total_size > 30 * 1024 * 1024:
                    raise ResumeError(
                        "DOCX contents are too large."
                    )

            document = docx.Document(io.BytesIO(data))
            lines = []

            for paragraph in document.paragraphs:
                style_name = (
                    paragraph.style.name
                    if paragraph.style
                    else ""
                )

                listed = (
                    "list" in style_name.lower()
                    and bool(paragraph.text.strip())
                )

                lines.append(
                    f"• {paragraph.text}"
                    if listed
                    else paragraph.text
                )

            # Extract table content while avoiding duplicate cells.
            for table in document.tables:
                for row in table.rows:
                    cells = list(
                        dict.fromkeys(
                            cell.text.strip()
                            for cell in row.cells
                            if cell.text.strip()
                        )
                    )

                    if cells:
                        lines.append(" | ".join(cells))

            return [
                (line, "")
                for item in lines
                for line in item.split("\n")
            ], "docx"

    except ResumeError:
        raise

    except Exception as exc:
        raise ResumeError(
            "The document is corrupt or cannot be read."
        ) from exc

    raise ResumeError(
        "Only PDF and DOCX files are supported."
    )


def find_tesseract() -> str | None:
    """Find Tesseract using environment settings or common Windows paths."""
    if custom := os.getenv("TESSERACT_CMD"):
        return shutil.which(custom)

    folders = [
        os.getenv("ProgramFiles"),
        os.getenv("ProgramFiles(x86)"),
        (
            os.path.join(
                os.getenv("LOCALAPPDATA", ""),
                "Programs",
            )
            if os.getenv("LOCALAPPDATA")
            else None
        ),
    ]

    candidates = [
        "tesseract",
        *(
            os.path.join(
                folder,
                "Tesseract-OCR",
                "tesseract.exe",
            )
            for folder in folders
            if folder
        ),
    ]

    return next(
        (
            found
            for candidate in candidates
            if (found := shutil.which(candidate))
        ),
        None,
    )



def ocr(data: bytes) -> str:
    """Extract text from scanned PDF pages using Tesseract OCR."""
    command = find_tesseract()

    if not command:
        raise ResumeError(
            "This looks like a scanned PDF, but Tesseract OCR was not found "
            "on the server. Install it or set TESSERACT_CMD, or upload a "
            "text-based PDF or DOCX."
        )

    images = []

    try:
        import pypdfium2
        import pytesseract

        pytesseract.pytesseract.tesseract_cmd = command

        # Serialize all native PDFium operations.
        with PDFIUM_LOCK:
            document = pypdfium2.PdfDocument(data)

            try:
                for index in range(len(document)):
                    page = document[index]

                    try:
                        bitmap = page.render(scale=2)

                        try:
                            image = bitmap.to_pil().copy()
                            images.append(image)

                        finally:
                            bitmap.close()

                    finally:
                        page.close()

            finally:
                document.close()

        # OCR runs outside the PDFium lock.
        text = "\n".join(
            pytesseract.image_to_string(
                image,
                lang="eng",
                timeout=30,
            )
            for image in images
        )

    except Exception as exc:
        log.exception("Scanned PDF OCR failed")

        raise ResumeError(
            "This looks like a scanned PDF and OCR failed."
        ) from exc

    finally:
        for image in images:
            image.close()

    if len(text.strip()) < 40:
        raise ResumeError(
            "No readable text was found in the document."
        )

    return text

def heading(line: str) -> list[str]:
    """Recognize normal, numbered and combined resume headings."""
    key = line.strip().lower()

    # Remove numbering and common decorative prefixes.
    key = re.sub(
        r"^\s*(?:\d+[\s.)-]+|[•▪●◦‣*-]\s*)",
        "",
        key,
    )

    key = key.strip(" :|–—-.")

    def match_heading(value: str):
        value = value.strip()

        return next(
            (
                section
                for section, pattern in HEADINGS.items()
                if re.fullmatch(pattern, value, re.I)
            ),
            None,
        )

    found = match_heading(key)

    if found:
        return [found]

    parts = re.split(
        r"\s*(?:&|/|\band\b)\s*",
        key,
    )

    if len(parts) > 1 and len(key) <= 70:
        found = [
            match_heading(part)
            for part in parts
        ]

        if all(found):
            return list(dict.fromkeys(found))

    return []


def sections(rows) -> dict:
    """Divide extracted lines into their respective resume sections."""
    output = {"header": []}
    current = "header"

    for line, bold in rows:
        line = line.strip()

        if found := heading(line):
            if (
                "certifications" in found
                and "activities" in found
            ):
                current = "mixed"
            else:
                current = found[0]

            output.setdefault(current, [])

        else:
            output[current].append((line, bold))

    return output


def field(value, confidence):
    """Build a consistently structured extracted field."""
    return {
        "value": value,
        "confidence": confidence if value else 0.0,
        "source": "explicit",
    }


def skill_entry(name: str, kind: str | None) -> dict:
    """Normalize an extracted skill and determine its type."""
    normalized = taxonomy.normalize(name)
    known = taxonomy.skills().get(normalized)

    return {
        "name": normalized,
        "type": (
            known["type"]
            if known
            else kind or "technical"
        ),
        "level": None,
        "source": "explicit",
        "confidence": 0.95 if known else 0.8,
    }


def unique(skills: list[dict]) -> list[dict]:
    """Remove duplicate skills while retaining the latest occurrence."""
    return list({
        skill["name"].lower(): skill
        for skill in skills
    }.values())


def extract(data: bytes) -> dict:
    """Extract structured information from a resume."""
    rows, method = read_rows(data)

    text = "\n".join(
        line
        for line, _ in rows
    )

    section_data = sections(rows)

    header = [
        line
        for line, _ in section_data["header"]
        if line
    ]

    def first(pattern: str) -> str:
        match = re.search(pattern, text)

        return match[0].strip() if match else ""

    # Identify the candidate's name from the first few header lines.
    name = next(
        (
            line
            for line in header[:3]
            if re.fullmatch(
                r"[A-Za-z][A-Za-z.' -]{2,50}",
                line,
            )
            and 1 < len(line.split()) <= 5
        ),
        "",
    )

    location = next(
        (
            match[1].strip()
            for line in header
            if (
                match := re.search(
                    r"(?i)(?:location|address)\s*:\s*([^|]+)",
                    line,
                )
            )
        ),
        "",
    )

    skills = unique([
        skill_entry(token, kind)
        for key, kind in (
            ("skills", None),
            ("soft_skills", "non-technical"),
        )
        for line, bold in section_data.get(key, [])
        if line
        for token in parsing.skill_tokens(line, bold)
    ])

    def flat(key: str) -> list[str]:
        return [
            parsing.strip_bullet(line)
            for line, _ in section_data.get(key, [])
            if line
        ]

    projects, warnings = parsing.projects(
        section_data.get("projects", [])
    )

    result = {
        "extraction_method": method,
        "requires_review": True,

        "personal": {
            "full_name": field(name, 0.8),

            "email": field(
                first(r"[\w.+-]+@[\w-]+\.[\w.-]*\w"),
                0.98,
            ),

            "phone": field(
                first(
                    r"(?<!\d)(?:\+\d{1,3}[ -]?)?"
                    r"(?:\d[ -]?){9}\d(?!\d)"
                ),
                0.85,
            ),

            "location": field(location, 0.7),

            "linkedin": field(
                first(
                    r"(?i)(?:https?://)?(?:www\.)?"
                    r"linkedin\.com/in/[\w-]+"
                ),
                0.95,
            ),

            "github": field(
                first(
                    r"(?i)(?:https?://)?(?:www\.)?"
                    r"github\.com/[\w-]+"
                ),
                0.9,
            ),
        },

        "summary": field(
            " ".join(flat("summary")),
            0.85,
        ),

        "skills": skills,

        "education": parsing.education(
            section_data.get("education", [])
        ),

        "experience": parsing.experience(
            section_data.get("experience", [])
        ),

        "projects": projects,

        "certifications": (
            flat("certifications")
            + [
                line
                for line in flat("mixed")
                if not parsing.is_activity(line)
            ]
        ),

        "activities": (
            flat("activities")
            + [
                line
                for line in flat("mixed")
                if parsing.is_activity(line)
            ]
        ),
    }

    warnings += [
        f"No '{key}' section was detected."
        for key in ("skills", "education")
        if key not in section_data
    ]

    if llm.enabled():
        warnings += refine(result, text)

    result["certification_details"] = [
        parsing.certification(item)
        for item in result["certifications"]
    ]

    result["activity_details"] = [
        parsing.activity(item)
        for item in result["activities"]
    ]

    listed = {
        skill["name"].lower()
        for skill in result["skills"]
    }

    result["inferred_skills"] = [
        {
            "name": name,
            "source": "inferred",
            "level": None,
            "confidence": 0.5,
        }
        for name in taxonomy.find_in_text(text)
        if name.lower() not in listed
    ]

    result["warnings"] = warnings

    return result


def refine(result: dict, text: str) -> list[str]:
    """Overlay grounded model output without losing rule-based information."""
    try:
        found, dropped = llm.extract_with_llm(text)

    except Exception as exc:
        log.warning(
            "Local model extraction failed: %s",
            exc,
        )

        return [
            "The local AI model could not be used, "
            "so only rule-based extraction was applied."
        ]

    model_skills = unique([
        skill_entry(name, kind)
        for names, kind in (
            (found.technical_skills, "technical"),
            (found.soft_skills, "non-technical"),
        )
        for name in names
    ])

    if model_skills:
        result["skills"] = unique(
            result["skills"] + model_skills
        )

    for key in ("education", "experience", "projects"):
        items = [
            item.model_dump() | {"confidence": 0.85}
            for item in getattr(found, key)
        ]

        rule_items = result[key]

        if not items:
            continue

        # Preserve explicit information already extracted by rules.
        for index, item in enumerate(items):
            if index < len(rule_items):
                old = rule_items[index]

                item.update({
                    field_name: value
                    for field_name, value in old.items()
                    if (
                        field_name != "confidence"
                        and value
                        and not item.get(field_name)
                    )
                })

            if key == "projects":
                item.setdefault("github_url", "")
                item.setdefault("technologies", [])

            if key == "education":
                item.setdefault("raw", [])

        # Keep additional rule-based records if the model returned fewer.
        if len(items) < len(rule_items):
            items.extend(
                rule_items[len(items):]
            )

        result[key] = items

    for key in ("certifications", "activities"):
        model_items = getattr(found, key)

        if len(model_items) > len(result[key]):
            result[key] = model_items

    if (
        found.location
        and not result["personal"]["location"]["value"]
    ):
        result["personal"]["location"] = field(
            found.location,
            0.7,
        )

    result["extraction_method"] += "+local_ai"

    return (
        [
            f"{dropped} AI suggestion(s) not found "
            "in the resume text were discarded."
        ]
        if dropped
        else []
    )
