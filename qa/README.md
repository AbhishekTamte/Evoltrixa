# Evoltrixa audit

Run from the project folder (after `start.bat` has been run once and MongoDB is running):

    python qa\audit.py              full audit (several minutes)
    python qa\audit.py --quick      skip builds, existing tests and load tests
    python qa\audit.py --offline    skip npm audit (needs internet)
    python qa\audit.py --only ml,perf
    python qa\audit.py --list       regenerate TEST_CASES.md

Open `qa\report\report.html` afterwards. `report.md` and `results.json` are next to it.

| Status | Meaning |
|---|---|
| PASS | executed and met the stated expectation |
| FAIL | executed and did not meet it; exit code is 1 if severity is high or critical |
| WARN | a weakness or risk worth fixing |
| SKIP | **not tested**; the evidence says why |

Safety: private server instances on spare ports, a temporary database `evoltrixa_qa_*` that is dropped afterwards,
no real email, no GitHub calls. The audit uses a random service key and encryption key for its isolated services.
Keep local ClamAV running on 127.0.0.1:3310 for upload and malware checks. The QA backend is configured to require scanning. Run it on a development machine, never against a live deployment.

Optional browser tests: `ai-service\.venv\Scripts\pip install playwright pytest` then
`ai-service\.venv\Scripts\playwright install chromium`.

Limits: accuracy datasets are small and fictional; security tests are not a full penetration test; browser tests cover
logged-out pages; real SMTP, Google, GitHub, OSV and local LLM integrations are not exercised.

Persistent counters are cleared only in the disposable QA database between independent scenarios; restart checks preserve counters. Console verification/reset links are used only for fictional QA accounts. Production HTTPS and proxy topology require separate deployment verification.
