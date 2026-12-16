# skilllens-platform-redesign

This repository holds two apps:

- **`platform/`** — SkillLens 2.0, the full application (Next.js + PostgreSQL). See [platform/README.md](platform/README.md).
- **Repository root** — the marketing website (Vite + React), deployed to GitHub Pages.

## Try the platform online (test deployment)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/TanishParuchuri/skilllens-platform-redesign)

The button reads [`render.yaml`](render.yaml) and creates the app and its PostgreSQL database on Render's free plan. It is a **test** site (`APP_STAGE=staging`): every page carries a "Test environment" banner, there is no CAPTCHA, and instead of sending email the app lists every message (verification codes, invitations, password resets) at `/test-inbox`.

1. Click the button, sign in to Render (a GitHub login works), and press **Apply**. The first build takes about 5–10 minutes.
2. Open the service's URL (`https://skilllens-….onrender.com`).
3. Log in with a demo account, or register a new one and take the 6-digit code from the test inbox.

| Demo account | What you can try |
|---|---|
| `admin@demo.test` | School admin: dashboard, students, teachers, classes, reports, CSV export |
| `teacher@demo.test` | Teacher: build and assign assessments, mark Demo Student Two's script, release results |
| `student@demo.test` | Student: take the open test "Momentum and energy check", practice, onboarding data |
| `student2@demo.test` | Student who already submitted (sees results after the teacher releases them) |
| `platform@demo.test` | SkillLens platform admin: curriculum and question bank |

All of them use one password, `DEMO_PASSWORD`. On Render, open the `skilllens` service → **Environment** and click the eye icon next to `DEMO_PASSWORD` to see it. Easier: edit it to a password you choose and save; Render restarts the app and every demo account (unlocked, if too many wrong tries locked it) then uses the new password.

To make the marketing site's **Log in** and **Get started** buttons open the platform, add a repository variable `PLATFORM_URL` set to the Render URL (GitHub → Settings → Secrets and variables → Actions → Variables), then re-run the "Deploy to GitHub Pages" workflow.

Free-plan limits: the app sleeps after about 15 minutes without visits (the next visit takes up to a minute to wake), the free database is deleted after about 30 days unless upgraded, and uploaded images are lost when the app restarts.

## Marketing site

Redesigned marketing website for SkillLens, a skill-intelligence platform for students, institutions and recruiters. Built with React, Vite, Framer Motion, React Router and Lenis.

## Run it

```bash
npm install
npm run dev
```

Build static files into `dist/` (relative paths, hash routing, so it can be hosted from any folder). Every push to `main` rebuilds the site and publishes it to the `gh-pages` branch, which GitHub Pages serves at https://tanishparuchuri.github.io/skilllens-platform-redesign/

```bash
npm run build
```

## Pages

Home, Platform, For Students, For Institutions, For Recruiters, About (with contact form), Login, Get Started.

## Layout

- `src/main.jsx` — routes
- `src/index.css` — design system (colours, type, layout, components)
- `src/content.js` — copy for sections, categories, FAQ and audience pages
- `src/components/` — layout (nav, footer, loader, page transitions), motion helpers, charts and mock UI, shared sections
- `src/pages/` — Home and the inner pages

## Notes

- Dashboard figures, candidate names and profiles in the mock UI are sample data and are labelled "Illustrative".
- Login and Get started open the platform when the `PLATFORM_URL` repository variable is set; without it they show preview forms that are not connected to a back end. The contact and newsletter forms are front end only.
- The logo is a placeholder; replace it with the official SkillLens mark.
