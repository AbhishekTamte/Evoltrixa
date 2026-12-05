# Evoltrixa AI service

## Run (Python 3.11+; tested on 3.13)
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    uvicorn app.main:app --host 127.0.0.1 --port 8000
    python -m pytest -q
Scanned PDFs also need the Tesseract program installed.

## Endpoints (JSON errors: `{"error":{"code","message"}}`)
| Method | Path | Body |
|---|---|---|
| GET | /health | none |
| POST | /resume/extract | raw PDF or DOCX bytes |
| POST | /resume/generate | `{profile, template: classic/modern/compact, sections?}` returns PDF |
| POST | /career/recommend | `{profile, limit?}` |
| POST | /skill-gap/analyze | `{profile, roles: [names, highest priority first]}` |
| POST | /github/evaluate | `{url}` |

Profile shape: `app/schemas/profile.py`. Skill levels are 1-4 or null.

## Scoring
- Career: required skills .55, preferred .15, text similarity .10, interests .10, education .05, experience evidence .05.
  Skill credit: level/suggested level; listed without level .6; inferred from text .4.
- Skill gap coverage: matched 1, partial .5, missing 0, weighted by importance. Inferred skills are never "matched".
- GitHub: documentation .25, organization .15, technology .10, structure .15, implementation .20, maintainability .15.
  Implementation is a size/file-count indicator, not a judgement of correctness. At most 12 source files are read;
  static checks are heuristics (Python is parsed with `ast`, other languages get text checks only).
- Weights are project choices and have not been validated against hiring outcomes.

## Optional local AI for resumes
Install Ollama, run `ollama pull qwen2.5:7b`, set `RESUME_LLM_MODEL=qwen2.5:7b` before starting the service.
Resume text stays on your machine (as long as OLLAMA_URL is local). Values not found in the resume are discarded.
