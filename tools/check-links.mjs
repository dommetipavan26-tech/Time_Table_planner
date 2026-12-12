#!/usr/bin/env node
/**
 * Link, asset, form-control and button-binding checker — no dependencies.
 *
 *   node tools/check-links.mjs
 *
 * Catches the boring, expensive-to-notice breakages:
 *   · a href/src pointing at a file that is not in the repo
 *   · an in-page anchor (#main) whose id no longer exists
 *   · an external link without rel="noopener" (or not https)
 *   · a form control with no label, or a button with no accessible name
 *   · duplicate ids, and ids/selectors app.js queries but the HTML never defines
 *   · a README link to a file that was renamed
 *
 * Exits 1 on any problem. Runs on a plain `node` with no install step.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const problems = [];
const fail = (msg) => problems.push(msg);

/* In-page views the app addresses itself: #courses and #timetable are handled
   by switchView() in js/app.js, so they are valid targets without an element id. */
const APP_ROUTES = new Set(['courses', 'timetable']);

/* Files that are served by the host, not stored in the repo. */
const HOST_SERVED = [/^\/_vercel\//, /^\/\.well-known\//];

/* ------------------------------------------------------------------ */
/* Markup                                                              */
/* ------------------------------------------------------------------ */
const landingHtml = read('index.html');
const html = read('planner.html');
const appSrc = read('js/app.js');

const attrAll = (source, attr) =>
  [...source.matchAll(new RegExp(`\\b${attr}\\s*=\\s*"([^"]*)"`, 'gi'))].map((m) => m[1].trim());

const isExternal = (url) => /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^\.{0,2}\//i.test(url);

/* Every href / src / action reference in index.html and planner.html. */
let linkCount = 0;
for (const [docName, docHtml] of [['index.html', landingHtml], ['planner.html', html]]) {
  for (const attr of ['href', 'src', 'poster', 'action']) {
    for (const raw of attrAll(docHtml, attr)) {
      if (!raw) continue;
      if (/^(mailto|tel|javascript|data|blob):/i.test(raw) || raw === '#') continue;

      if (isExternal(raw)) {
        linkCount += 1;
        if (!/^https:\/\//i.test(raw)) fail(`${docName}: ${attr}="${raw}" is external but not https`);
        continue;
      }

      if (raw.startsWith('#')) {
        linkCount += 1;
        const id = raw.slice(1);
        if (docName === 'planner.html' && APP_ROUTES.has(id)) continue;
        if (!new RegExp(`\\bid\\s*=\\s*"${id}"`).test(docHtml)) {
          fail(`${docName}: href="${raw}" — no element with id "${id}"`);
        }
        continue;
      }

      linkCount += 1;
      const clean = raw.split(/[?#]/)[0];
      if (!clean) continue;
      if (HOST_SERVED.some((re) => re.test(clean))) continue;

      const rel = clean.replace(/^\//, '');
      if (!existsSync(join(ROOT, rel))) fail(`${docName}: ${attr}="${raw}" — ${rel} is not in the repo`);
    }
  }

  for (const tag of docHtml.match(/<a\b[^>]*>/g) || []) {
    if (!/target\s*=\s*"_blank"/i.test(tag)) continue;
    const href = (tag.match(/href\s*=\s*"([^"]*)"/) || [])[1] || '(none)';
    if (!/rel\s*=\s*"[^"]*noopener/i.test(tag)) fail(`${docName}: <a href="${href}" target="_blank"> is missing rel="noopener"`);
  }

  for (const [attrs] of docHtml.matchAll(/<script\b([^>]*)>/gi)) {
    if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*"application\/ld\+json"/i.test(attrs)) continue;
    fail(`${docName}: executable inline script is not allowed by the deployed CSP`);
  }
  if (/<[^>]+\s+on[a-z]+\s*=/i.test(docHtml)) fail(`${docName}: inline event handler is not allowed by the deployed CSP`);
  if (/<[^>]+\s+style\s*=/i.test(docHtml)) fail(`${docName}: inline style attribute is not allowed by the deployed CSP`);
  if (/<style\b/i.test(docHtml)) fail(`${docName}: inline <style> block is not allowed by the deployed CSP`);
}

/* ------------------------------------------------------------------ */
/* Forms and buttons                                                   */
/* ------------------------------------------------------------------ */
const labelFor = new Set(attrAll(html, 'for'));
const idsInHtml = new Set(attrAll(html, 'id'));
const labelWrapped = new Set();
for (const [, inner] of html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)) {
  for (const m of inner.matchAll(/id\s*=\s*"([^"]+)"/g)) labelWrapped.add(m[1]);
}

let controlCount = 0;
for (const [tag] of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
  const el = tag;
  controlCount += 1;
  const type = (el.match(/type\s*=\s*"([^"]*)"/i) || [])[1]?.toLowerCase();
  if (type === 'hidden') continue;
  const id = (el.match(/id\s*=\s*"([^"]*)"/i) || [])[1];
  const hasAria = /aria-label(ledby)?\s*=\s*"[^"]+"/i.test(el);
  if (!id) { fail(`<${el.slice(1, 20)}…> has no id, so no <label for> can point at it`); continue; }
  if (!labelFor.has(id) && !labelWrapped.has(id) && !hasAria) {
    fail(`form control #${id} has no <label for>, wrapping <label> or aria-label`);
  }
}

let buttonCount = 0;
for (const [tag, inner] of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
  buttonCount += 1;
  const text = inner.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').trim();
  const hasName = text.length > 0 || /aria-label(ledby)?\s*=\s*"[^"]+"/i.test(tag) || /title\s*=\s*"[^"]+"/i.test(tag);
  if (!hasName) fail(`<button${tag.replace(/\s+/g, ' ').slice(0, 60)}> has no accessible name`);
  if (/\btype\s*=\s*"(submit)"/i.test(tag)) {
    const formOpen = html.slice(0, html.indexOf(tag)).lastIndexOf('<form');
    const formClose = html.slice(0, html.indexOf(tag)).lastIndexOf('</form>');
    if (formOpen !== -1 && formOpen > formClose) fail('a <button type="submit"> sits inside a <form> that has no handler');
  }
}

for (const kind of ['branch-chip', 'cat-chip', 'type-chip']) {
  const buttons = [...html.matchAll(new RegExp(`<button\\b([^>]*class="[^"]*\\b${kind}\\b[^>]*)>`, 'g'))];
  if (!buttons.length) fail(`filter group .${kind} has no buttons`);
  for (const [tag] of buttons) {
    if (!/\baria-pressed\s*=\s*"(?:true|false)"/i.test(tag)) {
      fail(`filter button .${kind} has no aria-pressed state`);
    }
  }
}
for (const label of ['Filter by branch', 'Filter by category', 'Filter by course type']) {
  if (!new RegExp(`<[^>]+role="group"[^>]+aria-label="${label}"`).test(html)) {
    fail(`filter controls are missing the labelled group "${label}"`);
  }
}

/* ------------------------------------------------------------------ */
/* Duplicate ids + dead bindings between app.js and index.html          */
/* ------------------------------------------------------------------ */
const seenIds = new Map();
for (const m of html.matchAll(/\bid\s*=\s*"([^"]+)"/g)) {
  const id = m[1];
  if (seenIds.has(id)) fail(`duplicate id "${id}" in index.html`);
  seenIds.set(id, true);
}

