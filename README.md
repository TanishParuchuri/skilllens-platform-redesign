# skilllens-platform-redesign

This repository holds two apps:

- **`platform/`** — SkillLens 2.0, the full application (Next.js + PostgreSQL). See [platform/README.md](platform/README.md).
- **Repository root** — the marketing website (Vite + React), deployed to GitHub Pages.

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
- Forms (login, sign-up, contact, newsletter) are front end only and are not connected to a back end.
- The logo is a placeholder; replace it with the official SkillLens mark.
