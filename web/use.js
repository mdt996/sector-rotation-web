// What you open in the app, counted on this device only and never sent (Matteo, 22 Dec 2026: "ideas to see which features I used the
// least ... so maybe they could be removed", then "Yes"). A place, a fold, a tab, a ranking or a tool is listed the first time it is on
// screen, at zero, so what was offered and never opened shows too. No list of features to keep up to date. Settings, "What you use".
(function () {
  'use strict';
  const K = 'sr.use', PLACE = { today: 'Today', holdings: 'Holdings', plan: 'Plan', taxes: 'Taxes', screener: 'Screener', rankings: 'Rankings', sectors: 'Sectors', labs: 'Paper portfolios', demo: 'Demo', progress: 'Progress', log: 'Log' };
  // [what to look for, what it is called in the list]
  const KINDS = [['summary', 'section'], ['.rk-h', 'ranking'], ['.ch-dbtn', 'drawing tool'], ['[role=tab]', 'tab'], ['.g-card-go', 'card']];
  const HEAD = { 'btn-search': 'Search', 'btn-refresh': 'Refresh button', 'btn-settings': 'Settings' };
  let S = null; try { S = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { S = null; }
  if (!S || !S.m) S = { since: Date.now(), m: {} };
  let saveT = 0;
  const write = () => { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { /* not kept */ } };
  const save = () => { if (!saveT) saveT = setTimeout(write, 1500); };
  const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  // its own first words, with the figures out, so that "Open positions (25)" is one thing whatever the number
  function words(e) {
    const c = e.cloneNode(true); for (const x of c.querySelectorAll('small, svg')) x.remove();
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let t = ''; while (!t && w.nextNode()) { const v = w.currentNode.nodeValue.replace(/\s+/g, ' ').trim(); if (/[A-Za-z]/.test(v)) t = v; }
    t = t || e.getAttribute('aria-label') || e.title || '';
    if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/.test(t)) return 'One day';
    if (/^Showing /.test(t)) return 'Choice of columns';
    t = t.split(/[:·(€]/)[0].replace(/\d[\d,.]*(?!\d*(?:-year|-day))/g, (n, i, all) => (/S&P\s?$/.test(all.slice(0, i)) ? n : '#')).replace(/^# /, '').trim();
    const r = e.closest('[data-rank]'), avg = r && /m(50|200)/.exec(r.dataset.rank); if (avg) t += `, ${avg[1]}-day average`; else if (r && /^rsi/.test(r.dataset.rank)) t += ' RSI';
    return t.length > 60 ? t.slice(0, 59) + '…' : t;
  }
  const open = (id) => { const e = document.getElementById(id); return !!(e && !e.hidden && e.getClientRects().length); };
  const where = () => (open('settings') ? 'Settings' : window.SRLive && window.SRLive.isOpen && window.SRLive.isOpen() ? 'Asset page' : PLACE[window.appWhere ? window.appWhere() : 'today'] || 'Today');
  const kindOf = (e) => (e.closest('#tabbar') ? null : KINDS.find(([q]) => e.matches(q)));   // the bar at the bottom: its places are counted as screens
  function item(w, kind, label) {
    if (!label || !/[A-Za-z]/.test(label)) return null;
    const k = `${w}|${kind}|${label}`; let x = S.m[k];
    if (!x) { if (Object.keys(S.m).length >= 400) return null; x = S.m[k] = { l: label, w, k: kind, n: 0, d: 0, t: 0, f: Date.now(), day: '' }; save(); }
    return x;
  }
  function hit(w, kind, label) {
    const x = item(w, kind, label); if (!x) return;
    const now = Date.now(), d = dayOf(now); x.n++; x.t = now; if (x.day !== d) { x.day = d; x.d++; } save();
  }
  const place = (name) => { if (PLACE[name]) { hit(PLACE[name], 'screen', PLACE[name]); setTimeout(scan, 2500); } };
  function scan() {
    if (document.hidden) return; const w = where();
    for (const [q, kind] of KINDS) for (const e of document.querySelectorAll(q)) if (e.getClientRects().length && !(w === 'Asset page' && e.closest('#dash-root')) && !(w === 'Settings' && !e.closest('#settings')) && (kindOf(e) || [])[0] === q) item(w, kind, words(e));
  }
  for (const n of Object.values(PLACE)) if (n !== 'Plan') item(n, 'screen', n);   // Plan is listed once opened: most devices do not show it
  for (const n of Object.values(HEAD)) item('Top bar', 'button', n);
  item('Asset page', 'screen', 'Asset page');
  window.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    const h = t.closest('button[id]'); if (h && HEAD[h.id]) { hit('Top bar', 'button', HEAD[h.id]); setTimeout(scan, 2500); return; }
    const e = t.closest(KINDS.map((x) => x[0]).join(',')); if (!e || !kindOf(e)) return;
    if (e.matches('summary') && e.parentElement && e.parentElement.open) return;   // closing it is not a use
    hit(where(), kindOf(e)[1], words(e)); setTimeout(scan, 1500);
  }, true);
  window.addEventListener('pagehide', write); document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });

  const days = () => Math.floor((Date.now() - S.since) / 864e5);
  const gone = (x) => x.w === '26-year test' || (x.w === 'Plan' && !x.n);   // taken out in build 206; the counts stay in the store
  const list = () => Object.values(S.m).filter((x) => !gone(x)).sort((a, b) => a.d - b.d || a.n - b.n || a.f - b.f || (a.l < b.l ? -1 : 1));
  const times = (x) => (!x.n ? 'never' : x.d === 1 ? '1 day' : `${x.d} days`);
  const text = () => `GainView, what I use, ${days()} days counted\n` + list().map((x) => `${x.w} | ${x.k} | ${x.l} | ${x.n} taps | ${x.d} days`).join('\n');
  function mount() {
    const sp = document.getElementById('speed'); if (!sp || document.getElementById('use')) return;
    const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
    const d = el('details', 'sr-disclosure sp'); d.id = 'use'; d.appendChild(el('summary', '', 'What you use')); const box = d.appendChild(el('div')); let all = false;
    const draw = () => {
      box.replaceChildren(); const L = list(), n = days();
      box.appendChild(el('p', 'use-h', n < 14 ? `Counting for ${n} day${n === 1 ? '' : 's'}: too early to remove anything.` : `Least used first, ${n} days counted.`));
      box.appendChild(el('p', 'use-h', 'Stays on this device.'));
      for (const x of all ? L : L.slice(0, 12)) { const r = box.appendChild(el('div', 'use-r')), a = r.appendChild(el('span', 'use-a')); a.append(el('b', '', x.l), el('small', '', x.k === 'screen' || x.w === x.l ? x.k : `${x.w}, ${x.k}`)); r.appendChild(el('span', 'use-n' + (x.n ? '' : ' is-0'), times(x))); }
      const b = box.appendChild(el('div', 'use-b'));
      const m = b.appendChild(el('button', 'btn', all ? 'Show fewer' : `Show all (${L.length})`)); m.type = 'button'; m.addEventListener('click', () => { all = !all; draw(); });
      const c = b.appendChild(el('button', 'btn', 'Copy the list')); c.type = 'button';
      c.addEventListener('click', async () => { let ok = false; try { await navigator.clipboard.writeText(text()); ok = true; } catch (e) { const a = document.body.appendChild(el('textarea')); a.value = text(); a.select(); try { ok = document.execCommand('copy'); } catch (q) { ok = false; } a.remove(); } c.textContent = ok ? 'Copied' : 'Could not copy'; });
    };
    d.addEventListener('toggle', () => { if (d.open) draw(); }); sp.before(d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(mount, 0)); else setTimeout(mount, 0);
  window.SRUse = { hit, place, scan, list, text, _s: () => S, _write: write };
})();
