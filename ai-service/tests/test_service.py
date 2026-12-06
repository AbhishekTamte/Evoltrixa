import base64, io, json, socket, threading, time, urllib.error, urllib.request
from pathlib import Path
import docx, pytest, uvicorn
from reportlab.pdfgen import canvas
from app.main import app
from app.schemas.profile import Profile, Project, Skill
from app.shared import taxonomy
from app.modules.career_discovery.engine import recommend
from app.modules.skill_gap.engine import analyze
from app.modules.github_evaluator.engine import GitHubError, evaluate, parse_url
from app.modules.resume_extractor.engine import ResumeError, extract, find_tesseract
from app.modules.resume_generator.engine import TEMPLATES, generate

SAMPLE = (Path(__file__).parents[1] / "datasets/sample_resumes/sample.txt").read_text()
ME = Profile(full_name="Asha Verma", skills=[Skill(name="python3", level=3), Skill(name="SQL", level=1), Skill(name="Excel")],
             interests=["data"], projects=[Project(name="Dash", description="Built with Power BI and Docker")])

def docx_bytes():
    d = docx.Document()
    for line in SAMPLE.splitlines(): d.add_paragraph(line)
    b = io.BytesIO(); d.save(b); return b.getvalue()

def pdf_bytes():
    b = io.BytesIO(); c = canvas.Canvas(b)
    for i, line in enumerate(SAMPLE.splitlines()): c.drawString(50, 800 - i * 16, line)
    c.save(); return b.getvalue()

def check_extraction(r):
    assert r["personal"]["full_name"]["value"] == "Asha Verma"
    assert r["personal"]["email"]["value"] == "asha.verma@example.com"
    assert {"Python", "SQL", "Git", "Excel", "Pandas"} <= {s["name"] for s in r["skills"]}
    assert "Power BI" in {s["name"] for s in r["inferred_skills"]}
    assert all(s["level"] is None for s in r["skills"] + r["inferred_skills"])
    assert r["education"][0]["graduation_year"] == "2027"
    assert r["personal"]["linkedin"]["value"] == ""

def test_extract_docx(): check_extraction(extract(docx_bytes()))
def test_extract_pdf(): check_extraction(extract(pdf_bytes()))

@pytest.mark.skipif(not find_tesseract(), reason="Tesseract OCR is not installed")
def test_extract_scanned_pdf_uses_ocr():
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("RGB", (1000, 1300), "white"); d = ImageDraw.Draw(img)
    for i, line in enumerate(SAMPLE.splitlines()): d.text((60, 60 + i * 45), line, fill="black", font=ImageFont.load_default(size=30))
    b = io.BytesIO(); img.save(b, "PDF")
    r = extract(b.getvalue())
    assert r["extraction_method"] == "ocr" and "Python" in {s["name"] for s in r["skills"]}

def test_missing_tesseract_is_explained(monkeypatch):
    monkeypatch.setenv("TESSERACT_CMD", "no-such-tesseract")
    from reportlab.pdfgen import canvas
    b = io.BytesIO(); c = canvas.Canvas(b); c.showPage(); c.save()
    with pytest.raises(ResumeError, match="Tesseract OCR was not found"): extract(b.getvalue())

@pytest.mark.parametrize("data", [b"", b"hello", b"%PDF-1.4 broken", b"PK\x03\x04junk"])
def test_bad_files(data):
    with pytest.raises(ResumeError): extract(data)

def test_career():
    r = recommend(ME)
    assert "Data Analyst" in [x["role"] for x in r["recommendations"][:3]]
    assert all(0 <= x["score"] <= 100 and x["reasons"] for x in r["recommendations"])

def test_empty_profile():
    assert recommend(Profile())["status"] == "insufficient_profile"

def test_gap():
    r = analyze(ME, ["Data Analyst", "Data Scientist"])
    rows = {s["skill"]: s["status"] for s in r["roles"][0]["skills"]}
    assert rows["SQL"] == "partial" and rows["Power BI"] == "partial" and rows["Statistics"] == "missing"
    assert {s["skill"]: s["status"] for s in r["roles"][1]["skills"]}["Python"] == "matched"
    assert "SQL" in {c["skill"] for c in r["common_skills"]}

