// "Same bets" (build 195; Matteo, 22 Dec 2026: "Yes" to the overlap check): which holdings move together, so are one bet under several
// names, and how many separate ones the portfolio really acts like. Daily moves of the last 250 shared days: of six ways tried on 5,896
// pairs, the one that foretold the next 60 days best (tools/corr_check.js). The sums first (test/bets.test.js), then the row and its sheet.
(function () {
  'use strict';
  const DAYS = 250, MIN = 60, SAME = 0.7;   // under MIN shared days nothing is said of a pair; from SAME on, two holdings count as moving together
  const dayKey = (t) => new Date(t).toISOString().slice(0, 10);
  const closes = (rows) => { const m = new Map(); for (const r of rows || []) if (r && r.close > 0 && Number.isFinite(r.t)) m.set(dayKey(r.t), r.close); return m; };
  // two assets over the days both have: moves from one shared day to the next (a coin's weekend is in its Monday, as it is for a share)
  function moves(a, b) {
    const D = [...a.keys()].filter((d) => b.has(d)).sort().slice(-(DAYS + 1)), x = [], y = [];
    for (let i = 1; i < D.length; i++) { const u = a.get(D[i]) / a.get(D[i - 1]), v = b.get(D[i]) / b.get(D[i - 1]); if (u > 5 || u < 0.2 || v > 5 || v < 0.2) continue; x.push(Math.log(u)); y.push(Math.log(v)); }
    return [x, y];
  }
  function corr(a, b) {
    const [x, y] = moves(a, b), n = x.length; if (n < MIN) return null;
    let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n;
    let c = 0, u = 0, v = 0; for (let i = 0; i < n; i++) { c += (x[i] - mx) * (y[i] - my); u += (x[i] - mx) ** 2; v += (y[i] - my) ** 2; }
    return u > 0 && v > 0 ? Math.max(-1, Math.min(1, c / Math.sqrt(u * v))) : null;
  }
  // kept by history (the same history is the same object until it is read again): the screen is redrawn every 10 seconds, the days are not
  const memoC = new WeakMap(), memoS = new WeakMap();
  const corrOf = (a, b) => { let m = memoC.get(a); if (!m) memoC.set(a, m = new WeakMap()); if (!m.has(b)) { const c = corr(a, b); m.set(b, c); let n = memoC.get(b); if (!n) memoC.set(b, n = new WeakMap()); n.set(a, c); } return m.get(b); };
  const swingOf = (a) => { if (!memoS.has(a)) memoS.set(a, swing(a)); return memoS.get(a); };
  const swing = (a) => { const [x] = moves(a, a), n = x.length; if (n < MIN) return null; const m = x.reduce((p, q) => p + q, 0) / n; return Math.sqrt(x.reduce((p, q) => p + (q - m) ** 2, 0) / (n - 1)); };
  // L: [{ key, id, value, m: closes }] (no cash). total: everything held, cash included, for the shares of money.
  // Groups: the two closest are joined first, then on, as long as their holdings move together on average (average linkage).
  function build(L, total) {
    const S = L.map((h) => ({ key: h.key, id: h.id, value: h.value, m: h.m, s: h.m ? swingOf(h.m) : null })), K = S.filter((h) => h.s != null && h.value > 0), out = { n: S.length, unknown: S.filter((h) => !K.includes(h)).map((h) => h.key), groups: [], eff: null, C: null, keys: [] };
    const n = K.length; if (n < 2) return out;
    const C = K.map(() => new Array(n).fill(0)); for (let i = 0; i < n; i++) { C[i][i] = 1; for (let j = i + 1; j < n; j++) C[i][j] = C[j][i] = K[i].id === K[j].id ? 1 : corrOf(K[i].m, K[j].m) || 0; }
    let G = K.map((_, i) => [i]); const link = (a, b) => { let s = 0; for (const i of a) for (const j of b) s += C[i][j]; return s / (a.length * b.length); };
    for (;;) { let best = SAME, at = null; for (let a = 0; a < G.length; a++) for (let b = a + 1; b < G.length; b++) { const l = link(G[a], G[b]); if (l >= best) { best = l; at = [a, b]; } } if (!at) break; G[at[0]] = G[at[0]].concat(G[at[1]]); G.splice(at[1], 1); }
    // each holding's part in the swings of the whole: w·s·(sum of the others' w·s·C); all parts add up to 1
    const v = K.map((h) => h.value * h.s), part = v.map((x, i) => x * v.reduce((p, y, j) => p + y * C[i][j], 0)), V = part.reduce((p, x) => p + x, 0), sum = v.reduce((p, x) => p + x, 0);
    if (!(V > 0)) return out;
    out.eff = Math.max(1, sum * sum / V);   // the square of (swings if all moved as one / real swings): 1 when everything is one bet, n for n equal separate ones
    out.vol = Math.sqrt(V) / (total || L.reduce((p, h) => p + h.value, 0)) * Math.sqrt(252);
    out.groups = G.map((g) => { const m = g.slice().sort((a, b) => K[b].value - K[a].value), near = (i) => { let q = null; for (const j of m) if (j !== i && (q == null || C[i][j] > C[i][q])) q = j; return q; }; return { keys: m.map((i) => K[i].key), value: m.reduce((p, i) => p + K[i].value, 0), money: m.reduce((p, i) => p + K[i].value, 0) / total, swings: m.reduce((p, i) => p + part[i], 0) / V, items: m.map((i) => { const q = near(i); return { key: K[i].key, value: K[i].value, near: q == null ? null : K[q].key, c: q == null ? null : C[i][q], same: q != null && K[i].id === K[q].id }; }) }; }).sort((a, b) => b.swings - a.swings);
    const ord = out.groups.flatMap((g) => g.keys), ix = ord.map((k) => K.findIndex((h) => h.key === k)); out.keys = ord; out.C = ix.map((i) => ix.map((j) => C[i][j]));
    return out;
  }
  // which of the holdings an asset would move with, most of the money first, and the share of the money they are
  function like(m, L, total) { const Q = L.filter((h) => h.m && h.value > 0 && (h.m === m ? 1 : corrOf(m, h.m) || 0) >= SAME).sort((a, b) => b.value - a.value); return { keys: Q.map((h) => h.key), money: total > 0 ? Q.reduce((p, h) => p + h.value, 0) / total : 0 }; }

  // ---- the histories: the daily candles the app already keeps for the holdings, asked for behind everything else when one is missing ----
  const H12 = 12 * 36e5, hist = new Map(); let busy = false;   // id -> { at, m }
  function load(ids, then) {
    const need = [...new Set(ids)].filter((id) => !hist.has(id) || Date.now() - hist.get(id).at > H12); if (!need.length || busy || !window.SRLive || !SRLive.candles) return;
    busy = true;
    Promise.all(need.map(async (id) => { let rows = null; try { const k = await SRLive.kept(id, 'OneDay'); rows = k && k.rows && (k.all || k.rows.length > DAYS + 20) && Date.now() - k.at < 4 * 864e5 ? k.rows : await SRLive.candles(id, 'OneDay', 1000, 0); } catch (e) { rows = null; }
      const old = hist.get(id); if (rows && rows.length) hist.set(id, { at: Date.now(), m: closes(rows) }); else hist.set(id, { at: Date.now() - H12 + 600000, m: old ? old.m : null }); })).then(() => { busy = false; if (then) then(); });   // one that could not be read: again in ten minutes
  }
  const list = (H) => (H || []).filter((h) => h.value > 0 && !h.pending && !/^CASH/i.test(h.ticker)).map((h) => { const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null, id = l && l.id ? l.id : null, x = id ? hist.get(id) : null; return { key: h.ticker, id: id || h.ticker, value: h.value, m: x ? x.m : null, asked: !id || !!x }; });
  const totalOf = (H) => (H || []).filter((h) => h.value > 0 && !h.pending).reduce((p, h) => p + h.value, 0);

  // ---- the row on Portfolio, and its sheet ----
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  const pc = (x) => (x > 0 && x < 0.005 ? '<1%' : Math.round(100 * x) + '%'), NS = 'http://www.w3.org/2000/svg';
  const known = (B) => B.n - B.unknown.length, sets = (B) => Math.max(1, Math.round(B.eff));
  function strip(box, B) { const s = box.appendChild(el('span', 'bt-strip')); s.setAttribute('aria-hidden', 'true'); B.groups.forEach((g, i) => { const b = s.appendChild(el('i')); b.style.flexGrow = Math.max(0.001, g.swings); b.style.opacity = Math.max(0.18, 1 - i * 0.24); }); }
  function row(box, H) {
    const L = list(H); if (L.length < 3) return null;
    load(L.filter((h) => typeof h.id === 'number' || /^\d+$/.test(h.id)).map((h) => +h.id), () => { if (window.SRApp) SRApp.renderDraw('pfolio'); });
    const r = box.appendChild(el('button', 'bt-row')); r.type = 'button';
    if (L.some((h) => !h.asked)) { r.disabled = true; r.appendChild(el('span', 'bt-t', 'Checking which holdings move together…')); r.appendChild(el('span', 'bt-strip')); return r; }
    const B = build(L, totalOf(H)); if (!B.eff) { r.remove(); return null; }
    const t = r.appendChild(el('span', 'bt-t')); t.append(el('b', '', `${known(B)} holdings`), ' act like ', el('b', '', sets(B) === 1 ? 'one bet' : `about ${sets(B)} bets`)); strip(r, B);
    r.addEventListener('click', () => open(H)); return r;
  }
  function open(H) {
    const L = list(H), B = build(L, totalOf(H)); if (!B.eff || !window.SRPlan || !window.SRPlan.sheet) return;
    window.SRPlan.sheet('Same bets', 'bt-sheet', (s) => {
      const hd = s.appendChild(el('div', 'bt-h')); hd.appendChild(el('b', '', String(sets(B)))); hd.appendChild(el('span', '', `${sets(B) === 1 ? 'separate bet' : 'separate bets, more or less'}, from ${known(B)} holdings`));
      const lg = s.appendChild(el('div', 'bt-lg')); lg.append(el('i', 'is-m'), 'share of your money', el('i', 'is-s'), 'share of its swings');
      const top = Math.max(...B.groups.map((g) => Math.max(g.money, g.swings)));
      for (const g of B.groups) {
        const one = g.items.length === 1, d = s.appendChild(el(one ? 'div' : 'details', 'bt-g' + (one ? ' is-one' : ''))), h = d.appendChild(el(one ? 'div' : 'summary', 'bt-gh')), nm = h.appendChild(el('span', 'bt-n'));
        nm.appendChild(el('b', '', g.keys.join(' · ')));
        const bars = h.appendChild(el('span', 'bt-bars')); for (const [c, v] of [['is-m', g.money], ['is-s', g.swings]]) { const q = bars.appendChild(el('span', 'bt-bar ' + c)), t = q.appendChild(el('span', 'bt-tr')); t.appendChild(el('i')).style.width = Math.max(1, 100 * v / top) + '%'; q.appendChild(el('b', '', pc(v))); }
        if (!one) for (const x of g.items) { const q = d.appendChild(el('div', 'bt-i')); q.appendChild(el('b', '', x.key)); q.appendChild(el('span', '', x.same ? `the same asset as ${x.near}` : `closest to ${x.near}, ${x.c.toFixed(2)}`)); q.appendChild(el('span', 'bt-v', pc(x.value / totalOf(H)))); }
      }
      if (B.unknown.length) { const u = L.filter((h) => B.unknown.includes(h.key)); s.appendChild(el('p', 'bt-p', `Too little history to say: ${B.unknown.join(', ')} (${pc(u.reduce((p, h) => p + h.value, 0) / totalOf(H))} of your money).`)); }
      const f = s.appendChild(el('details', 'bt-more')); f.appendChild(el('summary', '', 'Every pair')); f.addEventListener('toggle', () => { if (f.open && !f.dataset.on) { f.dataset.on = '1'; map(f, B); } });
      const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How it is worked out'));
      for (const x of ['Daily moves of the last 250 days. 1: always together. 0: unrelated.', 'Holdings are one bet when they move together at 0.70 or more.', 'Swings: how much of your ups and downs each group makes.', 'Links change: over the next 60 days, 83% of such pairs still held.', 'A fact about your holdings, not advice to sell any.']) w.appendChild(el('p', 'bt-p', x));
    });
  }
  // every pair as a square: the stronger the colour, the more the two move together; a tap reads it
  function map(box, B) {
    const n = B.keys.length, X0 = 46, W = 340, c = (W - X0) / n, h = Math.max(15, c), say = box.appendChild(el('p', 'bt-say', 'Tap a square.')); say.setAttribute('aria-live', 'polite');
    const s = box.appendChild(document.createElementNS(NS, 'svg')); s.setAttribute('viewBox', `0 0 ${W} ${(h * n).toFixed(1)}`); s.setAttribute('class', 'bt-map'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'How much each pair of holdings moves together');
    const add = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt) e.textContent = txt; return s.appendChild(e); };
    const cells = [];
    B.keys.forEach((k, i) => { add('text', { x: 0, y: (h * i + h / 2 + 4).toFixed(1) }, k); cells.push(B.keys.map((_, j) => { const v = B.C[i][j], e = add('rect', { x: (X0 + c * j + 0.75).toFixed(1), y: (h * i + 0.75).toFixed(1), width: (c - 1.5).toFixed(1), height: (h - 1.5).toFixed(1), rx: 2, class: v < 0 ? 'is-neg' : '' }); e.style.fillOpacity = i === j ? 0.08 : Math.max(0.05, Math.pow(Math.abs(v), 1.6)); return e; })); });
    let on = null;
    s.addEventListener('click', (ev) => { const b = s.getBoundingClientRect(), j = Math.floor(((ev.clientX - b.left) * W / b.width - X0) / c), i = Math.floor((ev.clientY - b.top) * (h * n) / b.height / h); if (i < 0 || j < 0 || i >= n || j >= n || i === j) return; if (on) on.classList.remove('is-on'); on = cells[i][j]; on.classList.add('is-on'); const v = B.C[i][j]; say.textContent = `${B.keys[i]} and ${B.keys[j]}: ${v.toFixed(2).replace('-', '−')}, ${v >= SAME ? 'one bet' : v >= 0.4 ? 'partly together' : v > -0.2 ? 'mostly separate' : 'opposite ways'}.`; });
  }
  window.SRBets = { closes, corr, build, like, load, list, totalOf, row, open, SAME, MIN, _hist: hist };
})();
