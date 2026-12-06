# How to Run Evoltrixa (Windows, Command Prompt)

Project folder used below: `D:\BE PROJECT\Evoltrixa\evoltrixa`. Change the path if yours differs.

## Account features
GitHub token, password reset email and Google login are explained in `ACCOUNT_SETUP.md`.

## Quick start (one window)
1. Close any Evoltrixa windows that are already running.
2. Double-click **`start.bat`** in the project folder.
3. It checks packages, starts MongoDB if needed, updates the database, starts all three services and opens http://localhost:5173.
4. Keep the window open. Press **Ctrl+C** (or close it) to stop everything.

The first run can take several minutes and needs internet. If MongoDB cannot be started, right-click `start.bat` and choose **Run as administrator**.
Optional AI service settings (sections 6 to 7b) can be put in `ai-service\.env`, one `NAME=value` per line; `start.bat` loads them.
The sections below describe the manual way and are only needed for troubleshooting.

## 1. Requirements

| Software | Needed for | Check with |
|---|---|---|
| Python 3.11 or newer | AI service | `python --version` |
| Node.js (LTS) | Backend and frontend | `node -v` |
| MongoDB Community Server | Database | `sc query MongoDB` (should say RUNNING) |
| Tesseract OCR (optional) | Scanned PDF resumes | See section 6 |
| Ollama (optional) | Local AI resume extraction | See section 7 |

## 2. First-time setup (do once)

### AI service
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\ai-service"
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### Backend
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\backend"
npm install
npm run env:init
npm run db:setup
```
- `env:init` creates `backend\.env` with a random secret. It never overwrites an existing file. Do not share this file.
- `db:setup` creates the collections and loads career roles and skills. It is safe to run again.

### Frontend
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\frontend"
npm install
```

## 3. Start the project (every time)

Open **three** Command Prompt windows and keep them all open.

**Window 1: AI service**
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\ai-service"
.venv\Scripts\activate
uvicorn app.main:app --port 8000
```

**Window 2: Backend**
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\backend"
npm run dev
```

**Window 3: Frontend**
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\frontend"
npm run dev
```

Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`).

To stop, press **Ctrl+C** in each window.

## 4. Health checks

| Address | Expected |
|---|---|
| http://localhost:8000/health | `"status":"ok"` and `"extractor":"layout-2"`, `"analyzer":3`, `"scoring":2`, `"tailoring":1` |
| http://localhost:5000/api/health | `"database":"connected"` |
| http://localhost:5173/api/health | Same as above (website can reach backend) |

"Not Found" at `localhost:8000` or `localhost:5000` without these paths is normal.

## 5. Tests and builds

```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\ai-service"
.venv\Scripts\activate
python -m pytest -q -rs
```
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\backend"
npm test
npm run build
```
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\frontend"
npm run build
```
- Backend tests need MongoDB running. They use separate test databases.
- Without Tesseract, the scanned-PDF test is skipped.
- The frontend has no automated tests yet.

## 6. Optional: scanned resumes (Tesseract)
Install it using the guide at https://tesseract-ocr.github.io/tessdoc/Installation.html.
The default folder `C:\Program Files\Tesseract-OCR` is found automatically. For another folder, before starting the AI service:
```bat
set TESSERACT_CMD=D:\Tools\Tesseract-OCR\tesseract.exe
```

## 7. Optional: local AI resume extraction (Ollama)
1. Install from https://ollama.com/download
2. `ollama pull qwen2.5:7b` (use `qwen2.5:3b` on a PC with about 8 GB RAM or less)
3. Start the AI service with the model set:
```bat
cd /d "D:\BE PROJECT\Evoltrixa\evoltrixa\ai-service"
.venv\Scripts\activate
set RESUME_LLM_MODEL=qwen2.5:7b
uvicorn app.main:app --port 8000
```
This path has only been tested with simulated model replies.

## 7a. Optional: better matching and GitHub options
Semantic matching for career recommendations (large download; may not support the newest Python versions):
```bat
pip install -r requirements-ml.txt
```
The Career page then shows `all-MiniLM-L6-v2` as the similarity method instead of `tfidf`.

Before starting the AI service:
```bat
set GITHUB_TOKEN=your_token
set GITHUB_LLM_MODEL=qwen2.5:7b
```
A token raises the GitHub request limit and lets the analyzer read up to 40 files instead of 15.
`GITHUB_LLM_MODEL` adds a local AI review (needs Ollama). If unset, `RESUME_LLM_MODEL` is used.

## 7b. Security checks
The GitHub Evaluator sends the names and versions of a repository's dependencies to https://api.osv.dev to look up known vulnerabilities. Repository code is never executed. To turn the lookup off, before starting the AI service:
```bat
set OSV_DISABLED=1
```
These are automated static checks, not a full security audit. This lookup has not been tested against the live service.

## 8. Configuration

| Setting | Where | Purpose |
|---|---|---|
| `MONGODB_URI` | `backend\.env` | Local MongoDB by default; replace for Atlas |
| `JWT_SECRET` | `backend\.env` | Created by `env:init` |
| `PORT`, `FRONTEND_URL` | `backend\.env` | Defaults: 5000, http://localhost:5173 |
| `AI_SERVICE_URL` | `backend\.env` | Default: http://127.0.0.1:8000 |
| `AI_SERVICE_KEY` | `backend\.env` and AI service window | Optional; must match in both |
| `GITHUB_TOKEN` | AI service window (`set GITHUB_TOKEN=...`) | Optional; raises GitHub rate limits |
| `TESSERACT_CMD`, `RESUME_LLM_MODEL`, `OLLAMA_URL`, `RESUME_LLM_TIMEOUT` | AI service window (`set ...`) | Sections 6 and 7 |

Run by hand, the AI service does not read `.env` files (`start.bat` loads `ai-service\.env`). `set` lasts only for that window.

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot connect to MongoDB` | Run Command Prompt as Administrator: `net start MongoDB` |
| `Invalid configuration` | Run `npm run env:init` in `backend`, or correct `backend\.env` |
| "Cannot reach the server" on the website | Start the backend (window 2) |
| "The AI service is not reachable" | Start the AI service (window 1) |
| `uvicorn` or Python module not found | Activate `.venv`, then `pip install -r requirements.txt` |
| Port 5173 already in use | Close the other frontend window |
| Changes to AI service files have no effect | Stop it with Ctrl+C and start it again |
| Resume fields are wrong | Correct them on the review screen; check `extractor` in the AI health check |

## 10. Current status

**Working pages:** home, signup, login, logout, dashboard, profile view and editor (photo, resume drive), resume auto-fill, Career Role Discovery, Skill Gap Analyzer, GitHub Evaluator (with security checks), Resume Builder, account settings, Coming Soon pages (by address: `/roadmap`, `/planner`, `/compatibility`).

**Coming Soon:** detailed fix recommendations for security findings.

**Not built yet:** Swagger documentation.
