/**
 * FFCS Planner — Landing Page interactions & shared theme sync
 */
'use strict';

(function () {
  const THEME_KEY = 'winterPlannerTheme';
  const THEME_META = { light: '#f7f5f0', dark: '#141415' };

  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = theme;
    const btn = document.getElementById('theme-toggle');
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
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {
      saved = null;
    }
    // Light mode by default; only restore dark if the user opted in.
    applyTheme(saved === 'dark' ? 'dark' : 'light');

    const btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {
          /* private mode */
        }
      });
    }
  }

  function initFaq() {
    document.querySelectorAll('.faq-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const item = trigger.closest('.faq-item');
        if (!item) return;
        const isOpen = item.classList.toggle('is-open');
        trigger.setAttribute('aria-expanded', String(isOpen));
      });
    });
  }

  function initReveals() {
    const heroGrid = document.getElementById('hero-grid');
    if (heroGrid) {
      requestAnimationFrame(() => heroGrid.classList.add('is-drawn'));
    }

    const revealEls = document.querySelectorAll('.reveal-el');
    const footerGrid = document.getElementById('footer-grid');

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            if (entry.target === footerGrid) {
              footerGrid.classList.add('is-drawn');
            } else {
              entry.target.classList.add('is-visible');
            }
            obs.unobserve(entry.target);
          });
        },
        { threshold: 0.15 }
      );

      revealEls.forEach((el) => observer.observe(el));
      if (footerGrid) observer.observe(footerGrid);
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
      if (footerGrid) footerGrid.classList.add('is-drawn');
    }
  }

  function boot() {
    initTheme();
    initFaq();
    initReveals();
    const yearEl = document.getElementById('footer-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
