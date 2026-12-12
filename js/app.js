/**
 * FFCS Planner — Fall Semester Course & Timetable Planner (2nd & 3rd Year)
 */
'use strict';

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */
const YEAR_META = {
  '2': { label: '2nd Year', storageKey: 'ffcs-fall-y2-v1', legacyKeys: ['winter26-planner-v4', 'winter26-planner-v2'] },
  '3': { label: '3rd Year', storageKey: 'ffcs-fall-y3-v1', legacyKeys: [] },
};
let currentYear = new URLSearchParams(location.search).get('year') === '3' ? '3' : '2';
let storageAvailable = true;
let storageWarningShown = false;
let booted = false;
let selected = loadState();   // sectionKey -> normalised selection
let view = 'courses';         // courses | timetable
let filters = { q: '', branch: 'all', cat: 'all', type: 'all' };
const expandedCourses = new Set();
const SECTION_PREVIEW_LIMIT = 4;

function activeCourses() {
  return (typeof COURSES_BY_YEAR !== 'undefined' && COURSES_BY_YEAR[currentYear]) || COURSES;
}

// Keep short cards together and place MGT1040 / STS2011 after the
// embedded theory+lab courses instead of leaving large blank grid tracks.
// The four Common courses come first (they apply to every branch), then the
// branch courses; short cards stay together so no grid track is left blank.
const COURSE_DISPLAY_ORDER = [
  'MAT1010', 'STS2011', 'MGT1040', 'CSE1022',
  'MEC4003', 'MEC3002', 'MEC2018', 'MEC2005',
  'ECE2003', 'ECE2006', 'ECE2017', 'ECE3005', 'ECE2015', 'ECE2016',
  'CSE1005', 'CSE1006', 'CSE1007', 'CSE1021', 'CSE2007', 'CSE2008', 'CSE3008',
  'CSE3001', 'CSE3002', 'SWE2004', 'SWE3001', 'SWE2006',
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Accent colours for course cards. Deliberately no red, rose or pink: on a
// planner a red card reads as an error flag, not as a subject colour.
const PALETTE = [
  '#1d4ed8', '#0369a1', '#0f766e', '#b45309', '#4338ca', '#6d28d9',
  '#15803d', '#0e7490', '#9a3412', '#1e40af', '#3f6212', '#7e22ce',
  '#115e59', '#0284c7', '#92400e', '#3730a3',
];
const DAY_LABELS = { TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat' };
const ICONS = {
  check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  warn: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  print: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  fileText: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  upload: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  image: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
};
function colorIndexFor(code) {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return h % PALETTE.length;
}
function colorFor(code) { return PALETTE[colorIndexFor(code)]; }
function colorClass(code) { return `color-${colorIndexFor(code)}`; }
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function sectionKey(course, section) {
  return course.code + '::' + section.code + '::' + section.venue;
}
/** The single active selection for a course component ('theory' | 'lab').
 *  Each course may hold at most one theory slot and one lab slot. */
function selectedOfType(courseCode, type) {
  for (const key in selected) {
    if (selected[key].courseCode === courseCode && selected[key].type === type) {
      return { key, sel: selected[key] };
    }
  }
  return null;
}

/** First non-clashing section for a missing component ('theory' | 'lab'). */
function findFirstValidSection(course, type) {
  const candidates = course.sections.filter(s => s.type === type);
  for (const sec of candidates) {
    const probe = {
      ...selected,
      __probe: { courseCode: course.code, sectionCode: sec.code, type: sec.type },
    };
    const clashes = PlannerCore.findConflicts(probe, s => sessionsFor(s.sectionCode, s.type));
    if (!clashes.__probe || clashes.__probe.length === 0) return sec;
  }
  return null;
}

/** Next component a course still needs — one theory slot, one lab slot. */
function nextMissingSection(course) {
  if (!selectedOfType(course.code, 'theory')) {
    const theory = course.sections.find(s => s.type === 'theory');
    if (theory) return { label: 'theory', section: findFirstValidSection(course, 'theory') };
  }
  if (!selectedOfType(course.code, 'lab')) {
    const lab = course.sections.find(s => s.type === 'lab');
    if (lab) return { label: 'lab', section: findFirstValidSection(course, 'lab') };
  }
  return null;
}

function loadState() {
  const meta = YEAR_META[currentYear] || YEAR_META['2'];
  try {
    const primary = localStorage.getItem(meta.storageKey);
    if (primary) return JSON.parse(primary);
    for (const key of meta.legacyKeys) {
      const legacy = localStorage.getItem(key);
      if (legacy) return JSON.parse(legacy);
    }
    return {};
  } catch (e) {
    storageAvailable = false;
    return {};
  }
}
function saveState() {
  if (!storageAvailable) return false;
  const meta = YEAR_META[currentYear] || YEAR_META['2'];
  try {
    if (!PlannerCore.safeWrite(localStorage, meta.storageKey, selected)) throw new Error('storage write failed');
    return true;
  } catch (e) {
    storageAvailable = false;
    if (booted && !storageWarningShown) {
      storageWarningShown = true;
      toast('Your browser blocked saving. This plan will stay only until you close or reload this page.', 'error');
    }
    return false;
  }
}

/** Rebuild saved selections from the current catalogue. */
function normaliseSavedSelections() {
  const clean = {};
  const filled = new Set();   // "COURSE::type" that already has its one slot
  const catalog = activeCourses();
  for (const saved of Object.values(selected)) {
    if (!saved || typeof saved !== 'object') continue;
    const course = catalog.find(c => c.code === saved.courseCode);
    if (!course) continue;
    const section = course.sections.find(sec =>
      sec.code === saved.sectionCode &&
      sec.venue === saved.venue &&
      sec.type === saved.type
    );
    if (!section) continue;
    // One theory slot + one lab slot per course: drop any extra saved slot.
    const slot = course.code + '::' + section.type;
    if (filled.has(slot)) continue;
    filled.add(slot);
    const key = sectionKey(course, section);
    clean[key] = {
      courseCode: course.code,
      courseName: course.name,
      sectionCode: section.code,
      venue: section.venue,
      faculty: section.faculty,
      type: section.type,
      credits: sectionCredits(course, section.type),
      color: colorFor(course.code),
    };
  }
  selected = clean;
}

/* ------------------------------------------------------------------ */
/* Section order                                                       */
/* ------------------------------------------------------------------ */
// Every card lists its slots in a predictable order: theory slots
// alphabetically (A1+TA1 → B2+TB2 → C1+TC1 → F2+TFF2) and lab slots by their
// first number, so L1+L2 comes before L3+L4 and L11+L12 sits after L7+L8.
// Theory rows always lead, then the labs, each group in that order.
const LAB_START = /^L(\d+)/;
const labNumber = (code) => {
  const m = LAB_START.exec(code);
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
};

function compareSections(a, b) {
  if (a.type !== b.type) return a.type === 'lab' ? 1 : -1;
  if (a.type === 'lab') {
    const byNumber = labNumber(a.code) - labNumber(b.code);
    if (byNumber) return byNumber;
  }
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  // same slot: read the instructors alphabetically, then by room
  if (a.faculty !== b.faculty) return a.faculty < b.faculty ? -1 : 1;
  if (a.venue !== b.venue) return a.venue < b.venue ? -1 : 1;
  return 0;
}

// The PDFs list slots by seat availability; the cards read better by slot.
function sortSections() {
  const seen = new Set();
  const pools = typeof COURSES_BY_YEAR !== 'undefined' ? Object.values(COURSES_BY_YEAR) : [COURSES];
  for (const pool of pools) {
    if (seen.has(pool)) continue;
    seen.add(pool);
    for (const course of pool) course.sections.sort(compareSections);
  }
}

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */
function sessionsFor(code, type) {
  return PlannerCore.sessionsFor(code, type, {
    days: DAYS,
    theorySlots: THEORY_SLOTS,
    labSlots: LAB_SLOTS,
    theoryTimes: SLOT_THEORY_TIMES,
    labTimes: SLOT_LAB_TIMES,
  });
}
function rowOf(session) {
  return session.type === 'lab' ? LAB_ROW[session.idx] : THEORY_ROW[session.idx];
}
function durationMin(timeStr) {
  const m = timeStr.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
  if (!m) return 50;
  return (+m[3] * 60 + +m[4]) - (+m[1] * 60 + +m[2]);
}
function sectionCredits(course, type) {
  if (type === 'lab') return course.labCredits ?? 1;
  // MGT1040 is ETP: its project component has no separate lab/slot row.
  if (course.projectCredits) return (course.theoryCredits || 0) + course.projectCredits;
  return course.theoryCredits ?? course.credits;
}
function totals() {
  let credits = 0, sessions = 0, minutes = 0;
  for (const k in selected) {
    const s = selected[k];
    credits += s.credits;
    const secs = sessionsFor(s.sectionCode, s.type);
    sessions += secs.length;
    minutes += secs.reduce((a, b) => a + durationMin(b.time), 0);
  }
  return { credits, sessions, hours: Math.round((minutes / 60) * 10) / 10 };
}
/**
 * Detect clashes between selected sections. Returns every conflicting pair as
 * sectionKey -> [{ with, clashes }], so multiple overlaps are not overwritten.
 */
function findConflicts() {
  return PlannerCore.findConflicts(selected, s => sessionsFor(s.sectionCode, s.type));
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */
function toast(msg, kind = 'success', action = null) {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  const icon = kind === 'error' ? ICONS.warn : kind === 'info' ? ICONS.info : ICONS.check;
  el.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-msg">${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-action';
    b.textContent = action.label;
    b.addEventListener('click', () => { action.onClick(); dismiss(); });
    el.appendChild(b);
  }
  $('#toasts').appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  let gone = false;
  function dismiss() {
    if (gone) return; gone = true;
    el.classList.remove('show');
    setTimeout(() => el.remove(), 350);
  }
  setTimeout(dismiss, action ? 6000 : 2800);
}

/* ------------------------------------------------------------------ */
/* Confirm dialog (in-page — native confirm() is blocked in sandboxes) */
/* ------------------------------------------------------------------ */
let closeActiveDialog = null;
function confirmDialog({ title, body, ok = 'Yes, clear all' }) {
  if (closeActiveDialog) closeActiveDialog(false);   // only one dialog at a time
  return new Promise(resolve => {
    const returnFocus = document.activeElement;
    const modal = $('#modal');
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = body;
    $('#modal-ok').textContent = ok;
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('show'));
    $('#modal-ok').focus();
    function close(result) {
      if (closeActiveDialog !== close) return;
      closeActiveDialog = null;
      modal.classList.remove('show');
      setTimeout(() => {
        if (!closeActiveDialog) {
          modal.hidden = true;
          if (returnFocus && returnFocus.isConnected) returnFocus.focus();
        }
      }, 200);
      $('#modal-ok').removeEventListener('click', onOk);
      $('#modal-cancel').removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    }
    closeActiveDialog = close;
    const onOk = () => close(true);
    const onCancel = () => close(false);
    const onBackdrop = e => { if (e.target === modal) close(false); };
    const onKey = e => {
      if (e.key === 'Escape') { close(false); return; }
      if (e.key === 'Tab') {
        const controls = [$('#modal-cancel'), $('#modal-ok')];
        const current = controls.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (current <= 0 ? controls.length - 1 : current - 1)
          : (current === controls.length - 1 ? 0 : current + 1);
        e.preventDefault();
        controls[next].focus();
      }
    };
    $('#modal-ok').addEventListener('click', onOk);
    $('#modal-cancel').addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
  });
}

/* ------------------------------------------------------------------ */
/* Clearing                                                            */
/* ------------------------------------------------------------------ */
function refreshAll() {
  saveState();
  renderHeader();
  renderMiniWeek();
  renderSelections();
  renderCourses();
  // The timetable is a 200+ cell table in a hidden section — only pay for it
  // when that view is actually on screen.
  if (view === 'timetable') renderTimetable();
}
/**
 * Remove selections matching `pred` (default: everything) after confirmation.
 * Offers a 6-second Undo.
 */
async function clearSelections(pred = () => true, what = 'whole timetable') {
  const keys = Object.keys(selected).filter(k => pred(selected[k]));
  if (keys.length === 0) {
    toast('Nothing to clear', 'info');
    return;
  }
  const credits = keys.reduce((a, k) => a + selected[k].credits, 0);
  const courses = new Set(keys.map(k => selected[k].courseCode)).size;
  const yes = await confirmDialog({
    title: `Clear ${what}?`,
    body: `This removes <b>${keys.length} section${keys.length > 1 ? 's' : ''}</b> across
           <b>${courses} course${courses > 1 ? 's' : ''}</b> (${credits} credits) from your timetable.
           You can undo right after.`,
    ok: what === 'whole timetable' ? 'Yes, clear all' : `Yes, clear ${what}`,
  });
  if (!yes) return;
  const snapshot = { ...selected };
  for (const k of keys) delete selected[k];
  refreshAll();
  toast(`Cleared ${keys.length} section${keys.length > 1 ? 's' : ''}`, 'info', {
    label: 'Undo',
    onClick: () => { selected = snapshot; refreshAll(); toast('Timetable restored'); },
  });
}
function removeOne(key) {
  const s = selected[key];
  if (!s) return;
  delete selected[key];
  refreshAll();
  toast(`Removed ${s.courseCode} · ${s.sectionCode}`, 'info', {
    label: 'Undo',
    onClick: () => { selected[key] = s; refreshAll(); },
  });
}

/* ------------------------------------------------------------------ */
/* Header / navigation                                                 */
/* ------------------------------------------------------------------ */
function renderHeader() {
  const t = totals();
  const picked = Object.keys(selected).length;
  $('#credit-pill').textContent = t.credits > 0
    ? `${t.credits} cr · ${picked} section${picked === 1 ? '' : 's'}`
    : '';
  $('#credit-pill').classList.toggle('show', t.credits > 0);
  $('#hdr-clear').classList.toggle('show', picked > 0);
  $$('.nav-tab').forEach(tab => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
}

function slotHourBucket(timeStr) {
  const parsed = PlannerCore.parseTime(timeStr);
  if (!parsed) return -1;
  // Use midpoint hour so 09:50–10:40 labs land in the 10:00 column instead of colliding with 09:00 theory.
  const midHour = Math.floor(((parsed.start + parsed.end) / 2) / 60);
  if (midHour >= 8 && midHour <= 12) return midHour - 8;       // 0..4 morning
  if (midHour === 13) return 4;                                 // 12:40–13:30 lab
  if (midHour >= 14 && midHour <= 18) return 5 + (midHour - 14); // 5..9 afternoon
  if (midHour >= 19) return 9;                                  // 18:50–19:30 lab
  return -1;
}

function renderMiniWeek() {
  const grid = $('#mini-week-grid');
  const sub = $('#mini-week-sub');
  if (!grid || !sub) return;

  const t = totals();
  const nCourses = new Set(Object.values(selected).map(s => s.courseCode)).size;
  sub.textContent = nCourses > 0
    ? `${nCourses} ${nCourses === 1 ? 'course' : 'courses'} · ${t.credits} cr · ${t.sessions} sessions/wk`
    : 'Tue–Sat · 08:00–19:10 · Empty plan';

  const cellMap = {};
  for (const s of Object.values(selected)) {
    for (const sess of sessionsFor(s.sectionCode, s.type)) {
      const bucket = slotHourBucket(sess.time);
      if (bucket < 0) continue;
      const key = `${sess.day}|${bucket}`;
      (cellMap[key] ||= []).push({ ...s, slot: sess.slot, time: sess.time });
    }
  }

  const axis = `
    <div class="mini-axis" aria-hidden="true">
      <span></span>
      <span>08</span><span>09</span><span>10</span><span>11</span><span>12</span>
      <span></span>
      <span>14</span><span>15</span><span>16</span><span>17</span><span>18</span>
    </div>`;

  const renderSlotCell = (day, bucket) => {
    const hits = cellMap[`${day}|${bucket}`];
    if (!hits || !hits.length) return '<div class="mini-slot" aria-hidden="true"></div>';
    const primary = hits[0];
    const label = hits.map(h => h.slot).join('/');
    const tip = hits.map(h => `${h.courseCode} · ${h.slot} · ${h.time} · ${h.venue}`).join(' | ');
    return `<div class="mini-slot is-filled ${colorClass(primary.courseCode)}" title="${esc(tip)}">${esc(label)}</div>`;
  };

  const rows = DAYS.map(day => {
    const am = [0, 1, 2, 3, 4].map(b => renderSlotCell(day, b)).join('');
    const pm = [5, 6, 7, 8, 9].map(b => renderSlotCell(day, b)).join('');
    return `
      <div class="mini-day-row">
        <span class="mini-day-label">${esc(DAY_LABELS[day] || day)}</span>
        ${am}
        <span class="mini-lunch-gap" aria-hidden="true"></span>
        ${pm}
      </div>`;
  }).join('');

  grid.innerHTML = axis + rows;
}

/* ------------------------------------------------------------------ */
/* Courses view                                                        */
/* ------------------------------------------------------------------ */
// A course normally belongs to one branch group; `also` lists the extra lists
// it appears on (a course on both the MIS and the MIC registration list).
const branchesOf = (course) => [course.branch, ...(course.also || [])];

function branchBadges(course) {
  return branchesOf(course).map((b, i) => {
    const alt = i > 0 ? ' is-alt' : '';
    const hint = i > 0 ? ` title="Also on the ${esc(b)} list"` : '';
    return `<span class="branch-badge branch-${esc(b)}${alt}"${hint}>${esc(b)}</span>`;
  }).join('');
}

function renderCourses() {
  const catalog = activeCourses();
  const q = filters.q.trim().toLowerCase();
  const list = catalog.filter(c => {
    if (filters.branch !== 'all' && !branchesOf(c).includes(filters.branch)) return false;
    if (filters.cat !== 'all' && c.category !== filters.cat) return false;
    if (filters.type !== 'all' && c.type !== filters.type) return false;
    // Search covers the course code, the title, every instructor on the course
    // and every room it uses, so "dhara" or "CB-216" both find their courses.
    if (q && !(
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.faculty.some(f => f.toLowerCase().includes(q)) ||
      c.sections.some(s => s.venue.toLowerCase().includes(q))
    )) return false;
    return true;
  }).sort((a, b) => COURSE_DISPLAY_ORDER.indexOf(a.code) - COURSE_DISPLAY_ORDER.indexOf(b.code));

  const meta = $('#catalogue-meta');
  const isFiltered = !!(q || filters.branch !== 'all' || filters.cat !== 'all' || filters.type !== 'all');
  if (meta) {
    meta.innerHTML = `
      <span>Showing <b>${list.length}</b> of ${catalog.length} courses</span>
      ${isFiltered ? `<button class="btn-reset-filters" id="reset-filters" type="button">Reset filters</button>` : ''}`;
    const resetBtn = $('#reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        filters = { q: '', branch: 'all', cat: 'all', type: 'all' };
        $('#search-input').value = '';
        $$('.branch-chip').forEach(c => {
          const on = c.dataset.branch === 'all';
          c.classList.toggle('active', on);
          c.setAttribute('aria-pressed', String(on));
        });
        $$('.cat-chip').forEach(c => {
          const on = c.dataset.cat === 'all';
          c.classList.toggle('active', on);
          c.setAttribute('aria-pressed', String(on));
        });
        $$('.type-chip').forEach(c => {
          const on = c.dataset.type === 'all';
          c.classList.toggle('active', on);
          c.setAttribute('aria-pressed', String(on));
        });
        renderCourses();
      });
    }
  }

  const grid = $('#course-grid');
  grid.innerHTML = list.length
    ? list.map(cardHTML).join('')
    : `<div class="empty-card">No courses match the active filters</div>`;

  $$('#course-grid [data-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const course = catalog.find(c => c.code === btn.dataset.code);
      const section = course.sections.find(s => s.code === btn.dataset.slot && s.venue === btn.dataset.venue);
      toggleSection(course, section, btn);
    });
  });
  $$('#course-grid [data-register]').forEach(btn => {
    btn.addEventListener('click', () => {
      const course = catalog.find(c => c.code === btn.dataset.register);
      const missing = nextMissingSection(course);
      if (!missing) return;
      if (missing.section) {
        toggleSection(course, missing.section);
      } else {
        expandedCourses.add(course.code);
        renderCourses();
        toast(`No clash-free ${missing.label} slots remain for ${course.code} — review all options below`, 'info');
      }
    });
  });
  $$('#course-grid [data-expand]').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.expand;
      if (expandedCourses.has(code)) expandedCourses.delete(code);
      else expandedCourses.add(code);
      renderCourses();
    });
  });

  // hero stats
  const totalSections = catalog.reduce((a, c) => a + c.sections.length, 0);
  $('#hero-stats').innerHTML = `
    <div class="hero-stat"><b>${catalog.length}</b><span>courses</span></div>
    <div class="hero-stat"><b>${totalSections}</b><span>sections</span></div>
    <div class="hero-stat"><b>Tue–Sat</b><span>class days</span></div>
    <div class="hero-stat"><b>${catalog.filter(c => c.credits === 4).length}</b><span>4-credit courses</span></div>`;
}

