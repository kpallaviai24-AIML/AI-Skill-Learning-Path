# AI Skill Dependency & Personalised Learning Path Generator

Full-stack gamified Learning Management System (`SkillPath AI`) integrating skill knowledge extraction, directed prerequisite graph analysis, role-based access control (RBAC), learner profiling, weighted skill gap calculation, topological learning path generation, TF-IDF course recommendations, LMS courses/assignments/sessions/gamification, and placement readiness preparation.

## Provenance Note

During initial workspace inspection, the imported GitHub workspace contained only `/temp/temp` without pre-existing Member 1, Member 2, or Member 3 files. All modules, datasets, tests, and UI views in this repository were implemented natively in TypeScript/Node.js + React to satisfy the full three-module and LMS specification.

## Project Directory Structure

```text
├── server.ts                       # Express API server + RBAC middleware + Vite middleware (port 3000)
├── server/
│   ├── types.ts                    # Shared domain schemas for Member 1-3, LMS, Placement, RBAC, and activity
│   ├── store.ts                    # JSON data loader & persistence helper
│   ├── data/
│   │   ├── skills.json             # Structured skill knowledge base (13 skills)
│   │   ├── relationships.json      # Approved (9) vs. pending review (3) prerequisite edges
│   │   ├── careers.json            # Weighted target career competency matrices (3 tracks)
│   │   ├── assessments.json        # Diagnostic quiz items mapped to skills (15 items)
│   │   ├── courses.json            # Offline curated course catalog (10+ records)
│   │   ├── lms.json                # LMS courses, lessons, assignments, sessions, badges & sample cohort
│   │   ├── lms_progress.json       # Per-learner XP ledger, streaks, submissions, enrollments & challenges
│   │   ├── placement.json          # Aptitude banks, technical screening rounds & rubric mock interviews
│   │   ├── learners.json           # Learner profiles, quiz history & roadmap progress
│   │   ├── users.json              # Salted scrypt user accounts + credential-free demo accounts
│   │   └── activity.json           # Audit & user notification log entries
│   ├── services/
│   │   ├── auth.ts                 # Scrypt password hashing, HMAC RBAC tokens & password reset
│   │   ├── activity.ts             # Audit logging & per-user notification read tracking
│   │   ├── datasets.ts             # Sanitized dataset catalog & verified course additions
│   │   ├── assistant.ts            # Context-aware grounded Project Knowledge Assistant
│   │   ├── projectInfo.ts          # Transparency matrix & live test runner
│   │   ├── member1.ts              # Skill KB, 3-tier NLP extractor, 3-color DFS & Kahn sort
│   │   ├── member2.ts              # Learner profile CRUD, quiz history, weighted gaps & comparison
│   │   ├── member3.ts              # Induced-subgraph topological roadmap & TF-IDF cosine ranking
│   │   ├── lms.ts                  # Idempotent XP awards, lesson checks, assignments, streaks & leaderboard
│   │   └── placement.ts            # Aptitude, technical screening & keyword-rubric mock interview grading
│   └── tests/
│       └── modules.test.ts         # Unit, RBAC HTTP, LMS/Placement, and end-to-end integration tests
└── src/
    ├── App.tsx                     # Login-first collapsible LMS shell + ⌘K search + theme toggle + 28 views
    ├── api.ts                      # Typed REST API client with session/localStorage token handling
    ├── types.ts                    # Frontend TypeScript interfaces
    └── pages/                      # Auth, Dashboard, Profile, LmsCourses, Assignments, Sessions,
                                    # Assessment, Explorer, NLP, Graph, Gaps, Roadmap, Compare,
                                    # PlacementPrep, Achievements, MemberModules, Datasets, Algorithms,
                                    # Reports, ProfessorDemo, AdminDashboard, Notifications, Settings,
                                    # Assistant, Help, About
```

## Roles & Access Control (RBAC)

- **Student (`student`)**: Profile setup, LMS courses/lessons/assignments/sessions, diagnostic quiz, skill gaps, interactive graph (read-only governance), personalised roadmap, Placement Prep (aptitude, technical rounds, rubric mock interviews), achievements/leaderboard, career comparison, dataset explorer, reports, and project assistant.
- **Professor (`professor`)**: All evaluation views, Professor Evaluation Console, live test suite execution (`POST /api/demo/run-tests`), and prerequisite relationship governance (`PATCH /api/graph/relationships/:id`).
- **Administrator (`admin`)**: Full system governance via Admin Console (`GET/PATCH /api/admin/users`, `POST /api/admin/courses`, `GET /api/admin/audit-logs`), plus professor & learner inspection tools.

## Key API Endpoints

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo-login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/notifications`, `POST /api/notifications/read`, `POST /api/notifications/read-all`
- `GET /api/project-info`, `GET /api/datasets`, `POST /api/demo/run-tests`, `POST /api/assistant/ask`
- `GET /api/skills`, `GET /api/skills/:skillId`, `POST /api/skills/extract`
- `GET /api/graph`, `GET /api/graph/statistics`, `POST /api/graph/relationships`, `PATCH /api/graph/relationships/:id`
- `GET /api/careers`, `GET /api/careers/compare`, `GET /api/learners`, `POST /api/learners`, `PUT /api/learners/:learnerId`
- `GET /api/assessment/questions`, `POST /api/assessment`, `GET /api/learners/:learnerId/skill-gaps`
- `POST /api/learning-path/generate`, `GET /api/learners/:learnerId/learning-path`, `GET /api/recommendations`, `PUT /api/progress`
- `GET /api/lms/workspace/:learnerId`, `POST /api/lms/enroll`, `POST /api/lms/lessons/complete`, `POST /api/lms/assignments/:assignmentId/submit`, `POST /api/lms/daily-challenge/submit`, `PUT /api/lms/weekly-goal`, `POST /api/lms/sessions/:sessionId/attend`
- `GET /api/placement/workspace/:learnerId`, `POST /api/placement/aptitude/submit`, `POST /api/placement/technical/submit`, `POST /api/placement/interview/submit`
- `GET /api/admin/users`, `PATCH /api/admin/users/:userId/role`, `POST /api/admin/courses`, `GET /api/admin/audit-logs`

## Known Limitations

1. Deterministic TypeScript rule/alias/token NLP matching is used instead of a Python spaCy neural NER pipeline.
2. Application state is persisted in local JSON files under `server/data/` rather than a relational database.
3. The default course catalog (`courses.json`) is an offline curated dataset (`url: null` unless added by an Administrator with a verified `https://` URL).
4. Password reset tokens are generated and surfaced locally for academic review without an external SMTP server.

## Local Setup & Commands

```bash
npm install
npm test
npm run lint
npm run build
npm run dev
```

Open `http://localhost:3000` in your browser.
