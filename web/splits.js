// Splits that eToro's candles hold twice, or not at all (build 225; Matteo, 30 Dec 2026: "is this big red candle real in gainview?", XLB's weekly chart). It was not: eToro's own candle of the week of
// 1 December 2025 has its open, high and low halved once more by the split of 5 December, beside a right close. Others: a whole week divided twice (Nvidia, 26 May 2024) or not at all (Netflix, 9 Nov 2025),
// a day's open (CrowdStrike, 2 July 2026), a fund's whole past before its split (IGV, March 2024), and every intraday candle from before a split (SanDisk).
// The repair is where candles come IN (live.js fetchRows and what the phone kept, deep.js, runtime.js, and the nightly scan: the sync repository's mend.js is a copy of this file), so every chart,
// level, signal and file is made from the same right figures. It only ever multiplies or divides eToro's own figure by the ratio of a split that really happened, near its day, and only when the
// candle beside it says so: a real fall stays. The splits: splitdata.js (checked against Yahoo's dates for every asset), and `sp` on the rows of scan.json for the ones since.
(function (root) {
  'use strict';
  const DAY = 864e5, BEFORE = 45 * DAY, AFTER = 10 * DAY, LEAST = Math.log(1.3);   // a ratio nearer to 1 cannot be told from an ordinary move, and cannot be seen on a chart
  // rows: candles { t, open, high, low, close }, oldest first; list: [[day, new shares for one old]]; sec: seconds a candle. The same array comes back when nothing was wrong
  function mend(rows, list, sec) {
    const S = (list || []).map(([d, q]) => ({ t: Date.parse(d + 'T00:00:00Z'), g: Math.log(q) })).filter((s) => Number.isFinite(s.t) && Math.abs(s.g) >= LEAST), L = Math.log; if (!S.length || !rows || rows.length < 2) return { rows, n: 0, at: [] };
    const span = (sec || 86400) * 1000, out = rows.slice(), at = []; let k = 1, ref = 0;   // k: what the candles here must be multiplied by; ref: the right open of the candle after
    // the split that explains how far v stands from where it should be: the factor, or 1
    const fits = (x, near) => { let best = 1, left = Infinity; for (const s of near) for (const f of [s.g, -s.g]) { const r = Math.abs(x + f), a = Math.abs(s.g); if (Math.abs(x) > 0.55 * a && r < Math.min(0.45 * a, 0.3) && r < 0.6 * Math.abs(x) && r < left) { left = r; best = Math.exp(f); } } return best; };
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i], near = S.filter((s) => s.t > r.t - AFTER && s.t < r.t + span + BEFORE); if (!(r.close > 0)) continue;
      if (near.length && ref > 0) k *= fits(L((r.close * k) / ref), near); if (Math.abs(L(k)) < 0.02) k = 1;
      let o = r.open * k, h = r.high * k, l = r.low * k; const c = r.close * k;
      if (near.length) {
        if (o > 0) o *= fits(L(o / c), near); const hi = Math.max(o || c, c), lo = Math.min(o || c, c);
        if (h > 0) { const v = h * fits(L(h / hi), near); if (v >= hi * 0.98) h = v; } if (l > 0) { const v = l * fits(L(l / lo), near); if (v <= lo * 1.02) l = v; }
        if (h !== r.high * k || l !== r.low * k || o !== r.open * k) { h = Math.max(h, hi); l = Math.min(l, lo); }
      }
      if (c !== r.close || o !== r.open || h !== r.high || l !== r.low) { const p = (v) => +v.toPrecision(7); out[i] = Object.assign({}, r, { open: p(o), high: p(h), low: p(l), close: p(c), volume: r.volume }); at.push(r.t); }
      ref = o > 0 ? o : c;
    }
    return at.length ? { rows: out, n: at.length, at } : { rows, n: 0, at };
  }
  // a week that eToro leaves out (often the one beside a split: XLB's of 8 December 2025), made from its own days; and a mended week's high and low never inside its days'
  function weeksFrom(weeks, days, mended) {
    if (!weeks || weeks.length < 2 || !days || days.length < 5) return { rows: weeks, n: 0 };
    const W = 7 * DAY, d0 = days[0].t, M = new Set(mended || []), out = []; let n = 0;
    const of = (t) => { const L = days.filter((d) => d.t >= t && d.t < t + W - 36e5 && d.close > 0); return L.length ? { open: L[0].open, high: Math.max(...L.map((d) => d.high)), low: Math.min(...L.map((d) => d.low)), close: L[L.length - 1].close, volume: L.reduce((a, d) => a + (d.volume || 0), 0), n: L.length } : null; };
    for (let i = 0; i < weeks.length; i++) {
      let w = weeks[i]; if (M.has(w.t) && w.t >= d0) { const g = of(w.t); if (g && g.n >= 3 && (g.high > w.high || g.low < w.low)) w = Object.assign({}, w, { high: Math.max(w.high, g.high), low: Math.min(w.low, g.low) }); } out.push(w);
      const nx = weeks[i + 1]; if (nx && w.t >= d0) for (let t = w.t + W; t < nx.t - 3 * DAY; t += W) { const g = of(t); if (g && g.n >= 2) { out.push({ t, date: new Date(t).toISOString().slice(0, 10), open: g.open, high: g.high, low: g.low, close: g.close, volume: g.volume }); n++; } }
    }
    return { rows: out, n };
  }
  // the splits of an asset: the checked list, then the nightly scan's
  let scan = null; const known = () => (root.SR_SPLITS && root.SR_SPLITS.by) || {};
  function of(id) { const a = known()[id] || [], b = (scan && scan.get(+id)) || []; if (!b.length) return a; const days = new Set(a.map((x) => x[0])); return a.concat(b.filter((x) => !days.has(x[0]))); }
  const api = { mend, weeksFrom, of, rev: 0, fromScan(rows) { const m = new Map(); for (const r of rows || []) if (r && Array.isArray(r.sp) && r.sp.length) m.set(+r.id, r.sp); const was = scan ? JSON.stringify([...scan]) : ''; scan = m; if (JSON.stringify([...m]) !== was) api.rev++; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mend, weeksFrom }; else root.SRSplits = api;
})(typeof window !== 'undefined' ? window : globalThis);