function cardHTML(course) {
  const expanded = expandedCourses.has(course.code);
  const previewSections = course.sections.slice(0, SECTION_PREVIEW_LIMIT);
  const extraSelected = expanded
    ? []
    : course.sections.slice(SECTION_PREVIEW_LIMIT).filter(sec => !!selected[sectionKey(course, sec)]);
  const visibleSections = expanded
    ? course.sections
    : [...previewSections, ...extraSelected];
  const hiddenCount = course.sections.length - previewSections.length - extraSelected.length;
  const theoryPick = selectedOfType(course.code, 'theory');
  const labPick = selectedOfType(course.code, 'lab');
  const sections = visibleSections.map(sec => {
    const key = sectionKey(course, sec);
    const isOn = !!selected[key];
    // Only one theory + one lab per course, so a second pick swaps the first.
    const current = sec.type === 'lab' ? labPick : theoryPick;
    const willSwap = !isOn && !!current;
    const sess = sessionsFor(sec.code, sec.type);
    const days = [...new Set(sess.map(s => DAY_LABELS[s.day] || s.day))].join(' · ');
    return `
      <div class="section-row ${isOn ? 'selected' : ''} ${colorClass(course.code)}">
        <span class="slot-code">${esc(sec.code)}</span>
        <span class="slot-type ${sec.type}">${sec.type === 'lab' ? 'Lab' : 'T'}</span>
        <span class="venue">${esc(sec.venue)}</span>
        ${sec.faculty ? `<span class="prof">${esc(sec.faculty)}</span>` : '<span class="prof"></span>'}
        <span class="slot-days">${esc(days)}</span>
        <button class="btn-select ${isOn ? 'on' : ''}${willSwap ? ' swap' : ''}" data-toggle
          data-code="${esc(course.code)}" data-slot="${esc(sec.code)}" data-venue="${esc(sec.venue)}"
          aria-pressed="${isOn}"
          ${willSwap ? `title="Replaces your current ${sec.type} slot ${esc(current.sel.sectionCode)}"` : ''}>
          ${isOn ? `${ICONS.check}<span>Selected</span>` : willSwap ? 'Swap' : 'Select'}<span class="sr-only"> — ${esc(isOn
            ? `remove ${course.code} ${sec.type} slot ${sec.code} at ${sec.venue}`
            : willSwap
              ? `swap ${course.code} ${sec.type} slot to ${sec.code} at ${sec.venue}, replacing ${current.sel.sectionCode}`
              : `${course.code} ${sec.type} slot ${sec.code} at ${sec.venue}`)}</span>
        </button>
      </div>`;
  }).join('');
  const missing = nextMissingSection(course);

  return `
    <article class="course-card ${colorClass(course.code)}">
      <header class="card-head">
        <div>
          <div class="code-row">
            <span class="course-dot" aria-hidden="true"></span>
            <span class="code-chip">${esc(course.code)}</span>
            <span class="cat-badge cat-${esc(course.category)}">${esc(course.category)}</span>
            ${branchBadges(course)}
          </div>
          <h3>${esc(course.name)}</h3>
        </div>
        <div class="credit-block">
          <b>${course.credits} cr</b>
          <span class="ltp">${course.labCredits
            ? `${course.theoryCredits} T + ${course.labCredits} Lab`
            : course.projectCredits
              ? `${course.theoryCredits} T + ${course.projectCredits} Proj`
              : `${course.theoryCredits} T`}</span>
        </div>
      </header>
      <div class="meta-row">
        <span>${esc(course.type)}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span class="pick-rule">${course.labCredits ? '1 theory + 1 lab' : '1 theory slot'}</span>
      </div>
      <div class="sections ${expanded ? 'expanded' : ''}">${sections}</div>
      <div class="card-foot">
        ${course.sections.length > SECTION_PREVIEW_LIMIT ? `
          <button class="btn-more" data-expand="${esc(course.code)}" aria-expanded="${expanded}">
            ${expanded ? 'Show fewer sections' : `Show ${hiddenCount} more section${hiddenCount === 1 ? '' : 's'}`}
          </button>` : ''}
        ${missing ? `<button class="btn-register" data-register="${esc(course.code)}">${missing.section ? `${ICONS.plus}<span>Add ${missing.label} section</span>` : `<span>Review ${missing.label} options</span>`}</button>` : ''}
      </div>
    </article>`;
}

