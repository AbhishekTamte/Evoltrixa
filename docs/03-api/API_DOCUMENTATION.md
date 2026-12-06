# API Documentation

Base path: /api (served by the Node backend). The browser only calls this API. The Python AI service is internal and is not listed here.

Last updated: 6 December 2026

Authentication routes below were checked against the supplied auth source. Other paths were cross-checked where visible in the supplied frontend; legacy rows not exercised by that client (such as `GET /skill-gap/latest`, `GET /resume/templates`, and `GET /dashboard/activities`) remain design references and require backend route verification. This is not a complete OpenAPI contract.

## General rules

- Private endpoints need a logged-in session (HttpOnly cookie). Without it the API returns 401.
- A user can only read and change their own data.
- Request bodies are validated. Invalid input returns 400 with a clear message.
- Other common codes: 404 not found, 409 duplicate (for example an email already registered), 413 file too large, 429 too many requests, 502 or 503 when the AI service is unavailable.
- Responses are generally JSON; file downloads return binary content and some successful mutations return HTTP 204.

## Authentication

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | No | Create unverified account; 201 with `verificationRequired`, `email`, `delivery`, `message` |
| POST | /api/auth/verify-email | No | Consume one-time token; returns `verified`, `message` |
| POST | /api/auth/resend-verification | No | Request new verification email using `email`; generic response |
| POST | /api/auth/login | No | Login with email and password |
| GET | /api/auth/google | No | Begin Google OAuth |
| GET | /api/auth/google/callback | OAuth state | Finish Google OAuth |
| GET | /api/auth/google/link | Yes | Begin linking Google account |
| GET | /api/auth/providers | No | Return enabled auth providers |
| GET | /api/auth/session | Session-dependent | Session status |
| POST | /api/auth/forgot-password | No | Send a password reset link |
| POST | /api/auth/reset-password | No | Set a new password using a valid token |
| POST | /api/auth/refresh | Refresh cookie | Rotate the refresh token and issue a new session |
| POST | /api/auth/logout | Yes | End the session and invalidate the refresh token |
| GET | /api/auth/me | Yes | Get the current user |
| POST | /api/auth/change-password | Yes | Change password while logged in |

Additional authenticated endpoint: `DELETE /api/auth/account` with JSON `{ "currentPassword": "<password>", "confirmation": "DELETE" }`. On success returns 204 and clears cookies. Unverified password login is rejected; registration does not create a login session. Verification tokens are valid for 24 hours, reset tokens for 30 minutes. Resend and authentication routes are rate-limited.

## Profile

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /api/profile | Yes | Get the profile |
| PUT | /api/profile | Yes | Replace the profile |
| PATCH | /api/profile | Yes | Update parts of the profile |
| GET | /api/profile/completion | Yes | Profile completion percentage and section-wise status |
| POST | /api/profile/resume-upload | Yes | Upload a PDF or DOCX resume |
| POST | /api/profile/resume-extract | Yes | Extract data from an uploaded resume for review |

Additional client-observed endpoints (authenticated):

| Method | Path | Purpose |
|---|---|---|
| GET/POST/DELETE | /api/profile/picture | Retrieve/upload/remove profile image |
| GET | /api/profile/resumes | List resume drive |
| GET | /api/profile/resumes/:id/file | Download stored resume |
| DELETE | /api/profile/resumes/:id | Delete stored resume |
| GET | /api/profile/skill-groups | Get domain-grouped skills |

Preview image routes beyond these require checking `profile.ts`.

## Career Role Discovery

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/career/recommend | Yes | Generate or refresh recommendations from the profile |
| GET | /api/career/recommendations | Yes | Get the latest saved recommendations |
| POST | /api/career/preferences | Yes | Save selected and prioritised roles |
| GET | /api/career/preferences | Yes | Get saved roles |

The role browser uses `GET /api/career/roles` (authenticated).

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

Additional client-observed routes: `GET /api/resume/draft` for profile-based draft and `POST /api/resume/preview` for page images. `POST /api/resume/generate` returns a PDF blob.

## Dashboard and tasks

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /api/dashboard/overview | Yes | Everything the dashboard needs: completion, readiness, roles, learning focus, evaluations, resume status |
| GET | /api/dashboard/activities | Yes | Recent activity |

Tasks replaced the earlier notification routes. Client-observed endpoints (authenticated):

| Method | Path | Purpose |
|---|---|---|
| GET | /api/dashboard/tasks | List tasks |
| POST | /api/dashboard/tasks | Create with `title`, `body`, `dueAt` |
| PATCH | /api/dashboard/tasks/:id | Edit fields or set `done` |
| DELETE | /api/dashboard/tasks/:id | Delete task |

Task status and midnight behavior are derived by the application; see dashboard documentation.

## Health

`GET /api/health` reports backend/database health. The internal Python service exposes `GET /health`; protected analysis calls require the service key.

## Inactive modules

Roadmap, Study Planner and Job Compatibility Analyzer have no backend APIs. They are frontend Coming Soon pages only, by design.

## Planned

Swagger or OpenAPI documentation for the backend and for the AI service.
