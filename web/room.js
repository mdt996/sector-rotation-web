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
  const along = (S, row, d) => { let j = 0; while (j + 1 < S.length && d > S[j + 1]) j++; const f = (d - S[j]) / (S[j + 1] - S[j]); return row[j] + (row[j + 1] - row[j]) * f; };
  // of 100 periods of `days` days, how many reach a level `dist` away (above when up), by touch or by a daily close. { p, lim }: lim '>' or '<' where the level
  // stands nearer or further than the table goes; null: nothing tested for this
  function chance(q) {
    const R = D(), i = R.days.indexOf(q.days), T = (q.up ? R.up : R.down)[q.k], S = R.stops, n = S.length - 1; if (i < 0 || !T || !T[i] || !(q.sd > 0) || !(q.dist > 0)) return null;
    const r = rowOf(q.sd), row = T[i][r]; if (!row || row[0] == null) return null; const c = q.close ? R.close[q.k][i][q.up ? 1 : 0] : null, d = Math.max(S[0], Math.min(S[n], q.dist));
    return { p: along(S, row, d) * (c ? along(S, c, d) : 1), lim: q.dist < S[0] ? '>' : q.dist > S[n] ? '<' : '' };
  }
  // two of three periods END within this share of today's price, up or down
  const usual = (k, sd, days) => { const R = D(), i = R.days.indexOf(days); return R.end[k] && sd > 0 && i >= 0 ? R.end[k][i][rowOf(sd)] * sd * Math.sqrt(days) : null; };
  // no more exact than it is: in steps of five
  const five = (x) => Math.round(x.p / 5) * 5, many = (x) => { const v = five(x); return x.lim === '<' || v < 5 ? `under ${Math.max(5, v)}` : x.lim === '>' || v > 95 ? `over ${Math.min(95, v)}` : `about ${v}`; };
  const word = (x) => { const v = five(x); return x.lim === '<' && v >= 20 ? '' : v > 50 ? 'tight' : v < 20 ? 'calm' : 'usual'; };   // further away than the table goes and still not surely calm: no word
  // what kind of thing it is, for its table: large and small shares, funds, coins, currencies, the rest
  const LARGE = new Set([15618]);   // SpaceX: the scan has no market value for it
  function kindOf(id) {
    if (+id >= 100000 && +id < 200000) return 'coin'; const I = window.SRScreen && window.SRScreen.index ? window.SRScreen.index() : []; if (!I.length) return undefined;   // the list of assets is still on its way
    const r = I.find((x) => +x.id === +id), c = String((r && r.cls) || ''); if (!r) return null;
    return /^etf$/i.test(c) ? 'fund' : /^crypto/i.test(c) ? 'coin' : /^(commodit|indic|index)/i.test(c) ? 'other' : /^(forex|curr)/i.test(c) ? 'fx' : /^stock/i.test(c) ? (r.cap >= 1e10 || LARGE.has(+id) ? 'big' : 'small') : null;
  }
  const num = (v) => (v == null ? '' : v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+(+v).toPrecision(5))), pc = (x) => (x < 0.0995 ? (100 * x).toFixed(1).replace(/\.0$/, '') : Math.round(100 * x)) + '%', about = (v) => (v >= 1000 ? Math.round(+v.toPrecision(3)).toLocaleString('en-US') : v >= 100 ? String(Math.round(v)) : String(+v.toPrecision(3)));   // the edges of a range are no exact prices
  const PER = (k, d) => (k === 'coin' ? { 5: 'five-day', 10: 'ten-day', 20: 'twenty-day' }[d] : { 5: 'one-week', 10: 'two-week', 20: 'four-week' }[d]), IN = (k) => (k === 'coin' ? 'ten days' : 'two weeks');
  // o: { sym, k, sd, from, stop, side, close }: the line, at most 80 characters
  function read(o, tried) {
    if (o.k === undefined) return { say: 'Reading what kind of asset it is.', wait: true }; if (!D() || !o.k) return { say: 'Not tested for this kind of asset.', none: true }; if (!(o.sd > 0)) return { say: tried ? 'Too little daily history to count from.' : 'Reading its last 20 days.', wait: true };
    const e = usual(o.k, o.sd, 10), band = `In ${IN(o.k)} it usually ends within ${e >= 0.03 ? Math.round(100 * e) + '%' : pc(e)} of today’s price, up or down.`; if (!(o.stop > 0 && o.from > 0)) return { say: band, e };
    const up = o.stop > o.from, dist = Math.abs(o.stop / o.from - 1), P = D().days.map((days) => ({ days, x: chance({ k: o.k, sd: o.sd, dist, up, days, close: o.close }) })), x = (P.find((q) => q.days === 10) || {}).x; if (!x) return { say: `Not tested for such a calm ${o.k === 'coin' ? 'coin' : 'price'}.`, e, none: true };
    const say = `Its usual movement alone ${o.close ? `closes ${up ? 'above' : 'below'}` : 'reaches'} ${num(o.stop)} in ${many(x)} of 100 ${PER(o.k, 10)} periods.`;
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
    return { id: +l.id, sym: h.ticker, name: h.name, k: t ? 'fund' : kindOf(l.id), sd: swing(t && window.SRBets ? window.SRBets.times(m, t) : m), from, stop: P && from && (P.st < P.e) === (P.st < from) ? P.st : null, mine: true, times: t, of: l.symbol };
  }
  // the line itself: a word and a sentence, a tap opens the rest. make(): the thing, asked again once its history is there
  function line(box, make) {
    const b = box.appendChild(el('button', 'rm-line')); b.type = 'button'; const draw = (tried) => { const o = make(); b.hidden = !o; if (!o) return null; const r = read(o, tried); b.dataset.word = r.word || ''; b.replaceChildren(el('b', 'rm-w' + (r.word ? ' is-' + r.word : ''), r.word ? 'Room: ' + r.word : 'Room'), el('span', '', r.say), el('i', '', '›')); b.disabled = !!r.wait; if (o.k === undefined) setTimeout(() => { if (b.isConnected) draw(tried); }, 2500); return o; };
    const o = draw(), d = b.closest('details'), get = () => { const q = make(); if (q && !(q.sd > 0)) want([q.id], () => { if (b.isConnected) draw(true); }); else draw(); }; if (!o || !(o.sd > 0)) { if (d && !d.open) d.addEventListener('toggle', get, { once: true }); else if (o) get(); }   // a folded idea asks for nothing until it is opened
    b.addEventListener('click', (e) => { e.stopPropagation(); const q = make(); if (q) open(q); }); return b;
  }
  const idea = (box, x) => (x && x.id && x.stop > 0 ? line(box, () => ofIdea(x)) : null), holding = (box, h) => (h && h.ticker !== 'CASH' && h.value > 0 ? line(box, () => ofHolding(h)) : null);

  // ---- the sheet: one, two and four weeks, the usual range, the way to the chart and to the map ----
  let last = null;
  function open(o) {
    if (!window.SRPlan) return; last = { id: o.id, stop: o.stop, from: o.from, sym: o.sym, name: o.name, k: o.k, side: o.side, close: o.close, who: o.who, entry: o.entry, mine: o.mine, times: o.times, sd: o.sd }; const r = read(o);
    window.SRPlan.sheet(`Room: ${o.sym}`, 'room-sheet', (s) => {
      if (r.none && !(r.e > 0)) { s.appendChild(el('p', 'bt-p', r.say)); return; }
      if (r.x) {
        const h = s.appendChild(el('div', 'ck-h')); h.appendChild(el('b', '', String(five(r.x)))); h.appendChild(el('span', '', `of 100 ${PER(o.k, 10)} periods ${o.close ? `closed ${r.up ? 'above' : 'below'}` : 'reached'} ${num(o.stop)} by the usual movement alone`)); h.appendChild(el('b', 'rm-w is-' + r.word, r.word));
        s.appendChild(el('p', 'rm-p', `${num(o.stop)} is ${pc(r.dist)} ${r.up ? 'above' : 'below'} ${o.entry ? 'the entry' : 'the price'}, ${num(o.from)}.`));
        const g = s.appendChild(el('div', 'rm-bars')); for (const q of r.P) { const w = g.appendChild(el('div', 'rm-bar')); w.appendChild(el('span', '', PER(o.k, q.days).replace('-', ' ').replace(/^./, (c) => c.toUpperCase()).replace(/(week|day)$/, (c) => (/One/.test(PER(o.k, q.days)) || /^one/.test(PER(o.k, q.days)) ? c : c + 's')))); const t = w.appendChild(el('i')); if (q.x) t.appendChild(el('u')).style.width = Math.max(1, Math.min(100, q.x.p)) + '%'; w.appendChild(el('b', '', q.x ? many(q.x).replace('about ', '').replace('under ', '<').replace('over ', '>') : 'not tested')); }
      }
      { const now = live(o.id); if (r.e > 0 && now > 0) s.appendChild(el('p', 'rm-p', `From today’s ${num(now)} it usually ends between ${about(now * (1 - r.e))} and ${about(now * (1 + r.e))} in ${IN(o.k)}.`)); }
      const w = s.appendChild(el('div', 'vi-ls')); if (!o.times) { const b = w.appendChild(el('button', '', 'See it on the chart')); b.type = 'button'; b.addEventListener('click', () => toChart(o)); } const m = w.appendChild(el('button', '', 'The map in 3D')); m.type = 'button'; m.addEventListener('click', () => map(o));
      small(s, o);
    }, true);
  }
  function small(s, o, more) {
    const w = s.appendChild(el('details', 'bt-more')), n = D().n; w.appendChild(el('summary', '', 'How it is worked out')); const of = { big: `900 shares since 2001 and ${n.big.toLocaleString('en-US')} on eToro since 2024`, fund: `900 shares since 2001 and ${n.fund} funds on eToro since 2024`, other: `900 shares since 2001 and ${n.other} others on eToro since 2024`, small: `${n.small.toLocaleString('en-US')} smaller shares on eToro since 2024`, coin: `${n.coin} coins on eToro since 2024`, fx: `${n.fx} currency pairs on eToro since 2024` }[o && o.k] || '900 shares since 2001 and 2,900 assets since 2024';
    for (const x of [...(more || []), ...(o && o.sd ? [`Its price moved about ${pc(o.sd)} a day over the last 20 days.`] : []), `Counted: ${of}.`, 'Only periods when the price moved as much as this one does now.', 'Tested on 2026, unseen before: 1 to 5 in 100 off on average, 11 at worst.', '“Usually”: two of three periods ended inside. In 2026 it was 64 to 67 of 100.', ...(o && o.close ? ['Counted at the day’s close, as he does; a touch during the day is more frequent.'] : ['Counted when touched in exchange hours; at night a price can go further.']), ...(o && o.k === 'coin' ? ['Coins: 5 and 10 days only. Over 20 days the test missed.'] : []), ...(o && o.times ? [`It repeats ${o.times}× each day’s move, so its own movement is counted ${o.times}×.`] : []), 'Shares that vanished are missing: very wild ones do worse than shown.', 'No word on up or down, on what to buy, or on where a stop belongs.']) w.appendChild(el('p', 'bt-p', x));
  }

  // the same sheet by a name (door.js, for Jarvis): an idea with a stop first, then what he holds, then the asset itself
  function openFor(sym, inst) {
    const U = String(sym || '').toUpperCase(), V = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, x = ((V && V.ideas) || []).find((q) => String(q.sym).toUpperCase() === U && ofIdea(q)), h = window.SRGuide ? window.SRGuide.holdings().find((q) => String(q.ticker).toUpperCase() === U) : null;
    const make = x ? () => ofIdea(x) : h ? () => ofHolding(h) : inst ? () => ({ id: +inst.id, sym: inst.symbol, name: inst.name, k: kindOf(inst.id), sd: swing(hist(inst.id)), from: live(inst.id), stop: null }) : null, o = make && make(); if (!o) return false;
    if (o.sd > 0) open(o); else want([o.id], () => { const q = make(); if (q) open(q); }); return true;
  }

  // ---- the band on the chart that is there already ----
  const shown = new Map();   // only for the look it was asked for: the next asset he opens himself has none (live.js openAsset)
  function band(id) { const o = shown.get(+id); if (!o) return null; const e = usual(o.k, o.sd, 10); return e > 0 ? { e, sec: (o.k === 'coin' ? 10 : 14) * 86400, stop: o.stop || null, label: `Usual ${IN(o.k)}` } : null; }
  const HIS = ['sr.avMode', 'sr.qrange', 'sr.frame', 'sr.cper'];
  function toChart(o) {   // daily candles for this look; what he had chosen for his charts is his again on the next asset
    shown.clear(); shown.set(o.id, o); if (window.SRPlan.close) window.SRPlan.close(); if (window.SRGuide && window.SRGuide.closeSheet) window.SRGuide.closeSheet(); const r = window.SRScreen && window.SRScreen.index ? window.SRScreen.index().find((x) => +x.id === o.id) : null, L = window.localStorage, was = HIS.map((k) => L.getItem(k));
    window.SRLive.show({ inst: { id: o.id, symbol: (r && r.s) || o.sym, name: (r && r.n) || o.name || '', exchange: '' }, mode: 'detail', frame: '1D', bars: [62, 13], look: true }); HIS.forEach((k, i) => { try { if (was[i] == null) L.removeItem(k); else L.setItem(k, was[i]); } catch (e) { /* as shown */ } });
  }

  // ---- the map: movement a day and distance on the floor, how many of 100 two-week periods as the height ----
  const MID = [0.0045, 0.0075, 0.0105, 0.0135, 0.0165, 0.02, 0.0245, 0.031, 0.042, 0.06], FLAT = 'sr.roomFlat';
  const colOf = (dark) => { const P = dark ? [[38, 42, 74], [98, 84, 204], [222, 212, 255]] : [[236, 233, 252], [128, 108, 226], [44, 28, 128]]; return (p) => { const t = Math.max(0, Math.min(1, p / 100)) * 2, a = P[t < 1 ? 0 : 1], b = P[t < 1 ? 1 : 2], f = t < 1 ? t : t - 1; return a.map((v, i) => Math.round(v + (b[i] - v) * f)); }; };
  const isDark = () => { const c = getComputedStyle(document.body).getPropertyValue('--color-panel').trim() || getComputedStyle(document.body).backgroundColor, m = /#([0-9a-f]{6})/i.exec(c), v = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : (c.match(/\d+/g) || [0, 0, 0]).map(Number); return v[0] + v[1] + v[2] < 380; };
  const xAt = (sd) => { let i = 0; while (i + 2 < MID.length && sd > MID[i + 1]) i++; return Math.max(0, Math.min(MID.length - 1, i + Math.log(sd / MID[i]) / Math.log(MID[i + 1] / MID[i]))); };
  const yAt = (d) => { const S = D().stops; let j = 0; while (j + 2 < S.length && d > S[j + 1]) j++; return Math.max(0, Math.min(S.length - 1, j + (d - S[j]) / (S[j + 1] - S[j]))); };
  // the dots: ideas with a stop, and what he holds, as if a stop stood `far` away when he has none
  function dots(far) {
    const O = [], V = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, H = window.SRGuide ? window.SRGuide.holdings().filter((h) => h.value > 0 && h.ticker !== 'CASH') : [];
    for (const x of (V && V.ideas) || []) { const o = ofIdea(x); if (o && o.sd > 0) O.push({ ...o, kind: 'idea', label: `${o.sym} ${window.SRVi.first ? window.SRVi.first(o.who) : ''}`.trim(), dist: Math.abs(o.stop / o.from - 1), up: o.stop > o.from }); }
    const seen = new Set(); for (const h of H) { const o = ofHolding(h); if (!o || !(o.sd > 0) || !o.k || seen.has(o.sym)) continue; seen.add(o.sym); O.push({ ...o, kind: 'held', label: o.sym, dist: o.stop ? Math.abs(o.stop / o.from - 1) : far, up: o.stop ? o.stop > o.from : false, as: !o.stop }); }
    return O.map((o) => ({ ...o, x: chance({ k: o.k, sd: o.sd, dist: o.dist, up: o.up, days: 10, close: o.close }) })).filter((o) => o.x);
  }
  function map(focus) {
    if (!window.SRPlan) return; let far = 0.05, flat = false, pick = focus ? focus.sym : ''; try { flat = localStorage.getItem(FLAT) === '1'; } catch (e) { /* 3D */ }
    window.SRPlan.sheet('How often a stop is reached', 'map-sheet', (s) => {
      const lead = s.appendChild(el('p', 'rm-p')), seg = s.appendChild(el('div', 'vi-seg')), box = s.appendChild(el('div', 'rm-map')), key = s.appendChild(el('div', 'rm-key')), say = s.appendChild(el('p', 'rm-say')); key.append(el('span', 'is-idea', 'an idea with a stop'), el('span', '', 'what you hold')); say.setAttribute('aria-live', 'polite');
      const sl = s.appendChild(el('label', 'rm-far')), st = sl.appendChild(el('span')), r = sl.appendChild(el('input')); r.type = 'range'; r.min = '2'; r.max = '15'; r.step = '1'; r.value = String(100 * far); r.setAttribute('aria-label', 'What you hold, as if a stop stood this far away, in percent');
      let view = null; const tell = (o) => { say.textContent = o ? `${o.label}: moves ${pc(o.sd)} a day; ${o.close ? `a close ${pc(o.dist)} away comes` : `${pc(o.dist)} away is reached`} in ${many(o.x)} of 100.` : `Tap a ${flat ? 'name' : 'dot'} for its figures.`; };
      const draw = () => { const P = dots(far); st.textContent = `What you hold, as if a stop stood ${Math.round(100 * far)}% away`; sl.hidden = !P.some((o) => o.as); const p = P.find((o) => o.label === pick || o.sym === pick); tell(p); view.set(P, p ? p.label : ''); };
      const mode = () => { lead.textContent = flat ? 'Of 100 two-week periods, how many reach it.' : 'The higher, the more of 100 two-week periods reach it.'; box.replaceChildren(); view = (flat ? table : solid)(box, (o) => { pick = o ? o.label : ''; tell(o); view.mark(pick); }, () => { flat = true; mode(); }); for (const b of seg.children) { const on = (b.dataset.k === 'flat') === flat; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); } draw(); };
      for (const [k, n] of [['3d', '3D'], ['flat', 'Flat']]) { const b = seg.appendChild(el('button', '', n)); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { flat = k === 'flat'; try { localStorage.setItem(FLAT, flat ? '1' : '0'); } catch (e) { /* now only */ } mode(); }); }
      r.addEventListener('input', () => { far = +r.value / 100; draw(); }); mode(); small(s, null, ['The surface is of large shares with the stop below; each dot has its own table.']);
      const V = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, ids = [...((V && V.ideas) || []).filter((x) => x.id && x.stop > 0).map((x) => +x.id), ...(window.SRGuide && window.SRLive ? window.SRGuide.holdings().map((h) => (SRLive.liveOf(h) || {}).id) : [])]; want([...new Set(ids)], () => { if (box.isConnected) draw(); });
    }, true);
  }
  const PX = ['0.5%', '1%', '2%', '3%', '6%'], PXI = [xAt(0.005), xAt(0.01), xAt(0.02), xAt(0.03), xAt(0.06)], ink = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 140 ? '#14122a' : '#fff');
  // flat: the same numbers as a coloured table, the dots as their names in its cells
  function table(box, tap) {
    const R = D(), T = R.down.big[1], col = colOf(isDark()), t = box.appendChild(el('table', 'rm-t')), cap = t.appendChild(el('caption', '', 'Across: how far the stop is. Down: how much the price moves a day.')); cap.className = 'rm-cap'; const hr = t.appendChild(el('thead')).appendChild(el('tr')); hr.appendChild(el('th', '', 'a day')); for (const s of R.stops) hr.appendChild(el('th', '', Math.round(100 * s) + '%'));
    const b = t.appendChild(el('tbody')), C = T.map((row, i) => { const tr = b.appendChild(el('tr')); tr.appendChild(el('th', '', (i ? '≥' + (100 * R.edges[i]).toFixed(1) : '<' + (100 * R.edges[1]).toFixed(1)) + '%')); return row.map((v) => { const td = tr.appendChild(el('td')), c = col(v); td.style.background = `rgb(${c})`; td.style.color = ink(c); td.appendChild(el('span', '', String(Math.round(v)))); return td; }); });
    const names = box.appendChild(el('div', 'rm-names')); let P = [];
    const mark = (l) => { for (const row of C) for (const td of row) td.classList.remove('is-on'); for (const q of names.children) q.classList.toggle('is-on', q.dataset.l === l); const o = P.find((z) => z.label === l); if (o) { const S = R.stops, j = S.reduce((a, v, i) => (Math.abs(v - o.dist) < Math.abs(S[a] - o.dist) ? i : a), 0); C[rowOf(o.sd)][j].classList.add('is-on'); } };
    return { mark, set(L, on) { P = L; names.replaceChildren(); for (const o of L) { const q = names.appendChild(el('button', o.kind === 'idea' ? 'is-idea' : '', o.label)); q.type = 'button'; q.dataset.l = o.label; q.addEventListener('click', () => tap(o)); } mark(on); } };
  }
  // 3D: drawn on a plain canvas, the furthest squares first; one finger turns it
  function solid(box, tap, slow) {
    const cv = box.appendChild(el('canvas', 'rm-cv')), x = cv.getContext('2d'), T = D().down.big[1], N = T.length - 1, M = T[0].length - 1, dark = isDark(), col = colOf(dark), W = () => box.clientWidth || 340, H = () => Math.min(440, Math.max(300, Math.round(W() * 0.98)));
    let yaw = -0.62, tilt = 0.52, P = [], on = '', spots = [], frame = 0, cost = []; cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A map: calm prices and far stops low, wild prices and near stops high. The flat view has the numbers.');
    const at = (i, j) => { const a = Math.min(N - 1, Math.floor(i)), b = Math.min(M - 1, Math.floor(j)), u = i - a, v = j - b; return T[a][b] * (1 - u) * (1 - v) + T[a + 1][b] * u * (1 - v) + T[a][b + 1] * (1 - u) * v + T[a + 1][b + 1] * u * v; };
    const pro = (i, j, p) => { const X = i / N - 0.5, Y = 0.5 - j / M, Z = p / 100 - 0.42, c = Math.cos(yaw), s = Math.sin(yaw), a = X * c - Y * s, b = X * s + Y * c, k = 1 / (1 + 0.22 * b), w = Math.min(W(), H() * 1.02) * 0.66, up = Math.cos(tilt) * Z * 0.86 + Math.sin(tilt) * b; return [W() / 2 + a * w * k, H() * 0.44 - up * w * k, b]; };
    function paint() {
      frame = 0; const t0 = performance.now(), r = Math.min(3, window.devicePixelRatio || 1), w = W(), h = H(); if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); cv.style.height = h + 'px'; } x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
      const fg = dark ? '#e9e9f2' : '#1d1b2e', mu = dark ? '#9a9ab0' : '#6a6880', K = 3, Q = []; x.lineWidth = 1; x.strokeStyle = dark ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.14)'; x.beginPath(); for (const i of PXI) { const a = pro(i, 0, 0), b = pro(i, M, 0); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } for (let j = 0; j <= M; j++) { const a = pro(0, j, 0), b = pro(N, j, 0); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } x.stroke();
      for (let i = 0; i < N * K; i++) for (let j = 0; j < M * K; j++) { const a = i / K, b = j / K, d = 1 / K, c = [[a, b], [a + d, b], [a + d, b + d], [a, b + d]].map(([u, v]) => pro(u, v, at(u, v))); Q.push([c.reduce((q, z) => q + z[2], 0), c, at(a + d / 2, b + d / 2)]); }
      Q.sort((a, b) => b[0] - a[0]); for (const [, c, p] of Q) { const k = `rgb(${col(p)})`; x.fillStyle = k; x.strokeStyle = k; x.beginPath(); c.forEach((z, i) => (i ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]))); x.closePath(); x.fill(); x.stroke(); }
      x.strokeStyle = dark ? 'rgba(10,10,22,.35)' : 'rgba(255,255,255,.55)'; x.lineWidth = 0.8; for (let i = 0; i <= N; i++) { x.beginPath(); for (let j = 0; j <= M * K; j++) { const z = pro(i, j / K, at(i, j / K)); if (j) x.lineTo(z[0], z[1]); else x.moveTo(z[0], z[1]); } x.stroke(); } for (let j = 0; j <= M; j++) { x.beginPath(); for (let i = 0; i <= N * K; i++) { const z = pro(i / K, j, at(i / K, j)); if (i) x.lineTo(z[0], z[1]); else x.moveTo(z[0], z[1]); } x.stroke(); }
      // the words on the floor's near edges, and the height
      x.textAlign = 'center'; const front = pro(0, 0, 0)[2] + pro(N, 0, 0)[2] < pro(0, M, 0)[2] + pro(N, M, 0)[2] ? -0.55 : M + 0.55, side = pro(0, 0, 0)[2] + pro(0, M, 0)[2] < pro(N, 0, 0)[2] + pro(N, M, 0)[2] ? -0.8 : N + 0.8, had = [];
      const put = (t, i, j) => { const z = pro(i, j, 0), q = x.measureText(t).width / 2 + 4, a = Math.max(q, Math.min(w - q, z[0])), c = Math.min(h - 6, z[1] + 5); if (had.some((o) => Math.abs(o[0] - a) < o[2] + q && Math.abs(o[1] - c) < 14)) return; had.push([a, c, q]); x.fillText(t, a, c); };   // the names of the two sides first; a figure that would touch another is left out
      x.fillStyle = fg; x.font = '600 12px Archivo, system-ui, sans-serif'; put('moves a day', N / 2, front < 0 ? front - 1.05 : front + 1.05); put('stop away', side < 0 ? side - 1.7 : side + 1.7, M / 2);
      x.fillStyle = mu; x.font = '11.5px Archivo, system-ui, sans-serif'; PXI.forEach((i, n) => put(PX[n], i, front)); D().stops.forEach((v, j) => { if (j !== 1 && j !== 3) put(Math.round(100 * v) + '%', side, j); });
      // the dots on their stems, the nearest last; a name is left out where it would cover another
      spots = P.map((o) => { const i = xAt(o.sd), j = yAt(o.dist), a = pro(i, j, 0), b = pro(i, j, Math.max(o.x.p, at(i, j))); return { o, a, b, z: b[2] }; }).sort((p, q) => (p.o.label === on) - (q.o.label === on) || q.z - p.z); const taken = spots.map((q) => [q.b[0] - 6, q.b[1] - 18, 12, 12]); x.font = '600 12px Archivo, system-ui, sans-serif'; x.textAlign = 'left';
      for (const q of spots) { const y = q.b[1] - 12, me = q.o.label === on; x.strokeStyle = fg; x.lineWidth = me ? 1.6 : 1; x.beginPath(); x.moveTo(q.b[0], q.b[1]); x.lineTo(q.b[0], y); x.stroke(); x.beginPath(); x.arc(q.b[0], y, me ? 6.5 : 4.5, 0, 7); x.fillStyle = q.o.kind === 'idea' ? '#f0b44c' : '#5fd0ff'; x.fill(); x.strokeStyle = dark ? '#0d0e16' : '#fff'; x.lineWidth = 1.5; x.stroke(); q.y = y; }
      for (const q of [...spots].reverse()) { const tw = x.measureText(q.o.label).width, me = q.o.label === on; for (const [dx, dy] of [[9, 4], [-tw - 9, 4], [-tw / 2, -11], [9, -9], [-tw - 9, -9], [9, 17]]) { const b = [q.b[0] + dx, q.y + dy - 11, tw, 14]; if (b[0] < 2 || b[0] + tw > w - 2 || b[1] < 2) continue; if (taken.some((t) => b[0] < t[0] + t[2] + 3 && t[0] < b[0] + b[2] + 3 && b[1] < t[1] + t[3] && t[1] < b[1] + b[3])) continue; taken.push(b); x.lineWidth = 3.5; x.lineJoin = 'round'; x.strokeStyle = dark ? 'rgba(10,10,20,.88)' : 'rgba(255,255,255,.92)'; x.strokeText(q.o.label, b[0], b[1] + 11); x.fillStyle = me ? (dark ? '#fff' : '#000') : fg; x.fillText(q.o.label, b[0], b[1] + 11); q.named = true; break; } }
      cost.push(performance.now() - t0); if (cost.length === 8 && cost.slice(3).sort((a, b) => a - b)[2] > 90 && slow) slow();   // a slow phone: the flat view
    }
    const again = () => { if (!frame) frame = requestAnimationFrame(paint); }; let d = null;
    cv.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, yaw, tilt, far: 0 }; if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (q) { /* a pointer of a test */ } } });
    cv.addEventListener('pointermove', (e) => { if (!d) return; const a = e.clientX - d.x, b = e.clientY - d.y; d.far = Math.max(d.far, Math.hypot(a, b)); yaw = d.yaw + a * 0.009; tilt = Math.max(0.15, Math.min(1.25, d.tilt + b * 0.006)); again(); });
    cv.addEventListener('pointerup', (e) => { if (d && d.far < 7) { const r = cv.getBoundingClientRect(), a = e.clientX - r.left, b = e.clientY - r.top, q = spots.map((s) => [Math.hypot(s.b[0] - a, s.y - b), s.o]).sort((m, n) => m[0] - n[0])[0]; tap(q && q[0] < 34 ? q[1] : null); } d = null; }); cv.addEventListener('pointercancel', () => { d = null; });
    cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; tilt = Math.max(0.15, Math.min(1.25, tilt + k[1])); again(); });
    if (window.ResizeObserver) new ResizeObserver(again).observe(box); return { set(L, l) { P = L; on = l; again(); }, mark(l) { on = l; again(); }, _state: () => ({ yaw, tilt, spots: spots.map((s) => ({ l: s.o.label, x: s.b[0], y: s.y, named: !!s.named })), cost }) };
  }
  window.SRRoom = { swing, rowOf, chance, usual, five, many, word, kindOf, read, ofIdea, ofHolding, idea, holding, open, openFor, map, band, off: () => shown.clear(), dots, xAt, yAt, last: () => last, _shown: shown };
})();
