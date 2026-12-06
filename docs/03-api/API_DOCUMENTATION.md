# API Documentation

Base path: /api (served by the Node backend). The browser only calls this API. The Python AI service is internal and is not listed here.

Last updated: December 2026

Important: this list follows the project design and the changes recorded in DEVELOPMENT_STATUS.md. Before final submission, compare every row with backend/src/routes (auth.ts, profile.ts, dashboard.ts, modules.ts) and fix any path or method that differs. Swagger documentation is still pending.

## General rules

- Private endpoints need a logged-in session (HttpOnly cookie). Without it the API returns 401.
- A user can only read and change their own data.
- Request bodies are validated. Invalid input returns 400 with a clear message.
- Other common codes: 404 not found, 409 duplicate (for example an email already registered), 413 file too large, 429 too many requests, 502 or 503 when the AI service is unavailable.
- Responses are JSON.

## Authentication

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | No | Create an account |
| POST | /api/auth/login | No | Login with email and password |
| POST | /api/auth/google | No | Login with Google (authorization code with PKCE) |
| POST | /api/auth/forgot-password | No | Send a password reset link |
| POST | /api/auth/reset-password | No | Set a new password using a valid token |
| POST | /api/auth/refresh | Refresh cookie | Rotate the refresh token and issue a new session |
| POST | /api/auth/logout | Yes | End the session and invalidate the refresh token |
| GET | /api/auth/me | Yes | Get the current user |
| POST | /api/auth/change-password | Yes | Change password while logged in |

The status file also mentions a session endpoint and account linking for Google. Add their exact paths after checking auth.ts.

## Profile

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /api/profile | Yes | Get the profile |
| PUT | /api/profile | Yes | Replace the profile |
| PATCH | /api/profile | Yes | Update parts of the profile |
| GET | /api/profile/completion | Yes | Profile completion percentage and section-wise status |
| POST | /api/profile/resume-upload | Yes | Upload a PDF or DOCX resume |
| POST | /api/profile/resume-extract | Yes | Extract data from an uploaded resume for review |

Related endpoints exist for profile picture upload, listing uploaded resumes (resume drive), previewing a resume as images, and deleting a resume. Add their exact paths after checking profile.ts.

## Career Role Discovery

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/career/recommend | Yes | Generate or refresh recommendations from the profile |
| GET | /api/career/recommendations | Yes | Get the latest saved recommendations |
| POST | /api/career/preferences | Yes | Save selected and prioritised roles |
| GET | /api/career/preferences | Yes | Get saved roles |

The role browser (all 44 roles) is also served by the backend. Add its path after checking modules.ts.

## Skill Gap Analyzer

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/skill-gap/analyze | Yes | Analyse gaps for the selected roles |
| GET | /api/skill-gap/latest | Yes | Get the latest analysis |
| GET | /api/skill-gap/history | Yes | List past analyses |

## GitHub and Project Evaluator

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/github/evaluate | Yes | Evaluate a public repository by URL |
| GET | /api/github/history | Yes | List past evaluations |
| GET | /api/github/:evaluationId | Yes | Get one saved evaluation |

Errors to expect: invalid URL, private or missing repository (explains that authentication is needed), and GitHub rate limit reached. The page also shows the remaining GitHub limit, and responses are cached for a while.

## Resume Builder

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /api/resume/templates | Yes | List the 3 layouts |
| POST | /api/resume/generate | Yes | Generate a PDF from the chosen layout, sections and edited content |

## Dashboard and tasks

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /api/dashboard/overview | Yes | Everything the dashboard needs: completion, readiness, roles, learning focus, evaluations, resume status |
| GET | /api/dashboard/activities | Yes | Recent activity |

Tasks (with description, date and time, status, midnight reset) replaced the earlier /api/dashboard/notifications routes. Add the task endpoints (list, create, update status, delete) after checking dashboard.ts.

## Health

A health endpoint exists on the backend. Add its path after checking app.ts. The AI service has its own health check, used by the backend.

## Inactive modules

Roadmap, Study Planner and Job Compatibility Analyzer have no backend APIs. They are frontend Coming Soon pages only, by design.

## Planned

Swagger or OpenAPI documentation for the backend and for the AI service.
