# MASTER PROJECT DEVELOPMENT PROMPT – EVOLTRIXA

You are acting as a senior full-stack software architect, UI/UX designer, backend engineer, database architect, AI/ML engineer and DevOps engineer.

Your task is to independently design and develop a complete, functional, production-style full-stack web application named **Evoltrixa** from scratch.

I will provide you with an EMPTY PROJECT FOLDER. You are responsible for creating the complete project structure, installing dependencies, implementing the frontend, backend, database integration, authentication, AI/ML services, testing, configuration and documentation.

Do not just create a UI prototype. Build a functional application with real data persistence and working features.

Do not stop after generating a plan or architecture. Inspect the folder, make implementation decisions, create the files and implement the application.

---

# 1. PROJECT IDENTITY

**Project Name:** Evoltrixa

**Project Title:** AI-Powered Career Guidance & Placement Readiness Platform

**Project Description:**

Evoltrixa is an intelligent, student-centric career development platform that helps students discover suitable career paths, understand their skill gaps, follow personalized learning roadmaps, evaluate their technical projects and assess their compatibility with specific job opportunities.

The platform maintains a centralized student profile and uses the information provided by students to personalize career recommendations, learning activities and project evaluations.

The application must feel like a premium, modern SaaS product rather than a basic college project.

---

# 2. DEVELOPMENT SCOPE – IMPORTANT

The complete application will contain six main modules.

However, only the following modules must have fully functional backend and AI/ML implementations in the current development phase.

## Modules to implement completely

### Module 01 – Career Role Discovery

Build a functional career recommendation engine based on the student's profile.

Features:
- Analyze academic background.
- Analyze technical and non-technical skills.
- Consider interests and preferred domains.
- Consider experience, certifications and projects.
- Recommend suitable career roles.
- Display a compatibility or suitability score.
- Explain why each role is recommended.
- Show skills already possessed.
- Show skills generally required for each role.
- Allow students to prioritize, select or deselect recommended roles.
- Save selected and prioritized roles in the database.
- Allow users to refresh recommendations after profile changes.

Use a hybrid recommendation approach:
- Rule-based weighted scoring.
- Skill-to-role mapping.
- Semantic similarity using pretrained sentence embeddings.
- Explainable recommendation logic.

Do not depend entirely on paid LLM APIs.

### Module 02 – Skill Gap Analyzer

Build a functional skill gap analysis engine based on the career roles prioritized by the student.

Features:
- Retrieve selected career roles.
- Identify the required technical and non-technical skills for each role.
- Compare required skills against the student's profile.
- Identify matched skills.
- Identify partially matched skills.
- Identify missing skills.
- Compare proficiency levels wherever reliable data exists.
- Display skill gaps role-wise.
- Highlight common skills required by multiple selected roles.
- Assign learning priority to missing skills.
- Generate recommendations for improving skill coverage.
- Save analysis results.
- Allow reanalysis when the profile or selected roles change.

Use:
- Skill taxonomy.
- Skill synonym mapping.
- spaCy.
- Sentence Transformers.
- Cosine similarity.
- Scikit-learn.
- Weighted scoring and rule-based comparisons.

The system must distinguish between a skill explicitly entered by a user and a skill inferred from their projects or resume.

Do not assume that mentioning a technology automatically means the student has advanced proficiency.

### Module 05 – GitHub & Project Evaluator

Build a functional repository and project evaluation module.

Features:
- Allow the user to enter a public GitHub repository URL.
- Validate the repository URL.
- Retrieve repository metadata through the GitHub REST API.
- Retrieve README content.
- Analyze repository languages.
- Analyze directory and file structure.
- Inspect relevant source files where possible.
- Identify technologies and frameworks.
- Analyze documentation quality.
- Analyze project organization.
- Evaluate implementation evidence.
- Identify potential code-quality issues using static analysis tools.
- Identify missing documentation.
- Generate strengths and weaknesses.
- Generate improvement recommendations.
- Display an explainable project evaluation report.
- Store evaluation history.

