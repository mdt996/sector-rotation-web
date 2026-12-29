// Three checks of the real portfolio, one tile each on Portfolio (build 196). Matteo, 22 Dec 2026: "Can you check on github if you find
// finance skills that gainview is missing and add them suitably? Do a deep research". Of 1,110 skills read, what was missing, useful and
// could be measured on his own data: how far today's mix has fallen before (stress tests), and what the things he sold did after (a trade
// against doing nothing). The first tile is "same bets" (bets.js). No code of those skills is used. Sums first: test/checks.test.js.
(function () {
  'use strict';
  const MONTH = 21, NEED = 250, LONG = 400;   // shared days; a holding under LONG days is left out rather than shortening everyone's history
  const pct = (x, d) => `${x < 0 ? '−' : x > 0 ? '+' : ''}${(100 * Math.abs(x)).toFixed(d == null ? (Math.abs(x) >= 0.0995 ? 0 : 1) : d)}%`;
  const eur = (x, s) => `${x < 0 ? '−' : s && x > 0 ? '+' : ''}€${Math.round(Math.abs(x)).toLocaleString('en-GB')}`;

  // ---- the worst fall today's mix has been through ----
  // L: [{ key, value, m: closes by day }], cash: euros that do not move. From each day on, today's shares of money are held unchanged in
  // number; the worst fall is the largest loss from any day to any later one.
  function fall(L, cash) {
    const K = L.filter((h) => h.m && h.value > 0 && h.m.size >= LONG), left = L.filter((h) => h.value > 0 && !K.includes(h)); if (!K.length) return null;
    const D = [...K[0].m.keys()].filter((d) => K.every((h) => h.m.has(d))).sort().slice(-1000), n = D.length; if (n < NEED) return null;
    const base = K.reduce((p, h) => p + h.value, 0) + (cash || 0), w = K.map((h) => h.value / base), P = K.map((h) => Float64Array.from(D, (d) => h.m.get(d))), c = (cash || 0) / base;
    const from = (s, t) => { let v = c; for (let i = 0; i < P.length; i++) v += w[i] * P[i][t] / P[i][s]; return v - 1; };
    let worst = { loss: 0, s: 0, t: 0 }, month = { loss: 0, s: 0, t: 0 }; const q = new Float64Array(P.length);
    for (let s = 0; s < n - 1; s++) {
      for (let i = 0; i < P.length; i++) q[i] = w[i] / P[i][s];
      for (let t = s + 1; t < n; t++) { let v = c - 1; for (let i = 0; i < P.length; i++) v += q[i] * P[i][t]; if (v < worst.loss) worst = { loss: v, s, t }; if (t - s <= MONTH && v < month.loss) month = { loss: v, s, t }; }
    }
    const path = []; for (let t = worst.s; t < n; t++) path.push([D[t], from(worst.s, t)]);
    const all = L.reduce((p, h) => p + h.value, 0) + (cash || 0);
    return { days: n, since: D[0], base, counted: base / all, left: left.map((h) => h.key), worst: { loss: worst.loss, from: D[worst.s], to: D[worst.t] }, month: { loss: month.loss, from: D[month.s], to: D[month.t] }, path, now: path[path.length - 1][1], D, w, K };
  }
  // how the mix follows one market (its last 250 shared days): the slope says what a fall of that market has meant for the mix
  function follows(F, m) {
    const D = F.D.filter((d) => m.has(d)).slice(-251), x = [], y = []; if (D.length < 120) return null;
    for (let i = 1; i < D.length; i++) { x.push(m.get(D[i]) / m.get(D[i - 1]) - 1); y.push(F.K.reduce((p, h, k) => p + F.w[k] * (h.m.get(D[i]) / h.m.get(D[i - 1]) - 1), 0)); }
    const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n; let c = 0, u = 0, v = 0; for (let i = 0; i < n; i++) { c += (x[i] - mx) * (y[i] - my); u += (x[i] - mx) ** 2; v += (y[i] - my) ** 2; }
    return u > 0 && v > 0 ? { beta: c / u, r: c / Math.sqrt(u * v) } : null;
  }

  // ---- what the things you sold did after ----
  // T: the trades; ratio(t): the asset's price now over its price on the day of the sale, in euros and through splits (null: not known);
  // money(t): what the sale brought, in euros.
  function sold(T, ratio, money, today) {
    const S = (T || []).filter((t) => t && t.side === 'S' && t.q > 0 && t.p > 0 && t.d && !t.cfd), rows = []; let left = 0;
    for (const t of S) { const k = ratio(t), e = money(t); if (!(k > 0) || !(e > 0)) { left++; continue; } rows.push({ s: t.s, d: String(t.d).slice(0, 10), money: e, since: k - 1, saved: e * (1 - k) }); }
    const sum = (f) => rows.reduce((p, r) => p + f(r), 0), age = rows.map((r) => (Date.parse(today) - Date.parse(r.d)) / 864e5).sort((a, b) => a - b);
    return { n: rows.length, all: S.length, left, up: rows.filter((r) => r.since > 0).length, money: sum((r) => r.money), saved: sum((r) => r.saved), age: age.length ? age[age.length >> 1] : null, rows: rows.sort((a, b) => Math.abs(b.saved) - Math.abs(a.saved)) };
  }

  // ---- the screen ----
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }, NS = 'http://www.w3.org/2000/svg';
  const day = (d, y) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', y ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: '2-digit' });
  const BTC = 100000, memo = { key: '', F: null, by: null };
  function fallOf(H) {   // worked out again only when a history or a share of the money changes by more than a hundredth
    const L = window.SRBets.list(H), tot = window.SRBets.totalOf(H), cash = tot - L.reduce((p, h) => p + h.value, 0), key = L.map((h) => `${h.key}:${h.m ? h.m.size : 0}:${Math.round(100 * h.value / tot)}`).join();
    if (key !== memo.key) { memo.key = key; memo.F = fall(L, cash); memo.by = null; if (memo.F) for (const [id, name, drop] of [[BTC, 'Bitcoin', 0.3], [window.SRApp && SRApp.idOf ? SRApp.idOf('SPY') : null, 'the S&P 500', 0.2]]) { const x = window.SRBets._hist.get(+id), f = x && x.m ? follows(memo.F, x.m) : null; if (f && f.r >= 0.7 && (!memo.by || f.r > memo.by.r)) memo.by = Object.assign({ name, drop }, f); } }
    return memo.F;
  }
  function openFall(H) {
    const F = fallOf(H); if (!F || !window.SRPlan) return; const by = memo.by;
    window.SRPlan.sheet('If it falls', 'ck-sheet fall-sheet', (s) => {
      const hd = s.appendChild(el('div', 'ck-h')); hd.appendChild(el('b', 'down', pct(F.worst.loss))); { const q = hd.appendChild(el('span', '', `today's mix, ${day(F.worst.from, true)} to ${day(F.worst.to, true)}: `)); q.appendChild(el('span', 'ck-n', eur(F.base * F.worst.loss))); q.append(' on what you hold now'); }
      path(s, F);
      const row = (k, v, e) => { const r = s.appendChild(el('div', 'ck-r')); r.appendChild(el('span', '', k)); r.appendChild(el('b', '', v)); r.appendChild(el('b', 'ck-e', e)); };
      row('Its worst month', pct(F.month.loss), eur(F.base * F.month.loss));
      if (by) row(`If ${by.name} falls ${Math.round(100 * by.drop)}%, about`, pct(-Math.min(1, by.beta * by.drop)), eur(-F.base * Math.min(1, by.beta * by.drop)));
      if (F.now < 0) row('To be back at that top, it must rise', pct(1 / (1 + F.now) - 1), '');
      if (F.left.length) s.appendChild(el('p', 'bt-p', `Too little history, not counted: ${F.left.length > 3 ? `${F.left.slice(0, 2).join(', ')} and ${F.left.length - 2} more` : F.left.join(', ')} (${Math.round(100 * (1 - F.counted))}% of your money).`));
      const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How it is worked out'));
      for (const x of [`What you hold now, in today's shares, since ${day(F.since, true)}.`, 'Not your own past: you may not have held it then.', ...F.K.filter((h) => h.times).map((h) => `${h.key} counts ${h.times} times: it repeats ${h.times}× each day's move of ${h.of}.`), by ? `It has followed ${by.name}: ${by.beta.toFixed(1)}% for each 1%, over 250 days.` : 'It follows neither Bitcoin nor the S&P 500 closely enough to say more.', 'A worse fall than any before is possible.']) w.appendChild(el('p', 'bt-p', x));
    });
  }
  function path(box, F) {
    const W = 340, H = 120, Q = F.path, lo = Math.min(...Q.map((q) => q[1])), hi = Math.max(0, ...Q.map((q) => q[1])), x = (i) => (W * i) / (Q.length - 1 || 1), y = (v) => 8 + (H - 26) * (hi - v) / (hi - lo || 1);
    const s = box.appendChild(document.createElementNS(NS, 'svg')); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('class', 'ck-path'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `Today's mix since ${day(F.worst.from)}: ${pct(F.worst.loss)} at the lowest, ${pct(F.now)} now`);
    const add = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt) e.textContent = txt; return s.appendChild(e); };
    const line = Q.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q[1]).toFixed(1)}`).join(''); add('path', { d: `${line}L${W} ${y(0).toFixed(1)}L0 ${y(0).toFixed(1)}Z`, class: 'ck-a' }); add('line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'ck-0' }); add('path', { d: line, class: 'ck-l' });
    const at = Q.findIndex((q) => q[0] === F.worst.to); add('circle', { cx: x(at), cy: y(F.worst.loss), r: 4, class: 'ck-d' }); add('text', { x: 0, y: H - 2 }, day(Q[0][0])); add('text', { x: W, y: H - 2, 'text-anchor': 'end' }, day(Q[Q.length - 1][0]));
  }

  // the sales: read only when asked (a history for each thing ever sold), the answer kept on the device for the tile
  const SK = 'sr.sold', trades = () => { try { return ((SRApp.config() || {}).trades || []).filter((t) => t && t.side === 'S' && !t.cfd); } catch (e) { return []; } };
  const kept = () => { try { return JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { return null; } };
  // what a sold ticker is on eToro: itself, or the fund the app already prices it by (your holdings, the default list, Revolut's table), never a rough one
  const assetOf = (s) => {
    const st = SRApp._store && SRApp._store.holdings, D = (window.SR_HOLDINGS || []).find((x) => x.ticker === s), H = ((st && st.data) || []).find((x) => x.ticker === s), R = (window.SR_REVOLUT || []).find((x) => x.revolut_ticker === s);
    if (D && D.match === 'rough') return null; const a = SRLive.liveOf({ ticker: s, tracks: (H && H.tracks) || (D && D.tracks) || (R && R.us) || s }); return a && a.times ? null : a;   // three times each day's move is not the move since the sale: said as not priced
  };
  // the currency an asset is priced in: from eToro's own conversion rate, else from its listing; '' = not known, so not counted
  function curOf(symbol, conv) { const x = /\.([A-Z]{1,4})$/.exec(symbol || ''), k = x ? x[1] : ''; if (conv > 0 && Math.abs(conv - 1) < 1e-6) return 'USD'; if (!k || k === 'US') return conv > 0 ? '' : 'USD'; if (k === 'L') return conv > 0 ? 'GBP' : ''; return /^(DE|F|PA|AS|MI|MC|BR|HE|LS|IR|VI)$/.test(k) ? 'EUR' : ''; }
  async function readSold() {
    const X = window.SRTax; if (X.loadYard) await Promise.race([Promise.resolve(X.loadYard()).catch(() => null), new Promise((r) => setTimeout(r, 20000))]);   // the older euro-dollar rates
    const T = trades(), today = new Date().toISOString().slice(0, 10), ids = [...new Set(T.map((t) => t.s))], R = new Map(), wait = (p) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(() => r(null), 25000))]);
    await Promise.all(ids.map(async (s) => { const a = assetOf(s); if (!a || !a.id) return; const [d, w] = await Promise.all([wait(SRLive.candles(a.id, 'OneDay', 1000, 2)), wait(SRLive.candles(a.id, 'OneWeek', 1000, 2))]); const rows = X.joined(d, w); if (rows.length) R.set(s, { a, rows }); }));
    const need = [...R.values()].map((r) => +r.a.id); SRLive.want('sold', need); for (let i = 0; i < 24 && need.some((x) => !SRLive.quotes.has(x)); i++) await new Promise((r) => setTimeout(r, 250)); SRLive.want('sold', []);   // their live prices, six seconds at most
    const gb = [...R.values()].some((r) => /\.L$/.test(r.a.symbol || '')) ? await wait(SRLive.candles(2, 'OneDay', 1000, 2)) : null;   // dollars per pound
    const fx0 = X.fxOf(), fx = (d) => (fx0.first && d >= fx0.first ? fx0(d) : null);   // a day older than any rate read: not counted, rather than turned into euros at another day's rate
    const perEur = (cur, d) => { if (cur === 'EUR') return 1; const u = fx(d); if (cur === 'USD') return u; const g = cur === 'GBP' && gb && gb.length ? X.closeAt(gb, d) : null; return u > 0 && g > 0 ? u / g : null; };   // units of a currency for one euro, that day
    const ratio = (t) => { const r = R.get(t.s); if (!r) return null; const d = String(t.d).slice(0, 10), p0 = X.closeAt(r.rows, d), q = SRLive.quotes.get(r.a.id), p1 = q && q.price > 0 ? q.price : r.rows[r.rows.length - 1].close, cur = curOf(r.a.symbol, q && q.conv), f0 = cur ? perEur(cur, d) : null, f1 = cur ? perEur(cur, today) : null; return p0 > 0 && p1 > 0 && f0 > 0 && f1 > 0 ? (p1 / p0) * (f0 / f1) : null; };
    const money = (t) => { const d = String(t.d).slice(0, 10), f = t.c === 'EUR' ? 1 : t.c === 'USD' ? fx(d) : null; return f > 0 ? t.q * t.p / f : null; };
    const S = sold(T, ratio, money, today); for (const r of S.rows) { const a = R.get(r.s); if (a && a.a.proxy) r.by = a.a.symbol; } try { localStorage.setItem(SK, JSON.stringify({ n: S.n, up: S.up, saved: Math.round(S.saved), at: Date.now(), of: T.length })); } catch (e) { /* not kept */ }
    return S;
  }
  function openSold() {
    window.SRPlan.sheet('After you sold', 'ck-sheet sold-sheet', (s) => {
      const b = s.appendChild(el('div', '', `Reading what your ${trades().length} sales did next…`));
      readSold().then((S) => {
        b.remove(); if (!S.n) { s.appendChild(el('p', 'bt-p', 'No price could be read for what you sold.')); return; }
        const hd = s.appendChild(el('div', 'ck-h')); hd.appendChild(el('b', S.saved >= 0 ? 'up' : 'down', eur(S.saved, true))); hd.appendChild(el('span', '', S.saved >= 0 ? 'better than if you had kept it all until today' : 'worse than if you had kept it all until today'));
        const bar = s.appendChild(el('div', 'ck-bar')); bar.setAttribute('aria-hidden', 'true'); const f = bar.appendChild(el('i', 'is-ok')); f.style.flexGrow = S.n - S.up; const g = bar.appendChild(el('i', 'is-bad')); g.style.flexGrow = S.up;
        const lg = s.appendChild(el('div', 'ck-lg')); lg.appendChild(el('span', '', `${S.n - S.up} fell after you sold`)); lg.appendChild(el('span', '', `${S.up} rose`));
        if (S.age != null && S.age < 90) s.appendChild(el('p', 'bt-p', `Half of these sales are under ${Math.max(1, Math.round(S.age / 7))} weeks old: too early to judge.`));
        const list = s.appendChild(el('div')); let all = false; const draw = () => { list.replaceChildren(); for (const r of all ? S.rows : S.rows.slice(0, 8)) { const q = list.appendChild(el('div', 'ck-r')); const n = q.appendChild(el('span')); n.append(el('b', '', r.s), r.by ? ` ≈ ${r.by} ${day(r.d)}` : ` ${day(r.d)}`); q.appendChild(el('b', '', pct(r.since))); q.appendChild(el('b', 'ck-e ' + (r.saved >= 0 ? 'up' : 'down'), eur(r.saved, true))); } if (S.rows.length > 8) { const m = list.appendChild(el('button', 'btn ck-all', all ? 'Show fewer' : `Show all ${S.rows.length}`)); m.type = 'button'; m.addEventListener('click', () => { all = !all; draw(); }); } }; draw();
        if (S.left) s.appendChild(el('p', 'bt-p', `${S.left} more could not be priced: not counted.`));
        const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How it is worked out'));
        for (const x of ['First figure: how the price moved since the sale, in euros.', 'Second: what selling saved you, or cost you, against keeping it.', 'Before fees and tax, and without what you bought with the money.', 'It judges how it turned out, not whether the decision was sound.', ...(S.rows.some((r) => r.by) ? ['≈: a European fund, followed by its closest US one.'] : [])]) w.appendChild(el('p', 'bt-p', x));
        if (window.SRApp) SRApp.renderDraw('pfolio');
      }).catch(() => { b.textContent = 'It could not be read right now.'; });
    });
  }

  // ---- build 217: what every closed trade brought, after fees, in euros at each day's rate (Matteo, 29 Dec 2026, his Revolut statement: every trade since 2 November,
  // the closed ones too). One line an asset; a CFD apart from the share. A coin against its own average price here (the French whole-portfolio rule is the Taxes page's) ----
  function closed(trades, y, fx) {
    const R = window.SRTax.realised(trades, fx), years = Object.keys(R.years).map(Number).filter((k) => R.years[k].sales > 0).sort((a, b) => b - a); if (!years.length) return null; const Y = years.includes(y) ? y : years[0], M = new Map();
    for (const x of R.years[Y].list) { const k = x.s + (x.cfd ? ' CFD' : ''), r = M.get(k) || { s: k, n: 0, gain: 0, d: '' }; r.n++; r.gain += x.gain; if (x.d > r.d) r.d = x.d; M.set(k, r); }
    const rows = [...M.values()].sort((a, b) => b.gain - a.gain), div = (trades || []).filter((t) => t && t.side === 'D' && t.v > 0 && String(t.d).slice(0, 4) === String(Y)).reduce((q, t) => { const k = t.c === 'EUR' ? 1 : t.c === 'USD' ? fx(String(t.d).slice(0, 10)) : null; return k > 0 ? q + t.v / k : q; }, 0);
    return { y: Y, years, rows, sum: rows.reduce((q, r) => q + r.gain, 0), up: rows.filter((r) => r.gain > 0).length, sales: R.years[Y].sales, div, missing: R.missing, open: R.missing ? [] : R.open.filter((p) => !p.short) };
  }
  const all3 = () => { try { return ((SRApp.config() || {}).trades || []).filter(Boolean); } catch (e) { return []; } };
  const c2 = (v, sign) => `${v < 0 ? '−' : sign ? '+' : ''}€${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, dm = (d) => new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  function openClosed(y) {
    window.SRPlan.sheet('Closed trades', 'ck-sheet closed-sheet', (s) => {
      const C = closed(all3(), y, window.SRTax.fxOf()); if (!C) { s.appendChild(el('p', 'bt-p', 'Nothing sold yet.')); return; }
      if (C.years.length > 1) { const w = s.appendChild(el('div', 'vi-seg')); for (const k of C.years) { const b = w.appendChild(el('button', k === C.y ? 'is-on' : '', String(k))); b.type = 'button'; b.setAttribute('aria-pressed', String(k === C.y)); b.addEventListener('click', () => openClosed(k)); } }
      const hd = s.appendChild(el('div', 'ck-h')); hd.appendChild(el('b', C.sum >= 0 ? 'up' : 'down', c2(C.sum, true))); hd.appendChild(el('span', '', 'after fees, in euros'));
      const bar = s.appendChild(el('div', 'ck-bar')), dn = C.rows.length - C.up; bar.setAttribute('aria-hidden', 'true'); for (const [n, c] of [[C.up, 'is-ok'], [dn, 'is-bad']]) if (n) bar.appendChild(el('i', c)).style.flexGrow = n;
      const lg = s.appendChild(el('div', 'ck-lg')); lg.appendChild(el('span', '', `${C.up} with a gain`)); lg.appendChild(el('span', '', `${dn} with a loss`));
      const L = s.appendChild(el('div')), row = (box, a, b, v, cls) => { const q = box.appendChild(el('div', 'ck-r')), n = q.appendChild(el('span')); n.append(el('b', '', a), b ? ' ' + b : ''); q.appendChild(el('span')); q.appendChild(el('b', 'ck-e ' + (cls || ''), v)); return q; };
      for (const r of C.rows) row(L, r.s, `${r.n > 1 ? `${r.n} sales, last ` : ''}${dm(r.d)}`, c2(r.gain, true), r.gain >= 0 ? 'up' : 'down'); if (C.div > 0) row(L, 'Dividends', 'before tax', c2(C.div, true), 'up');
      const H = window.SRGuide ? window.SRGuide.holdings() : [], O = C.open.map((p) => ({ ...p, h: H.find((h) => h.ticker === p.s) })).filter((p) => p.h && p.h.value > 0).sort((a, b) => b.cost - a.cost);
      if (O.length) { const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'What you hold: paid in euros')); const v = O.reduce((q, p) => q + p.h.value, 0), k = O.reduce((q, p) => q + p.cost, 0); w.appendChild(el('p', 'bt-p', `Paid ${c2(k)} with fees, now ${c2(v)}.`));
        for (const p of O) row(w, p.s, `paid ${c2(p.cost)}`, c2(p.h.value - p.cost, true), p.h.value >= p.cost ? 'up' : 'down'); w.appendChild(el('p', 'bt-p', 'Revolut counts US shares in dollars and leaves fees out: its % differs.')); }
      const w = s.appendChild(el('details', 'bt-more')); w.appendChild(el('summary', '', 'How it is worked out'));
      for (const x of ['From your Revolut trades: price times number, less both fees.', 'Dollars become euros at each day’s rate, when bought and when sold.', 'Several purchases: their average price.', ...(C.missing ? [`${C.missing} trades left out: no euro rate for that day yet.`] : []), 'Tax is not taken off: see Taxes.']) w.appendChild(el('p', 'bt-p', x));
    });
  }

  // the tiles
  function tiles(box, H) {
    const B = window.SRBets; if (!B) return null; const L = B.list(H), T = trades(); if (L.length < 3 && !T.length) return null;
    const g = box.appendChild(el('div', 'ck-tiles')), add = (id, k, v, n, cls, go) => { const t = g.appendChild(el('button', 'ck-t')); t.type = 'button'; t.dataset.check = id; t.appendChild(el('small', '', k)); t.appendChild(el('b', cls || '', v)); t.appendChild(el('small', '', n)); if (go) t.addEventListener('click', go); else t.disabled = true; };
    if (L.length >= 3) {
      B.load([...L.map((h) => +h.id).filter((x) => x > 0), BTC, ...(SRApp.idOf && SRApp.idOf('SPY') ? [+SRApp.idOf('SPY')] : [])], () => { memo.key = ''; if (window.SRApp) SRApp.renderDraw('pfolio'); });
      const wait = L.some((h) => !h.asked), S = wait ? null : B.build(L, B.totalOf(H)), F = wait ? null : fallOf(H);
      if (wait) { add('bets', 'Same bets', '…', 'reading'); add('fall', 'Worst fall', '…', 'reading'); }
      else { if (S.eff) add('bets', 'Same bets', `≈ ${B.sets(S)}`, `of ${B.known(S)} holdings`, '', () => B.open(H)); if (F && F.worst.loss < 0) add('fall', 'Worst fall', pct(F.worst.loss, 0), F.counted >= 0.8 ? 'of today\'s mix' : `on ${Math.round(100 * F.counted)}% of it`, 'down', () => openFall(H)); }
    }
    if (T.length >= 5) { const K = kept(), ok = K && K.of === T.length; add('sold', 'After you sold', ok ? eur(K.saved, true) : `${T.length} sales`, ok ? `${K.up} of ${K.n} rose` : 'tap to check', ok ? (K.saved >= 0 ? 'up' : 'down') : '', openSold); }
    if (T.length && window.SRTax && window.SRTax.realised) { const C = closed(all3(), 0, window.SRTax.fxOf()); if (C) add('closed', 'Closed trades', eur(C.sum, true), `${C.up} of ${C.rows.length} up, ${C.y}`, C.sum >= 0 ? 'up' : 'down', () => openClosed(C.y)); }
    if (!g.children.length) { g.remove(); return null; } g.dataset.n = g.children.length; return g;
  }

  // ---- the big US announcements of the coming week (Today's first card): the labs' own calendar, sync repo lab/events.json ----
  const EV = { at: 0, list: [] }, NAME = { fed: 'Fed decision', cpi: 'US inflation', jobs: 'US jobs' };
  function ahead(now) {
    if (Date.now() - EV.at > 12 * 36e5 && window.SRSync && window.SRSync.getFile) { EV.at = Date.now(); Promise.resolve(window.SRSync.getFile('lab/events.json')).then((j) => { if (j && Array.isArray(j.events)) { EV.list = j.events; if (window.SRApp) SRApp.renderDraw('today'); } }).catch(() => { EV.at = Date.now() - 11 * 36e5; }); }
    now = now || Date.now(); return EV.list.filter((e) => e[0] > now && e[0] < now + 7 * 864e5 && NAME[e[1]]).map((e) => `${NAME[e[1]]} ${new Date(e[0]).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')}`);
  }
  window.SRChecks = { fall, follows, sold, tiles, ahead, openFall, openSold, curOf, _ev: EV, closed, openClosed };
})();
