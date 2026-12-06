<div align="center">

# Evoltrixa

### AI-Powered Career Guidance and Placement Readiness Platform

Discover suitable career roles, find your skill gaps, evaluate your projects and build a resume, all from one student profile.

![Status](https://img.shields.io/badge/status-active%20development-orange)
![React](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-61dafb)
![Node](https://img.shields.io/badge/backend-Node.js%20%2B%20Express-339933)
![MongoDB](https://img.shields.io/badge/database-MongoDB-47a248)
![Python](https://img.shields.io/badge/AI%20service-Python-3776ab)

</div>

---

<br/>

<img src="docs/assets/screenshots/HomePage.png"
     alt="Evoltrixa Homepage"
     width="100%"/>

## </div>

## Table of contents

- [Overview](#overview)
- [Key features](#key-features)
- [Module status](#module-status)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Testing](#testing)
- [Security](#security)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Author](#author)

---

## Overview

Many students know what they study but not which career role suits them, which skills they are missing, or how strong their projects look to an employer. Evoltrixa answers these questions in one place.

The student keeps a single central profile with personal details, skills, education, projects, experience, certifications and activities. Every module reads this profile and gives personalised, explainable results. A student can also upload an existing resume to fill the profile automatically, and nothing is saved until the student reviews and approves it.

The platform is built to run without paid AI services. Analysis uses a curated dataset of roles and skills, transparent scoring rules and local text-similarity methods, so every score can be traced back to the reasons behind it.

## Key features

- **Career Role Discovery:** ranks 44 career roles for the student with a suitability score, the reasons behind it, skills already owned and skills still needed. Roles can be selected, prioritised and refreshed after profile changes.
- **Skill Gap Analyzer:** compares the profile with the chosen roles and sorts skills into matched, partial and missing, with a learning priority and recommendations. Skills entered by the student are kept separate from skills inferred from a resume.
- **GitHub and Project Evaluator:** scores a public repository on a transparent rubric (documentation, organisation, technology use, structure, implementation evidence, maintainability) and runs security checks with CWE references and a known-vulnerability lookup for dependencies. The report states exactly which parts of the repository were inspected, and repository code is never executed.
- **Resume Auto-Fill:** reads PDF, DOCX and scanned PDF resumes, extracts structured data with confidence values, and shows a review screen so only approved data reaches the profile.
- **Resume Builder:** generates PDF resumes from the saved profile in 3 layouts, including an ATS-friendly one, with a preview and fitting of content to the page.
- **Personalised Dashboard:** profile completion, placement readiness, prioritised roles, learning focus, tasks with deadlines, recent activity, resume status and project evaluations, all from real saved data.
- **Accounts:** signup with email verification, login, Google login, password recovery, password changes and account deletion, with cookie-based sessions and refresh rotation.

## Module status

| Module                                            | Status                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Career Role Discovery                             | Live                                                                                           |
| Skill Gap Analyzer                                | Live                                                                                           |
| GitHub and Project Evaluator                      | Live                                                                                           |
| Resume Auto-Fill                                  | Live                                                                                           |
| Resume Builder                                    | Live                                                                                           |
| Dashboard, Tasks and Profile                      | Live                                                                                           |
| Login, Signup, Google login, Password reset       | Implemented; email verification and recovery tested locally, live Google/SMTP not yet verified |
| Adaptive Career Roadmap (Module 03)               | Coming Soon                                                                                    |
| Study Planner (Module 04)                         | Coming Soon                                                                                    |
| Resume and Job Compatibility Analyzer (Module 06) | Coming Soon                                                                                    |

The three Coming Soon modules have their own pages and disabled navigation entries, but no fake results and no backend APIs, by design.

The interface uses a restrained indigo-violet brand palette, white cards, neutral borders and skeleton loading. The public dashboard preview is illustrative, while the signed-in dashboard uses saved user data.

## How it works

```
Browser (React)
      |
      v
Node backend (Express, TypeScript)  <---->  MongoDB
      |
      v
Python AI service (analysis, document processing)
```

The browser talks only to the Node backend. The backend owns authentication, data and file storage, and calls the Python AI service for analysis. The browser never reaches the AI service or the database directly. See [Project Architecture](docs/02-architecture/PROJECT_ARCHITECTURE.md) for the full design and request flows.

## Tech stack

| Layer      | Technologies                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Frontend   | React, TypeScript, Vite, Tailwind CSS                                                                 |
| Backend    | Node.js, Express, TypeScript, Mongoose                                                                |
| Database   | MongoDB (local or Atlas)                                                                              |
| AI service | Python, Pydantic, scikit-learn, pdfplumber, pypdfium2, python-docx, Tesseract OCR                     |
| Optional   | Ollama for local model-based resume extraction, sentence-transformer embeddings for semantic matching |

## Getting started

### Prerequisites

- Node.js (LTS)
- Python 3.11 or newer
- MongoDB Community Server, or a MongoDB Atlas connection string
- Tesseract OCR (optional, for scanned resumes)

### Run the project

1. Get the project by cloning the repository or downloading it as a zip.
2. Configure local environment files using `.env.example` and `npm run env:init` in `backend` for generated secrets. Set the same random `AI_SERVICE_KEY` in backend and AI service. Never share or commit real credentials.
3. Double-click `start.bat` in the project root (Windows).

`start.bat` checks the requirements, starts MongoDB if needed, prepares the database, starts all three services and opens http://localhost:5173. The first run takes several minutes because packages are downloaded.

Development can run without optional external-service credentials. Email verification and reset use local console delivery when SMTP is absent; production requires working email delivery for registration. Google login and a higher GitHub rate limit need optional credentials, as explained in the [Account Setup guide](docs/01-getting-started/ACCOUNT_SETUP.md).

For manual steps, optional features and troubleshooting, see the [Setup Guide](docs/01-getting-started/SETUP_GUIDE.md).

## Project structure

```
evoltrixa/
├── frontend/        React web app
├── backend/         Express API, models, database scripts, uploads
├── ai-service/      Python analysis service, datasets, tests
├── qa/              Audit script and test case report
├── scripts/         One-click start script
├── docs/            All documentation
├── start.bat        One-click start for Windows
└── README.md
```

## Documentation

| Document                                                                  | What it covers                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Setup Guide](docs/01-getting-started/SETUP_GUIDE.md)                     | Install, run, test and troubleshoot                   |
| [Account Setup](docs/01-getting-started/ACCOUNT_SETUP.md)                 | Google login, password reset email and GitHub token   |
| [Environment Variables](docs/01-getting-started/ENVIRONMENT_VARIABLES.md) | Every configuration value and what happens without it |
| [Project Architecture](docs/02-architecture/PROJECT_ARCHITECTURE.md)      | System design, services and request flows             |
| [Database Schema](docs/02-architecture/DATABASE_SCHEMA.md)                | Collections, fields and relationships                 |
| [API Documentation](docs/03-api/API_DOCUMENTATION.md)                     | Backend endpoints                                     |
| [AI and ML Documentation](docs/04-ai-ml/AI_ML_DOCUMENTATION.md)           | How scoring and analysis work, and the datasets used  |
| [Known Limitations](docs/06-quality/KNOWN_LIMITATIONS.md)                 | What is untested, simplified or limited               |
| [Development Status](docs/07-development/DEVELOPMENT_STATUS.md)           | Progress log and remaining work                       |

## Testing

Each part has its own tests.

- AI service: run `python -m pytest -q -rs` inside `ai-service` (with the virtual environment active).
- Backend: run `npm test` inside `backend`. MongoDB must be running.
- Frontend: run `npm --prefix frontend test` and `npm --prefix frontend run build` from the project root.

Recorded on 6 December 2026: 63 AI tests, 45 backend tests and 76 frontend tests passed (184 total); the 16:37 full audit passed all 58 checks with no failures, warnings or skips. Frontend build and tests were rerun successfully at 17:25 after UI updates. These results are not a deployment guarantee. See [Development Status](docs/07-development/DEVELOPMENT_STATUS.md).

The `qa` folder holds an audit script and the test cases. Exact commands are in the [Setup Guide](docs/01-getting-started/SETUP_GUIDE.md).

## Security

- Passwords are hashed and never stored in plain text.
- Sessions use secure HttpOnly cookies with refresh token rotation.
- Google login uses the authorization code flow with PKCE and a state check.
- Uploaded files are type-checked, stored outside public folders and available only to their owner, who can delete them.
- Every user can only access their own data.
- The backend uses rate limiting, CORS restrictions and security headers.
- Repository code from GitHub is treated as untrusted and is never executed.
- Secrets live only in environment files, which must never be committed.

- Password-based registration creates an unverified account; a one-time email token is required before normal login. Verification links expire after 24 hours, and only the token hash is stored. Resending invalidates older verification tokens; the frontend has a 60-second resend guard and the backend rate-limits the endpoint.
- Persistent rate limiting and failed-login account protection are implemented. The audit confirmed lockout persistence after restart.
- Private upload storage uses AES-256-GCM encryption; the encryption key is required outside tests. ClamAV scanning is configurable in development and required in production. The audit exercised encrypted round trips and malware rejection.
- Authenticated account deletion requires the current password and explicit confirmation, removes associated data and revokes sessions. Google-only users must set a password first through recovery.
- Backend-to-AI requests use a matching 64-hex-character `AI_SERVICE_KEY` and `x-service-key` header; never expose the key to the frontend. Health checks can remain separate from protected analysis endpoints.

## Known limitations

- Scores (role suitability, placement readiness, project scores) come from a hand-designed rubric. They are guidance, not hiring predictions, and have not been validated against real hiring outcomes.
- Live GitHub and vulnerability lookups, real Google sign-in, real SMTP verification and reset email delivery and the local-model resume path still need testing with real services.
- Resume parsing needs recognisable section headings, multi-column layouts may be read in the wrong order, and non-Latin names are not supported.
- Semantic matching falls back to TF-IDF similarity when sentence embeddings are not installed.

The complete list is in [Known Limitations](docs/06-quality/KNOWN_LIMITATIONS.md).

## Roadmap

- Verify real SMTP email verification and password recovery, and Google login with real credentials
- Module 03: Adaptive Career Roadmap, built on skill gap priorities
- Module 04: Study Planner, built on the task list
- Module 06: Resume and Job Compatibility Analyzer
- Detailed security fix recommendations
- Swagger/OpenAPI documentation, continued regression testing, bundle optimization and deployment
- Evaluate optional AI service/library upgrades; the current implementation remains Starlette, Pydantic and scikit-learn

- [Project Team](#project-team)

## Project Team

Evoltrixa is collaboratively developed by a team
of Information Technology engineering students.

## Project Team

Evoltrixa is collaboratively developed by a team of
Information Technology engineering students.

| Sr. No. | Team Member        |
| :-----: | ------------------ |
|    1    | Abhishek Tamte     |
|    2    | Priyank Sharma     |
|    3    | Supriya Bharsavade |
|    4    | Vedashri Karekar   |

> Important: scores shown in the app are indicators to guide preparation. They do not predict hiring outcomes.
