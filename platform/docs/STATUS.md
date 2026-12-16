# Status against the acceptance criteria

Last updated with the Phase 5 (school and teacher portals) release. ✅ done and tested · 🟡 partly done · ⬜ not started (phase shown).

| # | Criterion | Status | Notes |
|---|---|---|---|
| 1 | A student can register and verify their email | ✅ | Link and 6-digit code; SMTP or Resend in production |
| 2 | CAPTCHA enforced server-side | ✅ | Cloudflare Turnstile `siteverify`; tested; production refuses to start without real keys |
| 3 | Password confirmation works | ✅ | Client- and server-side; never stored |
| 4 | Students select board and exam session | ✅ | |
| 5 | Students can request a new board | ✅ | |
| 6 | Board requests saved and visible to admins | ✅ | In-app notification to every admin, plus the review queue |
| 7 | Admins can create a new board | ✅ | Also from a board request |
| 8 | Admins can create subjects and topics | ✅ | Every level down to learning objectives; archive and restore |
| 9 | Admins create, edit, publish and archive questions | ✅ | Immutable versions, review workflow, duplicate detection, CSV/XLSX import and export |
| 10 | Schools can create private question banks | ✅ | Banks, questions, versions, bulk import, private or shared collections; isolated by RLS |
| 11 | Schools assign questions to students | ✅ | Assessments from SkillLens, school, own or collection questions, assigned to classes with start and end times |
| 12 | Students can attempt questions | ✅ | Practice, timed and test modes and school assessments; 20 question types with images, diagrams, audio and PDFs (code runner pending) |
| 13 | Answers and results stored persistently | ✅ | Version-pinned responses |
| 14 | Students track progress and streaks | ✅ | Streaks, freezes, XP ledger, levels, badges |
| 15 | Students view analytics | ✅ | Subject, topic and difficulty accuracy, activity calendar, weakest topics |
| 16 | Study plans generated and updated | ⬜ | Phase 8 (schema ready) |
| 17 | Predicted grades with evidence and uncertainty | ⬜ | Phase 9 (schema ready) |
| 18 | Career recommendations from profiles | ⬜ | Phase 10 (schema ready) |
| 19 | Course and opportunity data manageable | 🟡 | Schema with source URL and last-verified dates; admin UI Phase 10 |
| 20 | Monthly and yearly subscriptions | 🟡 | Plans and prices as editable data; checkout is Phase 11 |
| 21 | Payments verified server-side | ⬜ | Phase 11 (schema ready: payments, webhook_events, invoices) |
| 22 | Access restrictions enforced by the backend | ✅ | Roles, tenancy (RLS) and plan tier/quota checks on the server |
| 23 | All user and admin data stored in the database | ✅ | For everything built so far, with an append-only audit log |
| 24 | Tenant isolation tested | ✅ | Service-level and raw-SQL tests across two schools: questions, versions, classes, invitations, memberships, assessments, attempts, responses, media |
| 25 | Responsive and production-ready | 🟡 | Responsive; production hosting and real email, CAPTCHA and S3/R2 credentials still to be connected |

## Phase 5: school and teacher portals

### Done and tested

- **School sign-up:** an institution account creates an isolated workspace and becomes its first administrator.
- **Invitations:** for students, teachers, department heads and administrators, by email with a 14-day single-use link. The invitation is accepted only by the invited, verified email with the matching account type. The link leads to sign-up, then email verification, then back to the invitation.
- **Students:** add one, or import a CSV/XLSX roster (every row validated, then all invited or none). Edit roll number, department, academic year and classes. Deactivate or reactivate (the account and its history are kept). Registration and verification status are shown for each student.
- **Teachers and staff:** 16 granular permissions with role defaults that an administrator can override for each person. Change role, assign classes, deactivate.
- **Departments, classes and batches:** create, edit and archive; class rosters; teachers can manage the classes they teach.
- **Teacher portal (`/teach`):** dashboard, my classes, assessments, a marking queue, question bank and reports, limited to the classes they teach.
- **School admin portal (`/school`):** dashboard (students, active students, teachers, departments, classes and batches, upcoming, live and completed assessments, average score trend, participation, subject, department and weakest-topic performance), students, staff, classes, departments, assessments, question bank, reports.
- **Assessment builder:** name, subject, instructions, duration, attempt limit, question and option shuffling, negative marking, and when results appear (immediately, after the deadline, or on release). Questions come from the SkillLens bank (within the school's plan tier), the school bank, the teacher's own questions or a collection. Each question is pinned to the version current at the time; marks and order are editable; questions lock once students start.
- **Scheduling:** assign to classes with start and end times. Students are notified in-app, the timer is capped at the deadline, and attempts are limited on the server.
- **Student exam:** countdown timer, question navigator, mark for review, autosave (clearing an answer removes it), a submit confirmation with unanswered and flagged counts, and automatic submission when time runs out. Results, solutions and feedback appear only when released. Assessment history and a dashboard panel are included.
- **Marking:** objective answers are marked automatically. Teachers mark subjective answers against the mark scheme, with feedback for each answer and overall. A teacher's mark always overrides the automatic one. Results are released by hand when set up that way.
- **Reports:** institution, class (score grid), student, subject, department, assessment comparison (participation, average, median, range), per-question analysis (facility), topic mastery and weekly trends. CSV exports need the export permission, are audit-logged and are protected against formula injection.
- **Media:** images, diagrams, audio and PDFs on local disk or S3/R2. File types are checked by their real signature (SVG and HTML are rejected), and files are served only to members of the owning institution.

### Not done in Phase 5

- Department heads have institution-wide access; limiting them to their own department is not built.
- Teachers can't invite students unless an administrator grants `manage_students`; there are no class join codes yet.
- Assessment questions are picked by hand; random generation from topic and difficulty rules is not built (the `topic_ids` field is stored for it).
- Email notifications for new assessments: students get in-app notifications only.
- Institution profile settings (name, logo, address) can't be edited from the portal yet.
- Reports cover the school's own assessments only. Students' personal practice stays private by design.

## Test deployment

- `render.yaml` deploys the platform and a database to Render's free plan as a labelled test site (`APP_STAGE=staging`): no CAPTCHA, emails shown at `/test-inbox`, demo school from `npm run db:seed:demo`.
- Rehearsed here from an empty database with Render's exact start command, no `.env` file and only `RENDER_EXTERNAL_URL` set: migrations, both seeds, a browser run (register through the test inbox, log in as each demo account, teacher sees the submitted script, no browser errors), and a restart (seeds are idempotent). Not yet run on Render itself.
- Fixed while doing this: migration `0000` built the question-search index before `pg_trgm` existed, so a brand-new database could not be migrated. `npm run db:migrate` now uses a small script (`scripts/migrate.ts`) that prints the failing statement.

## Known gaps in what is built

- File uploads need `STORAGE_PROVIDER` set to `local` or `s3`; with `none`, questions that need an image or audio can be drafted but not published.
- Coding answers are stored and teacher-marked; automatic test-case execution needs a sandboxed runner.
- AI tutor and AI-suggested marking (Phase 9) are not connected, so no "Ask AI" button is shown.
- No content from CookSAT, Save My Exams or Revision Village is used. The nine seeded questions are original samples.