function toggleSection(course, section, btn) {
  const key = sectionKey(course, section);
  if (selected[key]) {
    delete selected[key];
    toast(`Removed ${course.code} · ${section.code}`, 'info');
  } else {
    // A course can hold exactly one theory slot and one lab slot, so picking
    // another slot of the same kind swaps it out (an L31+L32 lab is one slot).
    const prev = selectedOfType(course.code, section.type);
    const restore = prev ? { key: prev.key, value: { ...prev.sel } } : null;
    if (restore) delete selected[restore.key];

    selected[key] = {
      courseCode: course.code,
      courseName: course.name,
      sectionCode: section.code,
      venue: section.venue,
      faculty: section.faculty,
      type: section.type,
      credits: sectionCredits(course, section.type),
      color: colorFor(course.code),
    };
    // Prevent clashes instead of leaving error-coloured cells in the plan.
    const clashes = findConflicts();
    const myClashes = clashes[key] || [];
    if (myClashes.length) {
      const details = myClashes.map(({ with: otherKey, clashes: times }) => {
        const other = selected[otherKey];
        const detail = times.map(c => `${c.day} ${c.slot1}/${c.slot2} · ${c.time1} ↔ ${c.time2}`).join(' · ');
        return `${other.courseCode} · ${other.sectionCode} (${detail})`;
      }).join('; ');
      delete selected[key];
      if (restore) selected[restore.key] = restore.value;   // keep the old slot
      toast(`Cannot add ${course.code} · ${section.code}: it overlaps with ${details}`, 'error');
    } else if (restore) {
      toast(`Swapped ${course.code} ${section.type} · ${restore.value.sectionCode} → ${section.code}`, 'info');
    } else {
      toast(`Added ${course.code} · ${section.code} to timetable`);
    }
  }
  saveState();
  renderHeader();
  renderMiniWeek();
  renderSelections();
  renderCourses();
  if (view === 'timetable') renderTimetable();
}