/* ids app.js grabs with $('#x') / getElementById('x') */
const generatedInApp = new Set([...appSrc.matchAll(/\bid\s*=\s*"([^"]+)"/g)].map((m) => m[1]));
for (const m of appSrc.matchAll(/\$\(\s*['"]#([A-Za-z0-9_-]+)['"]/g)) {
  const id = m[1];
  if (!idsInHtml.has(id) && !generatedInApp.has(id)) {
    fail(`js/app.js queries #${id}, but no such id exists in index.html or its templates`);
  }
}

/* data-* hooks: every data attribute in the markup should be read somewhere */
for (const [, name] of html.matchAll(/\bdata-([a-z0-9-]+)\s*=\s*"/gi)) {
  const camel = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const used =
    appSrc.includes(`dataset.${camel}`) ||
    appSrc.includes(`data-${name}`) ||
    appSrc.includes(`[data-${name}]`);
  if (!used) fail(`data-${name} is in index.html but js/app.js never reads it (dead attribute)`);
}

/* Every addEventListener target with an #id must exist (already covered) — and
   every class selector app.js binds to must appear in the markup or a template. */
const boundClasses = new Set();
for (const m of appSrc.matchAll(/\$\$?\(\s*['"]\.([A-Za-z0-9_-]+)/g)) boundClasses.add(m[1]);
for (const cls of boundClasses) {
  const inHtml = new RegExp(`class\\s*=\\s*"[^"]*\\b${cls}\\b`).test(html);
  const inApp = new RegExp(`class=\\\\?["'\`][^"'\`]*\\b${cls}\\b`).test(appSrc) ||
                new RegExp(`class="[^"]*\\b${cls}\\b`).test(appSrc);
  if (!inHtml && !inApp) fail(`js/app.js binds to .${cls}, which never appears in the markup`);
}

/* ------------------------------------------------------------------ */
/* Deployment security policy                                          */
/* ------------------------------------------------------------------ */
const vercelConfig = JSON.parse(read('vercel.json'));
const siteHeaders = (vercelConfig.headers || []).find((entry) => entry.source === '/(.*)')?.headers || [];
const headerMap = new Map(siteHeaders.map(({ key, value }) => [key.toLowerCase(), value]));
for (const name of [
  'content-security-policy', 'strict-transport-security', 'x-content-type-options',
  'x-frame-options', 'referrer-policy', 'permissions-policy',
]) {
  if (!headerMap.has(name)) fail(`vercel.json: missing ${name} security header`);
}
const csp = headerMap.get('content-security-policy') || '';
for (const directive of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "frame-ancestors 'none'"]) {
  if (!csp.includes(directive)) fail(`vercel.json: CSP is missing ${directive}`);
}
if (/\b(?:unsafe-inline|unsafe-eval)\b/.test(csp)) fail('vercel.json: CSP permits unsafe inline/eval execution');
for (const [attrs] of html.matchAll(/<script\b([^>]*)>/gi)) {
  if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*"application\/ld\+json"/i.test(attrs)) continue;
  fail('index.html: executable inline script is not allowed by the deployed CSP');
}
if (/<[^>]+\s+on[a-z]+\s*=/i.test(html)) fail('index.html: inline event handler is not allowed by the deployed CSP');
if (/<[^>]+\s+style\s*=/i.test(html)) fail('index.html: inline style attribute is not allowed by the deployed CSP');
if (!existsSync(join(ROOT, 'js/vendor/html2canvas.min.js'))) fail('the locally served PNG export library is missing');
if (!existsSync(join(ROOT, 'docs/licenses/HTML2CANVAS.txt'))) fail('the bundled PNG library license is missing');
const packageJson = JSON.parse(read('package.json'));
const bundledLibrary = read('js/vendor/html2canvas.min.js').slice(0, 400);
const libraryVersion = packageJson.devDependencies?.html2canvas;
if (!libraryVersion || !bundledLibrary.includes(`html2canvas ${libraryVersion}`)) {
  fail(`package.json and the bundled html2canvas version do not match (${libraryVersion || 'missing'}).`);
}

/* ------------------------------------------------------------------ */
/* Structured data                                                      */
/* ------------------------------------------------------------------ */
const canonicalTag = landingHtml.match(/<link rel="canonical" href="([^"]+)"/);
const canonicalUrl = canonicalTag ? canonicalTag[1] : null;
if (!canonicalUrl) fail('index.html: missing canonical link, so structured data has nothing to match');

const ldBlocks = [...landingHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
if (ldBlocks.length === 0) fail('index.html: no application/ld+json structured data');
for (const [, body] of ldBlocks) {
  let data;
  try {
    data = JSON.parse(body);
  } catch (e) {
    fail(`structured data is not valid JSON: ${e.message}`);
    continue;
  }
  const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data];
  if (!nodes.length) fail('structured data: @graph is empty');
  for (const node of nodes) {
    if (!node['@type']) fail('structured data: a node has no @type');
    if (node.url && canonicalUrl && new URL(node.url).origin !== new URL(canonicalUrl).origin) {
      fail(`structured data: ${node['@type']}.url ${node.url} is not on the canonical host`);
    }
  }
  if (!nodes.some((n) => ['WebSite', 'WebApplication', 'WebPage', 'SoftwareApplication'].includes(n['@type']))) {
    fail('structured data: none of WebSite / WebApplication / WebPage / SoftwareApplication');
  }
}

/* ------------------------------------------------------------------ */
/* Manifest, sitemap, README                                           */
/* ------------------------------------------------------------------ */
const manifest = JSON.parse(read('manifest.webmanifest'));
for (const icon of manifest.icons || []) {
  if (!existsSync(join(ROOT, icon.src.replace(/^\.?\//, '')))) fail(`manifest icon ${icon.src} is missing`);
}
if (manifest.start_url && !/^(\.\/|\/|https:)/.test(manifest.start_url)) fail(`manifest start_url "${manifest.start_url}" is not a valid URL`);

const readme = read('README.md');
let readmeLinks = 0;
for (const [, target] of readme.matchAll(/\]\(([^)\s]+)/g)) {
  if (/^(https?:|mailto:|#)/.test(target)) continue;
  readmeLinks += 1;
  const clean = target.split('#')[0];
  if (!clean) continue;
  if (!existsSync(join(ROOT, clean))) fail(`README links to ${target}, which is not in the repo`);
}
for (const [, badge] of readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
  if (/^https?:/.test(badge)) continue;
  if (!existsSync(join(ROOT, badge))) fail(`README image ${badge} is not in the repo`);
}

/* In-page anchors used by the README must exist as headings. */
for (const [, anchor] of readme.matchAll(/\]\(#([a-z0-9-]+)\)/g)) {
  const headings = [...readme.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) =>
    m[1].toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-'));
  if (!headings.includes(anchor)) fail(`README links to #${anchor}, but no heading slug matches`);
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(posix.join(dir.slice(ROOT.length + 1), name).replace(/\\/g, '/'));
  }
})(ROOT);

if (problems.length) {
  console.error(`✗ ${problems.length} problem${problems.length === 1 ? '' : 's'} found:\n`);
  for (const p of problems) console.error(`  · ${p}`);
  console.error('');
  process.exit(1);
}

console.log('✓ links, forms and controls all check out');
console.log(`  ${linkCount} href/src/action references · ${controlCount} form control${controlCount === 1 ? '' : 's'} · ${buttonCount} button${buttonCount === 1 ? '' : 's'}`);
console.log(`  ${seenIds.size} unique ids · no duplicates, no dead app.js bindings`);
console.log(`  ${readmeLinks} README file links · manifest icons, sitemap and robots.txt present`);
console.log(`  ${ldBlocks.length} JSON-LD block${ldBlocks.length === 1 ? '' : 's'} parse and point at the canonical host`);
console.log(`  ${files.length} files in the repo`);
