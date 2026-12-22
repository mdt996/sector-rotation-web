// "Since you last looked" (Matteo, 22 Dec 2026: "Yes"): what Today showed when he last had the app open, kept on this device
// (storage key sr.seen), and the difference with now. A look ends when the app has been out of sight for 30 minutes.
(function () {
  'use strict';
  const K = 'sr.seen', GAP = 30 * 60e3;
  let S = {}; try { S = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { S = {}; }
  const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { /* not kept */ } };
  function arrive(now) { if (S.last && now - S.last.at >= GAP) { S.base = S.last; save(); } }
  arrive(Date.now());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) arrive(Date.now()); });
  // a part not read yet (null) keeps what was last known of it
  function note(cur) { const L = S.last || {}, out = { at: Date.now() }; for (const k of ['h', 'inn', 'sig', 'demo', 'labs']) { const v = cur[k] != null ? cur[k] : L[k]; if (v != null) out[k] = v; } S.last = out; save(); }
  // both: { h: { ticker: [value, paid] }, inn: true|false, sig: { made, top: [names] }, demo: { value, live }, labs: { key: [name, equity, word] } }
  function diff(a, b) {
    const D = { money: null, movers: [], inn: null, fresh: [], demo: null, words: [], lab: null }; if (!a || !b) return D;
    let v0 = 0, v1 = 0;
    // only what was not bought or sold in between: the same money paid, so the difference is the price's
    for (const [t, [v, paid]] of Object.entries(b.h || {})) { const o = (a.h || {})[t]; if (!o || !(o[0] > 0) || !(v > 0) || o[1] == null || paid == null || Math.abs(o[1] - paid) > 0.01) continue; v0 += o[0]; v1 += v; D.movers.push([t, v / o[0] - 1]); }
    if (v0 > 0) D.money = [v1 - v0, v1 / v0 - 1];
    D.movers = D.movers.filter((x) => Math.abs(x[1]) >= 0.01).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 2);
    if (a.inn != null && b.inn != null && a.inn !== b.inn) D.inn = b.inn;
    if (a.sig && b.sig && a.sig.made !== b.sig.made) D.fresh = b.sig.top.filter((s) => !a.sig.top.includes(s));
    if (a.demo && b.demo && a.demo.live === b.demo.live && a.demo.value > 0) D.demo = b.demo.value - a.demo.value;
    for (const [k, [name, eq, word]] of Object.entries(b.labs || {})) { const o = (a.labs || {})[k]; if (!o) continue; if (o[2] && word && o[2] !== word) D.words.push([name, o[2], word]); const m = o[1] > 0 ? eq / o[1] - 1 : 0; if (Math.abs(m) >= 0.005 && (!D.lab || Math.abs(m) > Math.abs(D.lab[1]))) D.lab = [name, m]; }
    return D;
  }
  const ago = (t) => { const m = (Date.now() - t) / 60e3; return m < 90 ? `${Math.round(m)} min ago` : m < 36 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  window.SRSeen = { note, diff, ago, base: () => S.base || null, _arrive: arrive, _s: () => S };
})();
