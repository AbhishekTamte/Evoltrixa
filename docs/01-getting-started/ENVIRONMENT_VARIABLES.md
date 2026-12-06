# Environment Variables

Last updated: 6 December 2026. Use the checked-out `.env.example` files and configuration validators as the source of truth; values here are descriptions and defaults, never real secrets.

## Backend (`backend/.env`)

| Variable | Requirement / default | Purpose |
|---|---|---|
| `MONGODB_URI` | Required | MongoDB connection string |
| `JWT_SECRET` | Required, at least 32 characters | Session signing secret |
| `FILE_ENCRYPTION_KEY` | Required outside tests, 64 hex characters | AES-256-GCM storage key; preserve for existing files |
| `AI_SERVICE_URL` | `http://127.0.0.1:8000` | Internal analysis service |
| `AI_SERVICE_KEY` | Configure matching random 64-hex key | Authenticates internal AI requests |
| `PORT` | `5000` | Backend listener |
| `FRONTEND_URL` | `http://localhost:5173` | CORS and email-link origin |
| `NODE_ENV` | `development` | Development, test or production |
| `TRUST_PROXY` | `0` | Trusted proxy hop count; configure for actual deployment topology |
| `SMTP_HOST`, `SMTP_PORT` | External mail configuration | Verification and reset email server |
| `SMTP_USER`, `SMTP_PASS` | External mail configuration | Mail credentials |
| `MAIL_FROM` | External mail configuration | Sender address |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth |
| `CLAMAV_ENABLED` | `false` in development; `true` in production | Enable malware scanning |
| `CLAMAV_REQUIRED` | `false` in development; `true` in production | Reject uploads when required scanning cannot complete |
| `CLAMAV_HOST` | `127.0.0.1` | ClamAV daemon host |
| `CLAMAV_PORT` | `3310` | ClamAV daemon port |
| `CLAMAV_TIMEOUT_MS` | `15000` | Scanner timeout |

Run `npm run env:init` inside `backend` to initialize missing secrets. Do not regenerate encryption keys for existing files without a migration. Keep backups of encryption keys securely. Configure production HTTPS and the actual trusted reverse proxy; a passing local configuration check does not validate a deployed topology.

## Frontend (`frontend/.env`)

The inspected Axios client uses a relative `/api` base URL with credentials. Vite proxies API requests during development; production hosting must route `/api` to the backend. Do not assume `VITE_API_BASE_URL` or `VITE_GOOGLE_CLIENT_ID` is consumed without checking the current source. All Vite-exposed values are public; do not put secrets here.

## AI service (`ai-service/.env`)

| Variable | Purpose |
|---|---|
| `AI_SERVICE_KEY` | Same random 64-hex value as the backend |
| `GITHUB_TOKEN` | Optional read-only GitHub API token |
| `TESSERACT_CMD` | Optional executable path for OCR |
| `RESUME_LLM_MODEL` | Optional local Ollama resume model |
| `OLLAMA_URL` | Local Ollama address; example `http://127.0.0.1:11434` |
| `RESUME_LLM_TIMEOUT` | Local extraction timeout; example 180 seconds |
| `GITHUB_LLM_MODEL` | Optional local GitHub review model |
| `OSV_DISABLED` | Set `1` to disable live vulnerability lookup for controlled tests |

The one-click launcher loads the AI environment file. For manual startup, export the corresponding variables in the terminal before launching Uvicorn. Keep the service private; protected requests must carry `x-service-key`. Do not hardcode the key into browser code.

## Missing optional services

| Missing | Effect |
|---|---|
| SMTP | Development uses console verification/reset links; production registration/resend must not rely on console delivery |
| Google credentials | Google sign-in is unavailable |
| GitHub token | Lower public API rate limit |
| Ollama | Rule-based extraction remains available |
| Sentence embeddings | TF-IDF matching fallback |
| Tesseract | Text documents still work; scanned resumes need OCR |
| ClamAV | Development can disable scanning; production must enable and require it |

See [Account Setup](ACCOUNT_SETUP.md) for external credentials and [Setup Guide](SETUP_GUIDE.md) for startup. Never commit real environment files or keys.