@pytest.mark.parametrize("roles", [[], ["Astronaut"]])
def test_gap_invalid(roles):
    with pytest.raises(ValueError): analyze(ME, roles)

def test_missing_dataset():
    with pytest.raises(taxonomy.DatasetError): taxonomy.load("nope.json")

@pytest.mark.parametrize("url", ["http://github.com/a/b", "https://evil.com/a/b", "https://github.com/a", "https://github.com/a/..", "https://github.com.evil.com/a/b"])
def test_bad_urls(url):
    with pytest.raises(GitHubError): parse_url(url)

def fake(path):
    enc = lambda t: {"content": base64.b64encode(t.encode()).decode()}
    if path == "/repos/o/r": return {"private": False, "default_branch": "main"}
    if "/git/trees/" in path:
        return {"tree": [{"type": "blob", "path": p, "size": 500} for p in ("README.md", "src/app.py", "requirements.txt", "tests/test_app.py")]}
    if path.endswith("/languages"): return {"Python": 1000}
    if path.endswith("/readme"): return enc("# Demo\n## Installation\npip install\n## Usage\nrun it\n" + "x" * 200)
    if path.endswith("requirements.txt"): return enc("flask")
    return enc("try:\n    pass\nexcept:\n    pass\n")

def test_github():
    r = evaluate("https://github.com/o/r", fake)
    assert {"Python", "Flask"} <= set(r["technologies"])
    assert any("bare except" in i for i in r["static_analysis_issues"])
    assert len(r["inspected"]["source_files"]) == 2

def test_github_readme_only_does_not_score_code():
    def limited(path):
        if "/contents/" in path: raise GitHubError("github_error", "failed", 502)
        return fake(path)
    r = evaluate("https://github.com/o/r", limited)
    assert r["dimensions"]["maintainability"]["score"] is None and r["inspected"]["source_files"] == []

def test_github_rate_limit():
    def limited(path): raise GitHubError("rate_limited", "limit", 429)
    with pytest.raises(GitHubError): evaluate("https://github.com/o/r", limited)

@pytest.mark.parametrize("template", TEMPLATES)
def test_generate(template):
    pdf = generate(ME.model_copy(update={"summary": "<b>unsafe & raw"}), template)
    assert pdf.startswith(b"%PDF") and "unsafe & raw" in extract(pdf)["summary"]["value"]

@pytest.fixture(scope="module")
def server():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = uvicorn.Server(uvicorn.Config(app, port=port, log_level="error"))
    t = threading.Thread(target=srv.run, daemon=True); t.start()
    for _ in range(100):
        if srv.started: break
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}"
    srv.should_exit = True; t.join(5)

def call(url, data=None, headers={}):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data, headers), timeout=20) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, e.read()


TEST_SERVICE_KEY = "a" * 64


