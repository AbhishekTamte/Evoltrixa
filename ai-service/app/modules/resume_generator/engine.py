import base64, io, re
import pypdfium2
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate
from app.shared.domains import group
from app.modules.resume_generator.tailor import LIMITS, fit
from app.shared.pdfium_lock import PDFIUM_LOCK

# All layouts are single column so applicant tracking systems read them in order.
TEMPLATES = {"classic": ("Times-Roman", "Times-Bold", "#000000", 10.5, 54),
             "modern": ("Helvetica", "Helvetica-Bold", "#3730a3", 10, 50),
             "compact": ("Helvetica", "Helvetica-Bold", "#0f172a", 8.8, 36)}
SECTIONS = ["summary", "skills", "experience", "projects", "education", "certifications", "activities"]

def points(text: str) -> list[str]:
    """One bullet per line or sentence."""
    return [p.strip(" \u2022-") for p in re.split(r"\n+|(?<=[.!?])\s+(?=[A-Z])", text) if p.strip(" \u2022-")]

def page_count(pdf: bytes) -> int:
    with PDFIUM_LOCK:
        doc = pypdfium2.PdfDocument(pdf)
        try:
            return len(doc)
        finally:
            doc.close()

def build(profile, template: str = "classic", include: list[str] | None = None, auto_fit: bool = True, target_role: str = ""):
    """Returns (pdf, notes). With auto_fit the content is selected to suit the layout; compact is tightened toward one page."""
    if not auto_fit or template not in LIMITS:
        return generate(profile, template, include), []
    for step in range(4):
        shorter, notes = fit(profile, template, target_role, step)
        pdf = generate(shorter, template, include)
        if template != "compact" or page_count(pdf) == 1:
            break
    return pdf, notes

def generate(profile, template: str = "classic", include: list[str] | None = None) -> bytes:
    if template not in TEMPLATES: raise ValueError("Unknown template.")
    if not profile.full_name.strip(): raise ValueError("Add your full name before generating a resume.")
    include = SECTIONS if include is None else include
    if bad := set(include) - set(SECTIONS): raise ValueError(f"Unknown section(s): {', '.join(sorted(bad))}")
    font, bold, accent, size, margin = TEMPLATES[template]
    body = ParagraphStyle("b", fontName=font, fontSize=size, leading=size * 1.35, spaceAfter=2)
    title = ParagraphStyle("t", parent=body, fontName=bold, fontSize=size * 1.9, leading=size * 2.3, textColor=colors.HexColor(accent))
    head = ParagraphStyle("h", parent=body, fontName=bold, fontSize=size * 1.1, spaceBefore=8, textColor=colors.HexColor(accent), keepWithNext=True)
    P = lambda t, s=body: Paragraph(t, s)
    point = ParagraphStyle("p", parent=body, leftIndent=12, bulletIndent=2, spaceAfter=1)
    join = lambda parts, sep=" | ": sep.join(escape(x) for x in parts if x)
    story = [P(escape(profile.full_name), title), *([P(escape(profile.headline))] if profile.headline.strip() else []), P(join([profile.email, profile.phone, profile.location, *profile.links]))]
    content = {
        "summary": [escape(profile.summary)] if profile.summary else [],
        "skills": [f"<b>{escape(g['domain'])}:</b> {join([s['name'] for s in g['skills']], ', ')}" for g in group(profile.skills)],
        "experience": [(f"<b>{join([e.role, e.company, e.duration])}</b>", points(e.description)) for e in profile.experience],
        "projects": [(f"<b>{escape(p.name)}</b>" + (f" | {join(p.technologies, ', ')}" if p.technologies else "") + (f"<br/>{escape(p.github_url)}" if p.github_url else ""), points(p.description)) for p in profile.projects],
        "education": [f"<b>{join([e.degree, e.branch])}</b><br/>{join([e.institution, e.graduation_year, e.score])}" for e in profile.education],
        "certifications": [escape(c) for c in profile.certifications],
        "activities": [escape(a) for a in profile.activities]}
    for key in include:
        if content[key]:
            story += [P(key.upper(), head), HRFlowable(width="100%", color=colors.HexColor(accent), thickness=0.6, spaceAfter=4)]
            for item in content[key]:
                title_line, bullets = item if isinstance(item, tuple) else (item, [])
                story.append(P(title_line))
                story += [Paragraph(escape(b), point, bulletText="\u2022") for b in bullets]
    out = io.BytesIO()
    SimpleDocTemplate(out, pagesize=A4, leftMargin=margin, rightMargin=margin, topMargin=margin, bottomMargin=margin,
                      title=f"{profile.full_name} - Resume").build(story)
    return out.getvalue()

def preview(pdf: bytes) -> list[str]:
    """Each page as a PNG data URL, so any browser (including phones) can scroll and zoom."""
    with PDFIUM_LOCK:
        doc = pypdfium2.PdfDocument(pdf)
        try:
            pages = []

            for i in range(min(len(doc), 6)):
                out = io.BytesIO()
                doc[i].render(scale=2.2).to_pil().convert("RGB").save(
                    out, "PNG", optimize=True
                )
                pages.append(
                    "data:image/png;base64,"
                    + base64.b64encode(out.getvalue()).decode()
                )

            return pages
        finally:
            doc.close()
