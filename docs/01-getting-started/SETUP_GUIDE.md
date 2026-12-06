# Setup Guide

How to install, run, test and troubleshoot Evoltrixa on Windows (Command Prompt). All commands below are run from the project root folder, which is the folder that contains `start.bat`, `backend`, `frontend` and `ai-service`. Open Command Prompt there first. A quick way is to open the folder in File Explorer, click the address bar, type `cmd` and press Enter.

Get the project first by cloning the repository or downloading it as a zip and extracting it. You can place it in any folder.

Last updated: 6 December 2026

## 1. Requirements

| Software | Needed for | Check with |
|---|---|---|
| Python 3.11 or newer | AI service | `python --version` |
| Node.js (LTS) | Backend and frontend | `node -v` |
| MongoDB Community Server | Database | `sc query MongoDB` (should say RUNNING) |
| Tesseract OCR (optional) | Scanned PDF resumes | See section 7 |
| Ollama (optional) | Local AI resume extraction | See section 8 |

You also need internet access on the first run, so packages can be downloaded.

## 2. Quick start (one window)

1. Close any Evoltrixa windows that are already running.
2. Double-click `start.bat` in the project folder.
3. It checks packages, starts MongoDB if needed, updates the database, starts all three services and opens http://localhost:5173.
4. Keep the window open. Press Ctrl+C (or close it) to stop everything.

The first run can take several minutes. If MongoDB cannot be started, right-click `start.bat` and choose Run as administrator.

If Node.js is missing, `start.bat` stops with a message. Install it from https://nodejs.org and run it again.

## 3. Add your credentials

Put your own values in the env files before using the optional features. Never share or commit real `.env` files.

- `backend\.env`: database address, secret and optional account settings. If it is missing, run `npm run env:init` inside `backend` (it creates the file with a random secret and never overwrites an existing one). You can also copy `.env.example` and rename it.
- `frontend\.env`: public settings only if used by the checked-out code; the Axios client uses relative `/api`.
- `ai-service\.env`: optional AI service settings, one `NAME=value` per line. `start.bat` loads this file.

Development can run without optional external credentials; verification and password reset use console links if SMTP is absent. Production registration needs real mail delivery. Google login and higher GitHub limits need optional credentials. Configure encryption and matching AI service keys before startup. GitHub token, password reset email and Google login are explained step by step in `ACCOUNT_SETUP.md`. See ENVIRONMENT_VARIABLES.md for the full list.

## 4. Running manually (for troubleshooting)

You only need this section if the one-click start fails or you want to run each part separately.

First-time setup (do once):

AI service