/* ------------------------------------------------------------------ */
/* Timetable view                                                      */
/* ------------------------------------------------------------------ */
const MATRIX_HEADER = {
  theoryStart: ['08:00','09:00','09:01','10:00','10:01','11:00','11:01','12:00','12:01','—','Lunch','14:00','14:01','15:00','15:01','16:00','16:01','17:00','17:01','18:00','—'],
  theoryEnd:   ['08:50','09:50','09:51','10:50','10:51','11:50','11:51','12:50','12:51','—','Lunch','14:50','14:51','15:50','15:51','16:50','16:51','17:50','17:51','18:50','—'],
  labStart:    ['08:00','08:50','08:51','09:50','09:51','10:40','10:41','11:40','11:41','12:30','Lunch','14:00','14:01','14:50','14:51','15:50','15:51','16:40','16:41','17:40','18:30'],
  labEnd:      ['08:50','09:40','09:41','10:40','10:41','11:30','11:31','12:30','12:31','13:10','Lunch','14:50','14:51','15:40','15:41','16:40','16:41','17:30','17:31','18:30','19:10'],
};

// Column-for-column transcription of the official Winter 2026–27 slot matrix.
const MATRIX_THEORY = {
  TUE: ['TFF1','A1','—','B1','—','TC1','G1','D1','—','—','Lunch','F2','—','A2','—','B2','—','TC2','G2','TDD2','—'],
  WED: ['TGG1','D1','—','F1','—','E1','SC2','B1','—','—','Lunch','D2','—','TF2','G2','E2','SC1','B2','—','TCC2','—'],
  THU: ['TEE1','C1','—','TD1','TG1','TAA1','ECS','TBB1','CLUB','—','Lunch','TE2','SE1','C2','—','TD2','TG2','A2','—','TFF2','—'],
  FRI: ['TCC1','TB1','—','TA1','—','F1','—','TE1','SD2','—','Lunch','C2','—','TB2','—','TA2','—','F2','—','TEE2','—'],
  SAT: ['TDD1','E1','SE2','C1','—','TF1','G1','A1','—','—','Lunch','D2','—','E2','SD1','TAA2','ECS','TBB2','CLUB','TGG2','—'],
};
const MATRIX_LAB = {
  TUE: ['L1','L2','—','L3','—','L4','—','L5','—','L6','Lunch','L31','—','L32','—','L33','—','L34','—','L35','L36'],
  WED: ['L7','L8','—','L9','—','L10','—','L11','—','L12','Lunch','L37','—','L38','—','L39','—','L40','—','L41','L42'],
  THU: ['L13','L14','—','L15','—','L16','—','L17','—','L18','Lunch','L43','—','L44','—','L45','—','L46','—','L47','L48'],
  FRI: ['L19','L20','—','L21','—','L22','—','L23','—','L24','Lunch','L49','—','L50','—','L51','—','L52','—','L53','L54'],
  SAT: ['L25','L26','—','L27','—','L28','—','L29','—','L30','Lunch','L55','—','L56','—','L57','—','L58','—','L59','L60'],
};

