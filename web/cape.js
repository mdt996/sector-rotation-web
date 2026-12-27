// The Shiller P/E of the US market on every chart (Matteo, 27 Dec 2026: "Add the shiller P/E for every chart"): the S&P 500's price over ten
// years of its earnings, after inflation. It is one figure for the whole market, not the asset's own, and every word here says so.
// Data: capedata.js (Robert Shiller's months, in the app) or the nightly scan's newer copy (sync repo macro.js, series CAPE). The figure of
// today is eToro's live S&P 500 (id 27) over the same ten years' earnings.
(function () {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }, NS = 'http://www.w3.org/2000/svg';
  const SPX = 27, DAY = 864e5, KEY = 'sr.cape';
  let memo = null;
  // the months, as [time of the middle of the month, ratio], and the ten years' earnings: the newer of the app's copy and the scan's
  function data() {
    const B = window.SR_CAPE, m = window.SRScreen && window.SRScreen.macro ? window.SRScreen.macro() : null, s = m && m.s && m.s.CAPE, key = s && s.d && s.d.length ? s.d[s.d.length - 1].join('/') + '/' + s.e10 : 'app';
    if (memo && memo.key === key) return memo;
    let P = [], e10 = null;
    if (B && Array.isArray(B.v)) { const [y, mo] = B.from.split('-').map(Number); P = B.v.map((v, i) => [Date.UTC(y, mo - 1 + i, 15), v]); e10 = B.e10; }
    if (s && Array.isArray(s.d) && s.d.length > 1000 && s.e10 > 0) { const Q = s.d.map(([d, v]) => { const t = new Date(d * DAY); return [Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 15), v]; }); if (!P.length || Q[Q.length - 1][0] >= P[P.length - 1][0]) { P = Q; e10 = s.e10; } }
    if (!P.length) return null;
    memo = { key, P, e10 }; return memo;
  }
  // now: the live S&P 500 over the ten years' earnings; the last month's figure when there is no live price, or one that cannot be right
  function now() {
    const D = data(); if (!D) return null; const last = D.P[D.P.length - 1], q = window.SRLive && SRLive.quotes ? SRLive.quotes.get(SPX) : null, v = q && q.price > 0 && D.e10 > 0 ? q.price / D.e10 : null;
    return v && Math.abs(v / last[1] - 1) < 0.35 ? { v, live: true } : { v: last[1], live: false };
  }
  // the ratio at a moment (ms): between two months on the straight line that joins them, after the last month on the line to today's
  function at(t, T) {
    const D = data(); if (!D) return null; T = T || Date.now(); const P = D.P; if (t < P[0][0]) return null;
    let n = P.length; while (n > 1 && P[n - 1][0] > T) n--;
    const z = now(), join = (a, b) => (b[0] > a[0] ? a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : b[1]);
    if (t >= P[n - 1][0]) return join(P[n - 1], [T, z.v]);
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= t) lo = m; else hi = m; }
    return join(P[lo], P[hi]);
  }
  const on = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }, subs = new Set();
  function setOn(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* for this page only */ } for (const f of [...subs]) { try { f(); } catch (e) { subs.delete(f); } } }
  const f1 = (v) => v.toFixed(1);

  // ---- the button on a chart: the figure; a tap opens the sheet ----
  function chip(short) {
    const b = el('button', 'cp-chip'); b.type = 'button'; b.appendChild(el('span', '', short ? 'US Shiller' : 'US Shiller P/E')); const v = b.appendChild(el('b'));
    b.sync = () => { const z = now(); b.hidden = !z; if (z && v.textContent !== f1(z.v)) { v.textContent = f1(z.v); b.setAttribute('aria-label', `Shiller P/E of the US market: ${f1(z.v)}. What it means`); } };
    b.addEventListener('click', open); b.sync(); return b;
  }

  // ---- the sheet ----
  function open() {
    const D = data(), z = now(), B = window.SR_CAPE; if (!D || !window.SRPlan) return;
    const V = D.P.map((p) => p[1]), mean = V.reduce((a, b) => a + b, 0) / V.length, below = V.filter((v) => v < z.v).length / V.length;
    window.SRPlan.sheet('Shiller P/E, US market', 'ck-sheet cp-sheet', (s) => {
      const h = s.appendChild(el('div', 'ck-h')); h.appendChild(el('b', '', f1(z.v))); h.appendChild(el('span', '', 'S&P 500 price over its average yearly earnings of ten years, after inflation'));
      graph(s, D.P, mean, z.v);
      const row = (k, v) => { const r = s.appendChild(el('div', 'ck-r')); r.appendChild(el('span', '', k)); r.appendChild(el('b', 'ck-e', v)); };
      row('Dearer than in', Math.min(99, Math.round(100 * below)) + '% of months since 1881'); row('Its average (dashed)', f1(mean));
      const A = B && B.after; if (A) {
        s.appendChild(el('div', 'cp-t', 'The S&P 500 over the next 10 years, per year')); const max = Math.max(...A.map((a) => Math.abs(a[3])));
        for (const a of A) { const is = z.v >= a[0] && (a[1] == null || z.v < a[1]), r = s.appendChild(el('div', 'cp-b' + (is ? ' is-now' : ''))); r.appendChild(el('span', '', a[0] === 0 ? 'under ' + a[1] : a[1] == null ? a[0] + ' or more' : `${a[0]} to ${a[1]}`));
          const t = r.appendChild(el('i')), w = t.appendChild(el('u', a[3] < 0 ? 'down' : 'up')); w.style.width = Math.max(2, 100 * Math.abs(a[3]) / max) + '%'; r.appendChild(el('b', a[3] < 0 ? 'down' : 'up', `${a[3] < 0 ? '−' : '+'}${(100 * Math.abs(a[3])).toFixed(1)}%`)); }
        s.appendChild(el('p', 'bt-p', '35 or more: one episode only, 1998 to 2001. A hint, not a forecast.'));
      }
      const sw = s.appendChild(el('label', 'cp-sw')); sw.appendChild(el('span', '', 'Its line on the charts')); const c = sw.appendChild(el('input')); c.type = 'checkbox'; c.checked = on(); c.addEventListener('change', () => setOn(c.checked));
      const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How to read it'));
      for (const x of ['It is the whole US market’s figure, not this asset’s own.', 'It says how far prices could fall, not when: it was high for years before.', 'The line is on daily, weekly and monthly charts, on its own scale.', `Months: Robert Shiller’s data. ${z.live ? 'Today: eToro’s live S&P 500.' : 'No live S&P 500 now: the last month’s figure.'}`, 'Returns: medians, after inflation, with dividends; their periods overlap.']) w.appendChild(el('p', 'bt-p', x));
    });
  }
  function graph(box, P, mean, nowV) {
    const W = 340, H = 132, b = 16, hi = Math.max(nowV, ...P.map((p) => p[1])) * 1.06, t0 = P[0][0], t1 = Date.now(), x = (t) => (W - 5) * (t - t0) / (t1 - t0), y = (v) => (H - b) * (1 - v / hi) + 2;
    const s = box.appendChild(document.createElementNS(NS, 'svg')); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('class', 'ck-path cp-g'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `The Shiller P/E since 1881: average ${f1(mean)}, now ${f1(nowV)}`);
    const add = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt) e.textContent = txt; return s.appendChild(e); };
    add('line', { x1: 0, x2: W, y1: y(mean), y2: y(mean), class: 'ck-0' });
    add('path', { d: P.filter((p, i) => p[0] < t1 && (i % 3 === 0 || i > P.length - 4)).map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('') + `L${W - 5} ${y(nowV).toFixed(1)}`, class: 'cp-l' });
    for (const [a, z, name] of [[1928, 1931, '1929'], [1998, 2002, '1999']]) { const m = P.filter((p) => p[0] >= Date.UTC(a, 0, 1) && p[0] < Date.UTC(z, 0, 1)).reduce((q, p) => (p[1] > q[1] ? p : q), [0, 0]); if (m[1]) add('text', { x: x(m[0]) - 4, y: y(m[1]) + 9, 'text-anchor': 'end' }, `${name}: ${Math.round(m[1])}`); }
    add('circle', { cx: W - 5, cy: y(nowV), r: 4, class: 'cp-d' }); add('text', { x: 0, y: H - 2 }, '1881'); add('text', { x: W, y: H - 2, 'text-anchor': 'end' }, 'now');
  }
  window.SRCape = { data, now, at, on, setOn, onChange: (f) => { subs.add(f); return () => subs.delete(f); }, chip, open, SPX };
})();