Evaluation dimensions may include:
- Documentation quality.
- Code organization.
- Technology usage.
- Project structure.
- Implementation evidence.
- Maintainability indicators.

Use a transparent weighted evaluation rubric.

Important:
- Do not claim that source code has been fully evaluated if only README and metadata were inspected.
- Show which repository components were actually inspected.
- Do not execute untrusted repository code on the application server.
- Handle private repositories by explaining that authentication is required.
- Use GitHub API rate-limit handling.
- Make GitHub tokens optional and read them only from secure environment variables.

---

# 3. ADDITIONAL FEATURES TO IMPLEMENT COMPLETELY

These are integrated features, not separate main modules.

## A. Resume-Based Profile Auto-Fill

This feature is extremely important.

Users must be able to upload their existing resume during profile creation.

Supported formats:
- PDF
- DOCX

The system should:

1. Accept the uploaded resume.
2. Extract text and relevant sections.
3. Identify personal information.
4. Identify contact information.
5. Identify education details.
6. Extract technical skills.
7. Extract non-technical skills.
8. Identify work experience and internships.
9. Identify projects.
10. Identify certifications.
11. Identify extracurricular activities and achievements.
12. Convert extracted information into structured JSON.
13. Populate corresponding profile fields automatically.
14. Show a review and editing screen.
15. Allow the user to approve, modify or remove extracted information.
16. Save only user-approved information to the profile.

Recommended technologies:
- PyMuPDF for PDF extraction.
- python-docx for DOCX extraction.
- PaddleOCR or Tesseract for scanned PDFs.
- spaCy for NLP processing.
- GLiNER or suitable pretrained NER models for entity extraction.
- Pydantic for structured validation.

Use local/free technologies wherever practical.

Important rules:
- Do not hallucinate information.
- Never invent education years, experience or skills.
- Keep unknown fields empty.
- Track extraction confidence where possible.
- Distinguish explicit resume information from inferred information.
- Ask the user to verify extracted details.
- Do not overwrite existing profile information without user approval.

## B. Profile-Based Resume Generation

Allow students to generate a resume using their saved and verified profile.

Features:
- Select resume template.
- Select sections to include.
- Generate a professional resume.
- Support multiple resume layouts.
- Generate PDF.
- Allow preview before downloading.
- Use proper formatting and spacing.
- Support ATS-friendly layouts.
- Allow users to edit content before generating the final PDF.

Use a template-based PDF generation system. Do not require a paid API.

---

# 4. MODULES WITH UI ONLY – KEEP INACTIVE

The following modules must appear in the navigation and have their own page layouts, but must not be implemented in the current phase.

### Module 03 – Adaptive Career Roadmap
Create an attractive placeholder page describing the upcoming personalized learning roadmap feature.

### Module 04 – Study Planner & Daily Priorities
Create an attractive placeholder page describing daily planning, learning tasks, reminders and deadlines.

### Module 06 – AI-Powered Resume & Job Compatibility Analyzer
Create an attractive placeholder page describing future resume-to-job-description compatibility analysis.

IMPORTANT:
- These pages must be visibly marked as "Coming Soon".
- Their navigation entries must be inactive or disabled.
- Do not create fake functionality.
- Do not display fabricated analysis results.
- Do not create unnecessary backend APIs for these inactive modules.
- Keep the architecture ready for future implementation.

Note: Resume auto-fill and profile-based resume generation are active integrated features, not the inactive Module 06 job compatibility analyzer.

---

# 5. PLATFORM STRUCTURE

Build the following main application areas:

1. Public Home Page.
2. Login Page.
3. Signup Page.
4. Forgot Password / Reset Password.
5. Student Profile.
6. Personalized Dashboard.
7. Career Role Discovery.
8. Skill Gap Analyzer.
9. GitHub & Project Evaluator.
10. Resume Auto-Fill.
11. Profile-Based Resume Generation.
12. Coming Soon pages for inactive modules.

