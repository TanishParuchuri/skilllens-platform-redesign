# Status against the acceptance criteria

Last updated with the Phase 1–4 and 6–7 (core) release. ✅ done and tested · 🟡 partly done · ⬜ not started (phase shown).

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
| 10 | Schools can create private question banks | 🟡 | Backend, RLS isolation and tests done; school portal UI is Phase 5 |
| 11 | Schools assign questions to students | ⬜ | Phase 5 (schema ready: assessments, assignments, classes) |
| 12 | Students can attempt questions | ✅ | Practice, timed and test modes; 20 question types (image, audio and code-runner support pending) |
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
| 24 | Tenant isolation tested | ✅ | Service-level and raw-SQL tests across two schools |
| 25 | Responsive and production-ready | 🟡 | Responsive; production hosting, real email/CAPTCHA keys and file storage still to be connected |

## Known gaps in what is built

- Image, diagram, PDF and audio uploads need the file-storage adapter (S3/R2). Questions that need an asset can be drafted but not published until then.
- Coding answers are stored and teacher-marked; automatic test-case execution needs a sandboxed runner.
- AI tutor and AI-suggested marking (Phase 9) are not connected, so no "Ask AI" button is shown.
- No content from CookSAT, Save My Exams or Revision Village is used. The nine seeded questions are original samples.
