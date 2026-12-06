# AI and ML Documentation

This document explains how the analysis in Evoltrixa works, what data it uses and what its limits are. The AI service lives in ai-service/ and is called only by the Node backend.

Last updated: 6 December 2026

This reference combines the original module documentation, supplied classifier and training data, dashboard source and recorded QA metrics. Exact implementation details not visible in supplied source remain subject to code verification.

## 1. Approach in one paragraph

The platform uses explainable, rule-based scoring on top of a curated dataset, with text similarity to handle skills written in different ways. It does not depend on any paid AI service. Sentence embeddings are used automatically if the library is installed, otherwise TF-IDF similarity from scikit-learn is used. Every score can be traced back to the skills and rules that produced it.

## 2. Reference data

Location: ai-service/datasets

- skills/skills.json: the skill taxonomy with names, synonyms, categories and related skills (69 skills at the first completed stage, grown since with a curated catalogue)
- career_roles/roles.json: career roles (12 at first, now 44) with descriptions, education relevance, project types and related roles
- career_role_skills/mappings.json: required and preferred skills per role with importance and suggested level
- sample_resumes/sample.txt: a sample resume for testing
- build_datasets.py: script that builds the dataset files

This is a hand-curated dataset created for this project. It is not a claim of industry-wide accuracy and can be edited as roles change. ESCO was proposed as a foundation, but only the curated dataset is used so far. Note the source and license of anything added from outside in datasets/README.md.

## 3. Skill grouping

Skills are grouped into domains (module: app/shared/domains.py and taxonomy.py). Listed skills use a curated catalogue. For skill names that are not in the catalogue, a combined word and character TF-IDF logistic regression model (scikit-learn) predicts the likely domain. These groups are used to find the profile's strongest field.

### Domain classifier evaluation (6 December 2026)

The supplemental dataset at `ai-service/datasets/skill_domains/dataset.json` contains 7,000 training records (500 per domain across 14 domains). Its metadata identifies 2,769 base records and 4,231 generated phrase records. These are curated and augmented examples, not independently collected production observations. Catalogue matching and high-confidence rules precede a combined word TF-IDF (1–2 grams) and character TF-IDF (2–5 grams) logistic-regression classifier. The provided classifier uses a 0.40 confidence threshold; low-confidence and unknown inputs are grouped under `Other`.

| Metric | Recorded result |
|---|---:|
| Known catalogue accuracy | 100% |
| V3 development benchmark | 224 examples, 16 per domain; none excluded |
| Overall accuracy (includes abstentions) | 135/224 = 60.3% |
| Predictions other than Other | 158/224 = 70.5% coverage |
| Correct among answered predictions | 135/158 = 85.4% |
| Returned Other | 66/224 |
| Confidently wrong | 23/224 |
| ML-only subset accuracy | 59.3% (216 examples) |
| Rule subset accuracy | 87.5% (8 examples) |
| Unknown rejection | 11/12 = 91.7% |

The V3 benchmark was checked for exact training/catalogue overlap, but it was used during development. The previous recorded overall accuracy on this benchmark was 49.6%. The current results do not establish independent generalization, calibration or hiring accuracy. A new independently prepared holdout and real-world examples are needed before making broader claims.

## 4. Career Role Discovery

Module: app/modules/career_discovery/engine.py

The engine compares the student's profile with every role and returns a suitability score with an explanation.

- Inputs: skills (with level), education and branch, projects, experience, certifications and interests.
- Specific skills count for more than generic ones.
- The profile's strongest field affects the ranking.
- A role missing its defining skills has its score capped, so a student cannot score high on a role just by matching common skills.
- Output per role: score, why it was recommended, skills the student already has, skills generally required, and skills missing.

The student can select, deselect and prioritise roles, and refresh results after changing the profile.

## 5. Skill Gap Analyzer

Module: app/modules/skill_gap/engine.py

For each selected role, required skills are compared with the profile.

- Matched: the skill is in the profile (directly or through a synonym).
- Partial: a related skill or a lower proficiency than suggested.
- Missing: not found.
- Skills entered by the user are treated differently from skills inferred from projects or a resume. Mentioning a technology is not treated as advanced proficiency.
- Skills needed by several selected roles are highlighted as common skills.
- Missing skills get a learning priority and a recommendation.

The dashboard's current learning focus is built from these priorities.

## 6. GitHub and Project Evaluator

Modules: app/modules/github_evaluator (analysis.py, security.py, review.py, engine.py)

Steps:

1. Validate the URL and fetch metadata through the GitHub REST API, with rate limit handling and an optional token.
2. Read the README, languages and file structure.
3. Inspect relevant files where possible.
4. Detect technologies and frameworks.
5. Score the repository on a transparent rubric: documentation, code organisation, technology usage, project structure, implementation evidence and maintainability indicators.
6. Run security checks with CWE references, and look up dependencies in OSV.dev for known vulnerabilities.
7. Produce strengths, weaknesses and recommendations.

Rules the evaluator follows: repository code is never executed, the report states which parts were actually inspected, a README-only inspection is never described as a full code review, and private repositories get a clear message that authentication is needed.

Status: tested against a fake GitHub API. Live GitHub and OSV.dev calls are not yet verified. Detailed fix recommendations are marked Coming Soon.

## 7. Resume extraction

Module: app/modules/resume_extractor (layout.py, parsing.py, llm.py, engine.py)

- Text is read from PDF (pdfplumber and pypdfium2), DOCX (python-docx) and scanned PDFs (Tesseract OCR).
- Layout-aware parsing handles column labels, wrapped bullets, underscores and combined headings.
- Sections are identified from headings, then personal details, education, skills, experience, projects, certifications and activities are extracted with rules, regex and the skill taxonomy.
- Optionally a local model through Ollama can extract the data, followed by grounding checks so that anything not found in the resume text is rejected.
- Each result carries a confidence value, and explicit information is kept separate from inferred information. Unknown fields stay empty.
- Nothing reaches the profile until the student approves it on the review screen.

Status: the Ollama path has only been tested with simulated replies.

## 8. Resume generation

Module: app/modules/resume_generator (engine.py, tailor.py)

PDF resumes are generated from the saved profile in 3 layouts, including an ATS-friendly one. Extractive text fitting (TextRank) shortens content to fit each layout without writing new text. Templates support Latin characters only.

## 9. Scores calculated by the backend

Profile completion: calculated from the filled sections of the profile (personal, skills, education, projects, experience, certifications, activities). The dashboard shows an overall percentage and a percentage per section, and hides the completion card above 90%. Confirm the exact section weights in backend/src/services/profile.ts and write them here.

Placement readiness: calculated in backend/src/services/readiness.ts from role coverage, profile completeness and the best project score, using weights of 60, 15 and 25 as recorded in the status notes. Only the user's own repositories count toward the project part. The supplied dashboard states role coverage 60%, profile completion 15%, best project score 25%. The dashboard describes it as a project indicator, not a hiring prediction.

## 10. Testing

The AI service has 63 passing tests as of the 6 December 2026 full audit (pytest, run inside ai-service). They cover reference data, recommendations, skill gaps, resume extraction and generation, GitHub logic against a fake API, HTTP validation and error handling.

## 11. Limits

See docs/06-quality/KNOWN_LIMITATIONS.md. The most important: scores come from a hand-designed rubric and have not been validated against real hiring outcomes.

## 12. Planned changes

Evaluate potential library upgrades rather than claim they are implemented; add OpenAPI documentation and an independently constructed holdout benchmark.