---

# 6. UI/UX DESIGN REQUIREMENTS

The UI/UX quality is extremely important.

The website must have a premium, polished SaaS appearance.

Avoid:
- Basic college-project styling.
- Overly dark interfaces.
- Excessive gradients.
- Oversized headings.
- Unnecessary animations.
- Cluttered dashboards.
- Excessive blank spaces.
- Generic unstyled forms.

## Visual direction

Use a modern, clean, light theme.

Suggested visual palette:
- Primary: Indigo / Blue.
- Secondary: Violet.
- Accent: Soft Teal.
- Background: Very light blue-grey or off-white.
- Cards: White.
- Borders: Subtle grey.
- Text: Dark slate.
- Success: Soft green.
- Warning: Soft amber.
- Error: Soft red.

Use consistent design tokens throughout the application.

## Typography

Use premium fonts such as:
- Inter.
- Plus Jakarta Sans.
- Manrope.

Choose a consistent font system.

## Components

Use:
- Rounded cards.
- Subtle shadows.
- Clean borders.
- Consistent spacing.
- Modern buttons.
- Attractive input fields.
- Clear visual hierarchy.
- Professional icons.
- Well-designed tables.
- Progress indicators.
- Responsive navigation.
- Empty states.
- Tooltips where useful.

Use Lucide icons.

## Animations

Use Framer Motion or Motion where appropriate.

Add:
- Smooth page transitions.
- Card hover effects.
- Button interaction effects.
- Subtle dashboard animations.
- Modal transitions.
- Smooth dropdown interactions.

Do not over-animate.

## Loading behaviour

IMPORTANT: Use skeleton loading instead of traditional loading spinners wherever possible.

Implement:
- Dashboard skeleton cards.
- Profile skeleton.
- Table skeleton.
- Module page skeleton.
- Recommendation card skeleton.
- Repository analysis skeleton.

Use subtle skeleton shimmer effects.

Do not use a full-screen rotating loader as the default loading experience.

## Responsive design

The entire application must be 100% responsive.

Support:
- Desktop.
- Laptop.
- Tablet.
- Mobile.

Requirements:
- Responsive sidebar.
- Mobile hamburger navigation.
- Properly stacked cards.
- Responsive forms.
- Responsive tables.
- No horizontal overflow.
- Touch-friendly controls.
- Mobile-friendly modals and dropdowns.

Do not simply shrink desktop layouts. Design mobile layouts intentionally.

---

# 7. HOME PAGE

Create a complete professional marketing website.

Sections:

1. Navigation bar.
2. Hero section.
3. Project introduction.
4. Platform benefits.
5. Main features / module cards.
6. How the platform helps students.
7. Highlighted AI-powered capabilities.
8. Why choose Evoltrixa.
9. Call-to-action section.
10. Footer.

Hero section:
- Strong headline.
- Short project description.
- Primary CTA: Get Started.
- Secondary CTA: Explore Features.
- Attractive dashboard/product preview illustration.

Use clean visuals and subtle animations.

Navbar:
- Evoltrixa logo/name.
- Home.
- Features.
- About.
- Login.
- Get Started.

All navigation links must work.

---

# 8. AUTHENTICATION SYSTEM

Build a complete authentication system.

## Signup

Fields:
- Full name.
- Email.
- Password.
- Confirm password.
- Accept terms.

Implement:
- Email validation.
- Password strength indicator.
- Password confirmation.
- Duplicate email handling.
- Secure password hashing.

## Login

Support:
1. Email and password login.
2. Google OAuth login.

Use secure session handling or JWT with refresh-token rotation.

Do not store authentication tokens in localStorage if a secure HttpOnly cookie approach is feasible.

## Google login

Use Google OAuth 2.0.

Create proper environment variables for Google Client ID and Client Secret.

Do not hardcode credentials.

## Forgot Password

Implement a secure password reset workflow:

