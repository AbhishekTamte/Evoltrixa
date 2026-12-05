import io
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate

# All layouts are single column so applicant tracking systems read them in order.
TEMPLATES = {"classic": ("Times-Roman", "Times-Bold", "#000000", 10.5, 54),
             "modern": ("Helvetica", "Helvetica-Bold", "#3730a3", 10, 50),
             "compact": ("Helvetica", "Helvetica-Bold", "#0f172a", 8.8, 36)}
SECTIONS = ["summary", "skills", "experience", "projects", "education", "certifications", "activities"]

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
    join = lambda parts, sep=" | ": sep.join(escape(x) for x in parts if x)
    story = [P(escape(profile.full_name), title), P(join([profile.email, profile.phone, profile.location, *profile.links]))]
    content = {
        "summary": [escape(profile.summary)] if profile.summary else [],
        "skills": [join([s.name for s in profile.skills], ", ")] if profile.skills else [],
        "experience": [f"<b>{join([e.role, e.company, e.duration])}</b><br/>{escape(e.description)}" for e in profile.experience],
        "projects": [f"<b>{escape(p.name)}</b> {join(p.technologies, ', ')}<br/>{escape(p.description)}" for p in profile.projects],
        "education": [f"<b>{join([e.degree, e.branch])}</b><br/>{join([e.institution, e.graduation_year, e.score])}" for e in profile.education],
        "certifications": [escape(c) for c in profile.certifications],
        "activities": [escape(a) for a in profile.activities]}
    for key in include:
        if content[key]:
            story += [P(key.upper(), head), HRFlowable(width="100%", color=colors.HexColor(accent), thickness=0.6, spaceAfter=4)]
            story += [P(x) for x in content[key]]
    out = io.BytesIO()
    SimpleDocTemplate(out, pagesize=A4, leftMargin=margin, rightMargin=margin, topMargin=margin, bottomMargin=margin,
                      title=f"{profile.full_name} - Resume").build(story)
    return out.getvalue()