def test_http(server, monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", TEST_SERVICE_KEY)

    headers = {"x-service-key": TEST_SERVICE_KEY}
    prof = ME.model_dump()
    j = lambda o: json.dumps(o).encode()

    assert call(server + "/health")[0] == 200

    assert call(
        server + "/career/recommend",
        j({"profile": prof}),
        headers
    )[0] == 200

    assert call(
        server + "/skill-gap/analyze",
        j({"profile": prof, "roles": []}),
        headers
    )[0] == 422

    assert call(
        server + "/career/recommend",
        b"nonsense",
        headers
    )[0] == 422

    assert call(
        server + "/github/evaluate",
        j({"url": "x"}),
        headers
    )[0] == 422

    assert call(
        server + "/resume/extract",
        docx_bytes(),
        headers
    )[0] == 200

    assert call(
        server + "/resume/extract",
        b"text",
        headers
    )[0] == 422

    status, pdf = call(
        server + "/resume/generate",
        j({"profile": prof}),
        headers
    )

    assert status == 200
    assert pdf.startswith(b"%PDF")


def test_service_key_missing_configuration(server, monkeypatch):
    monkeypatch.delenv("AI_SERVICE_KEY", raising=False)

    assert call(server + "/health")[0] == 200

    status, response = call(
        server + "/career/recommend",
        b"{}"
    )

    assert status == 503
    assert json.loads(response)["error"]["code"] == \
        "service_auth_unconfigured"



def test_service_key_invalid_configuration(server, monkeypatch):
    for invalid_key in [
        "",
        "invalid-key",
        "a" * 63,
        "a" * 65,
        "z" * 64,
    ]:
        monkeypatch.setenv("AI_SERVICE_KEY", invalid_key)

        for payload in [
            b"{}",
            json.dumps({
                "profile": ME.model_dump()
            }).encode(),
        ]:
            status, response = call(
                server + "/career/recommend",
                payload,
                {"x-service-key": invalid_key},
            )

            assert status == 503

            assert json.loads(response)["error"]["code"] == (
                "service_auth_unconfigured"
            )

        assert call(server + "/health")[0] == 200

    # Verify recovery after restoring valid configuration.
    monkeypatch.setenv(
        "AI_SERVICE_KEY",
        TEST_SERVICE_KEY,
    )

    status, response = call(
        server + "/career/recommend",
        json.dumps({
            "profile": ME.model_dump()
        }).encode(),
        {"x-service-key": TEST_SERVICE_KEY},
    )

    assert status == 200
    assert "recommendations" in json.loads(response)



def test_service_key_rejects_unauthorized_requests(server, monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", TEST_SERVICE_KEY)

    payload = json.dumps({
        "profile": ME.model_dump()
    }).encode()

    for headers in [
        {},
        {"x-service-key": ""},
        {"x-service-key": "wrong-key"},
        {"x-service-key": "b" * 64},
    ]:
        status, response = call(
            server + "/career/recommend",
            payload,
            headers
        )

        assert status == 401
        assert json.loads(response)["error"]["code"] == \
            "unauthorized"


def test_service_key_protects_all_ai_endpoints(server, monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", TEST_SERVICE_KEY)

    endpoints = [
        "/career/recommend",
        "/skill-gap/analyze",
        "/skills/categorize",
        "/github/limit",
        "/github/evaluate",
        "/resume/extract",
        "/resume/generate",
        "/resume/preview",
    ]

    for endpoint in endpoints:
        assert call(
            server + endpoint,
            b"{}"
        )[0] == 401, endpoint

    assert call(server + "/health")[0] == 200

def styled_resume():
    """Fictional resume with bold labels, wrapped bullets and a combined heading."""
    b = io.BytesIO(); c = canvas.Canvas(b); y = [800]
    def line(*parts, x=40):
        for text, bold in parts:
            c.setFont("Helvetica-Bold" if bold else "Helvetica", 9); c.drawString(x, y[0], text); x += c.stringWidth(text) + 6
        y[0] -= 14
    line(("Ravi Kumar Rao", True)); line(("ravi@example.com | +91-9000000000", False))
    line(("Technical Skills", True)); line(("Programming", True), ("Python, SQL (MySQL), HTML", False))
    line(("Cloud", True), ("AWS Lambda, DynamoDB", False))
    line(("Experience", True)); line(("Software Intern", True), ("Example Works, Pune Jan 2026 - Feb 2026", False))
    line(("• Built a records system using Python, independently implementing applica-", False), x=50); line(("tion features.", False), x=60)
    line(("Projects", True)); line(("Traffic Model", True), ("GitHub: example/traffic", False)); line(("Tech: Python, Pandas", False))
    line(("• Deployed a dashboard with email confirmations through", False), x=50); line(("SNS.", False), x=60)
    line(("Movie App", True)); line(("• Built a booking platform.", False), x=50)
    line(("Education", True)); line(("2023-2027 B.E. in Information Technology, Example University CGPA: 7.38/10", False))
    line(("2020-2021 Class 10th, Example State Board 91.60%", False))
    line(("Certifications & Leadership", True)); line(("• Power BI Training (30 hours), Example Academy, December 2025", False), x=50)
    line(("• Team Lead, Academic Initiatives: Led a team.", False), x=50)
    c.save(); return b.getvalue()

def test_layout_aware_extraction():
    r = extract(styled_resume())
    assert [s["name"] for s in r["skills"]] == ["Python", "SQL", "MySQL", "HTML", "AWS Lambda", "DynamoDB"]
    job = r["experience"][0]
    assert (job["title"], job["company"], job["duration"]) == ("Software Intern", "Example Works, Pune", "Jan 2026 - Feb 2026")
    assert "application features." in job["description"] and len(r["experience"]) == 1
    assert [p["name"] for p in r["projects"]] == ["Traffic Model", "Movie App"]
    assert r["projects"][0]["github_url"] == "https://github.com/example/traffic" and r["projects"][0]["technologies"] == ["Python", "Pandas"]
    first, second = r["education"]
    assert (first["degree"], first["branch"], first["institution"], first["graduation_year"]) == ("B.E.", "Information Technology", "Example University", "2027")
    assert second["degree"] == "Class 10th" and second["score"] == "91.60%"
    assert len(r["certifications"]) == 1 and len(r["activities"]) == 1
    assert r["certification_details"][0] == {"name": "Power BI Training (30 hours)", "organization": "Example Academy", "issueDate": "December 2025"}
    assert r["activity_details"][0] == {"activity": "Academic Initiatives", "role": "Team Lead", "organization": "", "description": "Led a team."}

def test_local_model_output_is_grounded(monkeypatch):
    from app.modules.resume_extractor import llm
    monkeypatch.setenv("RESUME_LLM_MODEL", "test")
    monkeypatch.setattr(llm, "ask", lambda text: json.dumps({"technical_skills": ["Pandas", "Kubernetes", "R"],
        "experience": [{"title": "Software Intern", "company": "Google"}]}))
    r = extract(styled_resume())
    names = {s["name"] for s in r["skills"]}
    assert "Pandas" in names and not {"Kubernetes", "R"} & names
    assert r["experience"][0]["company"] == "Example Works, Pune" and r["extraction_method"].endswith("+local_ai")
    assert any("discarded" in w for w in r["warnings"])

def test_local_model_failure_falls_back(monkeypatch):
    monkeypatch.setenv("RESUME_LLM_MODEL", "test")
    monkeypatch.setenv("OLLAMA_URL", "http://127.0.0.1:1")
    r = extract(styled_resume())
    assert r["projects"] and any("rule-based" in w for w in r["warnings"])

def test_analyzer_findings():
    from app.modules.github_evaluator.analysis import analyze_file, choose, technologies
    code = "import subprocess, flask\npassword = 'S3cretValue123'\ndef f(x):\n" + "".join(f"    if x == {i}: pass\n" for i in range(12)) + "    eval(x)\n    subprocess.run(x, shell=True)\n    db.execute(f'select {x}')\n"
    r = analyze_file("app.py", code)
    assert {"secret", "complexity", "security"} <= {f["kind"] for f in r["findings"]} and r["max_complexity"] == 13
    assert sum(f["severity"] == "high" for f in r["findings"]) == 4
    assert analyze_file("a.js", "const t = model.eval(x)")["findings"] == []
    assert technologies({"requirements.txt": "scikit-learn==1\n"}, {"app.py": code}) == ["Flask", "Scikit-learn"]
    files = [{"path": f"a/{i}.py", "size": 1000} for i in range(30)] + [{"path": "tests/test_a.py", "size": 10}, {"path": "b/main.py", "size": 5}]
    picked = [f["path"] for f in choose(files, 8)]
    assert len(picked) == 8 and {"tests/test_a.py", "b/main.py"} <= set(picked)

def test_ai_review_is_grounded(monkeypatch):
    from app.modules.github_evaluator import review
    monkeypatch.setenv("GITHUB_LLM_MODEL", "test")
    monkeypatch.setattr(review, "ask", lambda p: json.dumps({"summary": "s", "points": [
        {"file": "src/app.py", "quote": "except:\n    pass", "comment": "swallows"},
        {"file": "src/app.py", "quote": "invented_function()", "comment": "x"}]}))
    r = evaluate("https://github.com/o/r", fake)
    assert len(r["ai_review"]["points"]) == 1 and r["ai_review"]["discarded"] == 1

def test_new_roles_have_skills():
    assert len(taxonomy.roles()) >= 40 and all(any(s["kind"] == "required" for s in r["skills"]) for r in taxonomy.roles())

def test_security_rules_and_dependencies():
    from app.modules.github_evaluator import security
    found = security.scan_text("a.py", "import yaml\nyaml.load(x)\nrequests.get(u, verify=False)\n# verify=False\nyaml.load(x, Loader=yaml.SafeLoader)\n")
    assert [f["line"] for f in found] == [2, 3]
    assert [f["file"] for f in security.scan_paths([".env", ".env.example", "k/server.pem", "src/a.py"])] == [".env", "k/server.pem"]
    assert any("root" in f["message"] for f in security.scan_text("Dockerfile", "FROM python\n"))
    manifests = {"requirements.txt": "flask==0.12\nrequests>=2\n"}
    r = security.dependencies(manifests, lambda p: [["GHSA-test"]])
    assert r["checked"] == 1 and r["vulnerable"][0]["name"] == "flask" and security.score([], r) == 90
    def down(_): raise OSError("offline")
    assert security.dependencies(manifests, down)["status"] == "unavailable"

def test_report_has_security_section():
    r = evaluate("https://github.com/o/r", fake, lambda p: [[] for _ in p])
    assert r["dimensions"]["security"]["score"] == 100 and r["security"]["issues"] == 0 and r["activity"]["commits_sampled"] == 0

def test_duplicates():
    from app.modules.github_evaluator.analysis import duplicates
    block = "".join(f"value_{i} = compute({i})\n" for i in range(10))
    assert len(duplicates({"a.py": block, "b.py": block})) == 1

def ml_student():
    names = ["Python", "SQL", "MySQL", "JavaScript", "HTML", "CSS", "Pandas", "NumPy", "Data Cleaning", "EDA", "Feature Engineering",
             "Data Visualization", "Scikit-learn", "XGBoost", "Regression", "Classification", "Natural Language Processing", "TF-IDF", "SMOTE",
             "Power BI", "Tableau", "DAX", "AWS Lambda", "DynamoDB", "S3", "Django", "REST APIs", "Git", "Jupyter Notebook",
             "Data Structures and Algorithms", "Object-Oriented Programming"]
    return Profile(full_name="Test Student", skills=[Skill(name=n) for n in names], projects=[
        Project(name="Traffic prediction", description="Engineered features and compared regression models", technologies=["Python", "scikit-learn", "Pandas", "Streamlit"]),
        Project(name="Job fraud detection", description="NLP with TF-IDF and SMOTE", technologies=["Python", "XGBoost", "NLP"]),
        Project(name="Inventory analytics", description="Dashboard over warehouse data", technologies=["Power BI", "DAX", "Data Visualization"])])

def test_data_profile_ranks_data_and_ai_roles_first():
    from app.modules.career_discovery.engine import FAMILIES
    top = [r["role"] for r in recommend(ml_student(), 6)["recommendations"]]
    assert set(top[:5]) <= set(FAMILIES["data and AI"]) | {"Python Developer"}, top
    assert {"Data Scientist", "Machine Learning Engineer"} & set(top[:4]), top

def test_missing_defining_skill_is_not_flattered():
    r = analyze(ml_student(), ["C++ Developer", "iOS Developer", "Data Scientist"])["roles"]
    assert r[0]["coverage"] <= 10 and "C++" in r[0]["core_missing"] and r[0]["verdict"].startswith("Not ready")
    assert r[1]["coverage"] <= 10 and r[2]["coverage"] > 40

def test_skill_domains():
    from app.shared.domains import classify
    expected = {"Python": "Programming Languages", "MySQL": "Databases", "Data Structures and Algorithms": "Core Computer Science",
                "OOP": "Core Computer Science", "Git": "Tools and Platforms", "VS Code": "Tools and Platforms", "S3": "Cloud and DevOps"}
    for name, domain in expected.items():
        assert classify(name)["domain"] == domain, name
    assert classify("zzqx")["domain"] == "Other" and classify("CNN")["domain"] == "AI and Machine Learning"

def test_preview_pages():
    from app.modules.resume_generator.engine import preview
    pages = preview(generate(ml_student(), "modern"))
    assert pages and pages[0].startswith("data:image/png;base64,")

def long_profile():
    p = ml_student()
    p.headline = "Aspiring data scientist"
    p.summary = ("Final year IT student focused on data science. I enjoy reading and learning many things in my free time. "
                 "Built machine learning models in Python on 14881 records. I am hardworking and sincere. I like to work with people. "
                 "I hope to join a good company where I can grow. My hobbies include travelling and music.") * 1
    for i in range(6):
        p.projects.append(Project(name=f"Extra {i}", description="Did some work. It was nice. We met often. Wrote notes. Cleaned files."))
    p.activities = [f"Volunteer event {i}" for i in range(8)]
    return p

def test_layouts_trim_without_inventing():
    from app.modules.resume_generator.tailor import fit, sentences
    from app.modules.resume_generator.engine import build, page_count
    p = long_profile()
    short, notes = fit(p, "compact", "Data Scientist")
    assert notes and len(short.projects) == 3 and not short.activities and len(short.skills) == 22
    assert short.summary.startswith("Final year IT student") and len(short.summary.split()) <= 38 and "14881" in short.summary
    assert set(sentences(short.summary)) <= set(sentences(p.summary))
    assert {x.name for x in short.projects} <= {x.name for x in p.projects} and "Traffic prediction" in {x.name for x in short.projects}
    assert len(p.projects) == 9  # the original is untouched
    assert page_count(build(p, "compact", target_role="Data Scientist")[0]) == 1
    assert build(p, "classic", auto_fit=False)[1] == []

def test_github_cache_and_limit_message(monkeypatch):
    from app.modules.github_evaluator import engine
    calls = []
    monkeypatch.setattr(engine, "request_github", lambda p: calls.append(p) or {"n": len(calls)})
    engine._cache.clear()
    assert engine.http_fetch("/repos/a/b") == engine.http_fetch("/repos/a/b") and len(calls) == 1
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    message = engine.limit_message({"x-ratelimit-reset": str(int(time.time()) + 600)})
    assert "minute" in message and "GITHUB_TOKEN" in message
    engine._cache.clear()


@pytest.mark.parametrize("filename, code", [
    (
        "server.js",
        "fs.readFile('./files/' + req.query.name, cb);"
    ),
    (
        "server.ts",
        "fs.readFileSync(req.params.filename);"
    ),
    (
        "upload.js",
        "fs.writeFile(req.body.path, data, cb);"
    ),
    (
        "download.ts",
        "res.download(req.query.file);"
    ),
    (
        "routes.js",
        "res.sendFile(req.params.document);"
    ),
    (
        "server.js",
        "fs.promises.readFile(req.query.filename);"
    ),
    (
        "app.py",
        "open(request.args.get('filename'), 'rb')"
    ),
    (
        "app.py",
        "send_file(request.form['filename'])"
    ),
    (
        "api.py",
        "FileResponse(request.query_params['file'])"
    ),
    (
        "app.py",
        "os.remove(request.GET['filename'])"
    ),
])
def test_path_traversal_detection(filename, code):
    from app.modules.github_evaluator.analysis import analyze_file

    findings = analyze_file(filename, code)["findings"]

    assert any(
        f["cwe"] == "CWE-22"
        and f["kind"] == "security"
        and f["severity"] == "high"
        for f in findings
    ), f"Path traversal risk was missed in {filename}"


@pytest.mark.parametrize("filename, code", [
    (
        "server.js",
        "fs.readFile('./config/settings.json', cb);"
    ),
    (
        "server.ts",
        "fs.readFileSync(validatedPath);"
    ),
    (
        "download.js",
        "res.download(safeFile);"
    ),
    (
        "app.py",
        "open('config.json', 'r')"
    ),
    (
        "app.py",
        "open(validated_path, 'rb')"
    ),
    (
        "app.py",
        "send_file(safe_path)"
    ),
    (
        "server.js",
        "// fs.readFile(req.query.filename, cb);"
    ),
    (
        "app.py",
        "# open(request.args.get('filename'))"
    ),
])
def test_path_traversal_false_positives(filename, code):
    from app.modules.github_evaluator.analysis import analyze_file

    findings = analyze_file(filename, code)["findings"]

    assert not any(
        f["cwe"] == "CWE-22"
        for f in findings
    ), f"Unexpected path traversal finding in {filename}"