1. User enters registered email.
2. Generate a cryptographically secure, short-lived reset token or OTP.
3. Send a reset link or OTP to the registered email.
4. Allow the user to set a new password.
5. Validate token expiry and one-time use.
6. Invalidate existing reset tokens after successful reset.

Never email or expose the user's existing password.

Use SMTP or a supported email provider configured through environment variables.

Create a clear setup guide for email configuration.

---

# 9. STUDENT PROFILE

Create a comprehensive editable student profile.

The profile must contain the following sections.

## Personal Information
- Full name.
- Profile picture.
- Email.
- Phone.
- Location.
- LinkedIn URL.
- GitHub URL.
- Portfolio URL.
- Professional summary.

## Skills
- Technical skills.
- Non-technical skills.
- Skill category.
- Proficiency level.
- Years or experience level where appropriate.

## Academic Information
- Institution.
- Degree.
- Branch / specialization.
- Current academic year.
- Graduation year.
- CGPA / percentage.
- Relevant coursework.

## Experience
- Company.
- Role.
- Employment type.
- Duration.
- Description.
- Responsibilities.

## Projects
- Project name.
- Description.
- Technologies used.
- GitHub URL.
- Live URL.
- Project role.

## Certifications
- Certification name.
- Issuing organization.
- Issue date.
- Credential URL.

## Extracurricular Activities
- Activity.
- Organization.
- Role.
- Description.
- Achievements.

Allow users to add multiple entries in each applicable section.

Requirements:
- Profile completion percentage.
- Section-wise completion indicators.
- Save and edit functionality.
- Validation.
- Resume auto-fill integration.
- Profile preview.
- Profile picture upload.
- Proper empty states.

Do not force students to fill every field.

More complete profiles should provide better personalization, but users must be able to use the application with partially completed profiles.

---

# 10. PERSONALIZED DASHBOARD

Build a complete, premium dashboard.

The dashboard must use actual database information, not hardcoded sample values.

## Dashboard layout

### Navigation sidebar / navbar

Include:
- Dashboard.
- My Profile.
- Career Role Discovery.
- Skill Gap Analyzer.
- Adaptive Career Roadmap.
- Study Planner.
- GitHub & Project Evaluator.
- Resume & Job Compatibility Analyzer.
- Resume Builder.

Active modules must be clickable.

Inactive modules must show a disabled state and "Coming Soon".

Include appropriate icons.

### Top navigation

Include:
- Search or quick navigation where useful.
- Notifications.
- Profile avatar.
- User dropdown.

Profile dropdown must contain:
- View Profile.
- Edit Profile.
- Account Settings.
- Logout.

Logout must actually invalidate the authenticated session.

### Dashboard content

Include:
- Welcome message.
- Profile completion progress bar.
- Overall progress summary.
- Placement readiness percentage.
- Career goals.
- Prioritized career roles.
- Current learning focus.
- Recent activities.
- To-do list.
- Upcoming reminders.
- Important deadlines.
- GitHub project evaluation summary.
- Recent evaluations.
- Resume status.
- Focused job descriptions area.

Do not display misleading statistics.

If a feature has no data, show a useful empty state and CTA.

### Profile completion behaviour

If the user has not completed enough profile information:
- Show a profile completion banner.
- Show incomplete sections.
- Encourage resume upload or manual completion.
- Show limited personalized dashboard content.

When sufficient profile information exists:
- Display the complete personalized dashboard.
- Enable profile-dependent recommendations.

Define a transparent profile-completion calculation and document it.

Do not lock the entire application merely because a profile is incomplete.

---

# 11. FRONTEND TECHNOLOGY STACK

Use the following stack unless a strong technical reason requires a compatible alternative.

- React.js.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- Lucide React.
- Framer Motion.
- React Router.
- TanStack Query.
- React Hook Form.
- Zod.
- Axios or a properly configured fetch client.
- Recharts for charts where necessary.

Frontend architecture should be modular and reusable.