function renderTimetable() {
  const t = totals();
  const conflicts = findConflicts();
  const nCourses = new Set(Object.values(selected).map(s => s.courseCode)).size;
  const nSections = Object.keys(selected).length;

  $('#tt-stats').innerHTML = `
    <div class="tt-stat"><b>${nCourses}</b><span>${nCourses === 1 ? 'course' : 'courses'}</span></div>
    <div class="tt-stat"><b>${nSections}</b><span>${nSections === 1 ? 'section' : 'sections'}</span></div>
    <div class="tt-stat"><b>${t.credits}</b><span>${t.credits === 1 ? 'credit' : 'credits'}</span></div>
    <div class="tt-stat"><b>${t.sessions}</b><span>sessions/wk</span></div>
    <div class="tt-stat"><b>${t.hours}</b><span>hrs/week</span></div>`;

  // Index each selected class by the exact day/type/slot shown in the matrix.
  const assignments = {};
  for (const [selectionKey, s] of Object.entries(selected)) {
    for (const sess of sessionsFor(s.sectionCode, s.type)) {
      const key = `${sess.day}|${s.type}|${sess.slot}`;
      (assignments[key] ||= []).push({ ...s, selectionKey });
    }
  }

  function headerCells(values) {
    return values.map(value => `<th class="matrix-time ${value === 'Lunch' ? 'is-lunch' : ''}">${esc(value)}</th>`).join('');
  }

  function scheduleCell(day, type, slot) {
    if (slot === 'Lunch') return '<td class="matrix-cell is-lunch"><span>Lunch</span></td>';
    if (slot === '—') return '<td class="matrix-cell is-gap"><span>—</span></td>';
    const items = assignments[`${day}|${type}|${slot}`] || [];
    if (!items.length) return `<td class="matrix-cell"><span class="matrix-slot">${esc(slot)}</span></td>`;
    const hasConflict = items.some(item => (conflicts[item.selectionKey] || []).length > 0);
    const title = items.map(item => `${item.courseCode} · ${item.sectionCode} · ${item.venue}`).join(' | ');
    return `<td class="matrix-cell is-selected ${hasConflict ? 'has-overlap' : ''} ${colorClass(items[0].courseCode)}" title="${esc(title)}">
      <span class="matrix-slot">${esc(slot)}</span>
      ${items.map(item => `<span class="matrix-course"><b>${esc(item.courseCode)}</b><small>${esc(item.venue)}</small></span>`).join('')}
    </td>`;
  }

  const bodyRows = DAYS.map(day => `
    <tr>
      <th class="matrix-day" rowspan="2">${esc(DAY_LABELS[day] || day)}</th>
      <th class="matrix-kind theory-kind">Theory</th>
      ${MATRIX_THEORY[day].map(slot => scheduleCell(day, 'theory', slot)).join('')}
    </tr>
    <tr>
      <th class="matrix-kind lab-kind">Lab</th>
      ${MATRIX_LAB[day].map(slot => scheduleCell(day, 'lab', slot)).join('')}
    </tr>`).join('');

  $('#tt-grid').innerHTML = `
    ${nSections === 0 ? `<div class="matrix-empty-note">
      <span class="matrix-empty-icon">${ICONS.info}</span>
      <span><b>No sections selected yet</b> — choose sections in Courses to highlight them on the official slot matrix</span>
    </div>` : ''}
    <div class="matrix-scroll-note" aria-hidden="true">Scroll horizontally to view the full day →</div>
    <div class="schedule-wrap" id="schedule-capture">
      <table class="schedule-table" aria-label="Winter 2026–27 weekly timetable">
        <thead>
          <tr><th class="matrix-band theory-band" rowspan="2">Theory</th><th class="matrix-label">Start</th>${headerCells(MATRIX_HEADER.theoryStart)}</tr>
          <tr><th class="matrix-label">End</th>${headerCells(MATRIX_HEADER.theoryEnd)}</tr>
          <tr><th class="matrix-band lab-band" rowspan="2">Lab</th><th class="matrix-label">Start</th>${headerCells(MATRIX_HEADER.labStart)}</tr>
          <tr><th class="matrix-label">End</th>${headerCells(MATRIX_HEADER.labEnd)}</tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>`;

  const legend = Object.values(selected);
  $('#tt-legend').innerHTML = legend.length
    ? `<span class="legend-title">Selected:</span>` + legend.map(s => `
        <div class="legend-item ${colorClass(s.courseCode)}">
          <span class="legend-swatch"></span>
          <span class="legend-kind ${s.type}">${s.type === 'lab' ? 'Lab' : 'T'}</span>
          <span class="legend-code">${esc(s.courseCode)}</span>
          <span class="legend-sec">${esc(s.sectionCode)}</span>
        </div>`).join('')
    : '';

  $('#tt-toolbar').innerHTML = `
    <button class="btn-ghost sm" id="tt-save-print" title="Print or save as PDF">${ICONS.print}<span>Print / PDF</span></button>
    <button class="btn-ghost sm" id="tt-save-text" title="Download as text file">${ICONS.fileText}<span>Save text</span></button>
    <button class="btn-ghost sm" id="tt-save-backup" title="Download a restorable JSON backup">${ICONS.download}<span>Backup JSON</span></button>
    <button class="btn-ghost sm" id="tt-restore-backup" title="Restore a JSON backup from this device">${ICONS.upload}<span>Restore backup</span></button>
    <input id="tt-backup-file" type="file" accept="application/json,.json" hidden />
    <button class="btn-ghost sm" id="tt-save-img" title="Download as PNG image">${ICONS.image}<span>Save image</span></button>`;
  $('#tt-save-print').addEventListener('click', () => window.print());
  $('#tt-save-text').addEventListener('click', saveTimetableText);
  $('#tt-save-backup').addEventListener('click', downloadTimetableBackup);
  $('#tt-restore-backup').addEventListener('click', () => $('#tt-backup-file').click());
  $('#tt-backup-file').addEventListener('change', async event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try { await restoreTimetableBackup(file); }
    catch (error) { toast(error.message || 'Could not restore this backup.', 'error'); }
    event.target.value = '';
  });
  $('#tt-save-img').addEventListener('click', saveTimetableImage);
  renderSelections(conflicts);
}

