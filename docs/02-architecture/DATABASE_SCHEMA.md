# Database Schema

Database: MongoDB, accessed through Mongoose. All models are defined in backend/src/models/index.ts. Setup and indexes are created by npm run db:setup. Reference data is inserted by npm run db:seed (safe to run repeatedly, no duplicates).

Last updated: 6 December 2026

This document is a logical schema reference. The full latest local models file was not supplied for this revision; physical collection names (including Mongoose pluralization), complete fields, indexes and TTL settings must be checked against `backend/src/models/index.ts`. Authentication fields below are supported by the supplied route source.

## Collections

| Collection | Purpose |
|---|---|
| users | Login accounts |
| profiles | Student profile data |
| resumes | Uploaded resume records |
| careerRoles | Reference list of career roles (44) |
| userCareerPreferences | Roles a student selected and prioritised |
| skillTaxonomy | Reference list of skills with synonyms and categories |
| careerRoleSkills | Role-to-skill mappings with importance and level |
| skillGapAnalyses | Saved skill gap results |
| githubEvaluations | Saved repository evaluation reports |
| notifications | Reminders and task data |
| activityLogs | Recent activity shown on the dashboard |
| passwordResetTokens | One-time, short-lived reset tokens |
| EmailVerificationToken (model) | One-time email verification token records |
| Session and persistent rate-limit/login protection records | Session rotation, failed-login tracking and durable throttling; confirm physical names in models |

## users

Main fields observed in authentication source: `fullName`, `email` (unique), `passwordHash` (absent for Google-only accounts), `emailVerified`, `termsAcceptedAt`, Google account link and timestamps. Session records support refresh rotation and revocation. Passwords are never stored in plain text.

## profiles

One profile per user, linked to users by user ID. Sections:

- Personal: full name, headline, email, phone, location, LinkedIn, GitHub, portfolio, summary, profile picture reference
- Skills: name, category (technical or non-technical), proficiency level, and whether the skill was entered by the user or inferred
- Education: institution, degree, branch, current year, graduation year, CGPA or percentage, coursework
- Experience: company, role, type, duration, description, responsibilities
- Projects: name, description, technologies, GitHub URL, live URL, role
- Certifications: name, issuer, issue date, credential URL
- Activities: activity, organisation, role, description, achievements

Entries in each section are arrays. Profile completion is calculated from these sections, not stored by hand.

## resumes

Main fields: owner user ID, original file name, stored file name and location, file type, size, extracted data awaiting review, status (uploaded, extracted, approved), timestamps. The file itself lives in private backend storage, not in the database. Upload contents are encrypted at rest with AES-256-GCM; exact storage metadata fields should be confirmed in the models/file service.

## careerRoles

Reference data: role name, description, education relevance, common project types, related roles. Seeded from ai-service/datasets/career_roles/roles.json.

## skillTaxonomy

Reference data: skill name, synonyms, category, description, related skills. Seeded from ai-service/datasets/skills/skills.json.

## careerRoleSkills

Reference data linking a role to a skill: required or preferred, importance, suggested proficiency level. Seeded from ai-service/datasets/career_role_skills/mappings.json.

## userCareerPreferences

Per user: the selected roles with their priority order, and the latest saved recommendation results.

## skillGapAnalyses

Per user, per analysis: the roles analysed, matched, partial and missing skills for each role, shared skills across roles, priorities, recommendations, and a timestamp. History is kept so past analyses can be viewed.

## githubEvaluations

Per user, per evaluation: repository URL, repository owner and name, scores per rubric area, overall score, strengths, weaknesses, recommendations, which parts of the repository were actually inspected, security findings, and a timestamp.

## notifications

Holds reminders and tasks. Tasks have a title, description, date and time, a status and a midnight status reset, and they replaced the earlier dashboard notification routes. Existing reminders were kept. Check the model to confirm whether tasks share this collection or use a separate one, and update this line.

## activityLogs

Per user: an action type (for example Skill Gap Analyzed, Resume Generated, Career Preferences Saved), a timestamp and optional details. The dashboard shows the most recent ones.

## passwordResetTokens

Stores a hashed token, the user ID, an expiry time and a used flag. Tokens are short-lived, single use, and older tokens are invalidated after a successful reset.

## Email verification and durable authentication state

`EmailVerificationToken` records use `userId`, `tokenHash`, `expiresAt` and `usedAt` (observed in the auth route). Verification atomically consumes an unused, unexpired token and sets `User.emailVerified`; resend deletes the previous token records. Verification tokens expire after 24 hours. Persistent login protection and request rate limiting store state in the database; session rotation and account deletion revoke associated sessions. Exact model fields and indexes for these stores require a current model-file check.

## Relationships

    users 1 --- 1 profiles
    users 1 --- many resumes
    users 1 --- 1 userCareerPreferences
    users 1 --- many skillGapAnalyses
    users 1 --- many githubEvaluations
    users 1 --- many notifications
    users 1 --- many activityLogs
    users 1 --- many passwordResetTokens
    users 1 --- many EmailVerificationToken records
    users 1 --- many session records
    careerRoles 1 --- many careerRoleSkills many --- 1 skillTaxonomy

## Rules

- Every user-owned record carries the user ID, and every query is filtered by the logged-in user.
- Unique email on users. Indexes exist on commonly queried fields such as user ID and timestamps.
- Timestamp and TTL index definitions must follow the actual Mongoose schemas; do not assume every collection uses the same fields.
- Reference collections are never edited by users.