Suggested structure:

frontend/
  src/
    assets/
    components/
      common/
      layout/
      dashboard/
      profile/
      forms/
      ui/
    pages/
      public/
      auth/
      dashboard/
      profile/
      career-discovery/
      skill-gap/
      github-evaluator/
      resume/
      coming-soon/
    hooks/
    services/
    context/
    schemas/
    types/
    utils/
    routes/
    styles/

Use reusable components rather than duplicating code.

---

# 12. BACKEND TECHNOLOGY STACK

Use:

- Node.js.
- Express.js.
- TypeScript.
- MongoDB.
- Mongoose.
- Zod or equivalent validation.
- JWT/session authentication.
- Google OAuth.
- bcrypt or Argon2 for password hashing.
- Nodemailer or supported email integration.
- Multer for file uploads.
- Helmet.
- CORS.
- Rate limiting.
- Structured logging.

Backend responsibilities:
- Authentication.
- User management.
- Profile CRUD.
- Resume upload orchestration.
- Dashboard data.
- Career recommendations orchestration.
- Skill gap orchestration.
- GitHub evaluation orchestration.
- Resume generation.
- Notification and reminder data management.
- Database operations.
- Communication with Python AI service.

Never allow the frontend to connect directly to MongoDB.

All sensitive API keys must remain on the backend.

---

# 13. DATABASE DESIGN

Use MongoDB with Mongoose.

Create properly structured schemas and relationships.

Required collections:

1. users
2. profiles
3. resumes
4. careerRoles
5. userCareerPreferences
6. skillTaxonomy
7. careerRoleSkills
8. skillGapAnalyses
9. githubEvaluations
10. notifications
11. activityLogs
12. passwordResetTokens

Add other collections only where genuinely necessary.

Important:
- Store password hashes, never plain-text passwords.
- Add indexes for commonly queried fields.
- Add unique constraints where needed.
- Use timestamps.
- Validate data at API and database levels.
- Handle database errors.
- Avoid storing unnecessarily duplicated data.
- Use references or embedded documents appropriately.
- Keep user data isolated by authenticated user ID.

## Database initialization

I will provide an empty project folder.

Your job is to:
- Create database models.
- Create initialization scripts.
- Create indexes.
- Create seed scripts.
- Insert career role reference data.
- Insert skill taxonomy data.
- Insert career-to-skill mappings.
- Provide sample data for local testing.

Support:
- Local MongoDB.
- MongoDB Atlas.

Create a .env.example containing all required environment variables.

Do not assume that you can create a cloud database account or obtain credentials automatically.

If Atlas credentials are unavailable, configure the application to use a local MongoDB connection and document the exact setup steps.

Do not make the application depend on manually inserting database documents.

Create scripts such as:

npm run db:seed
npm run db:setup

Ensure repeated seeding does not create duplicate reference records.

---

# 14. PYTHON AI/ML MICROSERVICE

Create a separate Python service using FastAPI.

This service will handle AI/ML processing.

Use mostly free and open-source technologies.

Recommended stack:

- Python 3.11 or compatible stable version.
- FastAPI.
- Uvicorn.
- Pydantic.
- Pandas.
- NumPy.
- Scikit-learn.
- spaCy.
- Sentence Transformers.
- Hugging Face Transformers.
- PyTorch.
- PyMuPDF.
- python-docx.
- PaddleOCR or Tesseract where required.
- GitHub API integration.

Use pretrained models where practical.

Recommended initial models:
- sentence-transformers/all-MiniLM-L6-v2 for lightweight semantic embeddings.
- A suitable pretrained cross-encoder for optional relevance reranking.
- spaCy English pipeline for general NLP.
- GLiNER where flexible entity extraction is useful.

Do not train large models from scratch.

Do not require paid OpenAI, Claude or Gemini APIs for core functionality.

Optional external LLM integrations may be added behind an abstraction, but the core platform must work without them.

## Python service modules

Create:

