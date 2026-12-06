// Long explanations show one line; a tap opens them (build 181, Matteo, 6 Dec 2026: "How can you reduce the verbosity overall in
// the app?", then "All 5": one line, the rest on a tap). Before: two lines from 140 characters, with "more" on a line of its own.
// Now from 80 characters: the first line ends in "…" and a small "more" at its right end, on the same line (drawn by the style). What was opened stays
// open while the app runs, even when the screen is drawn again (the trading tab every 5 seconds). The whole text stays in the page.
(function () {
  'use strict';
  // .ab-fin-n: the asset page's own explanations; .ta-note: the Analysis part's footnotes; .ch-compare-how: how a comparison is drawn
  const SEL = '.g-hint, .av-note, .tc-foot, .rot-foot, .sr-note, .g-sub, .sc-how p, .g-card > .g-line.g-muted, .ab-fin-n, .ta-note, .ch-compare-how, .lb-note, .fold-me';
  const LIM = 80, opened = new Set(), key = (t) => t.slice(0, 90);
  function fold(e) {
    e.dataset.fold = '1';
    const t = (e.textContent || '').trim();
    if (t.length <= LIM || e.closest('button, summary, .is-prose') || e.querySelector('button, input, select, textarea, details, canvas, svg')) return;
    // "more" and "less" are drawn by the style sheet (::after), so the element's own text stays its text (the checks and a screen
    // reader read it whole); the element itself is the control: a tap or Enter opens and closes it, a tap on a link inside follows it
    const k = key(t);
    const set = (open) => { e.classList.toggle('fold', !open); e.classList.toggle('is-unfold', open); e.setAttribute('aria-expanded', String(open)); if (open) opened.add(k); else opened.delete(k); };
    e.tabIndex = 0;
    e.addEventListener('click', (ev) => { if (!ev.target.closest('a, .sr-asset')) set(e.classList.contains('fold')); });
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); set(e.classList.contains('fold')); } });
    set(opened.has(k));
  }
  let soon = 0;
  const run = () => { soon = 0; for (const e of document.querySelectorAll(SEL)) if (!e.dataset.fold) fold(e); };
  const obs = new MutationObserver(() => { if (!soon) soon = requestAnimationFrame(run); });
  const start = () => { run(); obs.observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
