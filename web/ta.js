/* global module */
// Chart indicators as code: one set of definitions for the screener in the app and for the test on history (tools/ta/bt.js).
// Every signal on day t uses bars up to t only. A pivot high/low (5 bars each side) is known 5 bars after it formed.
(function (root) {
  'use strict';
  const K = 5, LOOK = 250;
  function prep(b) {
    const n = b.length, c = b.map((x) => x.close), h = b.map((x) => x.high), l = b.map((x) => x.low), o = b.map((x) => x.open);
    const sma = (k) => { const out = new Array(n).fill(null); let s = 0; for (let i = 0; i < n; i++) { s += c[i]; if (i >= k) s -= c[i - k]; if (i >= k - 1) out[i] = s / k; } return out; };
    const rsi = new Array(n).fill(null), atr = new Array(n).fill(null); let up = 0, dn = 0, a = 0;
    for (let i = 1; i < n; i++) {
      const d = c[i] - c[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0), tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
      if (i <= 14) { up += u / 14; dn += w / 14; a += tr / 14; } else { up = (up * 13 + u) / 14; dn = (dn * 13 + w) / 14; a = (a * 13 + tr) / 14; }
      if (i >= 14) { rsi[i] = dn === 0 ? 100 : 100 - 100 / (1 + up / dn); atr[i] = a; }
    }
    const ph = [], pl = [];
    for (let i = K; i < n - K; i++) {
      let isH = true, isL = true;
      for (let j = i - K; j <= i + K; j++) { if (j === i) continue; if (h[j] >= h[i]) isH = false; if (l[j] <= l[i]) isL = false; }
      if (isH) ph.push(i);
      if (isL) pl.push(i);
    }
    return { n, c, h, l, o, s20: sma(20), s50: sma(50), s200: sma(200), rsi, atr, ph, pl };
  }
  // horizontal zones: pivot highs and lows of the last year that sit within 1.5% of each other, at least two of them
  function zonesAt(P, t, hs, ls) {
    const pts = [];
    for (const p of hs) pts.push(P.h[p]);
    for (const p of ls) pts.push(P.l[p]);
    pts.sort((x, y) => x - y);
    const out = []; let g = [];
    const flush = () => { if (g.length >= 2) out.push({ p: g.reduce((s, x) => s + x, 0) / g.length, n: g.length }); g = []; };
    for (const x of pts) { if (g.length && x > g[0] * 1.015) flush(); g.push(x); }
    flush();
    return out;
  }
  const BULL = ['sup', 'ma50_sup', 'ma200_sup', 'fib_sup', 'tl_sup', 'gap_sup', 'rsi30', 'div_bull'];
  const BEAR = ['res', 'ma50_res', 'ma200_res', 'fib_res', 'tl_res', 'gap_res', 'rsi70', 'div_bear'];
  // candle signals (the day's own shape) and what happens right after a breakout
  const CANDLE = { tail_top: [-1, 'Topping tail after a rise'], tail_bot: [1, 'Bottoming tail after a fall'], engulf_bull: [1, 'Bullish engulfing after a fall'], engulf_bear: [-1, 'Bearish engulfing after a rise'],
    rev_up: [1, 'Reversal day up from a 20-day low'], rev_dn: [-1, 'Reversal day down from a 20-day high'], neg_bull: [1, 'Strong down candle negated the next day'], neg_bear: [-1, 'Strong up candle negated the next day'],
    brk_up_conf: [1, 'Breakout confirmed the next day'], brk_up_fail: [-1, 'Breakout failed: back below the level'], brk_dn_conf: [-1, 'Breakdown confirmed the next day'], brk_dn_fail: [1, 'Breakdown failed: back above the level'],
    tl_brk_up_conf: [1, 'Trendline break confirmed the next day'], tl_brk_up_fail: [-1, 'Trendline break failed within 5 days'] };
  const SIDE = { tri_brk_up: 1, wedge_fall_brk: 1, tri_brk_dn: -1, wedge_rise_brk: -1, sup3: 1, sup4: 1, res3: -1, res4: -1, sup: 1, ma50_sup: 1, ma200_sup: 1, fib_sup: 1, tl_sup: 1, gap_sup: 1, rsi30: 1, div_bull: 1, golden: 1, brk_up: 1, tl_brk_up: 1, hi250: 1, ihs: 1, cup: 1, conf2: 1, conf3: 1,
    res: -1, ma50_res: -1, ma200_res: -1, fib_res: -1, tl_res: -1, gap_res: -1, rsi70: -1, div_bear: -1, death: -1, brk_dn: -1, tl_brk_dn: -1, lo250: -1, hs: -1, conf2_res: -1, conf3_res: -1 };
  const NAME = { model: 'Buy score above the bar', tri_brk_up: 'Break up out of a triangle', wedge_fall_brk: 'Break up out of a falling wedge', tri_brk_dn: 'Break down out of a triangle', wedge_rise_brk: 'Break down out of a rising wedge', sup3: 'Touch of a support made of 3+ pivots', sup4: 'Touch of a support made of 4+ pivots', res3: 'Touch of a resistance made of 3+ pivots', res4: 'Touch of a resistance made of 4+ pivots', sup: 'Touch of a horizontal support', res: 'Touch of a horizontal resistance', ma50_sup: 'Pullback to the 50-day average in an uptrend', ma50_res: 'Rally to the 50-day average in a downtrend',
    ma200_sup: 'Touch of the 200-day average from above', ma200_res: 'Touch of the 200-day average from below', fib_sup: 'Fibonacci retracement of a rise (38-62%)', fib_res: 'Fibonacci retracement of a fall (38-62%)',
    tl_sup: 'Touch of a rising trendline', tl_res: 'Touch of a falling trendline', tl_brk_up: 'Break above a falling trendline', tl_brk_dn: 'Break below a rising trendline', gap_sup: 'Fill of a gap up', gap_res: 'Fill of a gap down',
    rsi30: 'RSI falls below 30', rsi70: 'RSI rises above 70', div_bull: 'Bullish RSI divergence', div_bear: 'Bearish RSI divergence', golden: 'Golden cross (50 over 200)', death: 'Death cross (50 under 200)',
    brk_up: 'Break above a horizontal resistance', brk_dn: 'Break below a horizontal support', hi250: 'New 1-year high', lo250: 'New 1-year low', ihs: 'Inverse head and shoulders, neckline broken', hs: 'Head and shoulders, neckline broken',
    cup: 'Cup and handle, rim broken', conf2: 'Two buy signals at once', conf3: 'Three or more buy signals at once', conf2_res: 'Two sell signals at once', conf3_res: 'Three or more sell signals at once' };

  for (const [k, v] of Object.entries(CANDLE)) { SIDE[k] = v[0]; NAME[k] = v[1]; }
  // events[t] = list of signal ids that fired at the close of day t
  function scan(bars, opts) {
    const P = prep(bars), { n, c, h, l, s50, s200, rsi } = P, ev = new Array(n);
    const short = !!(opts && opts.short), from = Math.max(short ? 60 : 200, (opts && opts.from) || 0);   // short: an asset with under a year of history
    let ihK = 0, ilK = 0;                         // pivots known so far: ph[0..ihK), pl[0..ilK)
    const ups = [], downs = [];                   // unfilled gaps
    let tlS = null, tlR = null, lastHi = -99, lastLo = -99, fibKey = '', fibHit = {};
    let pUp = null, pDn = null, pTl = null;      // a breakout waiting for its confirmation or its failure
    for (let t = 1; t < n; t++) {
      const e = [];
      while (ihK < P.ph.length && P.ph[ihK] + K <= t) ihK++;
      while (ilK < P.pl.length && P.pl[ilK] + K <= t) ilK++;
      // gaps are tracked from the start so that old ones are known
      for (let i = ups.length - 1; i >= 0; i--) { const g = ups[i]; if (t - g.at > 120) ups.splice(i, 1); else if (l[t] <= g.edge * 1.005) { if (t >= from) e.push('gap_sup'); ups.splice(i, 1); } }
      for (let i = downs.length - 1; i >= 0; i--) { const g = downs[i]; if (t - g.at > 120) downs.splice(i, 1); else if (h[t] >= g.edge * 0.995) { if (t >= from) e.push('gap_res'); downs.splice(i, 1); } }
      if (l[t] > h[t - 1] * 1.01) ups.push({ edge: h[t - 1], at: t });
      if (h[t] < l[t - 1] * 0.99) downs.push({ edge: l[t - 1], at: t });
      if (t < from || (!short && s200[t - 1] == null)) { ev[t] = e.length ? [...new Set(e)] : null; continue; }
      const has200 = s200[t - 1] != null;
      const hs = [], ls = [];
      for (let i = ihK - 1; i >= 0 && P.ph[i] >= t - LOOK; i--) hs.push(P.ph[i]);
      for (let i = ilK - 1; i >= 0 && P.pl[i] >= t - LOOK; i--) ls.push(P.pl[i]);
      // the days after a breakout: confirmed (next day closes higher and stays above the level) or failed (closes back through it within 5 days)
      if (pUp) { if (t - pUp.at > 5) pUp = null; else if (c[t] < pUp.p * 0.99) { e.push('brk_up_fail'); pUp = null; } else if (t === pUp.at + 1 && c[t] > pUp.c && l[t] > pUp.p) e.push('brk_up_conf'); }
      if (pDn) { if (t - pDn.at > 5) pDn = null; else if (c[t] > pDn.p * 1.01) { e.push('brk_dn_fail'); pDn = null; } else if (t === pDn.at + 1 && c[t] < pDn.c && h[t] < pDn.p) e.push('brk_dn_conf'); }
      if (pTl) { if (t - pTl.at > 5) pTl = null; else if (c[t] < pTl.lo) { e.push('tl_brk_up_fail'); pTl = null; } else if (t === pTl.at + 1 && c[t] > pTl.c) e.push('tl_brk_up_conf'); }
      // horizontal support and resistance
      for (const z of zonesAt(P, t, hs, ls)) {
        if (l[t - 1] > z.p * 1.01 && l[t] <= z.p * 1.01 && c[t] >= z.p * 0.98) { e.push('sup'); if (z.n >= 3) e.push('sup3'); if (z.n >= 4) e.push('sup4'); }
        if (h[t - 1] < z.p * 0.99 && h[t] >= z.p * 0.99 && c[t] <= z.p * 1.02) { e.push('res'); if (z.n >= 3) e.push('res3'); if (z.n >= 4) e.push('res4'); }
        if (c[t - 1] <= z.p * 1.01 && c[t] > z.p * 1.01 && c[t - 5] < z.p) { e.push('brk_up'); pUp = { at: t, p: z.p, c: c[t] }; }
        if (c[t - 1] >= z.p * 0.99 && c[t] < z.p * 0.99 && c[t - 5] > z.p) { e.push('brk_dn'); pDn = { at: t, p: z.p, c: c[t] }; }
      }
      // moving averages
      const above = (s, k) => { for (let j = t - k; j < t; j++) if (!(c[j] > s[j])) return false; return true; };
      const below = (s, k) => { for (let j = t - k; j < t; j++) if (!(c[j] < s[j])) return false; return true; };
      if ((!has200 || c[t] > s200[t]) && above(s50, 10) && l[t] <= s50[t] * 1.005 && c[t] >= s50[t] * 0.98) e.push('ma50_sup');
      if ((!has200 || c[t] < s200[t]) && below(s50, 10) && h[t] >= s50[t] * 0.995 && c[t] <= s50[t] * 1.02) e.push('ma50_res');
      if (has200 && above(s200, 20) && l[t] <= s200[t] * 1.005 && c[t] >= s200[t] * 0.98) e.push('ma200_sup');
      if (has200 && below(s200, 20) && h[t] >= s200[t] * 0.995 && c[t] <= s200[t] * 1.02) e.push('ma200_res');
      if (has200 && s50[t] > s200[t] && s50[t - 1] <= s200[t - 1]) e.push('golden');
      if (has200 && s50[t] < s200[t] && s50[t - 1] >= s200[t - 1]) e.push('death');
      // RSI
      if (rsi[t] < 30 && rsi[t - 1] >= 30) e.push('rsi30');
      if (rsi[t] > 70 && rsi[t - 1] <= 70) e.push('rsi70');
      if (ilK >= 2 && P.pl[ilK - 1] + K === t) { const p2 = P.pl[ilK - 1], p1 = P.pl[ilK - 2]; if (p2 - p1 <= 60 && l[p2] < l[p1] && rsi[p1] < 40 && rsi[p2] > rsi[p1] + 2) e.push('div_bull'); }
      if (ihK >= 2 && P.ph[ihK - 1] + K === t) { const p2 = P.ph[ihK - 1], p1 = P.ph[ihK - 2]; if (p2 - p1 <= 60 && h[p2] > h[p1] && rsi[p1] > 60 && rsi[p2] < rsi[p1] - 2) e.push('div_bear'); }
      // Fibonacci: the last big swing between the extreme pivots of the year
      if (hs.length && ls.length) {
        let hi = hs[0], lo = ls[0];
        for (const p of hs) if (h[p] > h[hi]) hi = p;
        for (const p of ls) if (l[p] < l[lo]) lo = p;
        if (hi > lo && h[hi] / l[lo] >= 1.15) {                       // a rise, now retracing
          const key = 'u' + hi + '_' + lo; if (key !== fibKey) { fibKey = key; fibHit = {}; }
          for (const r of [0.382, 0.5, 0.618]) { const f = h[hi] - r * (h[hi] - l[lo]); if (!fibHit[r] && l[t - 1] > f * 1.01 && l[t] <= f * 1.01 && c[t] >= f * 0.98) { e.push('fib_sup'); fibHit[r] = 1; } }
        } else if (lo > hi && h[hi] / l[lo] >= 1.15) {                // a fall, now bouncing
          const key = 'd' + hi + '_' + lo; if (key !== fibKey) { fibKey = key; fibHit = {}; }
          for (const r of [0.382, 0.5, 0.618]) { const f = l[lo] + r * (h[hi] - l[lo]); if (!fibHit[r] && h[t - 1] < f * 0.99 && h[t] >= f * 0.99 && c[t] <= f * 1.02) { e.push('fib_res'); fibHit[r] = 1; } }
        }
      }
      // trendlines through the last two pivots (straight on a log scale)
      const lineAt = (T, x) => T.a * Math.pow(T.b / T.a, (x - T.i) / (T.j - T.i));
      if (ilK >= 2) { const p2 = P.pl[ilK - 1], p1 = P.pl[ilK - 2]; if ((!tlS || tlS.j !== p2) && l[p2] > l[p1] && p2 - p1 >= 10) tlS = { i: p1, j: p2, a: l[p1], b: l[p2], dead: false }; }
      if (ihK >= 2) { const p2 = P.ph[ihK - 1], p1 = P.ph[ihK - 2]; if ((!tlR || tlR.j !== p2) && h[p2] < h[p1] && p2 - p1 >= 10) tlR = { i: p1, j: p2, a: h[p1], b: h[p2], dead: false }; }
      if (tlS && !tlS.dead && t - tlS.j <= 120) {
        const v = lineAt(tlS, t), v1 = lineAt(tlS, t - 1);
        if (c[t] < v * 0.99) { e.push('tl_brk_dn'); tlS.dead = true; } else if (l[t - 1] > v1 * 1.01 && l[t] <= v * 1.01) e.push('tl_sup');
      }
      if (tlR && !tlR.dead && t - tlR.j <= 120) {
        const v = lineAt(tlR, t), v1 = lineAt(tlR, t - 1);
        if (c[t] > v * 1.01) { e.push('tl_brk_up'); tlR.dead = true; pTl = { at: t, c: c[t], lo: l[t] }; } else if (h[t - 1] < v1 * 0.99 && h[t] >= v * 0.99) e.push('tl_res');
      }
      // new 1-year closing highs and lows (first in 20 days)
      let mx = -Infinity, mn = Infinity; for (let j = t - LOOK; j < t; j++) if (j >= 0) { if (c[j] > mx) mx = c[j]; if (c[j] < mn) mn = c[j]; }
      if (c[t] > mx) { if (t - lastHi > 20 && (!short || t >= LOOK)) e.push('hi250'); lastHi = t; }
      if (c[t] < mn) { if (t - lastLo > 20 && (!short || t >= LOOK)) e.push('lo250'); lastLo = t; }
      // head and shoulders (three pivots, the middle one the extreme, shoulders within 6%), on the break of the neckline
      if (ilK >= 3) { const [a, b, d] = [P.pl[ilK - 3], P.pl[ilK - 2], P.pl[ilK - 1]];
        if (d - a >= 20 && d - a <= 150 && t - d <= 40 && l[b] <= 0.96 * Math.min(l[a], l[d]) && Math.abs(l[a] / l[d] - 1) <= 0.06) { let N = -Infinity; for (let j = a; j <= d; j++) if (h[j] > N) N = h[j]; if (c[t] > N && c[t - 1] <= N) e.push('ihs'); } }
      if (ihK >= 3) { const [a, b, d] = [P.ph[ihK - 3], P.ph[ihK - 2], P.ph[ihK - 1]];
        if (d - a >= 20 && d - a <= 150 && t - d <= 40 && h[b] >= 1.04 * Math.max(h[a], h[d]) && Math.abs(h[a] / h[d] - 1) <= 0.06) { let N = Infinity; for (let j = a; j <= d; j++) if (l[j] < N) N = l[j]; if (c[t] < N && c[t - 1] >= N) e.push('hs'); } }
      // cup and handle: a 12-35% rounded dip below an old high, a recovery to it, a shallow pullback, then a close above the rim
      if (t >= 210) {
        let iA = t - 200; for (let j = t - 200; j <= t - 30; j++) if (h[j] > h[iA]) iA = j;
        const A = h[iA];
        if (c[t] > A && c[t - 1] <= A) {
          let iB = iA + 1; for (let j = iA + 1; j <= t - 8; j++) if (l[j] < l[iB]) iB = j;
          const B = l[iB], depth = 1 - B / A;
          if (depth >= 0.12 && depth <= 0.35 && iB - iA >= 10) {
            let iC = -1; for (let j = iB + 10; j <= t - 5; j++) if (h[j] >= 0.95 * A) { iC = j; break; }
            if (iC > 0) { let lowH = Infinity, hiH = -Infinity; for (let j = iC; j < t; j++) { if (l[j] < lowH) lowH = l[j]; if (h[j] > hiH) hiH = h[j]; }
              if (lowH >= B + 0.5 * (A - B) && lowH <= 0.97 * hiH) e.push('cup'); }
          }
        }
      }
      { // candles: the shape of the day, read at its close
        const A = P.atr[t], o = P.o, rng = h[t] - l[t], body = Math.abs(c[t] - o[t]), upW = h[t] - Math.max(o[t], c[t]), loW = Math.min(o[t], c[t]) - l[t];
        if (A > 0 && rng > 0) {
          const pos = (c[t] - l[t]) / rng, ch5 = c[t - 1] - c[t - 6], pb = Math.abs(c[t - 1] - o[t - 1]), A1 = P.atr[t - 1] || A;
          let hi20 = -Infinity, lo20 = Infinity; for (let j = t - 20; j < t; j++) { if (h[j] > hi20) hi20 = h[j]; if (l[j] < lo20) lo20 = l[j]; }
          if (rng >= 0.8 * A && upW >= 0.6 * rng && pos <= 0.4 && (h[t] >= hi20 || ch5 >= A)) e.push('tail_top');
          if (rng >= 0.8 * A && loW >= 0.6 * rng && pos >= 0.6 && (l[t] <= lo20 || ch5 <= -A)) e.push('tail_bot');
          if (c[t] > o[t] && c[t - 1] < o[t - 1] && c[t] >= o[t - 1] && o[t] <= c[t - 1] && body >= 0.6 * A && ch5 <= -A) e.push('engulf_bull');
          if (c[t] < o[t] && c[t - 1] > o[t - 1] && c[t] <= o[t - 1] && o[t] >= c[t - 1] && body >= 0.6 * A && ch5 >= A) e.push('engulf_bear');
          if (l[t] < lo20 && c[t] > c[t - 1] && c[t] > o[t] && pos >= 0.65) e.push('rev_up');
          if (h[t] > hi20 && c[t] < c[t - 1] && c[t] < o[t] && pos <= 0.35) e.push('rev_dn');
          if (c[t - 1] < o[t - 1] && pb >= 0.7 * A1 && c[t] > h[t - 1]) e.push('neg_bull');
          if (c[t - 1] > o[t - 1] && pb >= 0.7 * A1 && c[t] < l[t - 1]) e.push('neg_bear');
        }
      }
      const u = [...new Set(e)], nb = u.filter((x) => BULL.includes(x)).length, ns = u.filter((x) => BEAR.includes(x)).length;
      if (nb >= 3) u.push('conf3'); else if (nb === 2) u.push('conf2');
      if (ns >= 3) u.push('conf3_res'); else if (ns === 2) u.push('conf2_res');
      ev[t] = u.length ? u : null;
    }
    return { P, events: ev };
  }
  // The picture today for one asset: every level, merged into zones where several fall within 1.5% of each other,
  // the nearest support and resistance, and the signals of the last 5 bars. `live` is the live price, if any.
  function analyze(bars, live) {
    const n = bars.length; if (n < 80) return null;
    const young = n < 260, R = scan(bars, { from: Math.max(young ? 60 : 0, n - 130), short: young }), P = R.P, t = n - 1, { c, h, l } = P, px = live > 0 ? live : c[t], raw = [];
    const add = (p, k) => { if (p > 0 && isFinite(p)) raw.push({ p, k }); };
    add(P.s20[t], '20-day average'); add(P.s50[t], '50-day average'); add(P.s200[t], '200-day average');
    const hs = P.ph.filter((p) => p + K <= t && p >= t - LOOK), ls = P.pl.filter((p) => p + K <= t && p >= t - LOOK);
    for (const z of zonesAt(P, t, hs, ls)) add(z.p, 'pivots ×' + z.n);
    if (hs.length && ls.length) {
      let hi = hs[0], lo = ls[0];
      for (const p of hs) if (h[p] > h[hi]) hi = p;
      for (const p of ls) if (l[p] < l[lo]) lo = p;
      if (h[hi] / l[lo] >= 1.15) for (const r of [0.382, 0.5, 0.618]) add(hi > lo ? h[hi] - r * (h[hi] - l[lo]) : l[lo] + r * (h[hi] - l[lo]), 'Fibonacci ' + (r * 100).toFixed(1) + '%');
    }
    const line = (i, j, a, b2, x) => a * Math.pow(b2 / a, (x - i) / (j - i));
    if (ls.length >= 2) { const p2 = ls[ls.length - 1], p1 = ls[ls.length - 2]; if (l[p2] > l[p1] && p2 - p1 >= 10 && t - p2 <= 120) { let ok = true; for (let j = p2 + 1; j <= t; j++) if (c[j] < line(p1, p2, l[p1], l[p2], j) * 0.99) ok = false; if (ok) add(line(p1, p2, l[p1], l[p2], t), 'rising trendline'); } }
    if (hs.length >= 2) { const p2 = hs[hs.length - 1], p1 = hs[hs.length - 2]; if (h[p2] < h[p1] && p2 - p1 >= 10 && t - p2 <= 120) { let ok = true; for (let j = p2 + 1; j <= t; j++) if (c[j] > line(p1, p2, h[p1], h[p2], j) * 1.01) ok = false; if (ok) add(line(p1, p2, h[p1], h[p2], t), 'falling trendline'); } }
    for (let g = Math.max(1, t - 120); g <= t; g++) {
      if (l[g] > h[g - 1] * 1.01) { let m = Infinity; for (let j = g; j <= t; j++) if (l[j] < m) m = l[j]; if (m > h[g - 1] * 1.005) add(h[g - 1], 'gap to fill'); }
      if (h[g] < l[g - 1] * 0.99) { let m = -Infinity; for (let j = g; j <= t; j++) if (h[j] > m) m = h[j]; if (m < l[g - 1] * 0.995) add(l[g - 1], 'gap to fill'); }
    }
    let mx = -Infinity, mn = Infinity; for (let j = Math.max(0, t - LOOK + 1); j <= t; j++) { if (h[j] > mx) mx = h[j]; if (l[j] < mn) mn = l[j]; }
    add(mx, young ? 'high since listing' : '1-year high'); add(mn, young ? 'low since listing' : '1-year low');
    raw.sort((x, y) => x.p - y.p);
    const levels = []; let g = [];
    const flush = () => { if (g.length) { const kinds = [...new Set(g.map((x) => x.k))], p = g.reduce((s2, x) => s2 + x.p, 0) / g.length; levels.push({ p, kinds, n: kinds.length, side: p >= px ? 'res' : 'sup', dist: p / px - 1 }); } g = []; };
    for (const x of raw) { if (g.length && x.p > g[0].p * 1.015) flush(); g.push(x); }
    flush();
    const below = levels.filter((z) => z.dist < -0.003).sort((x, y) => y.p - x.p), above = levels.filter((z) => z.dist > 0.003).sort((x, y) => x.p - y.p);
    const signals = [];
    for (let d = 0; d <= 5; d++) for (const id of R.events[t - d] || []) if (!signals.some((x) => x.id === id)) signals.push({ id, name: NAME[id], side: SIDE[id], ago: d, date: bars[t - d].date });
    // breaks out of a triangle or a wedge (the drawn lines, as known the day before), last 5 bars
    for (let d = 0; d <= 5 && t - d - 261 >= 0; d++) {
      const G0 = geometry(bars.slice(t - d - 261, t - d)), cc = c[t - d], c1 = c[t - d - 1], tol = 0.6 * P.atr[t - d];
      const Rr = G0.lines.find((x) => x.kind === 'res'), Ss = G0.lines.find((x) => x.kind === 'sup');
      const up = Rr && cc > Rr.now + Rr.m + tol && c1 <= Rr.now + tol, dn = Ss && cc < Ss.now + Ss.m - tol && c1 >= Ss.now - tol;
      const add2 = (id) => { if (!signals.some((x) => x.id === id)) signals.push({ id, name: NAME[id], side: SIDE[id], ago: d, date: bars[t - d].date }); };
      if (up && G0.pattern === 'Triangle') add2('tri_brk_up');
      if (up && G0.pattern === 'Falling wedge') add2('wedge_fall_brk');
      if (dn && G0.pattern === 'Triangle') add2('tri_brk_dn');
      if (dn && G0.pattern === 'Rising wedge') add2('wedge_rise_brk');
    }
    return { price: px, date: bars[t].date, rsi: P.rsi[t], atr: P.atr[t], above50: px > P.s50[t], above200: P.s200[t] == null ? null : px > P.s200[t], young, days: n, s50: P.s50[t], s200: P.s200[t], levels, below, above, div: divergence(P, t, bars),
      sup: below[0] || null, res: above[0] || null, rr: below[0] && above[0] ? above[0].dist / -below[0].dist : null, signals, chg5: c[t] / c[t - 5] - 1, chg20: c[t] / c[t - 20] - 1 };
  }
  // RSI divergences scored 0 to 100, for ranking every asset (Matteo, 24 Nov 2026: "Implement RSI bull and bear divergencies ranking
  // score for all assets"). Bullish: the price makes a lower low (pivot lows, 5 bars each side, so known 5 bars later) while RSI
  // makes a higher low; bearish: a higher high with a lower RSI high. Pairs of pivots 5 to 60 bars apart, the second within the
  // last 20 bars and not broken since (a close beyond its low or high ends it). The score weighs how far RSI disagrees (35%:
  // 2 points of RSI give 0, 15 give all), how far the price went (20%: 6% gives all), how stretched RSI was at the first pivot
  // (25%: from 40 down to 25 for a bull, 60 up to 75 for a bear) and how far the price has turned since (20%: 2 ATR gives all),
  // all times how fresh it is (from 1 when the second pivot is known, down to 0 at 20 bars). The strongest pair is kept.
  function divergence(P, t, bars) {
    const { c, h, l, rsi, atr } = P, cl = (x) => Math.max(0, Math.min(1, x)), A = atr[t] > 0 ? atr[t] : null, out = { bull: null, bear: null };
    const side = (piv, bull) => {
      const known = piv.filter((p) => p + K <= t), p2 = known[known.length - 1]; if (p2 == null || t - p2 > 20 || rsi[p2] == null) return null;
      for (let j = p2 + 1; j <= t; j++) if (bull ? c[j] < l[p2] : c[j] > h[p2]) return null;   // broken since
      let best = null;
      for (let k = known.length - 2; k >= Math.max(0, known.length - 4); k--) {
        const p1 = known[k]; if (p2 - p1 > 60) break; if (p2 - p1 < 5 || rsi[p1] == null) continue;
        const x1 = bull ? l[p1] : h[p1], x2 = bull ? l[p2] : h[p2], r1 = rsi[p1], r2 = rsi[p2];
        if (bull ? !(x2 < x1 && r2 > r1 + 2 && r1 < 45) : !(x2 > x1 && r2 < r1 - 2 && r1 > 55)) continue;
        if (Math.abs(x2 / x1 - 1) > 0.35) continue;   // a move that big between two pivots is a bad candle or a split, not a divergence
        const gap = Math.abs(r2 - r1), mv = Math.abs(x2 / x1 - 1), st = bull ? (40 - r1) / 15 : (r1 - 60) / 15, turn = A ? (bull ? c[t] - x2 : x2 - c[t]) / (2 * A) : 0;
        const fresh = cl(1 - (t - p2 - K) / (20 - K)), s = Math.round(100 * fresh * (0.35 * cl((gap - 2) / 13) + 0.2 * cl(mv / 0.06) + 0.25 * cl(st) + 0.2 * cl(turn)));
        if (s > 0 && (!best || s > best.s)) best = { s, r1: +r1.toFixed(1), r2: +r2.toFixed(1), x1, x2, move: x2 / x1 - 1, d1: bars[p1].date, d2: bars[p2].date, age: t - p2 };
      }
      return best;
    };
    out.bull = side(P.pl, true); out.bear = side(P.ph, false); return out;
  }
  // The history test for ONE asset on its own candles (same rule as the big test: next open, +2 ATR before -2 ATR within 20 days),
  // with its first half against its second half as a walk-forward check.
  function backtest(bars) {
    const { P, events } = scan(bars), n = P.n, end = n - 21; if (end - 200 < 120) return null;
    const half = Math.floor((200 + end) / 2), any = [{ n: 0, b: 0, s: 0 }, { n: 0, b: 0, s: 0 }], by = {};
    for (let t = 200; t < end; t++) {
      const en = P.o[t + 1], A = P.atr[t]; let res = 0;
      for (let j = t + 1; j <= t + 20; j++) { const hu = P.h[j] >= en + 2 * A, hd = P.l[j] <= en - 2 * A; if (hu && hd) { res = 3; break; } if (hu) { res = 1; break; } if (hd) { res = 2; break; } }
      const bw = res === 1 || (res === 0 && P.c[t + 20] > en) ? 1 : 0, sw = res === 2 || (res === 0 && P.c[t + 20] < en) ? 1 : 0, k = t < half ? 0 : 1;
      any[k].n++; any[k].b += bw; any[k].s += sw;
      for (const id of events[t] || []) { const x = (by[id] = by[id] || { n: 0, w: 0, h: [{ n: 0, w: 0 }, { n: 0, w: 0 }] }), w = SIDE[id] > 0 ? bw : sw; x.n++; x.w += w; x.h[k].n++; x.h[k].w += w; }
    }
    const rate = (k, side) => (side > 0 ? any[k].b : any[k].s) / Math.max(1, any[k].n), N = any[0].n + any[1].n;
    for (const [id, x] of Object.entries(by)) {
      const side = SIDE[id]; x.win = x.w / x.n; x.base = ((side > 0 ? any[0].b + any[1].b : any[0].s + any[1].s)) / N; x.edge = x.win - x.base;
      x.e1 = x.h[0].n >= 3 ? x.h[0].w / x.h[0].n - rate(0, side) : null; x.e2 = x.h[1].n >= 3 ? x.h[1].w / x.h[1].n - rate(1, side) : null;
    }
    return { days: N, from: bars[200].date, to: bars[end - 1].date, anyBuy: (any[0].b + any[1].b) / N, anySell: (any[0].s + any[1].s) / N, by };
  }
  // What to DRAW on the candles of any timeframe: the best support and resistance trendlines (a line counts when at least two
  // pivots sit on it within a tolerance of 0.6 ATR and no close has gone through it), unfilled gaps, and a wedge or triangle
  // when the two lines converge. For display: the tested signals above keep their own, stricter definitions.
  function geometry(b) {
    const n = b.length; if (n < 60) return { lines: [], gaps: [], pattern: null };
    const P = prep(b), t = n - 1, { c, h, l } = P, tol = 0.6 * (P.atr[t] || h[t] - l[t]), from = Math.max(0, t - 160);
    const best = (piv, val, side) => {
      const ps = piv.filter((p) => p >= from); let out = null;
      for (let a = 0; a < ps.length; a++) for (let d = a + 1; d < ps.length; d++) {
        const i = ps[a], j = ps[d]; if (j - i < 10) continue;
        const m = (val[j] - val[i]) / (j - i), at = (x) => val[i] + m * (x - i);
        let ok = true; for (let x = i; x <= t; x++) if (side > 0 ? c[x] < at(x) - tol : c[x] > at(x) + tol) { ok = false; break; }
        if (!ok) continue;
        const touch = ps.filter((q) => q >= i && Math.abs(val[q] - at(q)) <= tol), score = touch.length * 10 + (j - i) / 10 + (t - j < 60 ? 5 : 0);
        if (touch.length >= 2 && (!out || score > out.score)) out = { kind: side > 0 ? 'sup' : 'res', i, j, p1: val[i], p2: val[j], m, now: at(t), at0: at, touches: touch.length, pts: touch.map((q) => [q, val[q]]), score };
      }
      return out;
    };
    const S = best(P.pl, l, 1), R = best(P.ph, h, -1), lines = [S, R].filter(Boolean), gaps = [];
    for (let g = Math.max(1, t - 120); g <= t; g++) {
      if (l[g] > h[g - 1] * 1.005) { let m = Infinity; for (let j = g; j <= t; j++) if (l[j] < m) m = l[j]; if (m > h[g - 1]) gaps.push({ i: g, top: m, bottom: h[g - 1], dir: 'up' }); }
      if (h[g] < l[g - 1] * 0.995) { let m = -Infinity; for (let j = g; j <= t; j++) if (h[j] > m) m = h[j]; if (m < l[g - 1]) gaps.push({ i: g, top: l[g - 1], bottom: m, dir: 'down' }); }
    }
    let pattern = null;
    if (S && R) {
      const x0 = Math.max(S.i, R.i), g0 = R.at0(x0) - S.at0(x0), g1 = R.now - S.now, sS = S.m / c[t], sR = R.m / c[t];
      if (g1 > 0 && g0 > 0 && g1 < 0.75 * g0) pattern = sS > 0.0003 && sR > 0.0003 ? 'Rising wedge' : sS < -0.0003 && sR < -0.0003 ? 'Falling wedge' : 'Triangle';
    }
    return { lines: lines.map(({ at0, score, ...x }) => x), gaps: gaps.slice(-4), pattern };
  }
  // ---- Trendlines the way a person draws them (display only) ----
  // Matteo, 21 Nov 2026: "some major sloping trendlines (for example see QQQ and nasdaq) are not really seen in the daily and weekly
  // charts, I talk about stuff you can see even by eye." The lines drawn until then were "elastic": two pivots, a third point within
  // a tolerance, and up to three crossings allowed. So they could cut through the middle of the candles, and the plainest line of
  // all (QQQ's April 2025 low joined to its March 2026 low, 240 days with nothing under it) was refused for having two touches.
  // Now a line is what a hand draws:
  //   - a SUPPORT line joins two swing lows and nothing between them goes under it; a RESISTANCE line joins two swing highs and
  //     nothing between them goes over it. The swings must be as large as the line is long (a year-long line needs major lows);
  //   - what happens after the second swing says what the line is today: met again (a touch), broken (and when), met again from
  //     the other side (a retest), or crossed so often that it is no line at all;
  //   - a break, a brief return and a second fall are ONE break: short runs of closes on the other side are noise.
  // trendpool() finds the lines of every size once per chart; trendview() picks those a screen should show. A line's importance is
  // read at the scale of the screen: zoomed out, only the long lines through major swings; zooming in, the shorter ones appear.
  function swingOrders(v, n, sign, cap) {   // for each bar: how many bars on each side its low (sign 1) or high (sign -1) dominates
    const o = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let L = 0; while (L < cap && i - L - 1 >= 0 && sign * (v[i - L - 1] - v[i]) >= 0) L++;
      let R = 0; while (R < cap && i + R + 1 < n && sign * (v[i + R + 1] - v[i]) > 0) R++;
      o[i] = Math.min(L, R);
    }
    return o;
  }
  // levels: optional [{ p, label }] (averages, pivot zones, Fibonacci, gaps): a line whose value today sits on one carries `agree`.
  // Display only: on history, a line touch that coincided with a level did no better than a line touch alone (research/ta/bt_conf.js).
  function trendpool(b, levels) {
    const n = b.length; if (n < 40) return [];
    const P = prep(b), t = n - 1, { c, h, l } = P, px = c[t], A = P.atr.map((a, x) => (a > 0 ? a : h[x] - l[x] || c[x] * 0.01));
    const cap = Math.max(10, Math.round(n / 3)), ol = swingOrders(l, n, 1, cap), oh = swingOrders(h, n, -1, cap), out = [];
    // after the second swing: the closes' side of the line, in runs; a short run between two runs of the other side is absorbed.
    // Gives null for a line cut through again and again (no line), else its break, crossings, retests and last touch on its own side.
    function after(side, v, far, at, j, sep, span, tol, thru, touch, pts) {
      const sideOf = (x) => { const lv = at(x), k = thru(x); return side * (c[x] - lv) < -k * lv ? -1 : side * (c[x] - lv) > k * lv ? 1 : 0; };
      const minRun = Math.max(3, Math.round(span / 40)), runs = [{ s: 1, from: j + 1, to: j }];
      for (let x = j + 1; x <= t; x++) { const sd = sideOf(x), r = runs[runs.length - 1]; if (sd && sd !== r.s) runs.push({ s: sd, from: x, to: x }); else r.to = x; }
      for (let k = 1; k < runs.length - 1; k++) {   // (the run that reaches today always counts: a close beyond the line is a break being made)
        const r = runs[k]; if (r.to - r.from + 1 >= minRun) continue;
        runs[k - 1].to = r.to; runs.splice(k, 1); if (k < runs.length && runs[k].s === runs[k - 1].s) { runs[k - 1].to = runs[k].to; runs.splice(k, 1); } k = Math.max(0, k - 1);
      }
      const cross = runs.length - 1; if (cross > 2) return null;   // cut through again and again: no line
      const brk = cross ? runs[1].from : -1; let retest = 0, lastT = j, own = j;
      for (const r of runs) for (let x = r.from; x <= r.to; x++) {
        if (r.s > 0 && touch(x) && x - lastT >= sep) { pts.push([x, v[x]]); lastT = x; own = x; }
        if (r.s < 0 && x > r.from + 1 && Math.abs(far[x] / at(x) - 1) <= tol(x) * 1.5 && x - lastT >= sep) { retest++; lastT = x; }   // a broken line met again from its other side
      }
      return { brk, cross, retest, own };
    }
    for (const side of [1, -1]) {   // 1: a support line under lows; -1: a resistance line over highs
      const v = side > 0 ? l : h, ord = side > 0 ? ol : oh, far = side > 0 ? h : l, piv = [];
      for (let i = 2; i < n - 2; i++) if (ord[i] >= 3) piv.push(i);
      for (let a = 0; a < piv.length; a++) for (let d = a + 1; d < piv.length; d++) {
        const i = piv[a], j = piv[d], span = j - i; if (span < 8) continue;
        if (Math.min(ord[i], ord[j]) < Math.max(3, Math.round(span * 0.07))) continue;   // swings as large as the line is long
        const m = (v[j] - v[i]) / span, at = (x) => v[i] + m * (x - i); if (!(at(t) > 0)) continue;
        // tol: how near a swing must come to count as on the line (a long line is read on a wide chart, where a small poke does
        // not show); thru: a close this far beyond the line is on its other side. Both as shares of the line's own value.
        const wide = 1 + Math.min(1.5, span / 200), tol = (x) => Math.min(0.015, wide * Math.max(0.004, 0.35 * A[x] / c[x])), thru = (x) => Math.min(0.025, Math.max(0.008, 0.6 * A[x] / c[x]));
        let ok = true; for (let x = i + 1; x < j; x++) if (side * (v[x] - at(x)) < -tol(x) * at(x)) { ok = false; break; }   // nothing between the two swings goes through it
        if (!ok) continue;
        const sep = Math.max(3, Math.round(span / 12)), touch = (x) => ord[x] >= 2 && Math.abs(v[x] / at(x) - 1) <= tol(x) * 1.5, pts = [[i, v[i]], [j, v[j]]];
        { let lastT = i; for (let x = i + sep; x <= j - sep; x++) if (touch(x) && x - lastT >= sep) { pts.push([x, v[x]]); lastT = x; } }
        const af = after(side, v, far, at, j, sep, span, tol, thru, touch, pts); if (!af) continue;
        const now = at(t);
        out.push({ side, kind: now <= px ? 'sup' : 'res', was: side > 0 ? 'sup' : 'res', i, j, p1: v[i], p2: v[j], m, now, span, ordA: ord[i], ordB: ord[j], touches: pts.length, retest: af.retest, pts, brk: af.brk, cross: af.cross, own: af.own });
      }
    }
    // A line that changed roles (Matteo, 29 Nov 2026, on bitcoin's weekly chart: "You missed the important trendline I drew. You
    // somehow miss the most crucial trendlines"). His line joined the top of 2024's range (the high of March 2024, met again by the
    // highs of the summer and of October) to the lows of February, June and November 2026: a ceiling the price broke through in
    // November 2024 and later came back to stand on. The lines above join two swings of ONE kind, so a line through a high and later
    // lows could not exist. These join a swing of one kind to a later swing of the other: before the break the price kept to one
    // side (its swings met the line from there), it crossed once, and after the break it kept to the other side up to the second
    // swing; from there on it is read like any line (met again, broken, retested). Display only, as all the lines here.
    for (const side of [1, -1]) {   // 1: a ceiling that became a floor (a high, then lows); -1: a floor that became a ceiling
      const vA = side > 0 ? h : l, oA = side > 0 ? oh : ol, vB = side > 0 ? l : h, oB = side > 0 ? ol : oh, far = side > 0 ? h : l;
      const pA = [], pB = []; for (let x = 2; x < n - 2; x++) { if (oA[x] >= 3) pA.push(x); if (oB[x] >= 3) pB.push(x); }
      for (const i of pA) for (const j of pB) {
        const span = j - i; if (span < 30) continue;   // a change of roles is read over a long stretch, not a few candles
        if (Math.min(oA[i], oB[j]) < Math.max(3, Math.round(span * 0.07))) continue;   // swings as large as the line is long
        const m = (vB[j] - vA[i]) / span, at = (x) => vA[i] + m * (x - i); if (!(at(t) > 0)) continue;
        const wide = 1 + Math.min(1.5, span / 200), tol = (x) => Math.min(0.015, wide * Math.max(0.004, 0.35 * A[x] / c[x])), thru = (x) => Math.min(0.025, Math.max(0.008, 0.6 * A[x] / c[x]));
        // between the two swings: the closes on the first side, then on the second, one change (short runs absorbed as after a line)
        const sideOf = (x) => { const lv = at(x), k = thru(x); return side * (c[x] - lv) < -k * lv ? -1 : side * (c[x] - lv) > k * lv ? 1 : 0; };
        const minRun = Math.max(3, Math.round(span / 40)), runs = [{ s: -1, from: i + 1, to: i }];
        for (let x = i + 1; x < j; x++) { const sd = sideOf(x), r = runs[runs.length - 1]; if (sd && sd !== r.s) runs.push({ s: sd, from: x, to: x }); else r.to = x; }
        for (let k = 1; k < runs.length - 1; k++) { const r = runs[k]; if (r.to - r.from + 1 >= minRun) continue; runs[k - 1].to = r.to; runs.splice(k, 1); if (k < runs.length && runs[k].s === runs[k - 1].s) { runs[k - 1].to = runs[k].to; runs.splice(k, 1); } k = Math.max(0, k - 1); }
        if (runs.length !== 2 || runs[1].s !== 1) continue;   // exactly one change of side, from the first to the second
        const flipAt = runs[1].from, sep = Math.max(3, Math.round(span / 12));
        if (flipAt - i < sep || j - flipAt < sep) continue;   // each role held for a while
        // the line was respected on both sides: before the change no swing went through it from the first side, after the change
        // none from the second. The two bars before the change, its own bar and the next are free: a breakout is often tried the
        // week before (bitcoin's week of 27 Oct 2024 poked 6% over the line and closed under it; it broke out the next week) and
        // its candle starts on the old side
        let ok = true;
        for (let x = i + 1; x < flipAt - 2 && ok; x++) if (side * (vA[x] - at(x)) > tol(x) * at(x)) ok = false;
        for (let x = flipAt + 2; x < j && ok; x++) if (side * (vB[x] - at(x)) < -tol(x) * at(x)) ok = false;
        if (!ok) continue;
        const pts = [[i, vA[i]]];
        { let lastT = i; for (let x = i + sep; x < flipAt; x++) if (oA[x] >= 2 && Math.abs(vA[x] / at(x) - 1) <= tol(x) * 1.5 && x - lastT >= sep) { pts.push([x, vA[x]]); lastT = x; }
          lastT = Math.max(flipAt, lastT); for (let x = flipAt + sep; x <= j - sep; x++) if (oB[x] >= 2 && Math.abs(vB[x] / at(x) - 1) <= tol(x) * 1.5 && x - lastT >= sep) { pts.push([x, vB[x]]); lastT = x; } }
        pts.push([j, vB[j]]);
        const touch = (x) => oB[x] >= 2 && Math.abs(vB[x] / at(x) - 1) <= tol(x) * 1.5;
        const af = after(side, vB, far, at, j, sep, span, tol, thru, touch, pts); if (!af) continue;
        // each role confirmed: met at least twice from the first side before the change, and twice from the second after it (the
        // second swing and one more, before it or later). Bitcoin's line: three highs in 2024, then the lows of February and June 2026.
        const before = pts.filter(([x]) => x < flipAt).length; if (before < 2 || pts.length - before < 2) continue;
        const now = at(t);
        out.push({ side, kind: now <= px ? 'sup' : 'res', was: side > 0 ? 'sup' : 'res', flip: flipAt, i, j, p1: vA[i], p2: vB[j], m, now, span, ordA: oA[i], ordB: oB[j], touches: pts.length, retest: af.retest, pts, brk: af.brk, cross: af.cross, own: af.own });
      }
    }
    // What a line is worth today, whatever the zoom:
    //   C  intact, or broken: a fresh break is news, an old one fades (a retest keeps it alive);
    //   F  met lately, in its own length: a line the price left long ago and only now comes back to is an old line;
    //   R  still in the picture: its value today against the price, on the range the price covered while the line lived.
    const hiFrom = new Array(n), loFrom = new Array(n); for (let x = t, a = -Infinity, z = Infinity; x >= 0; x--) { a = Math.max(a, h[x]); z = Math.min(z, l[x]); hiFrom[x] = a; loFrom[x] = z; }
    for (const L of out) {
      const range = Math.max(hiFrom[L.i] - loFrom[L.i], 6 * A[t]); L.R = Math.max(0, 1 - Math.abs(L.now - px) / (0.9 * range));
      { let a = -Infinity, z = Infinity; for (let x = L.i; x <= L.j; x++) { if (h[x] > a) a = h[x]; if (l[x] < z) z = l[x]; } L.flat = Math.abs(L.m) * L.span < 0.12 * (a - z); }   // level on a chart framed on its own span: left to the horizontal levels
      const since = L.brk >= 0 ? t - L.brk : 0, fresh = L.brk >= 0 ? Math.max(0, 1 - since / Math.max(8, 0.35 * L.span)) : 0;
      L.C = L.brk < 0 ? 1 : L.cross === 1 ? 0.4 + 0.5 * fresh + (L.retest ? 0.1 : 0) : 0.2 + 0.2 * fresh;
      if (L.flip != null) L.C *= 0.75;   // a line that changed roles was crossed once inside its own span: it counts a quarter less than a line never crossed
      const age = ((L.brk >= 0 ? L.brk : t) - L.own) / L.span; L.F = age <= 1 ? 1 : Math.max(0.25, 1 - 0.35 * (age - 1));
      L.T = Math.min(3, L.touches - 2 + L.retest) / 3;
      const half = L.span / 2; L.q = (0.6 * Math.min(1, (Math.min(L.ordA, half) + Math.min(L.ordB, half)) / L.span) + 0.4 * L.T) * L.C * L.F * Math.sqrt(L.R);   // its quality at its own scale
    }
    // the pool: the best lines of each size (8 to 15 bars long, 16 to 31, ...), so that every zoom finds lines of its own scale
    const same = (q, L) => { const dn = Math.abs(q.now / L.now - 1), dm = Math.abs(q.m - L.m) * Math.min(q.span, L.span) / px; return q.side === L.side && ((dn < 0.02 && dm < 0.03) || (Math.abs(q.i - L.i) <= 2 && Math.abs(q.j - L.j) <= 2)); };
    const fan = (q, L) => q.side === L.side && (Math.abs(q.i - L.i) <= 2 || Math.abs(q.j - L.j) <= 2), buckets = {}, pool = [];
    for (const L of out) { if (L.flat || !(L.R > 0) || L.q < 0.08) continue; const k = Math.floor(Math.log2(L.span / 8)); (buckets[k] = buckets[k] || []).push(L); }
    for (const k of Object.keys(buckets)) { const got = []; for (const L of buckets[k].sort((x, y) => y.q - x.q)) { if (got.length >= 8) break; if (got.some((q) => same(q, L)) || got.filter((q) => fan(q, L)).length >= 2) continue; got.push(L); } for (const L of got) pool.push(L); }
    const P60 = prep(b.slice(-60)), tolA = Math.max(0.008, 0.3 * (P60.atr[P60.n - 1] || 0) / px), LV = (levels || []).filter((z) => z && z.p > 0);
    for (const L of pool) { L.agree = LV.filter((z) => Math.abs(z.p / L.now - 1) <= tolA).map((z) => z.label).slice(0, 3); delete L.flat; }
    return pool;
  }
  // The lines of the pool a screen shows: bars `from` to `to` are visible (indices into the same candles), at most `max` lines.
  // Left out: a line too small for the screen (it appears when you zoom in), a line whose value today is off the screen, an old
  // small line that meets nothing on screen. The rest are ranked at the screen's scale: the size of the swings (the weaker one
  // counts most), the length, the touches; then what the line is worth today (trendpool's C, F) and how near the price it is.
  // The best line first, then a line under the lows and one over the highs when there are any; one line of a kind per swing
  // (`full`: two, and lines broken long ago stay).
  function trendview(pool, b, from, to, max, full) {
    const n = b.length; if (!pool || !pool.length || !n) return [];
    const z = Math.max(0, Math.min(n - 1, Math.round(to == null ? n - 1 : to))), a = Math.max(0, Math.min(z, Math.round(from == null ? 0 : from))), vis = Math.max(20, z - a + 1), px = b[n - 1].close;
    let hi = -Infinity, lo = Infinity; for (let x = a; x <= z; x++) { if (b[x].high > hi) hi = b[x].high; if (b[x].low < lo) lo = b[x].low; }
    if (!(hi > lo)) return [];
    const pad = 0.1 * (hi - lo), cv = Math.max(4, vis / 6), cand = [];
    for (const L of pool) {
      if (L.span < Math.max(8, vis * 0.08)) continue;                                   // too small for this screen
      const y = z >= n - 1 ? L.now : L.p1 + L.m * (z - L.i); if (!(y >= lo - pad && y <= hi + pad)) continue;   // off the screen at its right edge
      if (L.j < a - vis && L.span < vis * 0.5) continue;                                // an old small line
      if (!(L.pts.some(([x]) => x >= a && x <= z) || (L.brk >= a && L.brk <= z) || Math.abs(L.now - px) <= 0.25 * (hi - lo))) continue;   // it meets nothing on screen and is not near the price
      const oa = Math.min(L.ordA, cv), ob = Math.min(L.ordB, cv), Pw = (0.65 * Math.min(oa, ob) + 0.35 * Math.max(oa, ob)) / cv, S = Math.min(1, L.span / (0.4 * vis)), R = Math.max(0, 1 - Math.abs(L.now - px) / (0.6 * (hi - lo)));
      if (!full && L.brk >= 0 && L.C <= 0.5 && R < 0.3) continue;                       // broken long ago and far from the price now: history (the Full view keeps it, pale)
      if (Math.abs(L.m) * vis < 0.15 * (hi - lo) && L.span < vis) continue;            // it looks level on this screen: left to the horizontal levels
      const big = Math.min(1, Math.log2(1 + L.span / vis) / 2.5);                       // a line much longer than the screen is a major one: it counts for more, to a point
      cand.push(Object.assign({}, L, { major: Pw >= 0.75 && (S >= 0.8 || big >= 0.6), score: 100 * (0.4 * Pw + 0.3 * S + 0.3 * L.T) * (0.7 + 0.3 * big) * L.C * L.F * (0.7 + 0.3 * R) * (1 + 0.1 * Math.min(2, (L.agree || []).length)) }));
    }
    cand.sort((x, y) => y.score - x.score);
    const same = (q, L) => { const dn = Math.abs(q.now / L.now - 1), dm = Math.abs(q.m - L.m) * Math.min(q.span, L.span) / px; return (dn < 0.025 && dm < 0.05) || dn < 0.012; };
    const shares = (q, L) => q.side === L.side && (Math.abs(q.i - L.i) <= 2 || Math.abs(q.j - L.j) <= 2 || Math.abs(q.i - L.j) <= 2 || Math.abs(q.j - L.i) <= 2);
    // One line of a kind per swing, so that a fan of lines from one low does not fill the screen. The Full view allows two: after a
    // line is broken, a hand draws the next one from the same swing and keeps the old one, dashed. (Matteo, 21 Nov 2026: "if there are
    // other cases of trendlines which were not drawn because broken, you should fix that." Checked that day on 1,259 assets: of 319
    // major lines broken lately the old code drew 55; a line is never left out for being broken, only for being a second line from
    // the same swing, level on the screen, off the screen, or crossed three times and more, which is no line.)
    // At most one line that changed roles on a screen (build 170): on 218 assets they were in a third of the views, two or three at
    // a time on some, crowding out the plain lines a hand draws first; the clearest one stays.
    const out = [], take = (L) => { if (L && out.length < (max || 4) && !out.some((q) => q === L || same(q, L)) && out.filter((q) => shares(q, L)).length < (full ? 2 : 1) && (L.flip == null || !out.some((q) => q.flip != null))) out.push(L); };
    // the best line; then one drawn under the lows and one drawn over the highs if there are any (the trend's floor and its ceiling,
    // broken or not); then the best of the rest
    take(cand[0]); take(cand.find((L) => L.was === 'sup')); take(cand.find((L) => L.was === 'res')); for (const L of cand) take(L);
    return out;
  }
  // ---- Wedges and triangles (build 172; Matteo, 29 Nov 2026, on bitcoin's weekly chart: "Here I notice this interesting wedge ...
  // the wedge converges in august 2027 ... price action could be confined in there unless or until it breaks down or up") ----
  // From the lines a screen shows: a line over the price and a line under it, both still unbroken, closing in on each other. The
  // shape starts where both lines exist (the later of their first swings); each line must have met the price twice since then;
  // the meeting point (the apex) lies ahead, no further than one and a half times the shape's length so far. Named by its slopes:
  // both falling, a falling wedge; both rising, a rising wedge; the top falling and the bottom rising, a triangle; one of them
  // nearly flat (under 3% over the shape), an ascending or descending triangle. A SHAPE, not a forecast: what such shapes were
  // followed by is measured apart (tools/shapes) and said next to it.
  function shapeKind(mu, ml, len, px) {
    const fu = Math.abs(mu * len / px) < 0.03, fl = Math.abs(ml * len / px) < 0.03;
    if (fu && !fl && ml > 0) return 'Ascending triangle';
    if (fl && !fu && mu < 0) return 'Descending triangle';
    if (mu < 0 && ml < 0) return 'Falling wedge';
    if (mu > 0 && ml > 0) return 'Rising wedge';
    if (mu < 0 && ml > 0) return 'Triangle';
    return null;
  }
  function shape(lines, b, at) {
    const n = b.length; if (!lines || lines.length < 2 || n < 30) return null;
    const t = at == null ? n - 1 : at, px = b[t].close, val = (L, x) => L.p1 + L.m * (x - L.i);
    let best = null;
    for (const U of lines) for (const L of lines) {
      if (U === L || U.brk >= 0 || L.brk >= 0) continue;
      const un = val(U, t), ln = val(L, t); if (!(un > px && ln < px && ln > 0)) continue;   // the price between them
      const s = Math.max(U.i, L.i), len = t - s; if (len < 15) continue;
      const w0 = val(U, s) - val(L, s), wn = un - ln; if (!(w0 > 0 && wn > 0 && wn < 0.8 * w0)) continue;   // closing in
      if (!(U.m < L.m)) continue;
      const xa = s + w0 / (L.m - U.m); if (!(xa > t && xa - t <= 1.5 * len)) continue;   // the apex ahead, not too far
      const met = (Q) => (Q.pts || []).filter(([x]) => x >= s - 0.05 * len && x <= t).length; if (met(U) < 2 || met(L) < 2) continue;
      const kind = shapeKind(U.m, L.m, len, px); if (!kind) continue;
      const sc = (U.score || 0) + (L.score || 0) + 5 * (met(U) + met(L));
      if (!best || sc > best.sc) best = { kind, up: U, lo: L, s, t, apex: xa, progress: len / (xa - s), w0, wn, pos: (px - ln) / wn, upNow: un, loNow: ln, apexPrice: val(U, xa), sc };
    }
    return best;
  }
  // ---- Flags and pennants (Matteo, 29 Nov 2026, on bitcoin's weekly chart: "I also displayed a possible bull flag on btc") ----
  // The textbook shape: a sharp move (the pole: at least 8% and six days' ranges, at least 0.6 of a day's range per candle, 3 to 60
  // candles), then a short pause that takes back at most half of it, no longer than the pole, between two lines fitted to its highs
  // and its lows. Flag: the two lines about parallel and flat or leaning against the pole; pennant: closing in. Still in it today
  // (no close beyond either line by the margin a line's break uses). A SHAPE, not a forecast: its record is measured apart (tools/shapes).
  function flag(b, P, at) {
    const n = b.length, t = at == null ? n - 1 : at; if (t < 20) return null;
    P = P || prep(b.slice(0, t + 1)); const atrAt = (i) => P.atr[i] || P.atr[t] || 0;
    const fit = (k0, k1, f) => { let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0; for (let x = k0; x <= k1; x++) { const y = f(x); sx += x; sy += y; sxx += x * x; sxy += x * y; m++; } const d = m * sxx - sx * sx; const sl = d ? (m * sxy - sx * sy) / d : 0; return { m: sl, at: (x) => (sy - sl * sx) / m + sl * x }; };
    let best = null;
    for (const side of [1, -1]) {
      const ext = (i) => side > 0 ? b[i].high : b[i].low, opp = (i) => side > 0 ? b[i].low : b[i].high;
      for (let h = Math.max(4, t - 60); h <= t - 3; h++) {
        let ok = true; for (let x = h + 1; x <= t; x++) if (side > 0 ? b[x].high > b[h].high : b[x].low < b[h].low) { ok = false; break; }
        if (!ok) continue;   // the pole's end is the extreme since then: the pause has not gone past it
        let a = -1; for (let x = Math.max(0, h - 60); x <= h - 3; x++) if (a < 0 || (side > 0 ? b[x].low < b[a].low : b[x].high > b[a].high)) a = x;
        if (a < 0) continue; let clean = true; for (let x = a + 1; x < h; x++) if (side > 0 ? b[x].low < b[a].low || b[x].high > b[h].high : b[x].high > b[a].high || b[x].low < b[h].low) { clean = false; break; }
        if (!clean) continue;   // the pole runs from its lowest point to its highest (rises), or the other way (falls)
        const p = h - a, k = t - h, pole = Math.abs(ext(h) - opp(a)), r = atrAt(h), px = b[h].close; if (!(r > 0) || k > p || k > 60) continue;
        if (pole / opp(a) < 0.08 || pole < 6 * r || pole / p < 0.6 * r) continue;
        let back = 0; for (let x = h + 1; x <= t; x++) back = Math.max(back, side * (ext(h) - opp(x))); if (back > 0.5 * pole) continue;   // takes back at most half
        const U = fit(h, t, (x) => b[x].high), L = fit(h, t, (x) => b[x].low), w0 = U.at(h) - L.at(h), wn = U.at(t) - L.at(t); if (!(w0 > 0 && wn > 0)) continue;
        const lean = side * (U.m + L.m) / 2 * k;   // how far the pause moved with the pole (should be little, or against it)
        if (lean > 0.15 * pole) continue;
        let inside = 0; for (let x = h; x <= t; x++) if (b[x].close <= U.at(x) * 1.003 && b[x].close >= L.at(x) * 0.997) inside++; if (inside < 0.8 * (k + 1)) continue;
        const c = b[t].close, thr = Math.min(0.025, Math.max(0.008, 0.6 * atrAt(t) / c)); if (c > U.at(t) * (1 + thr) || c < L.at(t) * (1 - thr)) continue;   // still in it
        const pen = U.m < 0 && L.m > 0 && wn < 0.7 * w0, kind = (side > 0 ? 'Bull ' : 'Bear ') + (pen ? 'pennant' : 'flag'), sc = pole / r;
        if (!best || sc > best.sc) {
          const edge = side > 0 ? U.at(t) : L.at(t);
          best = { kind, side, a, h, t, len: k, poleLen: p, pole, poleSize: pole / opp(a), back: back / pole, sc,
            up: { i: h, p1: U.at(h), m: U.m }, lo: { i: h, p1: L.at(h), m: L.m }, upNow: U.at(t), loNow: L.at(t), target: edge + side * pole, pos: (c - L.at(t)) / wn };
        }
      }
    }
    return best;
  }
  // the lines of the usual first view (the last 160 candles): what the page lists under the chart
  function trendlines(b, max, levels) { const n = b.length; return trendview(trendpool(b, levels), b, Math.max(0, n - 160), n - 1, max || 4); }
  // Daily candles grouped into weeks (Monday to Friday): the long-term chart and its signals, with no extra request.
  function weekly(bars) {
    const out = [];
    for (const r of bars) {
      const d = new Date(r.date + 'T00:00:00Z'), k = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10), w = out[out.length - 1];
      if (w && w.week === k) { if (r.high > w.high) w.high = r.high; if (r.low < w.low) w.low = r.low; w.close = r.close; w.last = r.date; } else out.push({ week: k, date: k, last: r.date, open: r.open, high: r.high, low: r.low, close: r.close });
    }
    return out;
  }
  // Every entry the given signals produced on these candles, with its exit, by the rule of the history test: in at the next
  // open, out at +2 ATR (target) or -2 ATR (stop), or after 20 candles. One trade per side at a time. `ids` = the signals to mark.
  function trades(bars, ids) {
    const n = bars.length; if (n < 80) return [];
    const short = n < 260, { P, events } = scan(bars, { short }), out = [], busy = { 1: -1, [-1]: -1 }, want = new Set(ids || []);
    for (let t = short ? 60 : 200; t < n; t++) {
      const e = (events[t] || []).filter((id) => want.has(id)); if (!e.length) continue;
      for (const side of [1, -1]) {
        const mine = e.filter((id) => SIDE[id] === side); if (!mine.length || t <= busy[side]) continue;
        const A = P.atr[t], tr = { side, ids: mine, name: NAME[mine[0]], t, date: bars[t].date, res: 'open', i: null, j: null, en: null, ex: null, pct: null, atr: A };
        if (A > 0) { tr.estEn = P.c[t]; tr.estStop = P.c[t] - side * 2 * A; tr.estTarget = P.c[t] + side * 2 * A; }   // before the entry candle exists: the levels counted from the signal's close
        if (t + 1 < n && A > 0) {
          const en = P.o[t + 1], up = en + 2 * A, dn = en - 2 * A; tr.i = t + 1; tr.en = en; tr.stop = side > 0 ? dn : up; tr.target = side > 0 ? up : dn;
          for (let j = t + 1; j <= Math.min(n - 1, t + 20); j++) {
            const hu = P.h[j] >= up, hd = P.l[j] <= dn;
            if (hu || hd) { const good = side > 0 ? hu && !hd : hd && !hu; tr.j = j; tr.ex = good ? tr.target : tr.stop; tr.res = good ? 'win' : 'loss'; tr.how = good ? 'target' : 'stop'; break; }
          }
          if (tr.j == null && t + 20 <= n - 1) { tr.j = t + 20; tr.ex = P.c[t + 20]; tr.res = side * (tr.ex - en) > 0 ? 'win' : 'loss'; tr.how = '20 candles'; }
          if (tr.ex != null) tr.pct = side * (tr.ex / en - 1);
          busy[side] = tr.j == null ? n : tr.j;
        } else busy[side] = n;
        out.push(tr);
      }
    }
    return out;
  }
  // Gaps not filled yet, anywhere in the bars given, nearest to the price first.
  function openGaps(b, max) {
    const n = b.length, t = n - 1; if (n < 30) return [];
    const P = prep(b), { h, l } = P, px = P.c[t], min = Math.max(0.003 * px, 0.15 * (P.atr[t] || 0)), mn = new Array(n), mx = new Array(n), out = [];
    for (let i = t, a = Infinity, z = -Infinity; i >= 0; i--) { a = Math.min(a, l[i]); z = Math.max(z, h[i]); mn[i] = a; mx[i] = z; }
    for (let g = 1; g <= t; g++) {
      if (l[g] > h[g - 1] * 1.005 && mn[g] - h[g - 1] >= min) out.push({ i: g, top: mn[g], bottom: h[g - 1], dir: 'up' });
      if (h[g] < l[g - 1] * 0.995 && l[g - 1] - mx[g] >= min) out.push({ i: g, top: l[g - 1], bottom: mx[g], dir: 'down' });
    }
    const mid = (g) => (g.top + g.bottom) / 2;
    return out.filter((g) => Math.abs(mid(g) / px - 1) < 0.3).sort((x, y) => Math.abs(mid(x) - px) - Math.abs(mid(y) - px)).slice(0, max || 5);
  }
  // ---- the buy model (tools/ml): one score per candle, from 29 inputs in units of the asset's own volatility ----
  // The inputs and the trees are an exact port of tools/ml/feat.py and final.py (unit test: test/fixtures/tamodel-parity.json).
  // Fitted on daily candles of 79 assets; out of sample it holds on daily, 4-hour and 1-hour candles (tastats.js, "model").
  let MODEL = root.SR_TAMODEL || null;
  const setModel = (m) => { MODEL = m || null; };
  const FEATS = ['z1', 'z3', 'z5', 'z10', 'z20', 'z60', 'z120', 'z250', 'dma20', 'dma50', 'dma200', 'sl50', 'sl200', 'rsi14', 'rsi2', 'pos20', 'pos60', 'pos250', 'dhi250', 'dlo250', 'volr', 'clv', 'body', 'rng', 'gap', 'streak', 'bb', 'macdh', 'atrp'];
  function feats(bars) {
    const n = bars.length, o = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n), c = new Float64Array(n);
    for (let i = 0; i < n; i++) { o[i] = bars[i].open; h[i] = bars[i].high; l[i] = bars[i].low; c[i] = bars[i].close; }
    const nan = () => new Float64Array(n).fill(NaN);
    const wilder = (x, k) => { const out = nan(); let a = 0; for (let i = 1; i < n; i++) { if (i <= k) a += x[i] / k; else a = (a * (k - 1) + x[i]) / k; if (i >= k) out[i] = a; } return out; };
    const sma = (x, k) => { const out = nan(); let s = 0; for (let i = 0; i < n; i++) { s += x[i]; if (i >= k) s -= x[i - k]; if (i >= k - 1) out[i] = s / k; } return out; };
    const ema = (x, k) => { const a = 2 / (k + 1), out = new Float64Array(n); out[0] = x[0]; for (let i = 1; i < n; i++) out[i] = out[i - 1] + a * (x[i] - out[i - 1]); return out; };
    const roll = (x, k, hi) => { const out = nan(); for (let i = k - 1; i < n; i++) { let m = x[i]; for (let j = i - k + 1; j < i; j++) if (hi ? x[j] > m : x[j] < m) m = x[j]; out[i] = m; } return out; };
    const rsi = (k) => { const u = new Float64Array(n), d = new Float64Array(n); for (let i = 1; i < n; i++) { const x = c[i] - c[i - 1]; u[i] = Math.max(x, 0); d[i] = Math.max(-x, 0); } const up = wilder(u, k), dn = wilder(d, k), out = nan(); for (let i = 0; i < n; i++) if (!isNaN(up[i])) out[i] = ((dn[i] === 0 ? 100 : 100 - 100 / (1 + up[i] / dn[i])) - 50) / 10; return out; };
    const tr = new Float64Array(n); tr[0] = h[0] - l[0]; for (let i = 1; i < n; i++) tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    const atr = wilder(tr, 14), F = {}, lc = c.map(Math.log), div = (f) => { const out = nan(); for (let i = 0; i < n; i++) out[i] = f(i); return out; };
    for (const k of [1, 3, 5, 10, 20, 60, 120, 250]) F['z' + k] = div((i) => (i >= k ? (lc[i] - lc[i - k]) / ((atr[i] / c[i]) * Math.sqrt(k)) : NaN));
    const s20 = sma(c, 20), s50 = sma(c, 50), s200 = sma(c, 200);
    F.dma20 = div((i) => (c[i] - s20[i]) / atr[i]); F.dma50 = div((i) => (c[i] - s50[i]) / atr[i]); F.dma200 = div((i) => (c[i] - s200[i]) / atr[i]);
    F.sl50 = div((i) => (i >= 10 ? (s50[i] - s50[i - 10]) / atr[i] : NaN)); F.sl200 = div((i) => (i >= 20 ? (s200[i] - s200[i - 20]) / atr[i] : NaN));
    F.rsi14 = rsi(14); F.rsi2 = rsi(2);
    for (const k of [20, 60, 250]) { const hh = roll(h, k, true), ll = roll(l, k, false); F['pos' + k] = div((i) => (hh[i] > ll[i] ? (c[i] - ll[i]) / (hh[i] - ll[i]) : 0.5)); if (k === 250) { F.dhi250 = div((i) => (hh[i] - c[i]) / atr[i]); F.dlo250 = div((i) => (c[i] - ll[i]) / atr[i]); } }
    const t100 = sma(tr, 100); F.volr = div((i) => atr[i] / t100[i]);
    F.clv = div((i) => (h[i] > l[i] ? (c[i] - l[i]) / (h[i] - l[i]) : 0.5)); F.body = div((i) => (c[i] - o[i]) / atr[i]); F.rng = div((i) => (h[i] - l[i]) / atr[i]); F.gap = div((i) => (o[i] - (i ? c[i - 1] : c[0])) / atr[i]);
    const st = new Float64Array(n); for (let i = 1; i < n; i++) st[i] = c[i] > c[i - 1] ? (st[i - 1] > 0 ? st[i - 1] + 1 : 1) : c[i] < c[i - 1] ? (st[i - 1] < 0 ? st[i - 1] - 1 : -1) : 0;
    F.streak = div((i) => Math.max(-8, Math.min(8, st[i])));
    const s2 = sma(c.map((x) => x * x), 20); F.bb = div((i) => { const sd = Math.sqrt(Math.max(s2[i] - s20[i] * s20[i], 0)); return sd > 0 ? (c[i] - s20[i]) / (2 * sd) : 0; });
    const e12 = ema(c, 12), e26 = ema(c, 26), mac = e12.map((x, i) => x - e26[i]), sig = ema(mac, 9); F.macdh = div((i) => (mac[i] - sig[i]) / atr[i]);
    F.atrp = div((i) => atr[i] / c[i]);
    return { F, atr, o, h, l, c };
  }
  // the model's score of every candle (NaN where there is not yet a year of candles behind it)
  function mscore(bars, pre) {
    const n = bars.length, out = new Float64Array(n).fill(NaN); if (!MODEL || n < 261) return out;
    const { F } = pre || feats(bars), cols = MODEL.names.map((k) => F[k]), clip = MODEL.clip, x = new Float64Array(cols.length), T = MODEL.trees;
    for (let i = 260; i < n; i++) {
      let ok = true; for (let j = 0; j < cols.length; j++) { const v = cols[j][i]; if (isNaN(v)) { ok = false; break; } x[j] = Math.max(-clip, Math.min(clip, Math.fround(v))); }
      if (!ok) continue;
      let s = MODEL.base;
      for (let k = 0; k < T.length; k++) { const f = T[k][0], th = T[k][1], L = T[k][2], R = T[k][3], leaf = T[k][5]; let q = 0; while (!leaf[q]) q = x[f[q]] <= th[q] ? L[q] : R[q]; s += T[k][4][q]; }
      out[i] = 1 / (1 + Math.exp(-s));
    }
    return out;
  }
  // The entries the model would have given on these candles and how each ended: BUY when the score passes the bar and no
  // buy is open; in at the next open; out at +2 ATR (target), -2 ATR (stop) or after 20 candles. The same trade as the test.
  function mtrades(bars) {
    const n = bars.length; if (!MODEL || n < 262) return [];
    const pre = feats(bars), p = mscore(bars, pre), { atr, o, h, l, c, F } = pre, out = []; let busy = -1;
    for (let t = 260; t < n; t++) {
      if (!(p[t] >= MODEL.buy) || t <= busy) continue;
      const A = atr[t], tr = { side: 1, ids: ['model'], name: NAME.model, t, date: bars[t].date, res: 'open', i: null, j: null, en: null, ex: null, pct: null, atr: A, score: p[t], strong: p[t] >= MODEL.strong,
        state: { rsi: F.rsi14[t] * 10 + 50, dma50: F.dma50[t], dma200: F.dma200[t], sl200: F.sl200[t], dhi250: F.dhi250[t] } };
      if (A > 0) { tr.estEn = c[t]; tr.estStop = c[t] - 2 * A; tr.estTarget = c[t] + 2 * A; }
      if (t + 1 < n && A > 0) {
        const en = o[t + 1], up = en + 2 * A, dn = en - 2 * A; tr.i = t + 1; tr.en = en; tr.stop = dn; tr.target = up;
        for (let j = t + 1; j <= Math.min(n - 1, t + 20); j++) { const hu = h[j] >= up, hd = l[j] <= dn; if (hu || hd) { const good = hu && !hd; tr.j = j; tr.ex = good ? up : dn; tr.res = good ? 'win' : 'loss'; tr.how = good ? 'target' : 'stop'; break; } }
        if (tr.j == null && t + 20 <= n - 1) { tr.j = t + 20; tr.ex = c[t + 20]; tr.res = tr.ex > en ? 'win' : 'loss'; tr.how = '20 candles'; }
        if (tr.ex != null) tr.pct = tr.ex / en - 1;
        busy = tr.j == null ? n : tr.j;
      } else busy = n;
      out.push(tr);
    }
    return out;
  }
  const API = { prep, scan, analyze, backtest, geometry, trendlines, trendpool, trendview, shape, shapeKind, flag, openGaps, weekly, trades, feats, mscore, mtrades, setModel, FEATS, model: () => MODEL, zonesAt, SIDE, NAME, BULL, BEAR, K, LOOK };
  root.SRTA = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