ai-service/
  app/
    main.py
    api/
    modules/
      career_discovery/
      skill_gap/
      github_evaluator/
      resume_extractor/
      resume_generator/
    shared/
      nlp/
      embeddings/
      taxonomy/
      scoring/
      document_parser/
    schemas/
    services/
    utils/
  datasets/
    skills/
    career_roles/
    career_role_skills/
    sample_resumes/
  models/
  tests/
  requirements.txt
  README.md

## Required Python APIs

Implement documented endpoints for:

- Resume extraction.
- Career role recommendation.
- Skill gap analysis.
- GitHub repository evaluation.
- Health check.

Validate every request and response with Pydantic.

Use structured JSON outputs.

Add meaningful error handling and logging.

Do not return fabricated scores if a model or data source fails.

---

# 15. DATASETS AND REFERENCE DATA

Create a reusable reference dataset shared across modules.

Required data foundations:

## Skills taxonomy

Include:
- Skill name.
- Synonyms.
- Skill category.
- Description.
- Related skills.

Use ESCO as a potential foundation and supplement it with a curated technical skill taxonomy.

## Career role dataset

Include relevant roles such as:
- Data Analyst.
- Data Scientist.
- Machine Learning Engineer.
- AI Engineer.
- Python Developer.
- Backend Developer.
- Full Stack Developer.
- Frontend Developer.
- Cloud Engineer.
- DevOps Engineer.
- Cybersecurity Analyst.
- Software Engineer.

For each role include:
- Role description.
- Required skills.
- Preferred skills.
- Education relevance.
- Common project types.
- Related roles.

## Career-to-skill mappings

Create structured mappings for every supported career role.

Add:
- Required skills.
- Preferred skills.
- Skill importance.
- Suggested proficiency level.
- Related skill categories.

Do not invent claims of industry-wide accuracy. Treat curated requirements as project reference data that can be updated.

## Dataset sourcing

Prefer:
- ESCO.
- Hugging Face datasets.
- Public datasets with clear licenses.
- Open-source reference data.
- Your own curated examples.

Document:
- Dataset source.
- Download method.
- License.
- Data fields.
- Preprocessing steps.

Do not scrape private personal resumes.

Do not use copyrighted or personal data without appropriate permission.

Create enough structured seed data so that all implemented modules work immediately after setup.

---

# 16. API ARCHITECTURE

Use REST APIs.

Create consistent endpoint naming.

Example:

Authentication:
POST /api/auth/register
POST /api/auth/login
POST /api/auth/google
POST /api/auth/forgot-password
POST /api/auth/reset-password
POST /api/auth/logout
GET  /api/auth/me

Profile:
GET    /api/profile
PUT    /api/profile
PATCH  /api/profile
POST   /api/profile/resume-upload
POST   /api/profile/resume-extract
GET    /api/profile/completion

Career discovery:
POST /api/career/recommend
GET  /api/career/recommendations
POST /api/career/preferences
GET  /api/career/preferences

Skill gap:
POST /api/skill-gap/analyze
GET  /api/skill-gap/history
GET  /api/skill-gap/latest

GitHub evaluation:
POST /api/github/evaluate
GET  /api/github/history
GET  /api/github/:evaluationId

Resume generation:
POST /api/resume/generate
GET  /api/resume/templates

Dashboard:
GET /api/dashboard/overview
GET /api/dashboard/activities
GET /api/dashboard/notifications

Use correct HTTP methods and status codes.

Protect private endpoints with authentication middleware.

Add pagination where needed.

Add API documentation using Swagger/OpenAPI.

Frontend must use the Node backend. The browser must not directly access the Python AI service.

Node.js should securely orchestrate AI service requests.

---

# 17. SECURITY AND PRIVACY

Implement:

