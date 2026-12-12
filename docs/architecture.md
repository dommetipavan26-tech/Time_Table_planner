# Architecture and security boundaries

## Overview

FFCS Planner is a static browser application hosted by Vercel. It has no application server, database, sign-in, API endpoint, or shared user record. The landing page (`index.html`, `css/landing.css`, `js/landing.js`) routes 2nd Year and 3rd Year students into the shared multi-year planner (`planner.html?year=2` and `planner.html?year=3`). The catalogue and slot mappings are version-controlled in `js/data.js` (`COURSES` and `COURSES_BY_YEAR`); pure scheduling and backup-validation functions live in `js/planner-core.js`; browser UI, year switching, and persistence live in `js/app.js`.

```text
GitHub main ── CI checks ── Vercel production static deployment
                                │
Browser: index.html (landing) ──► planner.html?year=2|3
                                │   └─ data.js + planner-core.js + app.js
                                │
          selections → localStorage (per-year keys: ffcs-fall-y2-v1 / ffcs-fall-y3-v1)
          theme      → localStorage (shared winterPlannerTheme, light-first default)
          JSON backup ↔ user-selected local file
```

## Data flow and trust boundaries

- The static catalogue is trusted as application data after review and `tools/validate-data.mjs`; it is not fetched from VTOP.
- Search text is used only for in-browser filtering. Catalogue values inserted into HTML are escaped by `js/app.js`.
- `localStorage` and imported JSON are treated as untrusted. Saved selections are normalized against the active year's catalogue; import accepts only versioned `vitap-ffcs-planner` (or legacy `vitap-winter-planner`) backups, limits file size (64 KB), resolves each section against the catalogue, and rejects duplicate components or clashes before changing the current plan.
- Timetable selections are not transmitted. Vercel Web Analytics receives page-view data on the Vercel hostname; Google Fonts (`IBM Plex Sans`, `IBM Plex Mono`) are requested from Google. The PNG renderer is bundled locally in `js/vendor/html2canvas.min.js` and loaded only when requested.
- `vercel.json` applies a restrictive Content Security Policy, HTTPS HSTS, MIME sniffing protection, frame denial, a referrer policy, and a limited permissions policy. The CSP allows same-origin scripts and external stylesheets only (`script-src 'self'`, no inline `<script>`, `<style>`, or `style=` attributes); dynamic subject colors use CSS classes.

## Checklist scope

SQL injection, database access control, server sessions, password storage, API-key management, server rate limiting, and database caching do not apply because this release has no server API, authentication, or database. Adding any of those features would change the privacy model and requires a separate design, data-retention policy, and security review.

For more detail on the course-source limitations, see [data provenance](data-provenance.md). Operational deployment, backup, and recovery steps are in [operations](operations.md).
