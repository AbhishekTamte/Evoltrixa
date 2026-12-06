# Project Architecture

Last updated: December 2026

## Overview

Evoltrixa has three separate services plus a database.

    Browser (React app)
        |
        v
    Node backend (Express, TypeScript)  <---->  MongoDB
        |
        v
    Python AI service (analysis and document processing)

Rules that hold across the whole design:

- The browser only talks to the Node backend.
- Only the backend talks to MongoDB.
- Only the backend talks to the AI service, so no AI service address or key is ever exposed to the browser.
- All secrets stay in backend or AI service environment files.

## 1. Frontend (frontend/)

React with TypeScript, built with Vite and styled with Tailwind CSS.

- Pages are grouped by area under src/pages: public (home), auth, dashboard, profile, career-discovery, skill-gap, github-evaluator, resume, settings and coming-soon.
- src/components holds shared pieces (common and layout, including the collapsible sidebar and app layout).
- src/context/auth.tsx keeps the logged-in user state.
- src/services/api.ts is the single place that calls the backend.
- Inactive modules (Roadmap, Study Planner, Job Compatibility) show Coming Soon pages and disabled sidebar entries.

## 2. Backend (backend/)

Express with TypeScript and Mongoose.

- src/app.ts and src/server.ts set up and start the server.
- src/routes: auth, profile, dashboard and modules (career, skill gap, GitHub, resume).
- src/middleware: session handling and error handling.
- src/models: the MongoDB schemas.
- src/services: ai (calls the AI service), files (resume and picture storage), google (Google login), mail (password reset emails), profile (profile logic) and readiness (placement readiness calculation).
- src/scripts: db setup, seed data, env creation and the run helper.
- storage: uploaded resumes and profile pictures, kept outside any public folder.
- tests: authentication and API tests.

The backend is responsible for authentication, profile data, file handling, saving results and deciding when to call the AI service.

## 3. AI service (ai-service/)

Python service that does the analysis. Called only by the backend.

- app/api: HTTP endpoints with validation and an optional service key.
- app/modules/career_discovery: role recommendation engine.
- app/modules/skill_gap: skill gap engine.
- app/modules/github_evaluator: repository analysis, security checks and report building.
- app/modules/resume_extractor: text extraction, layout handling, rule-based parsing and optional local-model extraction.
- app/modules/resume_generator: PDF generation and content fitting.
- app/shared: skill taxonomy, domains and embeddings or TF-IDF similarity.
- datasets: skills, career roles, role-to-skill mappings and a sample resume.
- tests: the AI service test suite.

## 4. Database

MongoDB, local or Atlas. See DATABASE_SCHEMA.md.

## Main request flows

Login: browser sends credentials to the backend. The backend checks the password hash, then sets secure cookies (access and refresh tokens with rotation). The refresh token is rotated on use and invalidated on logout.

Resume auto-fill: browser uploads a PDF or DOCX to the backend. The backend validates the file and stores it privately. The backend sends it to the AI service, which extracts structured data with a confidence value. The browser shows a review screen. Only data the student approves is saved to the profile.

Career recommendation: the backend loads the profile and sends it to the AI service. The AI service ranks roles and returns scores with explanations. The backend saves the result and the student's selected and prioritised roles.

Skill gap: the backend sends the profile and the selected roles to the AI service, which returns matched, partial and missing skills with priorities. The backend saves the analysis.

GitHub evaluation: the student submits a repository URL. The backend passes it to the AI service, which fetches metadata, README, languages and file structure through the GitHub API, checks for security issues, and returns a scored report. Repository code is never run. The report is saved as history.

Resume generation: the backend sends the approved profile data and the chosen layout to the AI service, which returns a PDF.

Dashboard: the backend reads saved data (profile completion, roles, skill gaps, evaluations, tasks, resumes, activity) and computes placement readiness. Nothing on the dashboard is hardcoded.

## Security design

- Passwords are hashed, never stored in plain text.
- Login uses HttpOnly cookies with refresh token rotation.
- Google login uses the authorization code flow with PKCE and a state check.
- File type and content are checked on upload. Files are stored outside public folders and only the owner can access or delete them.
- Each user can only read and write their own data.
- Rate limiting, CORS restrictions and security headers are used on the backend.
- Repository content is treated as untrusted input.

## Design decisions to note

- Three separate services keep AI and web concerns apart, so the AI part can be replaced or improved without touching the web app.
- Scoring is rule-based and explainable on purpose, with embeddings added automatically when installed, so the platform needs no paid AI service.
- Inactive modules have no backend APIs, so the design is ready for them without fake functionality.