/* ------------------------------------------------------------------ */
/* Save timetable                                                       */
/* ------------------------------------------------------------------ */
function saveTimetableText() {
  if (Object.keys(selected).length === 0) { toast('Nothing to save — add sections first', 'error'); return; }
  const yearLabel = (YEAR_META[currentYear] || YEAR_META['2']).label;
  const lines = [`FFCS Planner · Fall Semester (${yearLabel})`, '='.repeat(70)];
  // Header
  lines.push('');
  lines.push('Period         ' + DAYS.map(d => d.padEnd(20)).join(''));
  lines.push('-'.repeat(110));
  // Build cell map
  const cellMap = {};
  for (const k in selected) {
    const s = selected[k];
    for (const sess of sessionsFor(s.sectionCode, s.type)) {
      const r = rowOf(sess);
      const key = sess.day + '|' + r;
      cellMap[key] = {
        slot: sess.slot,
        courseCode: s.courseCode,
        venue: s.venue,
        time: sess.time,
        type: s.type,
      };
    }
  }
  // Timeline rows
  for (const r of TIMELINE) {
    if (!r.label) continue;
    const cells = DAYS.map(day => {
      const i = TIMELINE.indexOf(r);
      const key = day + '|' + i;
      const c = cellMap[key];
      if (c) {
        const slotLine = `[${c.slot}]`.padEnd(5);
        const info = `${c.courseCode} · ${c.venue}`;
        return (slotLine + info).padEnd(20);
      }
      return ' '.repeat(20);
    }).join('');
    lines.push(r.label.padEnd(13) + cells);
  }
  // Summary
  lines.push('');
  lines.push('-'.repeat(70));
  const t = totals();
  lines.push(`Courses: ${new Set(Object.values(selected).map(s => s.courseCode)).size}`);
  lines.push(`Sections: ${Object.keys(selected).length} (${t.credits} credits)`);
  lines.push(`Sessions/week: ${t.sessions}`);
  lines.push(`Hours/week: ${t.hours}`);
  lines.push('');
  lines.push('Generated: ' + new Date().toLocaleString('en-IN'));
  const text = lines.join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `FFCS_Fall_Year${currentYear}_timetable.txt`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Timetable saved as text file', 'success');
}

