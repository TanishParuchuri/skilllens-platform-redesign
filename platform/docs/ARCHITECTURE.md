# SkillLens 2.0 — Architecture and implementation plan

## 1. Audit of the existing project (16 Dec 2026)

| Area | Found | Consequence |
|---|---|---|
| Repository | `skilllens-platform-redesign`: a Vite + React marketing site (repo root) deployed to GitHub Pages through the `gh-pages` branch | Kept as is. The platform lives in `platform/` and does not affect the Pages deploy |
| Backend, database, auth | None | Built from scratch |
| Existing integrations (payments, email, CAPTCHA, analytics, LLM) | None. skilllens.com could not be reached from the build environment, so no existing data or integrations could be inspected | Every integration sits behind an adapter with a real provider implementation, configured by environment variables |
| Toolchain available | Node 22, PostgreSQL 16, npm registry | Next.js 16 + PostgreSQL 16 |

## 2. Technology decisions

| Concern | Choice | Why |
|---|---|---|
| App framework | Next.js 16 (App Router), React 19, TypeScript | One deployable for the public site, the student, teacher, institution, recruiter and admin apps, and the API |
| Styling / motion / icons | Tailwind CSS 4, Motion (Framer Motion), lucide-react | As specified |
| Database | PostgreSQL 16 | Relational integrity, Row Level Security, JSONB for genuinely flexible config, pg_trgm for duplicate detection |
| ORM / migrations | Drizzle ORM + drizzle-kit (SQL migrations checked into git) | Type-safe queries with no native engine download, and full control over the hand-written SQL needed for RLS policies and triggers. (Prisma was evaluated; the only installable version was an unreleased 8.0 release candidate.) |
| Validation | Zod, shared by client and server | Same rules on both sides; the server is authoritative |
| Passwords | Argon2id (`@node-rs/argon2`) | Current OWASP recommendation |
| Sessions | Opaque random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie; only its SHA-256 is stored in `sessions` | Revocable server-side sessions, nothing sensitive in the cookie |
| CAPTCHA | Cloudflare Turnstile, verified server-side via `siteverify` | Real provider; development and test use Cloudflare's published test keys |
| Email | Adapter: SMTP (nodemailer) or Resend HTTP API; `log` transport for local development. Every message is also recorded in `email_outbox` | Provider-agnostic, auditable |
| Payments | Razorpay Orders + Subscriptions; HMAC signature verification and idempotent webhook processing (Phase 11) | Indian payment gateway with GST-ready records |
| AI | Provider-agnostic LLM adapter with per-plan quotas, retrieval restricted to published SkillLens content (Phase 9) | Cost control and grounded answers |
| File storage | S3-compatible adapter (AWS S3, Cloudflare R2) or local disk; uploads checked by file signature; served through an access-checked route | Portable |
| Tests | Vitest against a real PostgreSQL database, run as a non-superuser role so RLS is exercised | Tests prove the actual guarantees |

## 3. Application structure

```
platform/
  src/app/
    (public)/            marketing pages, plans page
    (auth)/              register, login, verify, password reset
    onboarding/          multi-step onboarding (adapts to user type)
    app/                 student application (dashboard, practice, resources, planner, careers)
    teach/               teacher application
    school/              institution admin application
    recruit/             recruiter application
    admin/               master admin control panel
    api/                 route handlers (webhooks, imports/exports, JSON APIs)
  src/server/            backend services: auth, captcha, email, rate-limit, audit, curriculum,
                         questions, marking, practice, gamification, entitlements, billing, ai, career
  src/db/                Drizzle schema (one file per domain), client, tenant context, seed
  drizzle/               generated + hand-written SQL migrations (RLS, triggers, extensions)
  tests/                 integration tests
  docs/                  architecture, API, deployment
```

Server code never trusts the client for identity, role, institution or entitlement. Every page and action resolves the session on the server and authorises the action against the database.

## 4. Data model

The schema lives in `src/db/schema/`, one file per domain. The main design rules are:

