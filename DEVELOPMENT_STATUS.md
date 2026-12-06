# Development status

## Completed and tested (AI service, 26 tests passing with Tesseract installed)
- Reference data: 69 skills, 12 career roles, role-to-skill mappings
- Career recommendation, skill gap analysis
- Resume extraction (PDF, DOCX, scanned PDF via Tesseract) and PDF generation (3 layouts)
- GitHub evaluator logic, tested against a fake GitHub API
- HTTP API with validation, error handling and optional service key

## Not verified
- Live GitHub calls: the build environment returned HTTP 403
- Sentence-embedding path: library not installed, TF-IDF was used

## Substitutions (packages unavailable; installs were disabled)
| Requested | Used |
|---|---|
| FastAPI | Starlette + Pydantic |
| Sentence Transformers | scikit-learn TF-IDF (embeddings used automatically if installed) |
| spaCy, GLiNER | rules, regex and the skill taxonomy |
| PyMuPDF | pdfplumber, pypdfium2 |
| ESCO | hand-curated dataset only |

## Remaining
1. Node/Express/TypeScript backend: models, indexes, db:setup, db:seed, auth, Google OAuth, password reset,
   profile CRUD, uploads, dashboard, notifications, orchestration, Swagger
2. React/Vite/Tailwind frontend: all pages, resume review screen, Coming Soon pages, responsiveness, skeletons
3. Root scripts, Docker Compose, backend and frontend tests
4. Remaining root documentation
5. Swap in FastAPI, spaCy, Sentence Transformers, PyMuPDF; OpenAPI docs for the AI service

## Known limitations
- Resume parsing depends on recognisable section headings; entries without blank lines may merge. User review is required.
- Multi-column resumes may extract in the wrong order.
- Non-Latin names are not detected, and PDF templates support only Latin characters.

## Setup requirements
Network access to package registries; later MongoDB, and optionally Google OAuth, SMTP and GitHub credentials.

## Backend batch 1 (written, NOT yet run: packages unavailable in the build environment)
Models and indexes, db:setup, db:seed, signup, login, refresh rotation, logout, me, health, tests.
Pending: Google OAuth, password reset, profile and module APIs, frontend.

## Backend batch 1 update
Confirmed running on the user's Windows machine.

## Backend batch 2 (written, not yet run)
Profile, resume upload/extract/delete, career, skill gap, GitHub, resume PDF, dashboard APIs.
Pending: Google OAuth, password reset, profile picture, Swagger, frontend.

## Backend batch 2 update
Build, db:setup and all 9 tests confirmed on the user's Windows machine. npm reports 1 high severity advisory (to review).

## Frontend batch 1 (written, not yet run)
Home, signup, login, protected layout, dashboard, Coming Soon routes.
Pending: profile, resume review and builder, career, skill gap, GitHub pages, forgot password, Google login,
profile menu, search, notifications panel, frontend tests, shadcn/ui.

## Frontend batch 2
Login redirect fix confirmed by user. Added profile editor, preview, completion, resume upload and review (not yet run).
Pending: profile picture, career, skill gap, GitHub and resume builder pages, profile menu, Google login, password reset, tests.

## Resume extraction update
Layout-aware PDF parsing (column labels, wrapped bullets, underscores, combined headings) and optional local
model extraction through Ollama with grounding checks. 29 AI service tests pass. The Ollama path has only been
tested with simulated replies.

## Frontend batch 3 (layouts rendered with sample data; full app build not yet run)
Redesigned profile preview, Career Role Discovery and Skill Gap pages.
Pending: GitHub Evaluator and Resume Builder pages.

## Update: roles, sidebar, analyzer
44 roles, role browser, skill levels in resume review, collapsible sidebar, deeper GitHub analysis and its page.
32 AI service tests pass. Sidebar and report tested in a browser with stand-in icons. Full frontend and backend builds not run here.
Live GitHub and real Ollama calls untested. Pending: Resume Builder page, password reset, Google login, profile picture.

## Update: security analysis, Resume Builder, visual redesign
Security checks with CWE references and OSV.dev dependency lookup, Resume Builder page, gradient and animation styling.
35 AI service tests pass. Home page rendered at desktop and mobile widths with stand-in icons and no animation library.
Full frontend and backend builds and the 10 backend tests not run here. Live GitHub, OSV.dev and Ollama calls untested.
Detailed fix recommendations are Coming Soon. Pending: password reset, Google login, profile picture, Swagger, single start command, frontend tests.

## Update: realistic scoring, skill domains, profile page, resume drive, one-click start
Role ranking weights specific skills and the profile's strongest field; missing defining skills cap scores. Skills are grouped
with a curated catalogue plus a character n-gram logistic regression for unlisted names. Profile view page, photo upload, resume drive,
image-based resume preview, start.bat. 39 AI service tests pass. start.mjs rehearsed on Linux with a stand-in npm; not run on Windows.
Backend (11 tests) and full frontend builds not run here. Scores are a hand-designed rubric and were not validated against real hiring outcomes.
Pending: password reset, Google login, Swagger, frontend tests, remaining root documents.

## Update: personalized dashboard, tasks, headline, auto-fit resumes
Dashboard next steps, progress, best-fit roles and skill mix; completion card hidden above 90%. Tasks with description, date and time,
statuses and midnight reset (replaces the /dashboard/notifications routes; existing reminders are kept). Only the user's own repositories
count toward readiness (weights 60/15/25). Editable headline. Extractive (TextRank) resume fitting per layout.
40 AI service tests pass; task status and repository ownership logic checked. Backend tests (12) and full builds not run here.

## Next plans
1. Forgot/reset password and Google login
2. Module 03 Adaptive Roadmap, built on skill gap priorities
3. Module 04 Study Planner, built on the task list
4. Module 06 Resume and Job Compatibility Analyzer
5. Detailed security fix recommendations, Swagger docs, frontend tests, remaining documents, deployment

## Update: account completion, GitHub limit, console and mobile fixes
Forgot/reset/change password, Google login (authorization code with PKCE and state) and account linking, session endpoint,
React Router future flags, mobile navigation menu, GitHub response cache and limit display.
AI tests pass. Backend (15 tests) and full builds not run here. Real SMTP and Google sign-in not tested.
