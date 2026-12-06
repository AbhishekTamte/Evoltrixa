# Environment Variables

Every service has its own .env file, created from its .env.example. Never commit real .env files or real credentials.

Names below follow the project spec. Check each service's .env.example for the exact final list, as extra variables (for example the optional AI service key or Ollama settings) may exist there.

## Backend (backend/.env)

| Variable | Required | Purpose |
|---|---|---|
| MONGODB_URI | Yes | MongoDB connection string, local or Atlas |
| JWT_SECRET | Yes | Secret used to sign login tokens. Use a long random value |
| FRONTEND_URL | Yes | Address of the frontend, used for CORS and email links |
| AI_SERVICE_URL | Yes | Address of the Python AI service |
| GOOGLE_CLIENT_ID | Optional | Needed for Google login |
| GOOGLE_CLIENT_SECRET | Optional | Needed for Google login |
| SMTP_HOST | Optional | Mail server, needed for password reset emails |
| SMTP_PORT | Optional | Mail server port |
| SMTP_USER | Optional | Mail account username |
| SMTP_PASSWORD | Optional | Mail account password or app password |
| EMAIL_FROM | Optional | Sender address on reset emails |
| GITHUB_TOKEN | Optional | Raises the GitHub API rate limit. Public repos work without it |

## Frontend (frontend/.env)

| Variable | Required | Purpose |
|---|---|---|
| VITE_API_BASE_URL | Yes | Address of the Node backend |
| VITE_GOOGLE_CLIENT_ID | Optional | Public Google client ID for the login button |

Only public values belong here. Anything in a Vite variable ends up in the browser bundle, so never put secrets in the frontend file.

## AI service (ai-service/.env)

| Variable | Required | Purpose |
|---|---|---|
| AI_SERVICE_HOST | Yes | Host the service listens on |
| AI_SERVICE_PORT | Yes | Port the service listens on |
| MODEL_CACHE_DIR | Optional | Folder for downloaded models (used if embeddings are installed) |

The status file mentions an optional service key between backend and AI service, and optional Ollama settings for resume extraction. Document their exact names here once confirmed in ai-service/.env.example.

## What works without optional values

| Missing | Effect |
|---|---|
| Google credentials | Email and password login still works. Google login is unavailable |
| SMTP details | Everything works except password reset emails |
| GITHUB_TOKEN | GitHub evaluation works for public repos with a lower rate limit |
| Ollama | Resume extraction falls back to rule-based extraction |
| Sentence embedding libraries | Matching uses TF-IDF instead |
| Tesseract | Text PDFs and DOCX work. Scanned PDFs do not |

## Setting up the optional services

Google login uses OAuth 2.0 with PKCE. Create an OAuth client in Google Cloud Console, add the frontend address as an allowed origin and the backend callback as a redirect URI, then copy the client ID and secret. For SMTP, a Gmail account needs an app password, not the normal password. See ACCOUNT_SETUP.md for the step-by-step version.