- Secure password hashing.
- Secure authentication.
- Google OAuth validation.
- HttpOnly cookies where appropriate.
- CSRF protection where applicable.
- CORS restrictions.
- Helmet security headers.
- Rate limiting.
- Input validation.
- File type and file size validation.
- Secure file storage.
- Access control.
- User-specific data isolation.
- Safe error responses.
- Secrets in environment variables.
- No sensitive tokens in frontend bundles.
- No raw passwords in logs.

For resume files:
- Restrict accepted file types.
- Validate file contents, not only extensions.
- Avoid publicly exposing uploaded resumes.
- Store files outside public static folders.
- Restrict file access to the authenticated owner.
- Provide a way to delete uploaded resumes.

For GitHub repositories:
- Never execute repository code.
- Limit API response sizes.
- Handle API rate limits.
- Treat repository content as untrusted input.

---

# 18. APPLICATION CONFIGURATION

Create separate environment files for frontend, backend and AI service.

Examples:

Backend:
MONGODB_URI=
JWT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FRONTEND_URL=
AI_SERVICE_URL=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=
GITHUB_TOKEN=

Frontend:
VITE_API_BASE_URL=
VITE_GOOGLE_CLIENT_ID=

AI Service:
AI_SERVICE_HOST=
AI_SERVICE_PORT=
MODEL_CACHE_DIR=

Create .env.example files only.

Never commit real credentials.

Create a root-level README with exact setup instructions.

---

# 19. LOCAL DEVELOPMENT EXPERIENCE

I want to be able to start the complete application easily.

Provide:
- One clear setup command sequence.
- Root-level development scripts.
- Concurrent frontend/backend/AI service startup where practical.
- Database initialization.
- Seed scripts.
- Health checks.
- Error messages for missing configuration.

Consider using Docker Compose for MongoDB and optional service orchestration.

If Docker is not installed, document a local installation alternative.

Provide scripts such as:

npm run dev
npm run build
npm run test
npm run db:setup

The final development command should start the required services with minimal manual effort.

Do not hide setup failures.

If credentials are missing, explain exactly which integrations need user-provided credentials and allow the remaining application to run.

---

# 20. TESTING REQUIREMENTS

Create meaningful tests.

Frontend:
- Component rendering.
- Form validation.
- Navigation.
- Authentication states.
- Responsive layout checks where practical.

Backend:
- Authentication.
- Profile CRUD.
- User authorization.
- Resume upload validation.
- API validation.
- Database operations.

AI/ML:
- Resume extraction.
- Career recommendations.
- Skill gap analysis.
- GitHub repository analysis.
- Invalid input handling.
- Empty profile handling.
- Missing dataset handling.

Use realistic sample data.

Do not report tests as passing unless they were actually executed.

---

# 21. ERROR STATES AND EMPTY STATES

Every module must handle:
- No profile information.
- Incomplete profile.
- No recommendations.
- No selected career roles.
- No skill gap analysis yet.
- No GitHub evaluations.
- Invalid GitHub URLs.
- Private repositories.
- GitHub rate limits.
- Unsupported resume formats.
- Corrupt documents.
- Missing environment variables.
- Database disconnection.
- AI service unavailability.

Show clear user-friendly messages.

Never silently fail.

---

# 22. IMPLEMENTATION QUALITY RULES

Follow these rules throughout development:

1. Build a genuinely functional application, not a collection of static screens.
2. Use reusable and maintainable components.
3. Use strict TypeScript.
4. Avoid unnecessary any types.
5. Keep frontend, backend and AI service separated.
6. Use clear folder naming.
7. Use environment variables for configuration.
8. Do not hardcode user-specific dashboard information.
9. Do not fabricate AI results.
10. Do not create fake buttons.
11. All visible navigation and action buttons must work.
12. Show clear feedback after important operations.
13. Use loading skeletons.
14. Maintain consistent design.
15. Ensure mobile responsiveness.
16. Use proper validation.
17. Add meaningful comments where necessary.
18. Avoid unnecessary dependencies.
19. Keep inactive modules clearly marked.
20. Do not implement excluded modules just to make the project appear complete.

---