```bat
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

Backend

```bat
cd backend
npm install
npm run env:init
npm run db:setup
cd ..
```

`db:setup` creates the collections and loads career roles and skills. It is safe to run again.

Frontend

```bat
cd frontend
npm install
cd ..
```

Start every time (open three Command Prompt windows, each in the project root folder, and keep them open):

Window 1, AI service

```bat
cd ai-service
.venv\Scripts\activate
uvicorn app.main:app --port 8000
```

Window 2, Backend

```bat
cd backend
npm run dev
```

Window 3, Frontend

```bat
cd frontend
npm run dev
```

Open http://localhost:5173 (use `localhost`, not `127.0.0.1`). Press Ctrl+C in each window to stop.

## 5. Health checks

| Address | Expected |
|---|---|
| http://localhost:8000/health | `"status":"ok"` plus the extractor, analyzer, scoring and tailoring versions |
| http://localhost:5000/api/health | `"database":"connected"` |
| http://localhost:5173/api/health | Same as above (the website can reach the backend) |

"Not Found" at `localhost:8000` or `localhost:5000` without these paths is normal.

## 6. Tests and builds

AI service

```bat
cd ai-service
.venv\Scripts\activate
python -m pytest -q -rs
```

Backend

```bat
cd backend
npm test
npm run build
```

Frontend

```bat
cd frontend
npm run build
npm test
```

- Backend tests need MongoDB running. They use separate test databases.
- Without Tesseract, the scanned-PDF test is skipped.
- The frontend has 76 passing Vitest tests across 8 files in the recorded run.
- Record your real test results in `qa/report` (or the output directory configured in `qa/audit.py`).

For a full project audit, from the project root run `ai-service\.venv\Scripts\python.exe qa\audit.py` with the required dependencies and database available. Use `--list` to inspect checks; quick/offline modes may skip checks. Review the generated report and results JSON. The last complete run passed 58/58 checks; see Development Status for scope and timing.

## 7. Optional: scanned resumes (Tesseract)

Install it using the guide at https://tesseract-ocr.github.io/tessdoc/Installation.html. The default folder `C:\Program Files\Tesseract-OCR` is found automatically. For another folder, set this before starting the AI service:

```bat
set TESSERACT_CMD=C:\Path\To\Tesseract-OCR\tesseract.exe
```

## 8. Optional: local AI resume extraction (Ollama)

1. Install from https://ollama.com/download
2. Run `ollama pull qwen2.5:7b` (use `qwen2.5:3b` on a PC with about 8 GB RAM or less)
3. Start the AI service with the model set:

```bat
cd ai-service
.venv\Scripts\activate
set RESUME_LLM_MODEL=qwen2.5:7b
uvicorn app.main:app --port 8000
```

This path is not yet tested with a real model. Without it, resume extraction uses the rule-based method.

## 9. Optional: better matching and GitHub options

Semantic matching for career recommendations (large download, and it may not support the newest Python versions):

```bat
pip install -r requirements-ml.txt
```

The Career page then shows `all-MiniLM-L6-v2` as the similarity method instead of `tfidf`.

Set these before starting the AI service:

```bat
set GITHUB_TOKEN=your_token
set GITHUB_LLM_MODEL=qwen2.5:7b
```

A token raises the GitHub request limit and lets the analyzer read up to 40 files instead of 15. `GITHUB_LLM_MODEL` adds a local AI review (needs Ollama). If it is not set, `RESUME_LLM_MODEL` is used.

## 10. Security checks

The GitHub Evaluator sends the names and versions of a repository's dependencies to https://api.osv.dev to look up known vulnerabilities. Repository code is never executed. To turn the lookup off, set this before starting the AI service:

```bat
set OSV_DISABLED=1
```

These are automated static checks, not a full security audit. The live OSV.dev lookup is not yet tested.

## 11. Configuration reference

| Setting | Where | Purpose |
|---|---|---|
| `MONGODB_URI` | `backend\.env` | Local MongoDB by default. Replace it for Atlas |
| `JWT_SECRET` | `backend\.env` | Created by `env:init` |
| `PORT`, `FRONTEND_URL` | `backend\.env` | Defaults: 5000 and http://localhost:5173 |
| `AI_SERVICE_URL` | `backend\.env` | Default: http://127.0.0.1:8000 |
| `AI_SERVICE_KEY` | `backend\.env` and the AI service | Configure a matching random 64-hex key in both services |
| `GITHUB_TOKEN` | `ai-service\.env` or `set` in the AI service window | Optional. Raises GitHub rate limits |
| `TESSERACT_CMD`, `RESUME_LLM_MODEL`, `OLLAMA_URL`, `RESUME_LLM_TIMEOUT` | `ai-service\.env` or `set` | Sections 7 and 8 |
| `GITHUB_LLM_MODEL`, `OSV_DISABLED` | `ai-service\.env` or `set` | Sections 9 and 10 |

Configure `FILE_ENCRYPTION_KEY` using `env:init`, and `CLAMAV_ENABLED`, `CLAMAV_REQUIRED`, `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_MS` as described in [Environment Variables](ENVIRONMENT_VARIABLES.md). Production requires malware scanning and HTTPS. Do not replace the key for previously encrypted files.

When the AI service is run by hand, it does not read `.env` files (only `start.bat` loads `ai-service\.env`). A `set` command lasts only for that window.

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot connect to MongoDB` | Run Command Prompt as Administrator and use `net start MongoDB` |
| `Invalid configuration` | Run `npm run env:init` in `backend`, or correct `backend\.env` |
| "Cannot reach the server" on the website | Start the backend (window 2) |
| "The AI service is not reachable" | Start the AI service (window 1) |
| `uvicorn` or a Python module not found | Activate `.venv`, then run `pip install -r requirements.txt` |
| Port 5173 already in use | Close the other frontend window |
| Changes to AI service files have no effect | Stop it with Ctrl+C and start it again |
| Resume fields are wrong | Correct them on the review screen, and check the extractor version in the AI health check |
| Scanned PDFs return no text | Tesseract is not installed or not found (section 7) |
| GitHub rate limit reached | Add a `GITHUB_TOKEN` (section 9) |
| Google login or reset emails do nothing | They need real Google and SMTP credentials (see `ACCOUNT_SETUP.md`) |

## 13. Current status

Working pages: home, signup, email verification/resend, login, logout, password recovery, dashboard, profile view and editor (photo, resume drive), resume auto-fill, Career Role Discovery, Skill Gap Analyzer, GitHub Evaluator (with security checks), Resume Builder, account settings, and the Coming Soon pages (`/roadmap`, `/planner`, `/compatibility`).

Coming Soon: detailed fix recommendations for security findings.

Not built yet: Swagger documentation.
