# API reference

The app uses **Server Actions** (POST requests that Next.js protects with Origin checks) rather than a public REST API. Every action resolves the session on the server, builds the caller's identity from the database and calls a service in `src/server/`. Services re-check permissions and run tenant-scoped SQL inside `withContext`, so Row Level Security applies even if a check is missed.

All actions return `ActionResult`: `{ ok: true, data?, message? }` or `{ ok: false, code, message, fieldErrors? }`. Codes: `VALIDATION`, `UNAUTHENTICATED`, `EMAIL_NOT_VERIFIED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `CAPTCHA_FAILED`, `LOCKED`, `QUOTA_EXCEEDED`, `INVALID_STATE`, `INTERNAL`.

## Authentication — `src/app/(auth)/actions.ts` → `src/server/auth/service.ts`

| Action | Input | Notes |
|---|---|---|
| `registerAction` | userType, fullName, email, phone, password, confirmPassword, acceptTerms, captchaToken | Turnstile verified server-side; passwords must match server-side (confirmation is never stored); Argon2id; rate-limited per IP and email; duplicate verified emails rejected; stale unverified sign-ups (>24 h) replaced |
| `verifyOtpAction` | otp | 6-digit code, 30-minute expiry, 5 attempts per code |
| `verifyTokenAction` | token | Link verification behind a button, so mail scanners can't consume it |
| `resendAction` | — | 60-second cooldown, 5 per hour |
| `loginAction` | email, password, next | Generic error for wrong email or password; locks for 15 minutes after 5 failures |
| `forgotAction` | email, captchaToken | Same response whether or not the email exists |
| `resetAction` | token, password, confirmPassword | Single use; revokes every session |
| `logoutAction` | — | Revokes the session server-side |

## Onboarding — `src/app/onboarding/actions.ts`

`chooseBoardAction(boardId)`, `requestBoardAction(form)`, `saveAcademicAction({ qualificationId, academicLevelId, academicYearId, examinationSessionId, expectedExamDate, schoolName, subjects[] })`, `savePreferencesAction({...})`, `goToStepAction(step)`, `completeAction()`, `createInstitutionAction(form)`, `teacherAction(form)`, `recruiterAction(form)`. Every id is validated against the chosen board and qualification on the server.

## Student practice — `src/app/app/actions.ts` → `src/server/practice/service.ts`

| Action | Input | Notes |
|---|---|---|
| `startPracticeAction` | subjectId, topicIds[], difficulties[], types[], source (all, unseen, incorrect, bookmarked, revisit), mode (practice, timed_practice, test), count, timeLimitMinutes | Only published questions from active modules the plan's tier allows, plus the student's own institution content; enforces the daily practice quota |
| `submitAnswerAction` | attemptId, questionId, response, timeSpentMs | Marked on the server against the pinned version; practice reveals the solution immediately, tests do not |
| `finishAttemptAction` | attemptId | Scores the attempt; updates progress for timed/test sessions |
| `bookmarkAction` | questionId, kind | Only for questions the student was served |
| `reportAction` | questionId, reason, details | Goes to the content team |

## Admin CMS — `src/app/admin/actions.ts`

Curriculum: `createNodeAction(level, parentId, form)`, `updateNodeAction(level, id, form)`, `setNodeStatusAction(level, id, status)` for levels `board, qualification, academic_level, exam_session, paper, subject, course_level, unit, topic, subtopic, objective, academic_year` (fields: `src/lib/curriculum-levels.ts`).
Board requests: `resolveBoardRequestAction(id, form)` with `$action` = create | merge | reject.
Question banks: `createBankAction(form)`, `setBankStatusAction(id, status)`.
Questions: `createQuestionAction({ bankId, type, classification, content })`, `saveQuestionAction(id, { classification, content })` (always a new immutable version), `transitionAction(id, to, note)` (draft → in_review → approved → published → archived), `subjectTreeAction(subjectId)`, `importAction(form)` (CSV/XLSX; dry run or all-or-nothing import).

The question content model and every type's answer format are defined in `src/lib/question-types.ts`.

## School and teacher portals — `src/portal/actions.ts` → `src/server/school/*`

Every action takes the institution id; the service re-checks the caller's staff role and permissions (`src/lib/school-permissions.ts`) and runs inside that institution's RLS context.

| Area | Actions |
|---|---|
| People | `inviteAction`, `resendInviteAction`, `revokeInviteAction`, `updateMemberAction` (department, year, roll number, classes; staff role and permissions), `setMemberActiveAction`, `importStudentsAction` (CSV/XLSX dry run or commit) |
| Organisation | `saveDepartmentAction`, `deleteDepartmentAction`, `createClassAction`, `updateClassAction`, `archiveClassAction`, `addToClassAction`, `removeFromClassAction`, `switchInstitutionAction` |
| Question bank | `createSchoolBankAction`, `saveCollectionAction`, `addToCollectionAction`, `removeFromCollectionAction`; questions use the shared admin question actions, which enforce school permissions |
| Assessments | `createAssessmentAction`, `updateAssessmentAction`, `pickQuestionsAction` (source: global, institution, mine, collection), `addQuestionsAction`, `updateAssessmentQuestionsAction`, `assignAction`, `unassignAction`, `setAssessmentStatusAction`, `releaseResultsAction` |
| Marking | `markAction(attemptId, questionId, score, feedback)`, `attemptFeedbackAction` |

Invitations: `acceptInviteAction(token)` in `src/app/invite/actions.ts`. Student exam: `startAssessmentAction(assignmentId)` and `toggleFlagAction(attemptId, questionId)` in `src/app/app/actions.ts`; answers use `submitAnswerAction` (an empty answer clears it in tests and assessments).

## Route handlers

| Route | Purpose |
|---|---|
| `GET /api/media/[id]` | Streams an uploaded file to a signed-in user allowed to see it (global, or a member of the owning institution), with `nosniff` and a sandboxing CSP |
| `GET /api/reports/export?kind=assessments\|class\|student\|topics\|submissions&inst=…&id=…` | CSV export; needs `export_reports` and the same scope as the report page |

## Webhooks

None yet. The Razorpay webhook (`/api/webhooks/razorpay`, HMAC-verified and idempotent through `webhook_events`) arrives with Phase 11.
