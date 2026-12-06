# Development Status

Progress log for Evoltrixa. Updated as the project develops.

Last updated: 6 December 2026

## Summary

The core platform is built and running: authentication, profile, dashboard, three analysis modules, resume auto-fill and the resume builder. Three modules are planned and shown as Coming Soon. Remaining work is the three planned modules, external-service verification, independent ML evaluation, continued UI regression checks, deployment and selected upgrades.

## Completed

### Accounts and security
- Signup, login, logout, session handling with refresh token rotation
- Forgot password, reset password and change password
- Google login using the authorization code flow with PKCE and a state check, with account linking
- Secure file storage for resumes and profile pictures, with owner-only access and delete

Additional security improvements:
- Password-based registration creates an unverified account; a one-time email token is required before normal login. Verification links expire after 24 hours, and only the token hash is stored. Resending invalidates older verification tokens; the frontend has a 60-second resend guard and the backend rate-limits the endpoint.
- Persistent rate limiting and failed-login account protection are implemented. The audit confirmed lockout persistence after restart.
- Private upload storage uses AES-256-GCM encryption; the encryption key is required outside tests. ClamAV scanning is configurable in development and required in production. The audit exercised encrypted round trips and malware rejection.
- Authenticated account deletion requires the current password and explicit confirmation, removes associated data and revokes sessions. Google-only users must set a password first through recovery.
- Backend-to-AI requests use a matching 64-hex-character `AI_SERVICE_KEY` and `x-service-key` header; never expose the key to the frontend. Health checks can remain separate from protected analysis endpoints.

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
- Skills grouped by domain with a curated catalogue and a word/character TF-IDF logistic regression classifier with a 7,000-record supplemental dataset and an Other fallback for uncertain skills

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
- Skeleton loading and a restrained light UI: indigo-violet titles/icons, neutral cards, simplified navigation, reduced decoration, consistent form styling and compact homepage preview

### Setup
- One-click start with start.bat and scripts/start.mjs
- db:setup and db:seed scripts that can be run repeatedly without duplicates

## Recorded validation (6 December 2026)

| Check | Result |
|---|---|
| AI service tests | 63 passed |
| Backend tests | 45 passed |
| Frontend tests | 76 passed across 8 files |
| Total component tests | 184 passed |
| Full QA audit, 16:37 IST | 58 passed, 0 failed, 0 warnings, 0 skipped; 258 seconds |
| Backend and frontend builds | Passed in the full audit |
| Backend and frontend npm audit | 0 reported advisories each at the time of the audit |

After the UI changes, the frontend build passed again and all 76 frontend tests passed at 17:25 IST. The build reported two non-blocking Zod/Rollup annotation messages and a JavaScript chunk-size warning (678.53 kB minified, 210.33 kB gzip). A subsequent homepage spacing adjustment still needs a final build/browser check. The 58 audit checks include suite checks; they are not 58 additional independent component tests. These are recorded development results, not a production certification or penetration test. Real external services and deployment remain to be verified. See the [known limitations](../06-quality/KNOWN_LIMITATIONS.md).


## Not yet verified

- Real Google sign-in and real SMTP email for registration verification and password reset
- Live GitHub API calls and live OSV.dev lookups (the evaluator was tested against a fake GitHub API)
- The Ollama resume extraction path with a real model
- Sentence-embedding path (TF-IDF is used when the library is not installed)
- Clean-machine reproducibility and final full regression after the latest homepage spacing change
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
- The latest audit reported zero npm advisories; continue monitoring dependencies.

Details are in docs/06-quality/KNOWN_LIMITATIONS.md.

## Remaining work

1. Test Google login and password reset email with real credentials
2. Test live GitHub and OSV.dev calls
3. Swap in FastAPI, spaCy, Sentence Transformers and PyMuPDF, and add OpenAPI docs for the AI service
4. Swagger documentation for the backend
5. Continue frontend regression testing, browser checks and bundle optimization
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
13. Email verification, persistent rate limiting, encrypted upload storage, malware scanning, account deletion and service-key protection
14. QA and domain classifier refinement: 7,000-record dataset, V3 benchmark and complete 58-check audit
15. Shared design system and responsive UI refinement; frontend build and 76 tests passed after the main redesign

## Documentation verification scope

This revision uses the original nine documentation files, README, supplied local authentication/configuration and classifier excerpts, frontend source snapshot, training dataset metadata, and the 16:37 QA report/results. The complete current backend route/model tree was not supplied. Database details and legacy API routes explicitly marked as design references require checking against the local source before publishing an exhaustive schema or API contract. No real credentials are included.
