# Deployment

SkillLens is a standard Next.js Node.js server plus PostgreSQL. Any host that runs Node 22 works (Vercel, Render, Railway, Fly.io, AWS ECS, a VM).

## 1. Database

- PostgreSQL 16 (managed: Supabase, Neon, RDS, Cloud SQL, Azure).
- Create the application role **without** `SUPERUSER` or `BYPASSRLS`. Row Level Security is how tenants are kept apart; a privileged role would silently bypass it.
- Enable `pg_trgm` (used for duplicate-question detection). On managed providers it is usually allowed for the database owner: `create extension if not exists pg_trgm;`
- Turn on automated backups and point-in-time recovery.

## 2. Environment variables

See `.env.example`. In production:

| Variable | Requirement |
|---|---|
| `DATABASE_URL` | Non-superuser role, TLS (`?sslmode=require`) |
| `APP_URL` | Public https URL; used in email links |
| `CAPTCHA_PROVIDER` | Must be `turnstile` |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Real keys from the Cloudflare dashboard (test keys are rejected at startup) |
| `EMAIL_PROVIDER` | `smtp` or `resend` (`log` is rejected at startup) |
| `STORAGE_PROVIDER` | `s3` with `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (and `S3_ENDPOINT` for R2). Keep the bucket private: files are served only through `/api/media/[id]` |
| `SMTP_URL` or `RESEND_API_KEY` | Credentials for the chosen provider; configure SPF, DKIM and DMARC for `EMAIL_FROM`'s domain |

The server refuses to start if any of these are missing or still set to development values.

## 3. Release steps

```bash
npm ci
```

```bash
npm run db:migrate
```

```bash
npm run build
```

```bash
npm start
```

Run `npm run db:seed` once on a new database (it is idempotent) to load boards, exam structures, plans and the first administrator from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Change that password after first login.

## 4. Security checklist

- Serve only over HTTPS (the session cookie becomes `__Host-sl_session` with `Secure` in production; HSTS is sent).
- Put the app behind a proxy that sets `X-Forwarded-For` correctly (rate limits use it).
- Keep `node_modules` and `.env` out of images and repositories.
- Review `audit_logs` and the admin overview regularly.
