// The Shiller P/E of the US market on every chart (Matteo, 27 Dec 2026: "Add the shiller P/E for every chart"): the S&P 500's price over ten
// years of its earnings, after inflation. It is one figure for the whole market, not the asset's own, and every word here says so.
// Data: capedata.js (Robert Shiller's months, in the app) or the nightly scan's newer copy (sync repo macro.js, series CAPE). The figure of
// today is eToro's live S&P 500 (id 27) over the same ten years' earnings.
// Build 201: a US-listed company also has its own Shiller P/E and its own P/E (own.js). One choice, kept in `sr.capeKind`, for the button, the line and
// the sheet: 'own' (its ten years), 'pe' (its last four quarters), 'us' (the market). An asset without its own figure shows the next one it has.
(function () {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }, NS = 'http://www.w3.org/2000/svg';
  const SPX = 27, DAY = 864e5, KEY = 'sr.capeOn', KIND = 'sr.capeKind';
  let memo = null, lastInst = null;   // lastInst: whose sheet was opened last (place.js opens it again after an update)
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
  // build 204 (Matteo, 28 Dec 2026: "I am not able to remove the US shiller curve, that bothers me....add it as optional"): off until he turns it on, under a NEW
  // key (`sr.capeOn`, never rename): line and button leave every chart together. `sr.cape` (199 to 203, on by default) is no longer read.
  const on = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }, subs = new Set();
  const tell = () => { for (const f of [...subs]) { try { f(); } catch (e) { subs.delete(f); } } };
  function setOn(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* for this page only */ } tell(); }
  const f1 = (v) => v.toFixed(1), O = () => window.SROwn, KINDS = ['own', 'pe', 'us'];
  const wish = () => { try { const k = localStorage.getItem(KIND); return KINDS.includes(k) ? k : 'own'; } catch (e) { return 'own'; } };
  function setKind(k) { try { localStorage.setItem(KIND, k); } catch (e) { /* for this page only */ } tell(); }
  const val = (k, id) => { if (k === 'us') { const z = now(); return z ? z.v : null; } return id && O() ? O().now(id, k) : null; };
  // the one shown for an asset: the choice, else the next it has a figure for
  const has = (k, id) => (k === 'us' || (id && O() && O().earn(id, k, Date.now()) > 0 && (O().price(id) == null || val(k, id) != null)));   // no price yet is not a missing figure
  const kindOf = (id) => { const w = wish(); return [w, ...KINDS].find((k) => has(k, id)); };
  // the line of an asset on a chart, or null when it is off: (moment, price of that moment) => ratio. The same function while nothing changed
  const lines = new Map();
  function line(id) {
    if (!on()) return null; const k = kindOf(id), key = k + (k === 'us' ? '' : id + '/' + (O().steps(id) || []).length); if (lines.has(key)) return lines.get(key);
    const f = k === 'us' ? (t) => at(t) : (t, price) => O().at(id, k, t, price); f.all = (rows) => { if (k === 'us') return rows.map((r) => at(r.t)); const ok = O().trust(rows, true); return rows.map((r, i) => (ok[i] ? O().at(id, k, r.t, r.close) : null)); };   // a whole chart's candles: { t, open, high, low, close }
    f.label = k === 'us' ? 'US Shiller P/E' : k === 'pe' ? 'P/E' : 'Shiller P/E'; f.kind = k; lines.set(key, f); return f;
  }
  const short = (sym) => String(sym || '').replace(/\.US$/, '');

  // ---- the button on a chart: the figure; a tap opens the sheet ----
  function chip(small, inst) {
    const id = inst ? +inst.id : 0, sym = short(inst && inst.symbol), b = el('button', 'cp-chip'); b.type = 'button'; const n = b.appendChild(el('span')), v = b.appendChild(el('b'));
    b.sync = () => { const k = kindOf(id), x = val(k, id); b.hidden = x == null || !on(); if (b.hidden) return; const w = k === 'us' ? (small ? 'US Shiller' : 'US Shiller P/E') : k === 'pe' ? sym + ' P/E' : sym + (small ? ' Shiller' : ' Shiller P/E'); if (n.textContent !== w) n.textContent = w;
      if (v.textContent !== f1(x)) { v.textContent = f1(x); b.setAttribute('aria-label', `${k === 'us' ? 'Shiller P/E of the US market' : `${k === 'pe' ? 'P/E' : 'Shiller P/E'} of ${sym}`}: ${f1(x)}. What it means`); } };
    b.addEventListener('click', () => open(inst)); b.sync(); return b;
  }

  // the same figure as a line of the page's Value part, on or off alike: the way to the sheet when the charts do not show it
  function valueRow(inst) {
    const id = inst ? +inst.id : 0, b = el('button', 'cp-row'); b.type = 'button'; const n = b.appendChild(el('span')), v = b.appendChild(el('b')); b.appendChild(el('i', '', '›')).setAttribute('aria-hidden', 'true');
    b.sync = () => { const k = kindOf(id), x = val(k, id); b.hidden = x == null; if (x == null) return; const w = k === 'us' ? 'Shiller P/E of the US market' : k === 'pe' ? 'P/E' : 'Shiller P/E'; if (n.textContent !== w) n.textContent = w; if (v.textContent !== f1(x)) v.textContent = f1(x); };
    b.addEventListener('click', () => open(inst)); b.sync(); return b;
  }

  // ---- the sheet: for a company, three figures to choose from; for anything else the market's ----
  function open(inst) {
    if (!data() || !window.SRPlan) return; lastInst = inst && inst.id ? { id: +inst.id, symbol: inst.symbol, name: inst.name } : null; const id = inst && inst.id && O() && O().rec(inst.id) ? +inst.id : 0, sym = short(inst && inst.symbol);
    window.SRPlan.sheet(id ? `${sym}, price and earnings` : 'Shiller P/E, US market', 'ck-sheet cp-sheet', (s) => {
      const tabs = id ? s.appendChild(el('div', 'cp-k')) : null, box = s.appendChild(el('div', 'cp-box')); let k = id ? kindOf(id) : 'us';
      const sw = s.insertBefore(el('label', 'cp-sw'), tabs || box); sw.appendChild(el('span', '', 'Show it on the charts')); const c = sw.appendChild(el('input')); c.type = 'checkbox'; c.checked = on(); c.addEventListener('change', () => setOn(c.checked));   // build 204: first in the sheet, it was at its end
      const draw = () => { box.replaceChildren(); if (k === 'us') market(box, !!id); else own(box, id, sym, k); more(box, k, id, sym); };
      if (tabs) { tabs.setAttribute('role', 'tablist'); for (const [q, name] of [['own', 'Shiller P/E'], ['pe', 'P/E'], ['us', 'US Shiller P/E']]) { const x = val(q, id), b = tabs.appendChild(el('button', q === k ? 'is-on' : '')); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(q === k)); b.appendChild(el('b', '', x == null ? '—' : f1(x))); b.appendChild(el('span', '', name));
        b.addEventListener('click', () => { k = q; for (const y of tabs.children) { y.classList.toggle('is-on', y === b); y.setAttribute('aria-selected', String(y === b)); } setKind(q); draw(); }); } }
      draw();
    });
  }
  const row = (s, k, v) => { const r = s.appendChild(el('div', 'ck-r')); r.appendChild(el('span', '', k)); const b = r.appendChild(el('b', 'ck-e', v)); return b; };
  function market(s, tabbed) {
    const D = data(), z = now(), B = window.SR_CAPE, V = D.P.map((p) => p[1]), mean = V.reduce((a, b) => a + b, 0) / V.length, below = V.filter((v) => v < z.v).length / V.length;
    const h = s.appendChild(el('div', tabbed ? 'cp-c' : 'ck-h')); if (!tabbed) h.appendChild(el('b', '', f1(z.v))); h.appendChild(el('span', '', 'S&P 500 price over its average yearly earnings of ten years, after inflation'));   // under the three figures the number is not said twice
    graph(s, D.P, mean, z.v);
    row(s, 'Dearer than in', Math.min(99, Math.round(100 * below)) + '% of months since 1881'); row(s, 'Its average (dashed)', f1(mean));
    const A = B && B.after; if (!A) return;
    s.appendChild(el('div', 'cp-t', 'The S&P 500 over the next 10 years, per year')); const max = Math.max(...A.map((a) => Math.abs(a[3])));
    for (const a of A) { const is = z.v >= a[0] && (a[1] == null || z.v < a[1]), r = s.appendChild(el('div', 'cp-b' + (is ? ' is-now' : ''))); r.appendChild(el('span', '', a[0] === 0 ? 'under ' + a[1] : a[1] == null ? a[0] + ' or more' : `${a[0]} to ${a[1]}`));
      const t = r.appendChild(el('i')), w = t.appendChild(el('u', a[3] < 0 ? 'down' : 'up')); w.style.width = Math.max(2, 100 * Math.abs(a[3]) / max) + '%'; r.appendChild(el('b', a[3] < 0 ? 'down' : 'up', `${a[3] < 0 ? '−' : '+'}${(100 * Math.abs(a[3])).toFixed(1)}%`)); }
    s.appendChild(el('p', 'bt-p', '35 or more: one episode only, 1998 to 2001. A hint, not a forecast.'));
  }
  // a company's own ratio week by week, from eToro's weekly closes and what had been reported by then
  function own(s, id, sym, k) {
    const x = val(k, id); s.appendChild(el('div', 'cp-c', x == null ? O().why(id, k) : k === 'pe' ? 'Its price over its earnings of the last four quarters' : 'Its price over its average yearly earnings of ten years, after inflation'));
    const g = s.appendChild(el('div', 'cp-gb')), R = s.appendChild(el('div')); g.appendChild(el('div', 'cp-w', 'Reading its prices…'));
    window.SRLive.candles(id, 'OneWeek', 1000, 2).then((rows) => {
      if (!g.isConnected) return; const W = 7 * DAY, ok = O().trust(rows, true), L = rows.filter((r, i) => ok[i] && r.close > 0).map((r) => ({ t: Math.min(Date.now(), r.t + W - DAY), p: r.close })), P = L.map((r) => [r.t, O().at(id, k, r.t, r.p)]).filter((p) => p[1] != null);
      g.replaceChildren(); if (P.length < 26) { g.classList.add('is-none'); g.appendChild(el('div', 'cp-w', P.length ? 'Under half a year of figures: nothing to draw yet.' : 'No past figure to draw.')); return; }
      const V = P.map((p) => p[1]).sort((a, b) => a - b), mid = V[V.length >> 1], y0 = new Date(P[0][0]).getUTCFullYear(); graphOwn(g, P, mid, x, sym, k);
      if (x != null) row(R, 'Dearer than in', Math.min(99, Math.round(100 * V.filter((v) => v < x).length / V.length)) + `% of weeks since ${y0}`);
      row(R, 'Its middle (dashed)', f1(mid));
      // why it is where it is: how far the price and the earnings went since the first week with a figure
      const a = L.find((r) => r.t === P[0][0]), e0 = O().earn(id, k, a.t), e1 = O().earn(id, k, Date.now()), p1 = O().price(id), m = (q) => '×' + (q >= 9.95 ? Math.round(q) : q.toFixed(1));
      if (e0 > 0 && e1 > 0 && p1 > 0) row(R, `Since ${new Date(a.t).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`, `price ${m(p1 / a.p)}, earnings ${m(e1 / e0)}`).classList.add('cp-since');
      const v = O().rec(id), sc = window.SRScreen && window.SRScreen.all ? window.SRScreen.all().find((r) => +r.id === id) : null; if (k === 'pe' && !v.z && sc && sc.pe > 0) row(R, 'eToro’s P/E, counted otherwise', f1(sc.pe));
    }).catch(() => { if (g.isConnected) g.replaceChildren(el('div', 'cp-w', 'No prices from eToro now.')); });
  }
  function more(s, k, id, sym) {
    const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How to read it')); const z = now(), v = id ? O().rec(id) : null;
    const T = k === 'us' ? [id ? 'It is the whole US market’s figure, not this company’s own.' : 'It is the whole US market’s figure, not this asset’s own.', 'It says how far prices could fall, not when: it was high for years before.', 'The line is on daily, weekly and monthly charts, on its own scale.', `Months: Robert Shiller’s data. ${z.live ? 'Today: eToro’s live S&P 500.' : 'No live S&P 500 now: the last month’s figure.'}`, 'Returns: medians, after inflation, with dividends; their periods overlap.']
      : [k === 'pe' ? 'Low can be a trap: some companies earn most just before a fall.' : 'High can just mean fast growth: its old earnings are small beside today’s.', 'It says how dear it is beside its own past, not where the price goes.', 'Earnings: its reports to the US regulator (SEC), one-off gains included.', `Reported up to ${new Date(v.q * DAY).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}. Each week uses what was known then.`, 'Prices: eToro’s. A gap in the line is a loss, or next to no earnings.'];
    for (const x of T) w.appendChild(el('p', 'bt-p', x));
  }
  function graphOwn(box, P, mid, nowV, sym, k) {
    const W = 340, H = 132, b = 16, top = Math.max(...P.map((p) => p[1]), nowV || 0), hi = Math.min(top, 6 * mid) * 1.2, t0 = P[0][0], t1 = Date.now(), x = (t) => (W - 5) * (t - t0) / (t1 - t0), y = (v) => (H - b) * (1 - Math.min(v, hi) / hi) + 2;
    const s = box.appendChild(document.createElementNS(NS, 'svg')); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('class', 'ck-path cp-g'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `The ${k === 'pe' ? 'P/E' : 'Shiller P/E'} of ${sym}: middle ${f1(mid)}${nowV ? ', now ' + f1(nowV) : ''}`);
    const add = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const [q, v] of Object.entries(a)) e.setAttribute(q, v); if (txt) e.textContent = txt; return s.appendChild(e); };
    add('line', { x1: 0, x2: W, y1: y(mid), y2: y(mid), class: 'ck-0' });
    let d = ''; P.forEach((p, i) => { d += `${i && p[0] - P[i - 1][0] < 22 * DAY ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`; }); if (nowV && t1 - P[P.length - 1][0] < 22 * DAY) d += `L${W - 5} ${y(nowV).toFixed(1)}`; add('path', { d, class: 'cp-l' });
    const m = P.reduce((q, p) => (p[1] > q[1] ? p : q), P[0]), mx = x(m[0]); if (!nowV || m[1] > nowV * 1.08) add('text', { x: Math.max(2, Math.min(W - 2, mx)), y: 11, 'text-anchor': mx < 60 ? 'start' : 'end', dx: mx < 60 ? 5 : -5 }, `${new Date(m[0]).getUTCFullYear()}: ${Math.round(m[1])}`);
    if (nowV) add('circle', { cx: W - 5, cy: y(nowV), r: 4, class: 'cp-d' }); add('text', { x: 0, y: H - 2 }, String(new Date(t0).getUTCFullYear())); add('text', { x: W, y: H - 2, 'text-anchor': 'end' }, 'now');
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
  window.SRCape = { data, now, at, on, setOn, setKind, kindOf, line, val, onChange: (f) => { subs.add(f); return () => subs.delete(f); }, chip, valueRow, open, last: () => lastInst, SPX };
})();
