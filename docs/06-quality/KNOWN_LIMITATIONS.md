# Known Limitations

An honest list of what is untested, simplified or limited in the current version. Update it whenever something changes.

Last updated: 6 December 2026

## Not yet verified

- Live GitHub calls. The build environment returned HTTP 403, so the evaluator was tested against a fake GitHub API. Confirm on your machine.
- Live OSV.dev dependency lookups.
- The Ollama resume extraction path. It was tested only with simulated replies.
- Real SMTP email delivery for registration verification, resend and password reset. Local verification and reset flows have passed automated tests.
- Real Google sign-in. The flow is written but not confirmed with real credentials.
- start.bat and scripts/start.mjs. The script was rehearsed on Linux with a stand-in npm and needs a full run on Windows.
- Complete cross-browser and mobile visual verification after the final homepage spacing adjustment. Frontend build and 76 tests passed after the main UI redesign.
- Mobile layouts were checked only on selected pages.

## Substitutions from the original plan

| Planned | Currently used |
|---|---|
| FastAPI | Starlette with Pydantic |
| Sentence Transformers | scikit-learn TF-IDF (embeddings used automatically if installed) |
| spaCy and GLiNER | Rules, regex and the skill taxonomy |
| PyMuPDF | pdfplumber and pypdfium2 |
| ESCO dataset | Hand-curated dataset only |

## Scoring limits

- Role suitability, skill gap priorities, project scores and placement readiness come from a hand-designed rubric. They have not been validated against real hiring outcomes and should be read as guidance.
- The reference dataset of roles and skills is curated for this project, not an industry standard.
- Without sentence embeddings, matching is based on word overlap, so unusual wording may be missed.

The V3 skill-domain benchmark has 60.3% overall accuracy, 85.4% precision when answering and 70.5% coverage (224 examples); 66 abstentions and 23 wrong predictions. The benchmark was used during development, so a fresh independent holdout is needed. Unknown rejection was 11/12, a small sample.

## Resume handling limits

- Parsing depends on recognisable section headings. Entries without blank lines between them may merge.
- Multi-column resumes may be read in the wrong order.
- Non-Latin names are not detected, and the PDF templates support only Latin characters.
- Scanned PDFs need Tesseract installed.
- The user must always review the extracted data before saving.

## GitHub evaluator limits

- It inspects metadata, README, structure and selected files only, and the report says what was inspected. It is not a full code review.
- Private repositories cannot be evaluated without authentication.
- Without a GitHub token the rate limit is low.
- Detailed fix recommendations are marked Coming Soon.

## Security and deployment limits

- Automated security tests cover selected scenarios, not a penetration test. Actual HTTPS and reverse-proxy deployment have not been verified.
- Production requires configured ClamAV scanning, protected storage keys and functioning SMTP. Test real external integrations before release.
- Local console mail links and development logs must never be exposed to end users.

## Not built yet

- Adaptive Career Roadmap, Study Planner and Job Compatibility Analyzer (Coming Soon pages only).
- Swagger or OpenAPI documentation.
- Production deployment and full external-service integration.

## Open items

- The 6 December audit reported zero npm advisories in backend and frontend. This is a point-in-time result; continue dependency monitoring.
- Recorded counts: 45 backend, 63 AI service, 76 frontend. Full QA: 58/58 on 6 December at 16:37. These are not a guarantee of production readiness. The frontend build has non-blocking Zod annotation and chunk-size warnings. Optimize bundle size and rerun final regression tests.