* **UUID primary keys** (`gen_random_uuid()`), `created_at` / `updated_at` on every table, `deleted_at` soft deletion where records are referenced by history (users, institutions, questions), `archived` status where content is retired but kept.
* **Curriculum is data, not code.** `education_boards → qualifications → academic_levels / examination_sessions / papers → subjects → course_levels → curriculum_units → topics → subtopics → learning_objectives`, plus `academic_years`. Each qualification has its own `scoring_system` and `scoring_config` (grade boundaries, section ranges, band scales), and each paper its own duration, marks and marking rules (for example negative marking). Adding a board or an exam never needs a code change.
* **Questions are versioned and immutable per version.** `questions` holds identity, classification, workflow status and two pointers: `current_version_id` (the working version) and `published_version_id` (what students see). `question_versions` is insert-only, enforced by a database trigger, so a published version can never be overwritten. Editing a published question creates a new version that goes back through review while the old version stays live.
* **Workflow:** `draft → in_review → approved → published → archived`, with every transition in `question_status_history` and reviewer decisions in `question_reviews`.
* **Two bank types:** `question_banks.owner_type` is `global` (managed by SkillLens) or `institution` (private to one tenant). A check constraint ties `institution` ownership to a non-null `institution_id`.
* **Attempts pin versions.** Every question served in an attempt records the exact `version_id`, so results stay correct after later edits.
* **Gamification ledger.** XP is an append-only ledger (`xp_events`) with a unique key per (user, reason, reference), so the same question or day cannot be farmed for XP.
* **Billing** stores plans and entitlements as data (`subscription_plans.entitlements` JSONB), so prices and quotas change without code. Payments, invoices, coupons and webhook events are fully relational, with idempotency keys.
* **Courses and careers** carry `source_url` and `last_verified_at` (required on courses), so the platform never shows unsourced admissions criteria or fees.

JSONB is used only for genuinely flexible structures: answer configuration per question type, scoring configuration, plan entitlements, audit before/after snapshots and user preferences.

## 5. Security and multi-tenancy

* Every institution-owned row carries `institution_id`.
* **PostgreSQL Row Level Security** is enabled and **forced** on all tenant tables. Policies read transaction-local settings (`app.user_id`, `app.institution_id`, `app.role`, `app.bypass_rls`) that the server sets with `set_config(..., true)` inside each transaction (`withContext` in `src/db/context.ts`). If code forgets to set a context, institution rows are invisible and inserts are rejected: the failure mode is closed.
* The application connects as a non-superuser role (superusers bypass RLS).
* Application-level checks (role, membership, ownership) run in the service layer *in addition to* RLS.
* Protections: Argon2id, per-account lockout and per-IP/per-email rate limits (DB-backed), CAPTCHA on registration and password reset, server-side Zod validation, parameterised SQL only, React escaping plus sanitised Markdown/LaTeX rendering (no raw HTML from content), `SameSite` cookies plus Origin checks on mutating route handlers (Server Actions get Next.js's built-in origin check), UUIDs plus ownership checks against IDOR, and audit logging of administrative and security-relevant actions.
* Entitlements are computed on the server from the active subscription and plan data. The client only ever renders what the server has decided.

## 6. Phased implementation plan

| Phase | Scope | Status |
|---|---|---|
| 1 | Architecture, full relational schema, migrations, RLS, triggers, seed | **This iteration** |
| 2 | Auth: multi-step registration, Turnstile, email verification (link + OTP), sessions, lockout, rate limits, password reset, board requests | **This iteration** |
| 3 | Curriculum CMS: boards → learning objectives, archive/restore, exam scoring config, board-request review | **This iteration** |
| 4 | Question bank CMS: editor for all types with LaTeX preview, workflow, version history, duplicate detection, CSV/XLSX import and export | **This iteration** |
| 5 | Institution and teacher portals: departments, classes, private banks, assessment builder, scheduling, marking, reports | **Done** |
| 6 | Student practice: filtered/topic/random/timed practice, server-side marking, test mode, bookmarks, revisit, issue reports | **This iteration (core)** |
| 7 | Streaks, XP, levels, badges, leaderboards, analytics dashboards | **Done except leaderboards and weekly challenges** |
| 8 | Revision resources, flashcards, study planner (generation + adaptation) | Later |
| 9 | Predicted grades (per scoring system, with evidence and confidence) and AI tutor | Later |
| 10 | Career compatibility, course and opportunity discovery | Later |
| 11 | Plans page, Razorpay billing, invoices, coupons, entitlements admin, revenue dashboard | Later (entitlement checks already enforced in Phase 6) |
| 12 | Recruiter portal | Later |
| 13 | Security testing, load testing, deployment hardening | Later |

Each phase ends with: migrations applied to a fresh database, the test suite green, a permission review, and the actual workflow exercised in the running app.

## 7. Integrity rules for content and claims

* No content is copied from CookSAT, Save My Exams, Revision Village or any other proprietary source. Seed questions are original and marked `source = 'SkillLens sample (original)'`.
* AI marking is labelled as a suggestion and is never presented as an official examiner grade.
* Predicted grades show evidence, confidence and uncertainty, and refuse to predict from insufficient data.
* Job listings only come from authorised recruiters or verified feeds; courses and admissions data always carry a source URL and a last-verified date.
* Analytics are computed from real database rows only.