# 23. DEVELOPMENT EXECUTION PLAN

Work independently through the following stages.

### Stage 1 – Project initialization
- Inspect the empty directory.
- Create project architecture.
- Initialize frontend.
- Initialize backend.
- Initialize Python AI service.
- Configure shared environment templates.
- Configure Git ignore rules.

### Stage 2 – Database foundation
- Create MongoDB schemas.
- Add indexes.
- Add database connection.
- Create seed data.
- Create initialization scripts.

### Stage 3 – Authentication
- Build signup.
- Build login.
- Add Google OAuth.
- Add forgot password.
- Add password reset.
- Add session handling.

### Stage 4 – UI foundation
- Build design system.
- Build home page.
- Build responsive layout.
- Build navigation.
- Build dashboard.
- Build profile pages.

### Stage 5 – Profile and resume features
- Build manual profile creation.
- Build profile editing.
- Implement resume upload.
- Implement resume extraction.
- Implement profile auto-fill.
- Implement resume generation.

### Stage 6 – Implement active modules
- Career Role Discovery.
- Skill Gap Analyzer.
- GitHub & Project Evaluator.

### Stage 7 – Inactive module pages
- Adaptive Career Roadmap.
- Study Planner & Daily Priorities.
- Resume & Job Compatibility Analyzer.

Build polished placeholder pages only.

### Stage 8 – Integration
- Connect frontend to backend.
- Connect backend to Python service.
- Connect database.
- Verify authentication.
- Verify data persistence.
- Verify all active module workflows.

### Stage 9 – Quality assurance
- Run tests.
- Fix build errors.
- Fix TypeScript errors.
- Fix API errors.
- Verify mobile layouts.
- Verify all links and buttons.
- Verify environment setup.

### Stage 10 – Documentation
Create:
- README.md.
- PROJECT_ARCHITECTURE.md.
- DATABASE_SCHEMA.md.
- API_DOCUMENTATION.md.
- AI_ML_DOCUMENTATION.md.
- SETUP_GUIDE.md.
- ENVIRONMENT_VARIABLES.md.

---

# 24. FINAL ACCEPTANCE CRITERIA

The project is considered complete only when:

- The frontend builds successfully.
- The backend starts successfully.
- The Python AI service starts successfully.
- MongoDB connects successfully.
- Database seeding works.
- Signup and login work.
- Google OAuth works when credentials are configured.
- Password reset works when email credentials are configured.
- Profile CRUD works.
- Resume upload and extraction work.
- Extracted information can populate the profile.
- Profile-based resume generation works.
- Career Role Discovery returns actual recommendations.
- Skill Gap Analyzer returns actual comparisons.
- GitHub & Project Evaluator analyzes accessible public repositories.
- Dashboard retrieves real user data.
- Inactive modules display Coming Soon pages.
- Navigation works.
- Mobile responsiveness is verified.
- Loading skeletons are implemented.
- Setup documentation is complete.

Do not claim integrations work when credentials are missing.

---

# 25. FINAL INSTRUCTIONS TO YOU

Start by inspecting the empty folder.

Then create the complete architecture and begin implementation.

Do not ask me to manually create files or write code.

Make sensible engineering decisions independently.

If a service requires credentials that I have not provided, create the correct integration, environment variable placeholders and setup documentation. Continue implementing everything else.

Do not stop after the first stage.

Work through the project in logical batches, run the application, test it, fix errors and continue.

Maintain a DEVELOPMENT_STATUS.md file containing:
- Completed features.
- Features in progress.
- Remaining tasks.
- Known issues.
- Setup requirements.

When you finish, provide:
1. Project architecture.
2. Implemented features.
3. Technology stack.
4. Database setup instructions.
5. Environment variables I need to configure.
6. Exact commands to start the entire application.
7. Test results.
8. Remaining external configuration requirements.

**The final deliverable must be a fully integrated, functional Evoltrixa application, not merely a frontend design or generated code skeleton.**