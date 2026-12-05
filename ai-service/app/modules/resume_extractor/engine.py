"""Resume extraction: layout-aware rules, optionally refined by a local model. Copies only text present in the document; unknown fields stay empty.
Everything returned is a suggestion that the user must review before it is saved."""
import io, logging, os, re, shutil, zipfile
import docx, pdfplumber
from app.shared import taxonomy
from . import llm, parsing
from .layout import pdf_lines

log = logging.getLogger(__name__)
MAX_FILE, MAX_PAGES = 5 * 1024 * 1024, 10
HEADINGS = {
    "summary": r"(professional )?summary|objective|profile|about me",
    "skills": r"(technical |key |core )?skills( summary)?|technologies",
    "soft_skills": r"(soft|non[- ]technical) skills",
    "education": r"education(al qualifications?)?|academics?",
    "experience": r"(work |professional )?experience|internships?|employment( history)?",
    "projects": r"(academic |personal |key )?projects",
    "certifications": r"certifications?|certificates|courses",
    "activities": r"(extra[- ]?curricular )?activities|achievements|awards|extracurriculars?",
}

class ResumeError(ValueError):
    pass

def read_rows(data: bytes) -> tuple[list[tuple[str, str]], str]:
    """Returns (line, leading bold text) pairs."""
    if not data: raise ResumeError("The file is empty.")
    if len(data) > MAX_FILE: raise ResumeError("The file is larger than 5 MB.")
    try:
        if data.startswith(b"%PDF-"):
            with pdfplumber.open(io.BytesIO(data)) as pdf:
                if len(pdf.pages) > MAX_PAGES: raise ResumeError(f"Resumes are limited to {MAX_PAGES} pages.")
                rows = pdf_lines(pdf)
            if len("".join(t for t, _ in rows)) >= 40:
                return rows, "pdf_text"
            return [(l, "") for l in ocr(data).splitlines()], "ocr"
        if data.startswith(b"PK"):
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if "word/document.xml" not in z.namelist(): raise ResumeError("This is not a DOCX document.")
                if sum(i.file_size for i in z.infolist()) > 30 * 1024 * 1024: raise ResumeError("DOCX contents are too large.")
            d = docx.Document(io.BytesIO(data))
            lines = []
            for para in d.paragraphs:
                listed = "list" in (para.style.name or "").lower() and para.text.strip()
                lines.append(f"• {para.text}" if listed else para.text)
            lines += [" | ".join(dict.fromkeys(c.text for c in r.cells)) for t in d.tables for r in t.rows]
            return [(l, "") for line in lines for l in line.split("\n")], "docx"
    except ResumeError:
        raise
    except Exception as exc:
        raise ResumeError("The document is corrupt or cannot be read.") from exc
    raise ResumeError("Only PDF and DOCX files are supported.")

def find_tesseract() -> str | None:
    """TESSERACT_CMD, then PATH, then the usual Windows install folders."""
    if custom := os.getenv("TESSERACT_CMD"):
        return shutil.which(custom)
    folders = [os.getenv("ProgramFiles"), os.getenv("ProgramFiles(x86)"),
               os.path.join(os.getenv("LOCALAPPDATA", ""), "Programs") if os.getenv("LOCALAPPDATA") else None]
    candidates = ["tesseract", *(os.path.join(d, "Tesseract-OCR", "tesseract.exe") for d in folders if d)]
    return next((found for c in candidates if (found := shutil.which(c))), None)

def ocr(data: bytes) -> str:
    command = find_tesseract()
    if not command:
        raise ResumeError("This looks like a scanned PDF, but Tesseract OCR was not found on the server. "
                          "Install it or set TESSERACT_CMD, or upload a text-based PDF or DOCX.")
    try:
        import pypdfium2, pytesseract
        pytesseract.pytesseract.tesseract_cmd = command
        doc = pypdfium2.PdfDocument(data)
        text = "\n".join(pytesseract.image_to_string(doc[i].render(scale=2).to_pil(), timeout=30) for i in range(len(doc)))
    except Exception as exc:
        raise ResumeError("This looks like a scanned PDF and OCR failed.") from exc
    if len(text.strip()) < 40: raise ResumeError("No readable text was found in the document.")
    return text

def heading(line: str) -> list[str]:
    """Section keys named by a heading line, including combined ones like "Certifications & Leadership"."""
    key = line.rstrip(":").strip().lower()
    match = lambda t: next((k for k, rx in HEADINGS.items() if re.fullmatch(rx, t)), None)
    if found := match(key):
        return [found]
    parts = re.split(r"\s*(?:&|/|\band\b)\s*", key)
    if len(parts) > 1 and len(key) <= 45:
        found = [match(p) or ("activities" if p in ("leadership", "responsibilities", "positions") else None) for p in parts]
        if all(found):
            return list(dict.fromkeys(found))
    return []

def sections(rows) -> dict:
    out, current = {"header": []}, "header"
    for line, bold in rows:
        line = line.strip()
        if found := heading(line):
            current = "mixed" if {"certifications", "activities"} <= set(found) else found[0]
            out.setdefault(current, [])
        else:
            out[current].append((line, bold))
    return out

