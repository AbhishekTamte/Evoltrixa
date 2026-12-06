# Development Status

Progress log for Evoltrixa. Updated as the project develops.

Last updated: December 2026

## Summary

The core platform is built and running: authentication, profile, dashboard, three analysis modules, resume auto-fill and the resume builder. Three modules are planned and shown as Coming Soon. Remaining work is mainly real-service testing, documentation, the AI service upgrades, tests for the frontend and deployment.

## Completed

### Accounts and security
- Signup, login, logout, session handling with refresh token rotation
- Forgot password, reset password and change password
- Google login using the authorization code flow with PKCE and a state check, with account linking
- Secure file storage for resumes and profile pictures, with owner-only access and delete

### Profile
- Full profile editor (personal details, skills with levels, education, experience, projects, certifications, activities)
- Editable headline, profile picture upload, profile view page and preview
- Profile completion percentage with section-wise status
- Resume drive: list, preview as images and delete uploaded resumes

### Resume Auto-Fill
- PDF, DOCX and scanned PDF (Tesseract) extraction
- Layout-aware parsing for column labels, wrapped bullets, underscores and combined headings
- Optional local-model extraction through Ollama with grounding checks
- Review screen: the student approves, edits or removes data before it is saved

### Career Role Discovery
- 44 roles with a role browser
- Ranking that weights specific skills and the profile's strongest field, and caps the score when defining skills are missing
- Suitability score, reasons, skills owned and skills required
- Select, prioritise and save roles, and refresh after profile changes
- Skills grouped by domain with a curated catalogue and a character n-gram classifier for unlisted names

### Skill Gap Analyzer
- Matched, partial and missing skills per selected role, with skill levels
- Common skills across roles, learning priorities and recommendations
- Saved analysis history and re-analysis

### GitHub and Project Evaluator
- Repository metadata, README, languages, structure and selected file inspection
- Transparent rubric scoring and a report that shows what was inspected
- Security checks with CWE references and an OSV.dev dependency lookup
- GitHub rate limit handling, response cache and limit display
- Evaluation history

### Resume Builder
- 3 layouts including an ATS-friendly one, section selection, preview and PDF download
- Extractive (TextRank) fitting of content to each layout

### Dashboard
- Profile completion, placement readiness, best-fit roles, skill mix, learning focus and next steps
- Tasks with description, date and time, status and a midnight reset (these replaced the earlier notification routes, and existing reminders were kept)
- Recent activity, resume status and project evaluations
- Only the student's own repositories count toward readiness (weights 60, 15 and 25)

### Interface
- Home page, collapsible sidebar, mobile navigation menu and Coming Soon pages for Modules 03, 04 and 06
- Skeleton loading and a consistent light design with gradient styling

### Setup
- One-click start with start.bat and scripts/start.mjs
- db:setup and db:seed scripts that can be run repeatedly without duplicates

## Testing status

Last recorded results (rerun and record fresh results in qa/report):
- AI service: 40 tests passing
- Backend: 15 tests

## Not yet verified

- Real Google sign-in and real SMTP email for password reset
- Live GitHub API calls and live OSV.dev lookups (the evaluator was tested against a fake GitHub API)
- The Ollama resume extraction path with a real model
- Sentence-embedding path (TF-IDF is used when the library is not installed)
- Full frontend build and the latest backend tests on a clean setup
- start.bat on a fresh machine
- Mobile layouts on every page

## Differences from the original plan

| Planned | Currently used |
|---|---|
| FastAPI | Starlette with Pydantic |
| Sentence Transformers | scikit-learn TF-IDF (embeddings are used automatically if installed) |
| spaCy and GLiNER | Rules, regex and the skill taxonomy |
| PyMuPDF | pdfplumber and pypdfium2 |
| ESCO dataset | Hand-curated dataset only |

## Known limitations

- Scores are a hand-designed rubric and have not been validated against real hiring outcomes.
- Resume parsing depends on recognisable section headings, and entries without blank lines may merge. The student must review the extracted data.
- Multi-column resumes may be read in the wrong order.
- Non-Latin names are not detected, and PDF templates support only Latin characters.
- One high severity npm advisory was reported on the backend and still needs review.

Details are in docs/06-quality/KNOWN_LIMITATIONS.md.

## Remaining work

1. Test Google login and password reset email with real credentials
2. Test live GitHub and OSV.dev calls
3. Swap in FastAPI, spaCy, Sentence Transformers and PyMuPDF, and add OpenAPI docs for the AI service
4. Swagger documentation for the backend
5. Frontend tests, and rerunning all tests with recorded results
6. Detailed security fix recommendations (currently Coming Soon)
7. Module 03: Adaptive Career Roadmap, built on skill gap priorities
8. Module 04: Study Planner, built on the task list
9. Module 06: Resume and Job Compatibility Analyzer
10. Docker Compose and deployment

## Setup requirements

Node.js, Python 3.11 or newer and MongoDB (local or Atlas). Optional: Tesseract (scanned resumes), Ollama (local resume extraction), and Google OAuth, SMTP and GitHub credentials. See docs/01-getting-started/SETUP_GUIDE.md.

## Milestone history

1. AI service: reference data, career recommendation, skill gap analysis, resume extraction and generation, GitHub evaluator logic, validated HTTP API
2. Backend batch 1: models, indexes, setup and seed scripts, signup, login, refresh rotation, logout, health
3. Backend batch 2: profile, resume upload and extraction, career, skill gap, GitHub, resume PDF and dashboard APIs
4. Frontend batch 1: home, signup, login, protected layout, dashboard, Coming Soon routes
5. Frontend batch 2: profile editor, preview, completion, resume upload and review
6. Resume extraction upgrade: layout-aware parsing and optional Ollama extraction
7. Frontend batch 3: redesigned profile preview, Career Role Discovery and Skill Gap pages
8. Expansion to 44 roles, role browser, collapsible sidebar and deeper GitHub analysis
9. Security analysis, Resume Builder page and visual redesign
10. Realistic scoring, skill domains, profile view page, photo upload, resume drive and one-click start
11. Personalised dashboard, tasks, headline and auto-fitting resumes
12. Account completion: password reset, Google login, GitHub limit display and mobile fixes
