# SkillLens 2.0 platform

Academic practice, assessment and career-intelligence platform: Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL 16 and Drizzle ORM.

- Architecture and phased plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- What works today, phase by phase: [docs/STATUS.md](docs/STATUS.md)
- Server actions and services: [docs/API.md](docs/API.md)
- Deploying: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## Run it locally

You need Node 22 and PostgreSQL 16.

1. Create a non-superuser database role and two databases (dev and test):

```bash
psql -U postgres -c "create role skilllens login password 'CHANGE_ME' createdb" -c "create database skilllens_dev owner skilllens" -c "create database skilllens_test owner skilllens"
```

2. Configure and install:

```bash
cp .env.example .env
```

```bash
npm install
```

3. Create the schema and seed reference data (boards, exams, plans, sample questions, first admin):

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

4. Start the app at http://localhost:3000:

```bash
npm run dev
```

With `EMAIL_PROVIDER=log`, emails are not sent: open http://localhost:3000/test-inbox to read verification codes and invitation links (they are also printed in the terminal).

5. Optional: add a demo school with ready-made accounts (`admin@demo.test`, `teacher@demo.test`, `student@demo.test`, `student2@demo.test`) that all use the password in `DEMO_PASSWORD`. It refuses to run on a production deployment.

```bash
DEMO_PASSWORD='choose-a-password' npm run db:seed:demo
```

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

The test suite drops and recreates the schema in `TEST_DATABASE_URL`, applies the real migrations, and runs as a non-superuser role so Row Level Security is genuinely exercised.

## Layout

```
src/app/          pages and server actions (public, auth, onboarding, app = student, admin, school, recruit)
src/server/       backend services (auth, curriculum, questions, practice, billing entitlements, …)
src/db/schema/    relational schema, one file per domain
drizzle/          SQL migrations, including Row Level Security policies and integrity triggers
tests/            integration and unit tests
```