function downloadTimetableBackup() {
  if (Object.keys(selected).length === 0) { toast('Nothing to back up — add sections first', 'error'); return; }
  const backup = {
    format: 'vitap-ffcs-planner',
    version: 1,
    semester: 'fall-semester',
    year: currentYear,
    exportedAt: new Date().toISOString(),
    selections: Object.values(selected).map(({ courseCode, sectionCode, venue, type }) => ({ courseCode, sectionCode, venue, type })),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `FFCS_Fall_Year${currentYear}_timetable_backup.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Timetable backup downloaded');
}

async function restoreTimetableBackup(file) {
  if (file.size > 64 * 1024) throw new Error('Backup file is too large (maximum 64 KB).');
  const backup = JSON.parse(await file.text());
  const entries = PlannerCore.validateBackup(backup, activeCourses());
  const restored = {};
  for (const { course, section } of entries) {
    restored[sectionKey(course, section)] = {
      courseCode: course.code,
      courseName: course.name,
      sectionCode: section.code,
      venue: section.venue,
      faculty: section.faculty,
      type: section.type,
      credits: sectionCredits(course, section.type),
      color: colorFor(course.code),
    };
  }
  const overlaps = PlannerCore.findConflicts(restored, s => sessionsFor(s.sectionCode, s.type));
  if (Object.keys(overlaps).length) throw new Error('This backup contains timetable clashes; your current plan was not changed.');
  if (Object.keys(selected).length) {
    const yes = await confirmDialog({
      title: 'Replace your current plan?',
      body: `This backup contains <b>${entries.length} section${entries.length === 1 ? '' : 's'}</b>. It will replace your current selections.`,
      ok: 'Restore backup',
    });
    if (!yes) return;
  }
  const previous = { ...selected };
  selected = restored;
  saveState();
  refreshAll();
  toast(`Restored ${entries.length} section${entries.length === 1 ? '' : 's'}`, 'success', {
    label: 'Undo',
    onClick: () => { selected = previous; refreshAll(); toast('Previous timetable restored'); },
  });
}

/* Load the locally hosted export library only when the visitor requests a PNG. */
const HTML2CANVAS_SRC = 'js/vendor/html2canvas.min.js?v=27';
let html2canvasLoading = null;

function loadHtml2canvas() {
  if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
  if (!html2canvasLoading) {
    html2canvasLoading = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = HTML2CANVAS_SRC;
      tag.async = true;
      tag.onload = () => (typeof window.html2canvas === 'function'
        ? resolve(window.html2canvas)
        : reject(new Error('html2canvas did not register')));
      tag.onerror = () => reject(new Error('html2canvas failed to load'));
      document.head.appendChild(tag);
    }).catch((error) => { html2canvasLoading = null; throw error; });
  }
  return html2canvasLoading;
}

async function saveTimetableImage() {
  if (Object.keys(selected).length === 0) { toast('Nothing to save — add sections first', 'error'); return; }
  const btn = $('#tt-save-img');
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Preparing…'; }
  const grid = $('#tt-grid');
  try {
    const h2c = await loadHtml2canvas();
    // .is-exporting re-lays the grid like paper (wide sheet, wrapped captions,
    // a border on every cell) — html2canvas never sees @media print.
    grid.classList.add('is-exporting');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const canvas = await h2c(grid, { scale: 2, backgroundColor: '#ffffff' });
    await new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) { reject(new Error('empty canvas')); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `FFCS_Fall_Year${currentYear}_timetable.png`;
        a.click();
        URL.revokeObjectURL(url);
        resolve();
      });
    });
    toast('Timetable saved as PNG image', 'success');
  } catch (e) {
    toast('Could not capture image — try Print to save a PDF', 'error');
  } finally {
    grid.classList.remove('is-exporting');
    if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = label; }
  }
}

/* ------------------------------------------------------------------ */
/* My selections panel                                                 */
/* ------------------------------------------------------------------ */
function renderSelections(conflicts = findConflicts()) {
  const entries = Object.entries(selected)
    .sort((a, b) => a[1].courseCode.localeCompare(b[1].courseCode) || a[1].type.localeCompare(b[1].type) * -1);
  const n = entries.length;
  const t = totals();
  const nTheory = entries.filter(([, s]) => s.type === 'theory').length;
  const nLab = n - nTheory;

  // clash summary banner
  const clashPairs = new Map();
  for (const [key, pairs] of Object.entries(conflicts)) {
    for (const pair of pairs) {
      const pairKey = [key, pair.with].sort().join('||');
      if (!clashPairs.has(pairKey)) clashPairs.set(pairKey, { first: key, second: pair.with, clashes: pair.clashes });
    }
  }
  const clashBanner = clashPairs.size > 0
    ? `<div class="clash-banner" id="clash-banner">
         <div class="clash-banner-icon">${ICONS.warn}</div>
         <div class="clash-banner-text">
           <b>${clashPairs.size} timetable clash${clashPairs.size > 1 ? 'es' : ''} detected</b>
           ${Array.from(clashPairs.values()).map(({ first, second, clashes: times }) => {
             const c1 = selected[first], c2 = selected[second];
             const details = times.map(c => `${c.day} ${c.time1} / ${c.time2}`).join(' · ');
             return `<div class="clash-detail">${esc(c1.courseCode)} · ${esc(c1.sectionCode)} clashes with ${esc(c2.courseCode)} · ${esc(c2.sectionCode)} — ${esc(details)}</div>`;
           }).join('')}
         </div>
       </div>`
    : '';

  $('#sel-panel').classList.toggle('empty', n === 0);
  $('#sel-sub').textContent = n
    ? `${n} section${n > 1 ? 's' : ''} · ${nTheory} theory · ${nLab} lab · ${t.credits} credits`
    : 'No sections selected yet — pick from Courses';
  $('#sel-clear-all').disabled = n === 0;
  $('#sel-clear-theory').disabled = nTheory === 0;
  $('#sel-clear-labs').disabled = nLab === 0;

  $('#sel-list').innerHTML = clashBanner + (n ? entries.map(([k, s]) => `
    <div class="sel-item ${(conflicts[k] || []).length ? 'conflict' : ''} ${colorClass(s.courseCode)}">
      <span class="sel-swatch"></span>
      <div class="sel-text">
        <div class="sel-line1">
          <b>${esc(s.courseCode)}</b>
          <span class="slot-type ${s.type}">${s.type === 'lab' ? 'Lab' : 'T'}</span>
          <span class="sel-slot">${esc(s.sectionCode)}</span>
          ${(conflicts[k] || []).length ? `<span class="sel-warn" title="${esc(conflicts[k].flatMap(pair => pair.clashes.map(c => c.day + ' ' + c.time1 + ' / ' + c.time2)).join('; '))}">Clashes with ${esc(conflicts[k].map(pair => `${selected[pair.with].courseCode} · ${selected[pair.with].sectionCode}`).join(', '))}</span>` : ''}
        </div>
        <div class="sel-line2">${esc(s.venue)} ${s.faculty ? '· ' + esc(s.faculty) : ''} · ${s.credits} cr</div>
      </div>
      <button class="sel-remove" data-remove="${esc(k)}" title="Remove this section" aria-label="Remove ${esc(s.courseCode)} ${esc(s.sectionCode)}">
        ${ICONS.x}
      </button>
    </div>`).join('') : '');

  $$('#sel-list [data-remove]').forEach(btn =>
    btn.addEventListener('click', () => removeOne(btn.dataset.remove)));
}

/* ------------------------------------------------------------------ */
/* View switching                                                       */
/* ------------------------------------------------------------------ */
const VIEWS = ['courses', 'timetable'];
/** Views are addressable: /#courses and /#timetable survive a reload,
    a bookmark or a shared link (and give crawlers real in-page targets). */
function switchView(v, { updateHash = true } = {}) {
  if (!VIEWS.includes(v)) v = 'courses';
  view = v;
  $$('.view').forEach(sec => sec.classList.toggle('active', sec.id === 'view-' + v));
  $$('.nav-tab').forEach(tab => {
    const on = tab.dataset.view === v;
    tab.classList.toggle('active', on);
    if (on) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  renderHeader();
  if (v === 'courses') renderCourses();
  if (v === 'timetable') renderTimetable();
  if (updateHash && location.hash !== '#' + v) {
    history.replaceState(null, '', '#' + v);
  }
  if (updateHash) window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */
function bindFilters() {
  $('#search-input').addEventListener('input', e => { filters.q = e.target.value; renderCourses(); });

  // "/" focuses the search field from anywhere; Escape clears it.
  document.addEventListener('keydown', e => {
    const el = e.target;
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    if (e.key === '/' && !typing) {
      e.preventDefault();
      $('#search-input').focus();
      $('#search-input').select();
    }
  });
  $('#search-input').addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.value) {
      e.stopPropagation();           // don't let Escape close a dialog too
      e.target.value = '';
      filters.q = '';
      renderCourses();
    }
  });
  $$('.branch-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      filters.branch = chip.dataset.branch;
      $$('.branch-chip').forEach(c => {
        const active = c === chip;
        c.classList.toggle('active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      renderCourses();
    });
  });
  $$('.cat-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      filters.cat = chip.dataset.cat;
      $$('.cat-chip').forEach(c => {
        const active = c === chip;
        c.classList.toggle('active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      renderCourses();
    });
  });
  $$('.type-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      filters.type = chip.dataset.type;
      $$('.type-chip').forEach(c => {
        const active = c === chip;
        c.classList.toggle('active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      renderCourses();
    });
  });
}

/* ------------------------------------------------------------------ */
/* Theme (light / dark)                                                */
/* ------------------------------------------------------------------ */
const THEME_KEY = 'winterPlannerTheme';
const THEME_META = { light: '#f7f5f0', dark: '#141415' };

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = theme;
  const btn = $('#theme-toggle');
  if (btn) {
    btn.setAttribute('aria-pressed', String(dark));
    const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? THEME_META.dark : THEME_META.light);
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', dark ? 'dark' : 'light');
}
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { saved = null; }
  // Default to light theme on first open; only restore dark if the user opted in.
  applyTheme(saved === 'dark' ? 'dark' : 'light');

  const btn = $('#theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode */ }
      toast(next === 'dark' ? 'Dark mode on' : 'Light mode on', 'info');
    });
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
function syncYearUI() {
  const meta = YEAR_META[currentYear] || YEAR_META['2'];
  $$('.year-tab').forEach(tab => {
    const active = tab.dataset.year === currentYear;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-pressed', String(active));
  });
  const brandSub = $('#brand-sub');
  if (brandSub) brandSub.textContent = `VIT-AP · Fall · ${meta.label}`;
  const eyebrow = $('#hero-eyebrow');
  if (eyebrow) eyebrow.textContent = `VIT-AP · Fall Semester FFCS · ${meta.label}`;
  const note = $('#preview-note-text');
  if (note) {
    note.textContent = `Showing sample static course data for ${meta.label}. Final Fall Semester subjects, faculty, slots, and venues will be updated once VIT-AP publishes FFCS lists.`;
  }
  const printTitle = $('#print-head-title');
  if (printTitle) printTitle.textContent = `Fall Semester (${meta.label}) · weekly timetable`;
  document.title = `FFCS Planner · ${meta.label} · VIT-AP Fall Semester`;
}

function switchYear(year) {
  const next = year === '3' ? '3' : '2';
  if (next === currentYear) return;
  currentYear = next;
  expandedCourses.clear();
  selected = loadState();
  normaliseSavedSelections();
  syncYearUI();
  refreshAll();
  const hash = location.hash || '';
  history.replaceState(null, '', `?year=${currentYear}${hash}`);
  toast(`Switched to ${YEAR_META[currentYear].label}`, 'info');
}

function boot() {
  initTheme();
  sortSections();
  bindFilters();
  normaliseSavedSelections();
  saveState();
  syncYearUI();
  renderHeader();
  renderMiniWeek();
  renderSelections();
  renderCourses();
  if (view === 'timetable') renderTimetable();
  $$('.nav-tab').forEach(tab => tab.addEventListener('click', () => switchView(tab.dataset.view)));
  $$('.year-tab').forEach(tab => tab.addEventListener('click', () => switchYear(tab.dataset.year)));
  if ($('#hero-open-tt')) $('#hero-open-tt').addEventListener('click', () => switchView('timetable'));
  if ($('#mini-week-open')) $('#mini-week-open').addEventListener('click', () => switchView('timetable'));
  window.addEventListener('hashchange', () => switchView(location.hash.replace('#', ''), { updateHash: false }));
  // Footer "Jump to" links: switch instantly, keep the href so the link works
  // without JS and is crawlable.
  $$('.footer-link').forEach(link => link.addEventListener('click', (e) => {
    const target = (link.getAttribute('href') || '').replace('#', '');
    if (!VIEWS.includes(target)) return;
    e.preventDefault();
    switchView(target);
  }));
  $('#sel-clear-all').addEventListener('click', () => clearSelections());
  $('#hdr-clear').addEventListener('click', () => clearSelections());
  $('#sel-clear-theory').addEventListener('click', () => clearSelections(s => s.type === 'theory', 'all theory sections'));
  $('#sel-clear-labs').addEventListener('click', () => clearSelections(s => s.type === 'lab', 'all lab sections'));

  // deep link: /#timetable opens the plan straight away
  const wanted = location.hash.replace('#', '');
  if (VIEWS.includes(wanted)) switchView(wanted, { updateHash: false });

  const yearEl = $('#footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Add subtle bottom shadow once scrolled past the top.
  const header = document.querySelector('.site-header');
  if (header) {
    const syncHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
  }
  booted = true;
  if (!storageAvailable && !storageWarningShown) {
    storageWarningShown = true;
    toast('Your browser blocked saving. This plan will stay only until you close or reload this page.', 'error');
  }
}
document.addEventListener('DOMContentLoaded', boot);
