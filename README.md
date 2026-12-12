<div align="center">
  <img src="docs/banner.svg" alt="FFCS Planner — VIT-AP Fall Semester timetable planner for 2nd and 3rd Year students" width="100%" />
</div>

<h1 align="center">FFCS Planner</h1>

<p align="center">
  A static course catalogue and clash-free timetable planner for <strong>VIT-AP Fall Semester</strong>
  FFCS registration, built for <strong>2nd Year</strong> and <strong>3rd Year</strong> students.
  Pick one theory and one lab slot per course and verify your Tue–Sat week before VTOP opens.
</p>

<p align="center">
  <a href="https://vitap-slots.vercel.app/"><img alt="Live demo" src="https://img.shields.io/badge/live-demo-1d4ed8?style=flat-square" /></a>
  <img alt="No build step" src="https://img.shields.io/badge/build-none-15803d?style=flat-square" />
  <img alt="No runtime npm dependencies" src="https://img.shields.io/badge/runtime%20npm%20dependencies-0-15803d?style=flat-square" />
  <img alt="Catalogue validated" src="https://img.shields.io/badge/catalogue-validated-15803d?style=flat-square" />
</p>

**Live:** <https://vitap-slots.vercel.app/> — plain HTML, CSS, and JavaScript. No framework, no build
step, no server, and no account; every selection stays in your own browser.

## Features

- **Landing page & year routing** — `/` introduces the planner and lets students enter **2nd Year** (`planner.html?year=2`) or **3rd Year** (`planner.html?year=3`) directly, with an in-header year switcher and isolated `localStorage` plans per year.
- **Course catalogue** — every course with its code, title, category, credit split, instructors, and sections (slot, venue, faculty). Search by code, title, faculty, or room (`/`); stack Branch, Category, and Type filters.
- **One theory, one lab** — paired labs such as `L31+L32` count as a single lab slot. Picking another slot of the same type swaps cleanly, **Add theory/lab section** selects the first clash-free option, and overlapping picks are blocked automatically.
- **Live preview & Tue–Sat matrix** — a **Week at a glance** strip updates as you pick courses, alongside the full official Tue–Sat slot matrix (08:00–19:10) with distinct Theory (`T`) and Lab (`Lab`) markers.
- **Export and recovery** — **Print / PDF** (A4 portrait), high-DPI **PNG**, plain text, and validated **Backup JSON / Restore backup** files.
- **Light-first & synced dark mode** — opens in light theme by default; toggling dark mode on the landing page or planner persists across both pages (`localStorage`).

## Run it

```bash
git clone https://github.com/dommetipavan26-tech/Time_Table_planner.git
cd Time_Table_planner
python3 -m http.server 8000    # or: npx http-server . -p 8000
```

Nothing to install and nothing to build. To deploy, import the repository on **Vercel** with the
*Other* preset, or point **GitHub Pages** at `main` / root.

## Catalogue

Preview dataset (shared by 2nd Year and 3rd Year until official Fall FFCS lists are published) · **26 courses · 100 credits · 906 sections**

| Group | Courses |
|---|---|
| MECH | `MEC4003` `MEC3002` `MEC2018` `MEC2005` |
| ECE | `ECE2003` `ECE2006` `ECE2017` `ECE3005` `ECE2016` |
| CSE | `CSE1005` `CSE1006` `CSE1007` `CSE1021` `CSE2007` `CSE2008` `CSE3008` |
| MIS | `CSE3001` `CSE3002` `SWE2004` `SWE3001` `SWE2006` |
| MIC | `ECE2015` (+ the four MIS courses that sit on both lists) |
| Common | `MAT1010` `MGT1040` `CSE1022` `STS2011` |

Common courses apply across branches and appear first in the **All** view. Cards list theory slots
alphabetically and labs numerically, with `L1+L2` treated as a single lab. Seat counts are omitted —
the planner only needs slot, venue, and instructor.

## Editing the data

All catalogue data lives in `js/data.js`: edit it and reload.

| Export | Purpose |
|---|---|
| `THEORY_SLOTS` / `LAB_SLOTS` | slot code → period index, per weekday |
| `TIMELINE` | rows of the weekly grid |
| `COURSES` | `code`, `name`, `credits`, `theoryCredits`, `labCredits`, `category` (`PC`/`PE`/`UC`/`UE`), `branch` (`MECH`/`ECE`/`CSE`/`MIS`/`MIC`/`Common`), optional `also[]`, `type`, `faculty[]`, `sections[]` |
| `COURSES_BY_YEAR` | maps `'2'` (2nd Year) and `'3'` (3rd Year) to their respective course arrays |

A section is `{ code, venue, faculty, type: 'theory' | 'lab' }` in VTOP slot notation (`C2+TCC2` is
theory + tutorial, `L9+L10` two consecutive lab periods). Keep `theoryCredits + labCredits = credits`,
then bump the `?v=` asset version across `index.html`, `planner.html`, and `js/app.js`, update the
totals line above, and update `sitemap.xml` `lastmod` — `node tools/validate-data.mjs` checks all of them.

