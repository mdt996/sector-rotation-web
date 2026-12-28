// A company's own earnings over time, for its own Shiller P/E and its P/E on the charts (build 201; Matteo, 27 Dec 2026: "Add the shiller P/E for every
// chart", then "Yes" to the job that collects the reports). The figures come from the companies' reports to the US regulator (SEC), worked out by the sync
// repository (tools/cape_own.py) into about/64..99.json; the prices are eToro's. Fields: q, n, p, z, s = [[day filed, last four quarters, ten-year average]].
(function () {
  'use strict';
  const DAY = 864e5, KEEP = 3, TOP = 500, files = new Map(), recs = new Map(), asked = new Map();
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* for this session only */ } };
  const good = (r) => !!(r && Array.isArray(r.s) && r.s.length && r.s.every((x) => Array.isArray(x) && x[0] > 0 && typeof x[1] === 'number'));
  async function fetchRec(id) {
    const n = id % 36 + 64, S = window.SRSync; if (!S || !S.getFile) return undefined;
    if (!files.has(n)) files.set(n, S.getFile(`about/${n}.json`).catch(() => null));
    const j = await files.get(n); if (!j || typeof j !== 'object') { files.delete(n); return undefined; }   // not read: asked again next time
    return good(j[id]) ? j[id] : null;
  }
  // the record of a company: the one kept on the device at once, a newer one when it is over three days old. `then` is called when it comes
  function load(id, then) {
    id = +id; if (!(id > 0)) return Promise.resolve(null);
    const key = 'sr.own.' + id;
    if (!recs.has(id)) { const c = read(key); if (c && c.at) { recs.set(id, { at: c.at, v: good(c.v) ? c.v : null }); if (then) then(); } }
    const h = recs.get(id); if (h && Date.now() - h.at < KEEP * DAY) return Promise.resolve(h.v);
    if (!asked.has(id)) asked.set(id, fetchRec(id).then((v) => { asked.delete(id); if (v === undefined) return h ? h.v : null; const e = { at: Date.now(), v }; recs.set(id, e); done.delete(id); write(key, e); return v; }, () => { asked.delete(id); return h ? h.v : null; }));
    return asked.get(id).then((v) => { if (then) then(); return v; });
  }
  const row = (id) => { const S = window.SRScreen; try { return S && S.all ? S.all().find((r) => +r.id === id) || null : null; } catch (e) { return null; } };
  // the steps of a company as they stand today, or null. eToro's nightly P/E tells two things the file cannot know: earnings reported since (a step is
  // added), and a split since (every price would be out by its ratio: nothing is shown until the file is made again)
  const done = new Map();
  function steps(id) {
    id = +id; const h = recs.get(id), v = h && h.v; if (!v) return null;
    const made = window.SRScreen && window.SRScreen.scanMade ? window.SRScreen.scanMade() : null, k = done.get(id); if (k && k.made === made && k.at === h.at) return k.s;
    const r = row(id), last = v.s[v.s.length - 1]; let s = v.s;
    if (r && r.px > 0) {
      if (v.z > 0 && r.pe > 0 && last[1] > 0) {
        const g = r.px / r.pe / last[1] / v.z;
        if (g < 0.55 || g > 1.8) s = null;
        else if (Math.abs(g - 1) > 0.015) { const e = last[1] * g, d = Math.max(last[0] + 1, Math.floor(Date.parse(r.d || made || '') / DAY) || Math.floor(Date.now() / DAY)); s = v.s.concat([[d, e, last[2] == null ? null : last[2] + (e - last[1]) / 10]]); }
      } else if (v.p > 0 && (r.px / v.p < 0.55 || r.px / v.p > 1.8)) s = null;
    }
    done.set(id, { made, at: h.at, s }); return s;
  }
  // earnings as known at a moment: kind 'pe' the last four quarters, 'own' the average of ten years
  function earn(id, kind, t) {
    const s = steps(id); if (!s) return null; const d = Math.floor(t / DAY), c = kind === 'pe' ? 1 : 2; if (d < s[0][0]) return null;
    let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= d) lo = m; else hi = m - 1; }
    return s[lo][c];
  }
  // the ratio at a moment, for the price of that moment; null for a loss, or for earnings so small that a ratio means nothing
  function at(id, kind, t, price) { const e = earn(id, kind, t), v = e > 0 && price > 0 ? price / e : null; return v && v <= TOP ? v : null; }
  function price(id) { const q = window.SRLive && SRLive.quotes ? SRLive.quotes.get(+id) : null; if (q && q.price > 0) return q.price; const r = row(+id); return r && r.px > 0 ? r.px : null; }
  const now = (id, kind) => at(id, kind, Date.now(), price(id));
  // Faults in eToro's old candles (seen 28 Dec 2026: Apple's before August 2013 are ten times too low, after two years without any; NVIDIA's week of 26 May
  // 2024 is a tenth of the weeks beside it). Which candles can be believed, oldest first: a candle (or up to three) whose whole range is far from both
  // neighbours, which agree with each other, is out; so is all that comes before a candle that opens and closes 2.5 times away from the last close (`strict`: always;
  // else only after three weeks or more without a candle, for the chart of the price itself). GameStop's real week of January 2021 stays: its range meets both.
  function trust(rows, strict) {
    const n = rows.length, ok = new Array(n).fill(true), hi = (r) => (r.high > 0 ? r.high : r.close), lo = (r) => (r.low > 0 ? r.low : r.close);
    for (let i = 1; i < n - 1; i++) for (let k = 1; k <= 3 && i + k < n; k++) {
      const a = rows[i - 1].close, c = rows[i + k].close; if (!ok[i - 1] || !(a > 0 && c > 0) || c / a > 1.65 || c / a < 0.6) continue;
      const run = rows.slice(i, i + k); if (run.every((r) => hi(r) < 0.6 * Math.min(a, c)) || run.every((r) => lo(r) > 1.67 * Math.max(a, c))) { for (let j = i; j < i + k; j++) ok[j] = false; break; }
    }
    let last = -1; for (let i = 0; i < n; i++) { if (!ok[i]) continue; if (last >= 0) { const z = rows[last].close, c = rows[i].close / z, o = (rows[i].open > 0 ? rows[i].open : rows[i].close) / z; if (((o > 2.5 && c > 2.5) || (o < 0.4 && c < 0.4)) && (strict || rows[i].t - rows[last].t > 21 * DAY)) for (let j = 0; j < i; j++) ok[j] = false; } last = i; }
    return ok;
  }
  const sound = (rows) => { const ok = trust(rows, false); return ok.every(Boolean) ? rows : rows.filter((r, i) => ok[i]); };
  // why a figure is missing, in a few words
  function why(id, kind) {
    const h = recs.get(+id), v = h && h.v; if (!v) return 'No reports to work it out from.'; if (!steps(id)) return 'A split since the last reports read: back once they are read again.';
    const e = earn(id, kind, Date.now()); if (kind === 'pe') return e > 0 ? 'It earned next to nothing over the last four quarters.' : 'A loss over the last four quarters: no P/E.';
    if (e == null) return v.n < 40 ? `It needs ten years of reports: ${Math.floor(v.n / 4)} so far.` : 'Its ten years of reports do not add up well enough.';
    return e > 0 ? 'It earned next to nothing over ten years.' : 'Its ten years add up to a loss: no Shiller P/E.';
  }
  window.SROwn = { load, trust, sound, at, now, earn, steps, price, why, rec: (id) => { const h = recs.get(+id); return h ? h.v : null; }, _clear: () => { recs.clear(); files.clear(); asked.clear(); done.clear(); } };
})();
