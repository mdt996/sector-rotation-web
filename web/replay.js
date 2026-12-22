// The "Time machine" of a planned trade (build 194; Matteo, 22 Dec 2026, on the day-trader-skill reel: "Yes if you think it's a good
// idea"). The asset's own past days are drawn again thousands of times from the entry, and each run is followed until the target, the
// stop or the end of the time given. A reality check on a plan, never a forecast. No screen here: plan.js draws it; test/replay.test.js.
(function () {
  'use strict';
  const RUNS = 10000, BLOCK = 5, MIN = 250;   // BLOCK: days are drawn in short runs of consecutive days (5 on average), so calm and wild spells stay together
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // each finished day against the close before it: open, high, low, close. A tenfold move is a unit or split slip, not a day
  function days(rows, today) {
    const R = (rows || []).filter((r) => r && r.close > 0 && r.open > 0 && r.high > 0 && r.low > 0 && (!today || r.date < today)), n = R.length, o = [], h = [], l = [], c = [];
    for (let i = 1; i < n; i++) { const p = R[i - 1].close, cc = R[i].close / p; if (cc > 5 || cc < 0.2) continue; const oo = R[i].open / p; o.push(oo); c.push(cc); h.push(Math.max(R[i].high / p, oo, cc)); l.push(Math.min(R[i].low / p, oo, cc)); }
    return { n: c.length, o, h, l, c, R };
  }
  const mean = (a, i0, i1) => { let s = 0; for (let i = i0; i < i1; i++) s += a[i]; return s / (i1 - i0); };
  // One day of a trade: what is over, and at what price. A day that opens beyond the stop or the target is filled at that open;
  // a day that reaches both counts as the stop (which came first is not known from a daily candle).
  //   returns 0 nothing, 1 target, 2 stop; the price in `fill`
  let fill = 0;
  function day(d, st, tg, o, h, l) {
    if (d > 0) { if (o <= st) { fill = o; return 2; } if (tg && o >= tg) { fill = o; return 1; } if (l <= st) { fill = st; return 2; } if (tg && h >= tg) { fill = tg; return 1; } }
    else { if (o >= st) { fill = o; return 2; } if (tg && o <= tg) { fill = o; return 1; } if (h >= st) { fill = st; return 2; } if (tg && l <= tg) { fill = tg; return 1; } }
    return 0;
  }
  const sum0 = () => ({ n: 0, target: 0, stop: 0, open: 0, res: 0, atStop: 0, atTarget: 0, days: 0 });
  function add(S, k, res, len) { S.n++; S.res += res; S.days += len; if (k === 1) { S.target++; S.atTarget += res; } else if (k === 2) { S.stop++; S.atStop += res; } else S.open++; }
  // shares of the runs; results as a part of the entry price (+0.05: 5% of what was put in), before fees
  const out = (S) => (S.n ? { n: S.n, target: S.target / S.n, stop: S.stop / S.n, open: S.open / S.n, res: S.res / S.n, atStop: S.stop ? S.atStop / S.stop : null, atTarget: S.target ? S.atTarget / S.target : null, days: S.days / S.n } : null);

  // The replays. p: { entry, stop, target? }. opt: { days (how long), runs, seed, drift, fan }.
  // No trend: the days' average move is taken out, so that a share that has just doubled is not assumed to double again. Tried on 5,702
  // past dates (tools/replay_check.js, 22 Dec 2026): better odds that way than with the trend left in, or with the last weeks' swings.
  function run(D, p, opt) {
    const O = Object.assign({ days: 63, runs: RUNS, seed: 19, drift: false, fan: false }, opt || {}), n = D.n; if (n < MIN) return null;
    const d = p.stop < p.entry ? 1 : -1, st = p.stop / p.entry, tg = p.target > 0 ? p.target / p.entry : 0, r = rng(O.seed), H = O.days, S = sum0();
    const m0 = O.drift ? 1 : mean(D.c, 0, n);
    const o = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n), c = new Float64Array(n);
    for (let i = 0; i < n; i++) { o[i] = D.o[i] / m0; h[i] = D.h[i] / m0; l[i] = D.l[i] / m0; c[i] = D.c[i] / m0; }
    for (let i = 0; i < O.runs; i++) {
      let x = 1, j = 0, over = 0, res = 0, len = H;
      for (let t = 0; t < H; t++) {
        j = t === 0 || r() < 1 / BLOCK ? (r() * n) | 0 : j + 1 === n ? 0 : j + 1;
        const e = day(d, st, tg, x * o[j], x * h[j], x * l[j]); if (e) { over = e; res = d * (fill - 1); len = t + 1; break; }
        x *= c[j];
      }
      if (!over) res = d * (x - 1);
      add(S, over, res, len);
    }
    const R = out(S); R.days0 = n;
    if (O.fan) {   // the picture: the price itself, whatever the plan did, in 1,000 runs of its own: 5, 25, 50, 75 and 95% of them, at about 16 moments
      const FN = 1000, r2 = rng(O.seed + 1), paths = new Float32Array(FN * H), col = new Float32Array(FN), step = Math.max(1, Math.round(H / 16)), fan = { at: [], q: [] };
      for (let i = 0; i < FN; i++) { let x = 1, j = 0; for (let t = 0; t < H; t++) { j = t === 0 || r2() < 1 / BLOCK ? (r2() * n) | 0 : j + 1 === n ? 0 : j + 1; x *= c[j]; paths[i * H + t] = x; } }
      for (let t = step - 1; ; t += step) { if (t > H - 1) t = H - 1; for (let i = 0; i < FN; i++) col[i] = paths[i * H + t]; col.sort(); fan.at.push(t + 1); fan.q.push([0.05, 0.25, 0.5, 0.75, 0.95].map((q) => col[Math.floor(q * FN)])); if (t === H - 1) break; }
      R.fan = fan;
    }
    return R;
  }
  // The same plan (the same distances in %) started at the close of every past day that has the whole time after it.
  function past(D, p, H) {
    const R = D.R, n = R.length, d = p.stop < p.entry ? 1 : -1, st = p.stop / p.entry, tg = p.target > 0 ? p.target / p.entry : 0, S = sum0();
    for (let i = 0; i + H < n; i++) {
      const e0 = R[i].close; let over = 0, res = 0, len = H, slip = false;
      for (let t = 1; t <= H; t++) { const q = R[i + t], cc = q.close / R[i + t - 1].close; if (cc > 5 || cc < 0.2) { slip = true; break; } const e = day(d, st, tg, q.open / e0, Math.max(q.high, q.open, q.close) / e0, Math.min(q.low, q.open, q.close) / e0); if (e) { over = e; res = d * (fill - 1); len = t; break; } }
      if (slip) continue; if (!over) res = d * (R[i + H].close / e0 - 1);
      add(S, over, res, len);
    }
    const o = out(S); if (o) { o.from = R[0].date; o.to = R[n - 1].date; o.sep = Math.max(1, Math.floor(S.n / Math.max(1, o.days))); o.grew = Math.pow(R[n - 1].close / R[0].close, 365.25 * 864e5 / Math.max(864e5, Date.parse(R[n - 1].date) - Date.parse(R[0].date))) - 1; }   // sep: about how many of them do not overlap
    return o;
  }
  window.SRReplay = { days, run, past, RUNS, MIN };
})();
