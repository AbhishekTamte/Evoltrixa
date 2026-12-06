# Evoltrixa test cases

Generated from qa/audit.py (`python qa/audit.py --list`).

## Environment

| ID | Severity | Test | Expected result |
|---|---|---|---|
| ENV-01 | high | Node.js 20 or newer | node --version >= 20 |
| ENV-02 | high | Python packages for the AI service | all imports succeed |
| ENV-03 | medium | MongoDB is reachable | TCP 127.0.0.1:27017 accepts connections |
| ENV-04 | medium | Secrets are strong and ignored by git | .env in .gitignore; JWT_SECRET of 32+ characters |

## Existing tests and builds

| ID | Severity | Test | Expected result |
|---|---|---|---|
| SUITE-01 | high | AI service unit tests | pytest exits 0 |
| SUITE-02 | high | Backend type check and build | npm run build exits 0 |
| SUITE-03 | high | Backend tests | npm test exits 0 |
| SUITE-04 | high | Frontend type check and build | npm run build exits 0 |
| SUITE-05 | medium | Frontend automated tests | test files exist and npm test exits 0 |
| SUITE-06 | high | Backend dependencies have no high advisories | npm audit: 0 high, 0 critical |
| SUITE-07 | high | Frontend dependencies have no high advisories | npm audit: 0 high, 0 critical |

## Model accuracy

| ID | Severity | Test | Expected result |
|---|---|---|---|
| ML-01 | high | Skill domain classifier: catalogued skills | accuracy >= 95% on names in the app's own catalogue |
| ML-02 | medium | Skill domain classifier: unseen skill names | accuracy >= 60% (WARN 40-60%) on names absent from catalogue and training examples |
| ML-03 | high | Resume extraction accuracy | email/phone/name >= 95%, skill F1 >= 85%, year and project >= 80% over 27 fictional resumes |
| ML-04 | high | Extractor never invents contact details | absent phone, LinkedIn, GitHub and year stay empty |
| ML-05 | high | Career ranking on varied personas | an expected role is first for >= 70% and in the top 3 for >= 90% |
| ML-06 | high | Skill gap: no false hope | for every role, a profile with none of its skills scores <= 10% |
| ML-07 | high | Skill gap: sane mathematics | all skills at expert level -> >= 95%; adding a skill never lowers; order and letter case do not matter |
| ML-08 | medium | Skill gap: unproven self-claims are limited | a list of skills with no level, project or job scores below 85% |
| ML-09 | high | Repository security detection rate | detects >= 80% of 14 planted weaknesses |
| ML-10 | medium | Repository security false positives | no security or secret finding in safe code |
| ML-11 | high | Resume tailoring only selects text | every output sentence, skill and project exists in the input; compact fits one page |

## AI service

| ID | Severity | Test | Expected result |
|---|---|---|---|
| AI-01 | high | Health endpoint | 200 with status ok, skills and roles |
| AI-02 | high | Every working endpoint answers | 200 for recommend, gap, categorize, preview and a PDF from generate |
| AI-03 | high | Fuzzing never produces a server error | 300 malformed requests return < 500 and the service survives |
| AI-04 | high | Hostile documents are rejected quickly | zip bomb, fake PDF, oversize and empty files give 4xx within 20s |
| AI-05 | high | Only real github.com repository URLs are fetched (SSRF) | lookalike, internal, file and credential URLs give 422 |
| AI-06 | medium | AI service requires a shared key | matching 64-hex keys; missing/wrong key denied; correct key accepted |
| AI-07 | medium | Large but valid profile stays responsive | a 200 KB profile renders in under 15s |

## Backend API

| ID | Severity | Test | Expected result |
|---|---|---|---|
| API-01 | high | Backend starts and reaches the database | GET /api/health is 200, database connected |
| API-02 | high | Signup rules | weak password, mismatch, bad email, missing terms: 422; duplicate: 409 |
| API-03 | critical | Login, cookies and logout | cookies HttpOnly + SameSite=Strict; no token in the body; logout kills the session even if the cookie is replayed |
| API-04 | critical | Authentication cannot be bypassed | every private route returns 401 without or with forged tokens |
| API-05 | high | Cross-site requests are refused | POST with a foreign Origin is 403; CORS does not allow it |
| API-06 | high | NoSQL injection and malformed input | operator objects and bad JSON give 4xx, never 500 or a login |
| API-07 | critical | Users cannot read or change each other's data (IDOR) | another user gets 404 for tasks, resumes and reports |
| API-08 | high | Upload filtering | non-images, executables, oversize files and path-like names are refused or neutralised |
| API-09 | high | Full student journey | profile -> upload -> extract -> recommend -> choose -> analyze -> tasks -> preview -> generate -> dashboard all succeed |
| API-10 | high | Password reset | same answer for unknown email; link works once; old sessions end |
| API-11 | high | Google login without credentials fails safely | no button offered; routes redirect with an error; forged callback gets no cookie |
| API-12 | critical | Brute-force protection | repeated wrong logins reach 429 within 40 attempts |
| API-13 | high | Security headers and error hygiene | nosniff, CSP present, no X-Powered-By, 404 without stack trace |
| API-14 | high | AI service outage is handled | backend answers 502/503 with a message and stays up |

## Security

| ID | Severity | Test | Expected result |
|---|---|---|---|
| SEC-01 | critical | No secrets in source files | no private keys, tokens or passwords committed |
| SEC-02 | high | Browser code is safe | no localStorage tokens, dangerouslySetInnerHTML, eval, or direct calls to the AI service |
| SEC-03 | high | Email ownership is verified at signup | unverified login denied; token works once |
| SEC-04 | high | Users can delete their account and data | authenticated deletion revokes session and removes account |
| SEC-05 | high | Files are protected at rest and scanned | encrypted upload round trip; scanner rejects standard test signature |
| SEC-06 | high | Rate limits survive restarts and multiple servers | account lockout persists after restart; shared store tests pass in backend suite |
| SEC-07 | medium | Production configuration | proxy trust and HTTPS cookies are configured for deployment |

## Frontend

| ID | Severity | Test | Expected result |
|---|---|---|---|
| WEB-01 | high | Built bundle contains no server secrets | no server variable names or secret values in frontend/dist |
| WEB-02 | high | Public pages in a real browser | no script errors and no sideways scrolling at 320, 375 and 1280 px |

## Performance

| ID | Severity | Test | Expected result |
|---|---|---|---|
| PERF-00 | critical | AI service survives simultaneous resume previews | 10 rounds of 40 previews (8 at once): the process never exits |
| PERF-01 | medium | Career recommendation under load | 100 requests, 10 at once: no errors, p95 <= 1500 ms |
| PERF-02 | medium | Skill gap analysis under load | 200 requests, 20 at once: no errors, p95 <= 1000 ms |
| PERF-03 | medium | Resume preview under load | 40 requests, 8 at once: no errors, p95 <= 5000 ms |
| PERF-04 | medium | Resume extraction under load | 40 uploads, 8 at once: no errors, p95 <= 5000 ms |
| PERF-05 | medium | Backend reads under load | 300 profile reads, 25 at once: no errors, p95 <= 800 ms |
