# Evoltrixa backend
    npm install
    npm run env:init      # keeps an existing .env
    npm run db:setup      # safe to repeat
    npm test              # needs MongoDB; the AI service is simulated
    npm run dev           # http://localhost:5000/api/health
Start the AI service (port 8000) for resume extraction, recommendations, skill gap, GitHub and PDF features.

## Endpoints (all but auth and health need login)
- Auth: POST /api/auth/register, login, refresh, logout; GET me
- Profile: GET, PUT, PATCH /api/profile; GET completion; POST resume-upload (multipart field `resume`),
  resume-extract `{resumeId}`; GET resumes; DELETE resumes/:id
- Career: POST /api/career/recommend; GET recommendations; GET, POST preferences `{roles}` in priority order
- Skill gap: POST /api/skill-gap/analyze; GET latest, history
- GitHub: POST /api/github/evaluate `{url}`; GET history, :id
- Resume: GET /api/resume/templates; POST generate
- Dashboard: GET /api/dashboard/overview, activities, notifications; POST notifications; PATCH notifications/:id/read

## Profile completion
Personal 20, skills 25 (three for full), education 20, projects 15, experience 10, certifications 5, activities 5.
50% or more counts as sufficient.

## Readiness
0.5 x top-priority role coverage + 0.25 x profile completion + 0.25 x best project score (0 if none).

Not built yet: Google OAuth, password reset, profile picture, Swagger, frontend.
