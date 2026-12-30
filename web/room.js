// "Room" (build 219; Matteo, 30 Dec 2026, 01:09, of a film by thatonequant, "Building a 3D Realized Volatility Surface": "Add in gainview this idea from
// instagram that I saw ... judge if thr idea can actually help"). The film's core, on his horizon: the same stop is reached by ordinary movement in few calm
// weeks and in many wild ones. roomdata.js counts it (made and tested by tools/room_table.py): by how much a price moved a day over the last 20 days, by how
// far the level is, over 5, 10 and 20 days. It states what happened. Never a direction, never what to buy, how much, or where to put a stop.
(function () {
  'use strict';
  const D = () => window.SR_ROOM, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  // ---- the sums (test/room.test.js) ----
  // the daily movement: the standard deviation of the last 20 daily log returns. m: day -> close, as bets.js keeps them; the day still running is left out
  function swing(m, today) {
    if (!m) return null; const t = today || new Date().toISOString().slice(0, 10), C = [...m.keys()].filter((d) => d < t).sort().slice(-21).map((d) => m.get(d)); if (C.length < 21) return null;
    const r = C.slice(1).map((c, i) => Math.log(c / C[i])), a = r.reduce((p, q) => p + q, 0) / r.length, v = Math.sqrt(r.reduce((p, q) => p + (q - a) ** 2, 0) / (r.length - 1)); return v > 0.0005 ? v : null;   // a price that stands still says nothing
  }
  const rowOf = (sd) => { const E = D().edges; let i = 0; while (i + 1 < E.length && sd >= E[i + 1]) i++; return i; };
  // build 223: between two rows the figure is blended (30 Dec 2026: 1.22% a day became 1.17%, another row, and 39 became 32 overnight). Tried on 2026, unseen: in all 18 trials with
  // shares and funds at least as near as the steps, and a little better in most. f(row): its figure, or null where a row has too few periods
  const MID = [0.0045, 0.0075, 0.0105, 0.0135, 0.0165, 0.02, 0.0245, 0.031, 0.042, 0.06];
  const xAt = (sd) => { let i = 0; while (i + 2 < MID.length && sd > MID[i + 1]) i++; return Math.max(0, Math.min(MID.length - 1, i + Math.log(sd / MID[i]) / Math.log(MID[i + 1] / MID[i]))); };
  const blend = (sd, f) => { const u = xAt(sd), a = Math.min(MID.length - 2, Math.floor(u)), t = u - a, p = f(a), q = f(a + 1), own = f(rowOf(sd)); return own == null ? null : p == null || q == null ? own : p * (1 - t) + q * t; };
  const along = (S, row, d) => { let j = 0; while (j + 1 < S.length && d > S[j + 1]) j++; const f = (d - S[j]) / (S[j + 1] - S[j]); return row[j] + (row[j + 1] - row[j]) * f; };
  // of 100 periods of `days` days, how many reach a level `dist` away (above when up), by touch or by a daily close. { p, lim }: lim '>' or '<' where the level
  // stands nearer or further than the table goes; null: nothing tested for this
  function chance(q) {
    const R = D(), i = R.days.indexOf(q.days), T = (q.up ? R.up : R.down)[q.k], S = R.stops, n = S.length - 1; if (i < 0 || !T || !T[i] || !(q.sd > 0) || !(q.dist > 0)) return null;
    const c = q.close ? R.close[q.k][i][q.up ? 1 : 0] : null, d = Math.max(S[0], Math.min(S[n], q.dist));
    const p = blend(q.sd, (r) => (T[i][r] && T[i][r][0] != null ? along(S, T[i][r], d) : null)); return p == null ? null : { p: p * (c ? along(S, c, d) : 1), lim: q.dist < S[0] ? '>' : q.dist > S[n] ? '<' : '' };
  }
  // two of three periods END within this share of today's price, up or down
  const usual = (k, sd, days) => { const R = D(), i = R.days.indexOf(days); return R.end[k] && sd > 0 && i >= 0 ? blend(sd, (r) => R.end[k][i][r]) * sd * Math.sqrt(days) : null; };
  // no more exact than it is: in steps of five
  const five = (x) => Math.round(x.p / 5) * 5, many = (x) => { const v = five(x); return x.lim === '<' || v < 5 ? `under ${Math.max(5, v)}` : x.lim === '>' || v > 95 ? `over ${Math.min(95, v)}` : `about ${v}`; };
  const word = (x) => { const v = five(x); return x.lim === '<' && v >= 20 ? '' : v > 50 ? 'tight' : v < 20 ? 'calm' : 'usual'; };   // further away than the table goes and still not surely calm: no word
  // build 223 (30 Dec 2026: "I think ypu need to make it easier to understand"): said as anybody would, how many times in 100 a stop is hit by normal moves alone
  const SAY = { tight: 'Often hit', usual: 'Sometimes hit', calm: 'Rarely hit' }, times = (x) => `${many(x)} times in 100`, ZONE = (x) => (five(x) > 50 ? 'hi' : five(x) < 20 ? 'lo' : 'mid');
  // what kind of thing it is, for its table: large and small shares, funds, coins, currencies, the rest
  const LARGE = new Set([15618]);   // SpaceX: the scan has no market value for it, and some nights not the share either (30 Dec 2026)
  function kindOf(id) {
    if (+id >= 100000 && +id < 200000) return 'coin'; if (LARGE.has(+id)) return 'big'; const I = window.SRScreen && window.SRScreen.index ? window.SRScreen.index() : []; if (!I.length) return undefined;   // the list of assets is still on its way
    return kindIn(I.find((x) => +x.id === +id));
  }
  function kindIn(r) {
    if (!r) return null; if (LARGE.has(+r.id)) return 'big'; const c = String(r.cls || '');
    return /^etf$/i.test(c) ? 'fund' : /^crypto/i.test(c) ? 'coin' : /^(commodit|indic|index)/i.test(c) ? 'other' : /^(forex|curr)/i.test(c) ? 'fx' : /^stock/i.test(c) ? (r.cap >= 1e10 ? 'big' : 'small') : null;
  }
  const num = (v) => (v == null ? '' : v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+(+v).toPrecision(5))), pc = (x) => (x < 0.0995 ? (100 * x).toFixed(1).replace(/\.0$/, '') : Math.round(100 * x)) + '%', about = (v) => (v >= 1000 ? Math.round(+v.toPrecision(3)).toLocaleString('en-US') : v >= 100 ? String(Math.round(v)) : String(+v.toPrecision(3)));   // the edges of a range are no exact prices
  const IN = (k) => (k === 'coin' ? 'ten days' : 'two weeks');
  // o: { sym, k, sd, from, stop, side, close }: the line, at most 80 characters
  function read(o, tried) {
    if (o.k === undefined) return { say: 'Reading what kind of asset it is.', wait: true }; if (!D() || !o.k) return { say: 'Not tested for this kind of asset.', none: true }; if (!(o.sd > 0)) return { say: tried ? 'Too little daily history to count from.' : 'Reading its last 20 days.', wait: true };
    const e = usual(o.k, o.sd, 10), band = `In ${IN(o.k)} it normally ends within ${e >= 0.03 ? Math.round(100 * e) + '%' : pc(e)} of today’s price, up or down.`; if (!(o.stop > 0 && o.from > 0)) return { say: band, e };
    const up = o.stop > o.from, dist = Math.abs(o.stop / o.from - 1), P = D().days.map((days) => ({ days, x: chance({ k: o.k, sd: o.sd, dist, up, days, close: o.close }) })), x = (P.find((q) => q.days === 10) || {}).x; if (!x) return { say: `Not tested for such a calm ${o.k === 'coin' ? 'coin' : 'price'}.`, e, none: true };
    const say = `In ${IN(o.k)}, normal moves alone ${o.close ? `close ${up ? 'above' : 'below'}` : 'hit'} ${num(o.stop)} ${times(x)}.`;
    return { say: say.length > 80 ? say.replace(' about ', ' ') : say, word: word(x), x, P, e, up, dist };
  }

  // ---- the last 20 days: from the histories bets.js keeps ----
  const hist = (id) => { const h = window.SRBets && window.SRBets._hist.get(+id); return h ? h.m : null; };
  // the histories missing for what he is looking at: ahead of the background reads, one request a series
  const asked = new Map(), one = (id) => { if (!asked.has(id)) asked.set(id, (async () => { try { const k = await SRLive.kept(id, 'OneDay').catch(() => null), rows = k && k.rows && k.rows.length > 30 && Date.now() - k.at < 36 * 36e5 ? k.rows : await SRLive.candles(id, 'OneDay', 1000, 2); if (rows && rows.length) window.SRBets._hist.set(id, { at: Date.now(), m: window.SRBets.closes(rows) }); } catch (e) { /* the line goes on saying that it reads */ } })().finally(() => setTimeout(() => asked.delete(id), 6e4))); return asked.get(id); };
  function want(ids, then) { if (!window.SRBets || !window.SRLive || !SRLive.candles) return; const L = ids.map(Number).filter((x) => x > 0 && !hist(x)); if (!L.length) return void then(); for (const id of L) one(id).then(then); }
  const live = (id) => { const q = window.SRLive && SRLive.quotes ? SRLive.quotes.get(+id) : null; if (q && q.price > 0) return q.price; const m = hist(id); return m ? [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))[0][1] : null; };
  // an idea of Gareth's page: the stop is counted from his entry when he waits for one, else from the price of now. "A daily close below" is counted as a close
  function ofIdea(x) {
    if (!x || !x.id || !(x.stop > 0) || x.state === 'closed' || x.side === 'avoid') return null; const at = x.entry && x.state !== 'in', from = at ? (x.entry[0] + x.entry[1]) / 2 : live(x.id); if (!from) return null; const L = x.side === 'short' ? -1 : 1; if (L * (from - x.stop) <= 0) return null;
    return { id: +x.id, sym: x.sym, name: x.name, k: kindOf(x.id), sd: swing(hist(x.id)), from, stop: x.stop, side: x.side, close: /\bclos(e|es|ing)\b/i.test(x.wrong || ''), who: x.who, entry: !!at };
  }
  // one of his holdings: what the app prices it by; with a plan of his own on it, that plan's stop
  function ofHolding(h) {
    const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null; if (!l || !(+l.id > 0)) return null; const m = hist(l.id), t = l.times > 0 ? l.times : null, from = live(l.id), P = !t && ((SRApp.config() || {}).tradePlans || []).find((p) => +p.id === +l.id && p.st > 0);
    const own = h.name && h.name !== h.ticker ? h.name : '', I = !own && l.symbol === h.ticker && window.SRScreen && window.SRScreen.index ? window.SRScreen.index().find((x) => +x.id === +l.id) : null;
    return { id: +l.id, sym: h.ticker, name: own || (I && I.n) || '', k: t ? 'fund' : kindOf(l.id), sd: swing(t && window.SRBets ? window.SRBets.times(m, t) : m), from, stop: P && from && (P.st < P.e) === (P.st < from) ? P.st : null, mine: true, times: t, of: l.symbol };
  }
  // any asset (build 224; Matteo, 30 Dec 2026: "this 3D map should be available for all sectors and assets, not only for the ones I own"): its own last 20 days when they are here, else the nightly scan's
  function ofAsset(a) {
    const id = +(a.id || 0), r = id > 0 && window.SRScreen && window.SRScreen.index ? window.SRScreen.index().find((x) => +x.id === id) : null; if (!(id > 0)) return null;
    return { id, sym: a.symbol || a.sym || (r && r.s) || '', name: a.name || (r && r.n) || '', k: r ? kindIn(r) : kindOf(id), sd: swing(hist(id)) || (r && r.sd) || null, from: live(id) || (r && r.px) || null, stop: null };
  }
  // the line itself: a word and a sentence, a tap opens the rest. make(): the thing, asked again once its history is there
  function line(box, make, wait) {
    const b = box.appendChild(el('button', 'rm-line')); b.type = 'button'; const draw = (tried) => { const o = make(); b.hidden = !o; if (!o) return null; const r = read(o, tried); b.dataset.word = r.word || ''; b.replaceChildren(el('b', 'rm-w' + (r.word ? ' is-' + r.word : ''), r.word ? SAY[r.word] : r.e > 0 && !r.x && !r.none ? '±' + (r.e >= 0.03 ? Math.round(100 * r.e) + '%' : pc(r.e)) : 'Stop'), el('span', '', r.say), el('i', '', '›')); b.disabled = !!r.wait; if (o.k === undefined) setTimeout(() => { if (b.isConnected) draw(tried); }, 2500); return o; };
    const o = draw(), d = b.closest('details'), get = () => { if (wait > 0) { const w = wait; wait = 0; setTimeout(() => { if (b.isConnected) get(); }, w); return; } const q = make(); if (q && !(q.sd > 0)) want([q.id], () => { if (b.isConnected) draw(true); }); else draw(); }; if (!o || !(o.sd > 0)) { if (d && !d.open) d.addEventListener('toggle', get, { once: true }); else if (o) get(); }   // a folded idea asks for nothing until it is opened
    b.addEventListener('click', (e) => { e.stopPropagation(); const q = make(); if (q) open(q); }); return b;
  }
  const asset = (box, a) => line(box, () => ofAsset(a), 2500);
  const idea = (box, x) => (x && x.id && x.stop > 0 ? line(box, () => ofIdea(x)) : null), holding = (box, h) => (h && h.ticker !== 'CASH' && h.value > 0 ? line(box, () => ofHolding(h)) : null);

  // ---- the sheet: how many of 100 squares, over one, two or four weeks; for what has no stop, a slider asks "what if" ----
  let last = null;
  const SPAN = (k, d) => (k === 'coin' ? { 5: '5 days', 10: '10 days', 20: '20 days' }[d] : { 5: '1 week', 10: '2 weeks', 20: '4 weeks' }[d]), WITHIN = (k, d) => (k === 'coin' ? { 5: 'five days', 10: 'ten days', 20: 'twenty days' }[d] : { 5: 'one week', 10: 'two weeks', 20: 'four weeks' }[d]);
  function slider(s, far, then) {   // "a stop 5% below today's price": 2 to 15%
    const l = s.appendChild(el('label', 'rm-far')), t = l.appendChild(el('span')), r = l.appendChild(el('input')), say = () => { t.replaceChildren('A stop ', el('b', '', r.value + '%'), ' below today’s price'); }; r.type = 'range'; r.min = '2'; r.max = '15'; r.step = '1'; r.value = String(Math.round(100 * far)); r.setAttribute('aria-label', 'How far below today’s price the stop stands, in percent'); say();
    r.addEventListener('input', () => { say(); then(+r.value / 100); }); return l;
  }
  function open(o, how) {
    if (!window.SRPlan) return; const Q = how || {}; let far = Q.far || 0.05, days = 10, cube = !!Q.cube, V3 = null; last = { id: o.id, stop: o.stop, from: o.from, sym: o.sym, name: o.name, k: o.k, side: o.side, close: o.close, who: o.who, entry: o.entry, mine: o.mine, times: o.times, sd: o.sd }; const r0 = read(o, true);
    window.SRPlan.sheet(o.stop ? `${o.sym}: the stop at ${num(o.stop)}` : `${o.sym}: normal moves`, 'room-sheet', (s) => {
      if (!(r0.e > 0)) { s.appendChild(el('p', 'bt-p', r0.say)); return; }
      const guess = !o.stop && o.from > 0 ? slider(s, far, (f) => { far = f; draw(); }) : null, head = s.appendChild(el('div', 'ck-h')), seg = s.appendChild(el('div', 'vi-seg')), grid = s.appendChild(el('div', 'rm-100')), own = s.appendChild(el('div', 'rm-map rm-own')), cap = s.appendChild(el('p', 'rm-cap2')), why = s.appendChild(el('p', 'rm-p')); grid.setAttribute('role', 'img'); for (let i = 0; i < 100; i++) grid.appendChild(el('i'));
      const at = () => (guess ? { ...o, stop: o.from * (1 - far), guess: true } : o), of = (q, d) => { const r = read(q); return ((r.P || []).find((z) => z.days === d) || {}).x; };
      for (const d of D().days) { if (!of(at(), d)) continue; const b = seg.appendChild(el('button', '', SPAN(o.k, d))); b.type = 'button'; b.dataset.d = d; b.addEventListener('click', () => { days = d; draw(); }); }
      function draw() {
        const q = at(), r = read(q), x = of(q, days); for (const b of seg.children) { const on = +b.dataset.d === days; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); } const none = !x; for (const e of [head, seg, grid, own, cap, why]) e.hidden = none; if (none) return;
        const n = Math.max(0, Math.min(100, five(x))), w = word(x); head.replaceChildren(el('b', '', many(x).replace('about ', '')), el('span', '', `times in 100, normal moves alone ${q.close ? `close ${r.up ? 'above' : 'below'}` : 'hit'} ${q.guess ? 'that stop' : num(q.stop)} within ${WITHIN(o.k, days)}`), w ? el('b', 'rm-w is-' + w, SAY[w]) : '');
        [...grid.children].forEach((c, i) => { c.className = i < n ? 'is-' + ZONE(x) : ''; }); grid.setAttribute('aria-label', `${n} of 100 squares filled`); grid.hidden = cube; own.hidden = !cube; last.cube = cube; cap.textContent = cube ? 'Higher and redder: hit more often. Turn it with a finger.' : `Each square: ${WITHIN(o.k, days)} like now. Filled: the stop was hit.`;
        if (cube) { const L = r.P.filter((z) => z.x).map((z) => z.days); if (!V3) V3 = window.SRRoomMap.solid(own, null, null, [SPAN(o.k, L[0]), SPAN(o.k, L[L.length - 1])]); V3.set([{ ...q, label: `${pc(r.dist)} away`, dist: r.dist, x, at: L.indexOf(days) }], '', L.map((d) => D().stops.map((z) => (chance({ k: o.k, sd: o.sd, dist: z, up: r.up, days: d, close: q.close }) || { p: 0 }).p))); }
        why.textContent = q.guess ? `It moves about ${pc(o.sd)} a day: ${pc(far)} is ${far / o.sd < 0.75 ? 'less than a normal day' : far / o.sd < 1.5 ? 'about one normal day' : `about ${Math.round(far / o.sd)} normal days`}.` : `The stop is ${pc(r.dist)} ${r.up ? 'above' : 'below'} ${o.entry ? 'the entry' : 'the price'} (${num(o.from)}). It moves about ${pc(o.sd)} a day.`;
      }
      draw(); { const now = live(o.id) || (o.stop ? null : o.from); if (r0.e > 0 && now > 0) s.appendChild(el('p', 'rm-p', `Normal in ${IN(o.k)}: ${about(now * (1 - r0.e))} to ${about(now * (1 + r0.e))} (now ${num(now)}).`)); }
      const w = s.appendChild(el('div', 'vi-ls')); if (!o.times) { const b = w.appendChild(el('button', '', 'See it on the chart')); b.type = 'button'; b.addEventListener('click', () => toChart(o)); } { const c = w.appendChild(el('button')), name = () => { c.textContent = cube ? 'See it as squares' : 'See it in 3D'; }; c.type = 'button'; c.className = 'rm-3d'; name(); c.addEventListener('click', () => { cube = !cube; name(); draw(); }); }
      if (!Q.map) { const g = window.SRRoomMap.groupOf(o), m = w.appendChild(el('button', 'rm-cmp', `Compare: ${window.SRRoomMap.nameOf(g)}`)); m.type = 'button'; m.addEventListener('click', () => window.SRRoomMap.map(o, g)); }
      small(s, o);
    }, true);
  }
  function small(s, o, more) {
    const w = s.appendChild(el('details', 'bt-more')), n = D().n; w.appendChild(el('summary', '', 'How it is worked out')); const of = { big: `900 shares since 2001 and ${n.big.toLocaleString('en-US')} on eToro since 2024`, fund: `900 shares since 2001 and ${n.fund} funds on eToro since 2024`, other: `900 shares since 2001 and ${n.other} others on eToro since 2024`, small: `${n.small.toLocaleString('en-US')} smaller shares on eToro since 2024`, coin: `${n.coin} coins on eToro since 2024`, fx: `${n.fx} currency pairs on eToro since 2024` }[o && o.k] || '900 shares since 2001 and 2,900 assets since 2024';
    for (const x of [...(more || []), ...(o && o.sd ? [`Its price moved about ${pc(o.sd)} a day over the last 20 days.`] : []), `Counted: ${of}.`, 'Only periods when the price moved as much as this one does now.', 'Tested on 2026, unseen before: 1 to 5 in 100 off on average, 15 at worst.', '“Normally”: two of three periods ended inside. In 2026 it was 64 to 67 of 100.', ...(o && o.close ? ['Counted at the day’s close, as he does; a touch during the day is more frequent.'] : ['“Hit”: touched in exchange hours; at night a price can go further.']), ...(o && o.k === 'coin' ? ['Coins: 5 and 10 days only. Over 20 days the test missed.'] : []), ...(o && o.times ? [`It repeats ${o.times}× each day’s move, so its own movement is counted ${o.times}×.`] : []), 'Shares that vanished are missing: very wild ones do worse than shown.', 'No word on up or down, on what to buy, or on where a stop belongs.']) w.appendChild(el('p', 'bt-p', x));
  }

  // the same sheet by a name (door.js, for Jarvis): an idea with a stop first, then what he holds, then the asset itself
  function openFor(sym, inst, how) {
    const U = String(sym || '').toUpperCase(), V = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, x = ((V && V.ideas) || []).find((q) => String(q.sym).toUpperCase() === U && ofIdea(q)), h = window.SRGuide ? window.SRGuide.holdings().find((q) => String(q.ticker).toUpperCase() === U) : null;
    const make = x ? () => ofIdea(x) : h ? () => ofHolding(h) : inst ? () => ofAsset(inst) : null, o = make && make(); if (!o) return false;
    if (o.sd > 0) open(o, how); else want([o.id], () => { const q = make(); if (q) open(q, how); }); return true;
  }

  // ---- the band on the chart that is there already ----
  const shown = new Map();   // only for the look it was asked for: the next asset he opens himself has none (live.js openAsset)
  function band(id) { const o = shown.get(+id); if (!o) return null; const e = usual(o.k, o.sd, 10); return e > 0 ? { e, sec: (o.k === 'coin' ? 10 : 14) * 86400, stop: o.stop || null, label: `Normal ${IN(o.k)}` } : null; }
  const HIS = ['sr.avMode', 'sr.qrange', 'sr.frame', 'sr.cper'];
  function toChart(o) {   // daily candles for this look; what he had chosen for his charts is his again on the next asset
    shown.clear(); shown.set(o.id, o); if (window.SRPlan.close) window.SRPlan.close(); if (window.SRGuide && window.SRGuide.closeSheet) window.SRGuide.closeSheet(); const r = window.SRScreen && window.SRScreen.index ? window.SRScreen.index().find((x) => +x.id === o.id) : null, L = window.localStorage, was = HIS.map((k) => L.getItem(k));
    window.SRLive.show({ inst: { id: o.id, symbol: (r && r.s) || o.sym, name: (r && r.n) || o.name || '', exchange: '' }, mode: 'detail', frame: '1D', bars: [62, 13], look: true }); HIS.forEach((k, i) => { try { if (was[i] == null) L.removeItem(k); else L.setItem(k, was[i]); } catch (e) { /* as shown */ } });
  }

  window.SRRoom = { swing, rowOf, chance, usual, five, many, times, word, SAY, kindOf, kindIn, read, ofIdea, ofHolding, ofAsset, idea, holding, asset, open, openFor, band, off: () => shown.clear(), xAt, last: () => last, _shown: shown, map: (f, g, v) => window.SRRoomMap.map(f, g, v), dots: (far) => window.SRRoomMap.yours(far),
    _h: { el, pc, num, D, slider, small, ZONE, want, live } };   // for roommap.js
})();
