// Where he is in the app, and the way back there (build 205; Matteo, 28 Dec 2026: "with automatic update of the app without needing to click reload to see
// the updated version. Same on the Gainview app on mac"). New screens, or a new Mac program, are looked for every five minutes while the app is on screen;
// the change happens by itself once nothing has been touched for ten seconds and nothing is half done (a field being filled, a line being drawn, a sheet
// this file cannot open again), and the page comes back to the same place: tab, asset, part, chart and its range, sheet, scroll.
// `where()` and `go()` are also what Jarvis's look-only door uses (sync repository: show/AGREEMENT.md). The place is kept in `sr.back` (NEW KEY, this device
// only: names and numbers of what is on screen, never typed text). Five minutes, not less: GitHub allows 60 unsigned requests an hour for one address, and
// the phone, the Mac and the iPhone share it at home.
(function () {
  'use strict';
  const KEY = 'sr.back', QUIET = 1e4, EVERY = 5 * 6e4, KEEP = 6 * 36e5, LONG = 30 * 6e4, T = { quiet: QUIET, every: EVERY };
  const N = () => window.Native, now = () => Date.now(), $ = (id) => document.getElementById(id), build = () => (window.SR_NOTES && +window.SR_NOTES.build) || 0;
  const seen = (e) => !!(e && e.isConnected && (e.offsetParent !== null || getComputedStyle(e).position === 'fixed'));
  const safe = (f, d) => { try { return f(); } catch (e) { return d; } };

  // ---- the sheets that can be opened again: what to remember of each, and how it opens. A sheet that is not here is waited for ----
  const H = () => (window.SRGuide ? window.SRGuide.holdings() : []);
  const SHEETS = {
    'vi-sheet': { get: () => window.SRVi.state(), set: (s) => window.SRVi.load().then(() => { window.SRVi.open(s.date, s.seg, s.who); if (s.open) window.SRVi.point(s.open); }) },
    'cp-sheet': { get: () => window.SRCape.last(), set: (s) => window.SRCape.open(s && s.id ? s : null) },
    'as-sheet': { get: () => ({}), set: () => window.SRAssist.open() },
    'room-sheet': { get: () => window.SRRoom.last(), set: (s) => { if (s && s.id) window.SRRoom.open(s, { cube: s.cube }); } },
    'map-sheet': { get: () => window.SRRoomMap.last(), set: (s) => window.SRRoomMap.map(null, s && s.g, s && s.view) },
    'bt-sheet': { get: () => ({}), set: () => window.SRBets.open(H()) },
    'fall-sheet': { get: () => ({}), set: () => window.SRChecks.openFall(H()) },
    'sold-sheet': { get: () => ({}), set: () => window.SRChecks.openSold() },
    holding: { get: (e) => ({ t: e.dataset.t }), set: (s) => window.SRGuide.openSheetOf(s.t) },
    asset: { get: (e) => ({ id: +e.dataset.id }), set: (s) => { const r = window.SRScreen.all().find((x) => +x.id === s.id); if (r) window.SRScreen.sheet(r); } },
    settings: { get: () => ({}), set: () => window.appOpenSettings() },
  };
  function sheetNow() {
    const a = [...document.querySelectorAll('.g-sheet-back')].pop(); if (a) { const s = a.querySelector('.g-sheet'), k = a.dataset.k || [...s.classList].find((c) => SHEETS[c]) || ''; return { k, el: s, src: a }; }
    const b = $('sc-sheet'); if (b) return { k: 'asset', el: b.querySelector('.sc-sheet-panel'), src: b };
    const c = $('settings'); return c && !c.hidden ? { k: 'settings', el: c.querySelector('.settings-body'), src: c } : null;
  }

  // ---- where he is ----
  function where() {
    const o = { v: 1, b: build(), at: now(), place: safe(() => window.appWhere(), 'today'), y: Math.round(window.scrollY) }, L = safe(() => window.SRLive.place(), null), S = L ? null : safe(() => window.SRScreen.chosen(), null), s = sheetNow();
    if (L) Object.assign(o, L.inst ? { asset: L } : { search: true }); if (S) o.side = S;
    { const td = safe(() => window.SRToday.opened(), []); if (td && td.length) o.td = td; }   // build 208: the parts of Today he had opened
    if (s && SHEETS[s.k]) o.sheet = { k: s.k, y: Math.round(s.el.scrollTop), s: safe(() => SHEETS[s.k].get(s.src), {}) || {} };
    return o;
  }
  // a scroll that waits for the page to be tall enough, until it is reached, he touches something, or six seconds have passed
  function scrollTo(get, set, room, y) { if (!(y > 0)) return; const t0 = now(), a0 = last, step = () => { if (last !== a0 || now() - t0 > 6000) return; if (room() >= y - 2) { set(y); if (Math.abs(get() - y) < 3) return; } setTimeout(step, 200); }; step(); }
  const scrollEl = (find, y) => scrollTo(() => (find() || {}).scrollTop, (v) => { const e = find(); if (e) e.scrollTop = v; }, () => { const e = find(); return e ? e.scrollHeight - e.clientHeight : 0; }, y);
  function go(o) {
    if (!o) return false;
    if (o.td) safe(() => window.SRToday.open(o.td)); if (o.place) safe(() => window.appGo(o.place)); scrollTo(() => window.scrollY, (v) => window.scrollTo(0, v), () => document.documentElement.scrollHeight - innerHeight, o.y);
    if (o.asset && o.asset.inst) { safe(() => window.SRLive.show(o.asset)); scrollEl(() => $('search'), o.asset.sy); scrollEl(() => $('search-detail'), o.asset.dy); } else if (o.search) safe(() => window.SRLive.open());
    if (o.side) { safe(() => window.SRScreen.choose(o.side)); scrollEl(() => document.querySelector('.sc-detail'), o.side.dy); }
    if (o.sheet && SHEETS[o.sheet.k]) { const t0 = now(), a0 = last, S = o.sheet, open = () => { if (last !== a0) return; safe(() => SHEETS[S.k].set(S.s || {})); setTimeout(() => { const n = sheetNow(); if (n && n.k === S.k) scrollEl(() => (sheetNow() || {}).el, S.y); else if (now() - t0 < 12000) open(); }, 700); }; setTimeout(open, 250); }   // its data may still be on the way
    return true;
  }

  // ---- is he in the middle of something ----
  let last = 0; const typed = new Set(), touch = (e) => { if (e.isTrusted !== false || e.__try) last = now(); };
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown']) window.addEventListener(t, touch, { passive: true, capture: true });
  const text = (e) => !!e && (e.tagName === 'TEXTAREA' || e.isContentEditable || (e.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file)$/.test(e.type)));
  document.addEventListener('input', (e) => { if (text(e.target) && e.target.id !== 'search-q') typed.add(e.target); }, true);
  function busy(quiet) {
    const q = now() - last; if (q < (quiet == null ? T.quiet : quiet)) return 'touched';
    for (const e of typed) { if (!e.isConnected || e.value === e.defaultValue) typed.delete(e); else if (seen(e)) return 'typing'; }
    const a = document.activeElement; if ((text(a) || (a && a.tagName === 'SELECT')) && seen(a) && q < 12e4) return 'field';
    if ([...document.querySelectorAll('.ch')].some((c) => seen(c) && ((c.dataset.tool && c.dataset.tool !== 'cursor') || seen(c.querySelector('.ch-drawbar'))))) return 'drawing';
    if ([...document.querySelectorAll('video, audio')].some((m) => !m.paused && !m.ended)) return 'playing';
    const s = sheetNow(); if (s && !SHEETS[s.k] && q < LONG) return 'sheet';
    return '';
  }

  // ---- something new is ready: change over at the first quiet moment ----
  let wait = null, timer = 0, hold = 0, leaving = false, checked = now();
  const save = (why) => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(where(), { why }))); return true; } catch (e) { return false; } };
  function turn() {
    if (!wait) return; const b = busy(now() - wait.at < 3000 && wait.soon ? 1500 : null); if (b && !(document.hidden && b !== 'typing' && b !== 'drawing')) return;   // out of sight is the best moment, except for something half done
    const w = wait; wait = null; clearInterval(timer); save(w.kind); leaving = true; setTimeout(() => { leaving = false; }, 8000); if (w.kind === 'program') N().relaunchApp(); else N().reloadPage();
  }
  function arrive(kind, what, soon) { if (!N() || (wait && wait.kind === 'program')) return; wait = { kind, what, soon: !!soon, at: now() }; clearInterval(timer); timer = setInterval(turn, 1000); if (soon) setTimeout(turn, 50); }
  function look() { if (document.hidden || wait || now() < hold || now() - checked < T.every || !N() || !N().checkUpdates) return; checked = now(); N().checkUpdates(); }
  setInterval(look, 30e3);
  document.addEventListener('visibilitychange', () => { if (document.hidden && !leaving) save('hidden'); }); window.addEventListener('pagehide', () => { if (!leaving) save('hidden'); });

  // ---- after the change: back to the same place. Not on an ordinary start (the same build, no change asked for) ----
  function back() {
    let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch (e) { o = null; }
    if (!o || o.v !== 1 || !(now() - o.at < KEEP) || (o.b === build() && !(o.why === 'program' && now() - o.at < 12e4))) return false;
    return go(o);
  }
  window.SRPlace = { where, go, busy, arrive, save, back, checked: () => { checked = now(); }, pause: (ms) => { hold = now() + ms; }, waiting: () => wait, _t: T, _touch: () => { last = now(); }, _quiet: () => { last = 0; typed.clear(); }, _look: look };
  setTimeout(back, 0);
})();