def field(value, confidence):
    return {"value": value, "confidence": confidence if value else 0.0, "source": "explicit"}

def skill_entry(name: str, kind: str | None) -> dict:
    n = taxonomy.normalize(name)
    known = taxonomy.skills().get(n)
    return {"name": n, "type": known["type"] if known else kind or "technical", "level": None, "source": "explicit",
            "confidence": 0.95 if known else 0.8}

def unique(skills: list[dict]) -> list[dict]:
    return list({s["name"].lower(): s for s in skills}.values())

def extract(data: bytes) -> dict:
    rows, method = read_rows(data)
    text = "\n".join(t for t, _ in rows)
    sec = sections(rows)
    header = [l for l, _ in sec["header"] if l]
    first = lambda rx: (m[0].strip() if (m := re.search(rx, text)) else "")
    name = next((l for l in header[:3] if re.fullmatch(r"[A-Za-z][A-Za-z.' -]{2,50}", l) and 1 < len(l.split()) <= 5), "")
    location = next((m[1].strip() for l in header if (m := re.search(r"(?i)(?:location|address)\s*:\s*([^|]+)", l))), "")
    skills = unique([skill_entry(t, kind) for key, kind in (("skills", None), ("soft_skills", "non-technical"))
                     for line, bold in sec.get(key, []) if line for t in parsing.skill_tokens(line, bold)])
    flat = lambda key: [parsing.strip_bullet(l) for l, _ in sec.get(key, []) if l]
    projects, warnings = parsing.projects(sec.get("projects", []))
    result = {"extraction_method": method, "requires_review": True,
              "personal": {"full_name": field(name, 0.8), "email": field(first(r"[\w.+-]+@[\w-]+\.[\w.-]*\w"), 0.98),
                           "phone": field(first(r"(?<!\d)(?:\+\d{1,3}[ -]?)?(?:\d[ -]?){9}\d(?!\d)"), 0.85),
                           "location": field(location, 0.7),
                           "linkedin": field(first(r"(?i)(?:https?://)?(?:www\.)?linkedin\.com/in/[\w-]+"), 0.95),
                           "github": field(first(r"(?i)(?:https?://)?(?:www\.)?github\.com/[\w-]+"), 0.9)},
              "summary": field(" ".join(flat("summary")), 0.85),
              "skills": skills, "education": parsing.education(sec.get("education", [])),
              "experience": parsing.experience(sec.get("experience", [])), "projects": projects,
              "certifications": flat("certifications") + [l for l in flat("mixed") if not parsing.is_activity(l)],
              "activities": flat("activities") + [l for l in flat("mixed") if parsing.is_activity(l)]}
    warnings += [f"No '{k}' section was detected." for k in ("skills", "education") if k not in sec]
    if llm.enabled():
        warnings += refine(result, text)
    result["certification_details"] = [parsing.certification(c) for c in result["certifications"]]
    result["activity_details"] = [parsing.activity(a) for a in result["activities"]]
    listed = {s["name"].lower() for s in result["skills"]}
    result["inferred_skills"] = [{"name": n, "source": "inferred", "level": None, "confidence": 0.5}
                                 for n in taxonomy.find_in_text(text) if n.lower() not in listed]
    result["warnings"] = warnings
    return result

def refine(result: dict, text: str) -> list[str]:
    """Overlays the model's grounded output. Rule results stay wherever the model found nothing."""
    try:
        found, dropped = llm.extract_with_llm(text)
    except Exception as exc:
        log.warning("Local model extraction failed: %s", exc)
        return ["The local AI model could not be used, so only rule-based extraction was applied."]
    skills = unique([skill_entry(n, kind) for names, kind in ((found.technical_skills, "technical"), (found.soft_skills, "non-technical")) for n in names])
    if skills:
        result["skills"] = unique(result["skills"] + skills)
    for key in ("education", "experience", "projects"):
        items = [i.model_dump() | {"confidence": 0.85} for i in getattr(found, key)]
        # Do not trade a fuller rule result for a model result that lost entries.
        if items and len(items) >= len(result[key]):
            for index, item in enumerate(items):
                same = len(items) == len(result[key])
                old = result[key][index] if same else {}
                # Never lose something the rules read just because the model left it blank.
                item.update({k: v for k, v in old.items() if k != "confidence" and v and not item.get(k)})
                if key == "projects":
                    item.setdefault("github_url", "")
                if key == "education":
                    item.setdefault("raw", [])
            result[key] = items
    for key in ("certifications", "activities"):
        if len(getattr(found, key)) > len(result[key]):
            result[key] = getattr(found, key)
    if found.location and not result["personal"]["location"]["value"]:
        result["personal"]["location"] = field(found.location, 0.7)
    result["extraction_method"] += "+local_ai"
    return [f"{dropped} AI suggestion(s) not found in the resume text were discarded."] if dropped else []
