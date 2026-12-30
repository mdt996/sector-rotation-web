// Splits that eToro's candles hold twice, or not at all (build 225; Matteo, 30 Dec 2026: "is this big red candle real in gainview?", XLB's weekly chart). It was not: eToro's own candle of the week of
// 1 December 2025 has its open, high and low halved once more by the split of 5 December, beside a right close. Others: a whole week divided twice (Nvidia, 26 May 2024) or not at all (Netflix, 9 Nov 2025),
// a day's open (CrowdStrike, 2 July 2026), a fund's whole past before its split (IGV, March 2024), and every intraday candle from before a split (SanDisk).
// The repair is where candles come IN (live.js fetchRows and what the phone kept, deep.js, runtime.js, and the nightly scan: the sync repository's mend.js is a copy of this file), so every chart,
// level, signal and file is made from the same right figures. It only ever multiplies or divides eToro's own figure by the ratio of a split that really happened, near its day, and only when the
// candle beside it says so: a real fall stays. The splits: splitdata.js (checked against Yahoo's dates for every asset), and `sp` on the rows of scan.json for the ones since.
(function (root) {
  'use strict';
  const DAY = 864e5, BEFORE = 21 * DAY, AFTER = 10 * DAY, HOLE = 45 * DAY, LEAST = Math.log(1.3);   // a ratio nearer to 1 cannot be told from an ordinary move, and cannot be seen on a chart
  // the same week (or day) sent twice, from the Sunday and from the Monday (907 weeks of 660 assets), at times one of the two on another scale: the one that fits its neighbours stays
  function once(rows, span) {
    if (span < DAY) return rows; const L = Math.log, F = ['open', 'high', 'low', 'close']; let out = null;
    for (let i = 0; i < rows.length - 1; i++) {
      const list = out || rows, a = list[i], b = list[i + 1]; if (!a || !b || b.t - a.t >= span * 0.5) continue;
      const q = F.map((f) => b[f] / a[f]); if (b.t - a.t > DAY / 2 && !(Math.max(...q) / Math.min(...q) < 1.04)) continue;   // two weeks of their own (eToro began its weeks on another day until 2016)
      const p = list[i - 1], n = list[i + 2], off = (x) => (p ? Math.abs(L(x.open / p.close)) : 0) + (n ? Math.abs(L(n.open / x.close)) : 0);
      if (!out) out = rows.slice(); out.splice(off(a) <= off(b) + 0.02 ? i + 1 : i, 1); i--;
    }
    return out || rows;
  }
  // rows: candles { t, open, high, low, close }, oldest first; list: [[day, new shares for one old]], and [day, 0]: nothing before that day (eToro's older years stand on another scale there, from another
  // source; the chart's older years come from deep.js instead); sec: seconds a candle. The same array comes back when nothing was wrong
  function mend(rows, list, sec) {
    if (!rows || rows.length < 2) return { rows, n: 0, at: [], cut: 0, twice: 0 };
    const L = Math.log, span = (sec || 86400) * 1000, at = [], cut = (list || []).reduce((a, [d, q]) => q === 0 ? Math.max(a, Date.parse(d + 'T00:00:00Z') || 0) : a, 0); let from = 0;
    if (cut) while (from < rows.length - 1 && rows[from].t < cut - 3 * DAY) from++;
    // a listing's placeholders: one or two candles alone before a hole of months (192 Nordic shares: one week in June 2025 at 20, the real ones from August), or flat ones that the next candle
    // contradicts (86 Hong Kong shares: a week at 111 in April 2025, then 2)
    if (span >= DAY) for (let i = from; i < Math.min(from + 2, rows.length - 5); i++) { const a = rows[i], b = rows[i + 1]; if (b.t - a.t > HOLE || (a.high === a.low && a.open === a.close && Math.abs(L(b.open / a.close)) > 0.22)) from = i + 1; }
    const cutN = from; if (from) rows = rows.slice(from); const n0 = rows.length; rows = once(rows, span); const twice = n0 - rows.length;
    const S = (list || []).map(([d, q, sure]) => ({ t: Date.parse(d + 'T00:00:00Z'), g: q > 0 ? L(q) : 0, sure: !!sure })).filter((s) => Number.isFinite(s.t) && Math.abs(s.g) >= LEAST); if (!S.length) return { rows, n: 0, at, cut: cutN, twice };
    const out = rows.slice(); let k = 1, ref = 0, refC = 0;   // k: what the candles here must be multiplied by; ref, refC: the right open and close of the candle after
    // the split that explains how far a figure stands from where it should be: the factor, or 1. A large ratio leaves more room (a small share moves a lot in a week)
    const fits = (x, near) => { let best = 1, left = Infinity; for (const s of near) for (const f of [s.g, -s.g]) { const r = Math.abs(x + f), a = Math.abs(s.g); if (Math.abs(x) > 0.55 * a && r < Math.min(0.45 * a, Math.max(0.3, 0.3 * a)) && r < 0.6 * Math.abs(x) && r < left) { left = r; best = Math.exp(f); } } return best; };
    // a step that the check of every asset confirmed (third entry 1): nearer to the split than to nothing is enough, a real move in the same week may blur it
    const known = (x, y, near) => { for (const s of near) if (s.sure) for (const f of [s.g, -s.g]) if (Math.abs(x + f) < 0.5 * Math.abs(x) || (Math.abs(x + f) < 0.75 * Math.abs(x) && Math.abs(y + f) < 0.75 * Math.abs(y))) return Math.exp(f); return 1; };
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i], near = S.filter((s) => s.t > r.t - AFTER && s.t < r.t + span + BEFORE); if (!(r.close > 0)) continue;
      // the candles before it all stand off: only when both the open and the close of the next candle say so (the open alone can be the wrong one)
      if (near.length && ref > 0) { const f = fits(L((r.close * k) / ref), near), x = L((r.close * k) / refC); if (f !== 1 && Math.abs(x + L(f)) < Math.abs(x)) k *= f; else k *= known(L((r.close * k) / ref), x, near); } if (Math.abs(L(k)) < 0.02) k = 1;
      let o = r.open * k, h = r.high * k, l = r.low * k; const c = r.close * k, own = near.filter((s) => s.t > r.t - 1.5 * DAY && s.t < r.t + span + 1.5 * DAY);
      // inside a candle only for the one that holds the split's own day
      if (own.length) {
        if (o > 0) o *= fits(L(o / c), own); const hi = Math.max(o || c, c), lo = Math.min(o || c, c);
        if (h > 0) { const v = h * fits(L(h / hi), own); if (v >= hi * 0.98) h = v; } if (l > 0) { const v = l * fits(L(l / lo), own); if (v <= lo * 1.02) l = v; }
        if (h !== r.high * k || l !== r.low * k || o !== r.open * k) { h = Math.max(h, hi); l = Math.min(l, lo); }
      }
      if (c !== r.close || o !== r.open || h !== r.high || l !== r.low) { const p = (v) => +v.toPrecision(7); out[i] = Object.assign({}, r, { open: p(o), high: p(h), low: p(l), close: p(c), volume: r.volume }); at.push(r.t); }
      ref = o > 0 ? o : c; refC = c;
    }
    return at.length ? { rows: out, n: at.length, at, cut: cutN, twice } : { rows, n: 0, at, cut: cutN, twice };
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