## Checks

The catalogue, link/CSP, and planner-logic checks use Node's built-in test runner and need no install step:

```bash
node tools/validate-data.mjs
node --test tools/planner-core.test.mjs
node tools/check-links.mjs
```

For browser checks, install the pinned development tooling and browser engines, then serve the site
in one terminal:

```bash
npm ci
npx playwright install chromium firefox webkit
npx http-server . -p 8080 -a 127.0.0.1
```

Then, in another terminal, run:

```bash
npm run check:compat -- http://127.0.0.1:8080/
node tools/check-mobile.mjs http://127.0.0.1:8080/
node tools/check-contrast.mjs http://127.0.0.1:8080/
node tools/check-print.mjs http://127.0.0.1:8080/
node tools/check-live-site.mjs
```

The local live-site probe targets production; set `SITE_URL` to check a different deployed URL. The
mobile/contrast/print scripts use Puppeteer and need a compatible Chromium/Chrome installation; set
`CHROME_PATH` if it is not found automatically. `validate.yml` runs catalogue validation, unit tests,
link/CSP checks, and `npm audit` on every PR and push to `main`. `audit.yml` runs Lighthouse,
Chrome layout/contrast/print audits, and Chromium/Firefox/WebKit smoke tests across both `/` and
`planner.html`. A scheduled health workflow probes production, and CodeQL + Dependabot provide
scheduled code and dependency checks.

## Project structure

```
index.html          # landing page: Fall FFCS overview, 2nd/3rd Year entry, FAQ
planner.html        # multi-year planner shell (?year=2 | ?year=3, #courses | #timetable)
css/landing.css     # landing page styles (warm paper light / graphite dark)
css/styles.css      # planner design system, matrix grid, print and PNG export styles
js/landing.js       # landing page theme sync, FAQ accordion, scroll reveals
js/data.js          # courses, COURSES_BY_YEAR, sections, slot → period mapping
js/planner-core.js  # pure scheduling, clash detection, and backup validation logic
js/app.js           # planner UI, year switcher, selection rules, persistence, exports
js/analytics.js     # production-only Vercel Web Analytics loader
js/vendor/          # licensed, locally served PNG-export library (html2canvas)
vercel.json         # strict CSP (no inline scripts/styles), security headers, caching
package.json        # pinned development-only audit tools; no runtime npm deps
tools/              # validators, unit tests, and browser/Lighthouse audits
.github/workflows/  # validation, security scans, browser audits, and health probe
docs/               # architecture, operations, data provenance, indexing, and launch notes
```

## Privacy and scope

Selected sections are stored per academic year in your browser's `localStorage` (`ffcs-fall-y2-v1` and
`ffcs-fall-y3-v1`); the planner does not transmit or sync your timetable. The PNG exporter is a
licensed, versioned library served from this repository and loaded only on demand. Browser requests
include Google Fonts (`IBM Plex Sans` and `IBM Plex Mono`); on the Vercel deployment, cookieless
Vercel Web Analytics also receives page-view data. Use **Backup JSON** to create a restorable local
backup.

The catalogue is static and hand-maintained — it does not read VTOP live, seat availability and
registration windows are out of scope, and there is no cross-device sync. Always confirm on VTOP
before registering; see [docs/data-provenance.md](docs/data-provenance.md) for source notes and
transcription limits. Not affiliated with VIT or VTOP.

More detail: [docs/architecture.md](docs/architecture.md) for data flow and trust boundaries,
[docs/operations.md](docs/operations.md) for deployment/backup/recovery, [docs/data-provenance.md](docs/data-provenance.md)
for catalogue caveats, [docs/google-indexing.md](docs/google-indexing.md) for search indexing, and
[docs/launch-kit.md](docs/launch-kit.md) for the launch checklist.

## Validation Results (Dec 13, 2026)

- **Data validation:** ✅ 26 courses, 906 sections, 100 credits; all 1867 slot tokens resolve to 2396 weekly sessions; asset version `v=27` and 2-URL `sitemap.xml` consistent.
- **Planner tests:** ✅ 9 Node unit tests passed for scheduling, overlap detection, safe persistence, and JSON-backup validation.
- **Static/security checks:** ✅ Link, accessibility, and strict CSP checks pass across `index.html` and `planner.html`; CodeQL reports 0 new alerts.
- **Browser & Lighthouse CI (`audit.yml`):** ✅ **100 / 100 / 100 / 100** Lighthouse scores on both mobile and desktop; Chromium, Firefox, and WebKit smoke tests pass; `320–1024 px` mobile audit, `2112` light + `2112` dark WCAG AA contrast pairs, and A4 portrait print / `1240 px` PNG export all pass.

## License

[MIT](LICENSE) © 2026 Dommeti Pavan Sesha Kumar.
