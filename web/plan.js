// Your game plan (build 161). Matteo, 27 Nov 2026, after a look at While25 and at what traders write on Reddit: "build anything
// you recommend". What those threads keep saying: decide the risk and the size before the entry, write the plan before the trade,
// set your own limits and see when one is broken. So: a trade is planned BEFORE it is made (entry, stop, target, what you accept to
// lose: the size follows), kept on this device with the settings and shown against the live price; three limits of your own are
// shown kept or broken. Arithmetic on your own numbers. No order is ever sent, and nothing here is advice.
(function () {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const eur = (x, sign) => { if (x == null || !isFinite(x)) return '—'; const s = Math.abs(x).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (s === '0.00' ? '' : sign && x > 0 ? '+' : x < 0 ? '−' : '') + '€' + s; };
  const pc = (x) => (x == null || !isFinite(x) ? '—' : (Math.abs(x) >= 9.95 ? Math.round(x) : Math.round(x * 10) / 10) + '%');
  const units = (q) => (q >= 100 ? Math.round(q).toLocaleString('en-GB') : q >= 10 ? q.toFixed(1) : q.toFixed(2));
  // a typed amount: 1500, 1,500, 1 500, 1500.50, 1.500,50
  const num = (t) => { let s = String(t == null ? '' : t).replace(/[\s€$%]/g, ''); if (!s) return null; const c = s.lastIndexOf(','), d = s.lastIndexOf('.'); if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else if (c >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'); else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, ''); const x = Number(s); return isFinite(x) ? x : null; };

  // ---- the sums (no screen; test/plan.test.js) ----
  // The size of a trade from what you accept to lose: the loss when the stop is reached, divided into the distance to the stop.
  // `rate` is how many euros one unit of the asset's price is worth (1 for an asset priced in euros).
  function size(p) {
    const entry = +p.entry, stop = +p.stop, risk = +p.risk, rate = +p.rate, target = p.target == null || p.target === '' ? null : +p.target;
    if (!(entry > 0)) return { ok: false, why: 'entry' };
    if (!(stop > 0) || stop === entry) return { ok: false, why: 'stop' };
    if (!(risk > 0)) return { ok: false, why: 'risk' };
    if (!(rate > 0)) return { ok: false, why: 'rate' };
    const long = stop < entry, per = Math.abs(entry - stop) * rate, q = risk / per, out = { ok: true, long, per, q, value: q * entry * rate, loss: risk, gain: null, rr: null, away: Math.abs(entry - stop) / entry };
    if (target != null) { if (!(target > 0) || (long ? target <= entry : target >= entry)) return { ok: false, why: 'target' }; out.gain = q * Math.abs(target - entry) * rate; out.rr = out.gain / risk; }
    return out;
  }
  // Where a price stands on a plan: 0 at the stop, 1 at the target (with no target: at twice the distance to the stop beyond the entry).
  function where(p, px) {
    const d = p.st < p.e ? 1 : -1, far = p.t != null ? p.t : p.e + (p.e - p.st) * 2, span = (far - p.st) * d;
    if (!(px > 0) || !(span > 0)) return null;
    const at = ((px - p.st) * d) / span, zone = (px - p.st) * d <= 0 ? 'stop' : p.t != null && (px - p.t) * d >= 0 ? 'target' : (px - p.e) * d < 0 ? 'under' : 'over';
    return { pos: Math.max(0, Math.min(1, at)), entry: ((p.e - p.st) * d) / span, zone, toEntry: px / p.e - 1 };
  }
  // Your limits, kept or broken. H: the holdings ({ ticker, value in euros, pending }); plans: the saved plans ({ s, risk }).
  const RULES0 = { one: 20, cash: 10, risk: 1 };
  function rules(R, H, plans) {
    R = Object.assign({}, RULES0, R || {});
    const live = (H || []).filter((h) => h && !h.pending && h.value > 0), total = live.reduce((a, h) => a + h.value, 0);
    if (!(total > 0)) return { total: 0, list: [] };
    const isCash = (h) => /^CASH/i.test(h.ticker || ''), cash = live.filter(isCash).reduce((a, h) => a + h.value, 0), top = live.filter((h) => !isCash(h)).sort((a, b) => b.value - a.value)[0] || null;
    const worst = (plans || []).filter((p) => p && p.risk > 0).sort((a, b) => b.risk - a.risk)[0] || null, list = [];
    if (R.one > 0) list.push({ id: 'one', short: 'Largest', label: 'Largest holding', limit: `at most ${R.one}%`, actual: top ? `${top.ticker} ${pc(100 * top.value / total)}` : 'none', ok: !top || 100 * top.value / total <= R.one + 1e-9 });
    if (R.cash > 0) list.push({ id: 'cash', short: 'Cash', label: 'Cash', limit: `at least ${R.cash}%`, actual: pc(100 * cash / total), ok: 100 * cash / total >= R.cash - 1e-9 });
    if (R.risk > 0) list.push({ id: 'risk', short: 'Plan risk', label: 'Risk of a plan', limit: `at most ${R.risk}%`, actual: worst ? `${worst.s} ${pc(100 * worst.risk / total)}` : 'no plan', ok: !worst || worst.risk <= total * R.risk / 100 + 0.005 });   // half a cent of grace: the amount offered is the limit rounded to the cent
    return { total, list, R };
  }
  // The S&P 500 against its own 200-day average: a fact shown beside the plan, not a rule and not a signal.
  function weather(rows) {
    const c = (rows || []).map((r) => r.close).filter((x) => x > 0); if (c.length < 200) return null;
    const avg = c.slice(-200).reduce((a, x) => a + x, 0) / 200, last = c[c.length - 1];
    return { above: last >= avg, gap: last / avg - 1 };
  }

  // ---- kept with the settings (so they follow you to your other devices) ----
  const cfg = () => (window.SRApp && SRApp.config ? SRApp.config() : {});
  const plans = () => (Array.isArray(cfg().tradePlans) ? cfg().tradePlans : []);   // config keys `tradePlans` and `limits` (NOT `plan`, the rotation plan): synced like the holdings, never renamed
  const myRules = () => Object.assign({}, RULES0, cfg().limits || {});
  const save = (f) => { const c = SRApp.config(); f(c); SRApp.saveConfig(c); if (window.SRSync && window.SRSync.pushSoon) window.SRSync.pushSoon(); redraw(); try { window.dispatchEvent(new Event('sr-plans')); } catch (e) { /* no listener */ } };
  const redraw = () => { if (window.SRApp && SRApp.renderDraw) SRApp.renderDraw('today'); };
  const holdings = () => { try { return window.SRGuide && window.SRGuide.holdings ? window.SRGuide.holdings() : []; } catch (e) { return []; } };
  const quote = (id) => (window.SRLive && SRLive.quotes ? SRLive.quotes.get(+id) : null);
  // how many euros one unit of this asset's price is worth, from eToro's own conversion and the live euro-dollar rate
  const rateOf = (id) => { const q = quote(id), fx = quote(1); return q && q.conv > 0 && fx && fx.price > 0 ? q.conv / fx.price : null; };
  const WHY = { entry: 'Type the price you would buy at.', stop: 'Type the price at which you would give up: it cannot be the entry.', risk: 'Type what you accept to lose if the stop is reached.', rate: 'No live price yet: the size cannot be worked out in euros.', target: 'The target must be beyond the entry, on the other side from the stop.' };

  // ---- the sheet: plan a trade on one asset ----
  let sheetEl = null;
  // build 219: a sheet can open over the one he is reading (over: true); closing it brings that one back as he left it. close() closes them all
  const under = [], close = () => { for (const s of [sheetEl, ...under.splice(0)]) if (s) s.remove(); sheetEl = null; }, back1 = () => { if (sheetEl) sheetEl.remove(); sheetEl = under.pop() || null; if (sheetEl) sheetEl.inert = false; };
  function sheet(title, cls, build, over) {
    if (over && sheetEl && sheetEl.isConnected) { sheetEl.inert = true; under.push(sheetEl); sheetEl = null; } else close();
    const back = el('div', 'g-sheet-back gp-back'), s = back.appendChild(el('div', 'g-sheet ' + cls)); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', title);
    const h = s.appendChild(el('div', 'g-sheet-h')); h.appendChild(el('b', '', title));
    const x = h.appendChild(el('button', 'g-sheet-x', '✕')); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', back1);
    build(s); back.addEventListener('click', (e) => { if (e.target === back) back1(); }); document.body.appendChild(back); sheetEl = back;
  }
  const field = (box, label, value, hint) => { const f = box.appendChild(el('label', 'gp-f')); f.appendChild(el('span', '', label)); const i = f.appendChild(el('input')); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.value = value == null ? '' : value; if (hint) i.placeholder = hint; return i; };
  const trim = (x) => (x == null || !isFinite(x) ? '' : String(+(+x).toPrecision(6)));
  // ---- the time machine (build 194): the plan replayed on the asset's own past days (replay.js), drawn under the sums ----
  const TM = [[1, '1 month', 21, 30], [3, '3 months', 63, 91], [6, '6 months', 126, 182]];   // months, name, trading days, days of a market that never closes
  const NS = 'http://www.w3.org/2000/svg', sv = (p, t, a, txt) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return p.appendChild(e); };
  const p0 = (x) => (x > 0 && x < 0.005 ? '<1%' : Math.round(100 * x) + '%');
  // shares shown as whole numbers that add up to 100: the largest takes what rounding leaves
  function whole(a) { const r = a.map((x) => Math.round(100 * x)), i = r.indexOf(Math.max(...r)); r[i] += 100 - r.reduce((x, y) => x + y, 0); return r; }
  // money: what an end leaves, from its result as a part of the entry (value: what was put in): fees both ways, the French tax on a gain.
  // `avg`: with no trend the average before fees is nothing, whatever the stop and the target, so what is sure is the fees. The replays'
  // own average (r.res) is not shown: over 3,114 pairs of past trades it said nothing about the real one (measured 22 Dec 2026).
  function money(r, value, coin) {
    const T = window.SRTax, fee = T && T.feeFor ? (v) => T.feeFor(coin ? 'crypto' : 'sec', v) : (v) => (coin ? 0.0009 * v : Math.max(1, 0.0025 * v)), rate = T && T.RATE ? T.RATE : 0.314;
    const net = (res) => (res == null ? null : value * res - fee(value) - fee(value * (1 + res))), keep = (x) => (x > 0 ? x * (1 - rate) : x);
    const w = net(r.atTarget), l = net(r.atStop);
    return { avg: -2 * fee(value), target: keep(w), stop: l, need: w > 0 && l < 0 ? -l / (w - l) : null };   // need: how often the target must beat the stop to come out even
  }
  function fanChart(box, r, p, H) {
    const W = 340, HH = 132, pad = 6, right = 62, F = r.fan, all = [p.stop, p.entry, ...(p.target ? [p.target] : []), ...F.q.flatMap((q) => [q[0] * p.entry, q[4] * p.entry])], lo = Math.min(...all), hi = Math.max(...all);
    const x = (t) => (W - right) * t / H, y = (v) => pad + (HH - 2 * pad) * (hi - v) / (hi - lo || 1), s = sv(box, 'svg', { viewBox: `0 0 ${W} ${HH}`, class: 'tm-fan', role: 'img', 'aria-label': `Where the price ends in the replays: nine times in ten between ${trim(F.q[F.q.length - 1][0] * p.entry)} and ${trim(F.q[F.q.length - 1][4] * p.entry)}` });
    const band = (a, b, cls) => sv(s, 'path', { class: cls, d: `M0 ${y(p.entry).toFixed(1)}` + F.at.map((t, i) => `L${x(t).toFixed(1)} ${y(F.q[i][b] * p.entry).toFixed(1)}`).join('') + F.at.map((t, i) => [t, i]).reverse().map(([t, i]) => `L${x(t).toFixed(1)} ${y(F.q[i][a] * p.entry).toFixed(1)}`).join('') + 'Z' });
    band(0, 4, 'tm-b90'); band(1, 3, 'tm-b50');
    // the names at the right, kept 13 apart so that a near stop is still readable
    const L = [['Target', p.target, 'is-target'], ['Entry', p.entry, 'is-entry'], ['Stop', p.stop, 'is-stop']].filter((q) => q[1]).map(([n, v, c]) => ({ n, v, c, y: y(v), ly: y(v) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < L.length; i++) if (L[i].ly - L[i - 1].ly < 13) L[i].ly = L[i - 1].ly + 13; const over = L[L.length - 1].ly - (HH - 5); if (over > 0) for (let i = L.length - 1; i >= 0; i--) { L[i].ly = Math.min(L[i].ly, i === L.length - 1 ? HH - 5 : L[i + 1].ly - 13); }
    for (const q of L) { sv(s, 'line', { x1: 0, x2: W - right, y1: q.y, y2: q.y, class: 'tm-l ' + q.c }); sv(s, 'text', { x: W - right + 6, y: q.ly + 4, class: 'tm-t ' + q.c }, q.n); }
  }
  function timeMachine(box, id, coin) {
    const s = box.appendChild(el('section', 'tm')), hd = s.appendChild(el('div', 'tm-h')); hd.appendChild(el('b', '', 'Time machine'));
    const seg = hd.appendChild(el('div', 'tm-seg')); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'How long the trade may last');
    let m = 3, plan = null, D = null, note = 'Reading its history…', wait = 0; try { m = +localStorage.getItem('sr.tmMonths') || 3; } catch (e) { m = 3; } if (!TM.some((t) => t[0] === m)) m = 3;
    const body = s.appendChild(el('div', 'tm-b')), B = TM.map(([k, name]) => { const b = seg.appendChild(el('button', '', name)); b.type = 'button'; b.addEventListener('click', () => { m = k; try { localStorage.setItem('sr.tmMonths', String(k)); } catch (e) { /* not kept */ } draw(); }); return [k, b]; });
    let more = false;
    const draw = () => {
      for (const [k, b] of B) b.setAttribute('aria-pressed', String(k === m));
      s.hidden = !plan; if (!plan) return; body.replaceChildren();
      if (!D || D.n < window.SRReplay.MIN) { body.appendChild(el('p', 'tm-say', D ? `Too little history to replay: ${D.n} days.` : note)); return; }
      const row = TM.find((t) => t[0] === m), H = coin ? row[3] : row[2], P = { entry: plan.entry, stop: plan.stop, target: plan.target }, r = window.SRReplay.run(D, P, { days: H, fan: true }), $ = money(r, plan.value, coin), pct3 = whole([r.target, r.open, r.stop]);
      s._r = r; s._m = $;   // for the tests
      fanChart(body, r, P, H);
      const parts = [['is-target', 'Target first', pct3[0], r.target], ['is-open', plan.target ? 'Neither' : 'Not stopped', pct3[1], r.open], ['is-stop', 'Stop first', pct3[2], r.stop]].filter((q, i) => plan.target || i);
      const bar = body.appendChild(el('div', 'tm-bar')); bar.setAttribute('aria-hidden', 'true'); for (const [c, , , f] of parts) if (f > 0) bar.appendChild(el('i', c)).style.flexGrow = f;
      const lg = body.appendChild(el('div', 'tm-lg')); for (const [c, n, w, f] of parts) { const q = lg.appendChild(el('span', c)); q.appendChild(el('b', '', f > 0 && w < 1 ? '<1%' : w + '%')); q.appendChild(el('small', '', n)); }
      const say = body.appendChild(el('p', 'tm-say')); say.append('With no trend you just lose the fees: ', el('b', 'down', eur($.avg)), ' a trade.');
      const d = body.appendChild(el('details', 'tm-more')); d.open = more; d.appendChild(el('summary', '', 'The figures behind it')); d.addEventListener('toggle', () => { more = d.open; });
      const kv = (k, v) => { const q = d.appendChild(el('div', 'tm-kv')); q.appendChild(el('span', '', k)); q.appendChild(el('b', '', v)); };
      if ($.target != null) kv('At the target you keep, after tax', eur($.target, true));
      if ($.stop != null) kv('When stopped you lose, on average', eur(-$.stop));
      if ($.need != null) kv('To break even, target before stop in', p0($.need));
      kv('Usually over in', `${Math.round(r.days)} ${coin ? '' : 'trading '}days`);
      const pa = window.SRReplay.past(D, P, H); if (pa && pa.n >= 100) kv(`From each past day since ${pa.from.slice(0, 4)}`, plan.target ? `target ${p0(pa.target)}, stop ${p0(pa.stop)}` : `stop ${p0(pa.stop)}`);
      d.appendChild(el('p', '', `${(window.SRReplay.RUNS).toLocaleString('en-GB')} runs drawn from its last ${r.days0.toLocaleString('en-GB')} days, with no trend assumed.`));
      d.appendChild(el('p', '', 'The line above keeps its past trend, which made odds worse in our tests.'));
      d.appendChild(el('p', '', 'Tested on 5,702 past dates: 35% said for the target, 34% happened.'));
      d.appendChild(el('p', '', 'A reality check, not a forecast: news can do what no past day did.'));
    };
    if (window.SRReplay && window.SRLive && SRLive.candles) SRLive.candles(id, 'OneDay', 1000, 2).then((rows) => { D = window.SRReplay.days(rows, new Date().toISOString().slice(0, 10)); draw(); }).catch(() => { note = 'Its history cannot be read right now.'; draw(); });
    else s.remove();
    return (p) => { plan = p; clearTimeout(wait); if (!p) draw(); else wait = setTimeout(draw, D ? 250 : 0); };   // typed figures: once the typing stops
  }
  function open(inst) {
    const id = +inst.id, sym = inst.symbol || inst.sym || '', old = plans().find((p) => +p.id === id) || null, q = quote(id), R = rules(myRules(), holdings(), []), scan = (() => { try { return window.SRScreen && window.SRScreen.all ? window.SRScreen.all().find((r) => +r.id === id) : null; } catch (e) { return null; } })();
    sheet(`Plan · ${sym}`, 'gp-sheet', (s) => {
      s.dataset.id = id;
      const g = s.appendChild(el('div', 'gp-grid'));
      const iE = field(g, 'Entry', old ? trim(old.e) : q ? trim(q.price) : ''), iS = field(g, 'Stop', old ? trim(old.st) : scan && scan.stop > 0 ? trim(scan.stop) : ''), iT = field(g, 'Target', old ? trim(old.t) : scan && scan.target > 0 ? trim(scan.target) : '', 'optional');
      const iR = field(g, 'I accept to lose €', old ? trim(old.risk) : R.total > 0 ? (R.total * R.R.risk / 100).toFixed(2) : '');
      const out = s.appendChild(el('div', 'gp-out')); out.setAttribute('aria-live', 'polite');
      const replay = timeMachine(s, id, /crypto/i.test(String((scan && scan.cls) || inst.type || inst.cls || '')) || !!(window.SRLive && SRLive.isCoin && holdings().some((h) => h.ticker === sym && SRLive.isCoin(h))));
      const btns = s.appendChild(el('div', 'g-btns gp-btns')), bSave = btns.appendChild(el('button', 'btn primary gp-save', old ? 'Save changes' : 'Save the plan')); bSave.type = 'button';
      if (old) { const bDel = btns.appendChild(el('button', 'btn gp-del', 'Delete')); bDel.type = 'button'; bDel.addEventListener('click', () => { save((c) => { c.tradePlans = plans().filter((p) => +p.id !== id); }); close(); }); }
      s.appendChild(el('div', 'gp-note', 'Arithmetic on your own numbers, before fees. Not advice: the app sends no order.'));
      let last = null, same = null;
      // build 195: does it move with something already held? From the histories the app keeps; said only when they are there
      if (window.SRBets && window.SRLive && SRLive.candles) { const H = holdings(), ids = window.SRBets.list(H).map((h) => +h.id).filter((x) => x > 0), say = () => SRLive.candles(id, 'OneDay', 1000, 2).then((rows) => { const L = window.SRBets.list(H); same = window.SRBets.like((window.SRBets._hist.get(id) || {}).m || window.SRBets.closes(rows), L, window.SRBets.totalOf(H)); if (s.isConnected) draw(); }).catch(() => { /* not said */ }); window.SRBets.load(ids, say); say(); }
      const draw = () => {
        const rate = rateOf(id), sz = size({ entry: num(iE.value), stop: num(iS.value), target: num(iT.value), risk: num(iR.value), rate }); last = sz.ok ? { sz, rate } : null;
        replay(sz.ok ? { entry: num(iE.value), stop: num(iS.value), target: num(iT.value) || null, value: sz.value } : null);
        out.replaceChildren(); bSave.disabled = !sz.ok;
        if (!sz.ok) { out.appendChild(el('div', 'gp-why', WHY[sz.why])); return; }
        const big = out.appendChild(el('div', 'gp-size')); big.appendChild(el('span', '', sz.long ? 'Buy' : 'Sell short')); big.appendChild(el('b', '', units(sz.q))); big.appendChild(el('span', '', `= ${eur(sz.value)}${R.total > 0 ? ` · ${pc(100 * sz.value / R.total)} of your portfolio` : ''}`));
        // the picture: what the stop costs against what the target pays
        const top = Math.max(sz.loss, sz.gain || 0), bar = out.appendChild(el('div', 'gp-rr')); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `At the stop ${eur(-sz.loss)}${sz.gain != null ? `, at the target ${eur(sz.gain, true)}` : ''}`);
        const one = (cls, w, label, v) => { const r = bar.appendChild(el('div', 'gp-rr-r ' + cls)); r.appendChild(el('span', '', label)); const t = r.appendChild(el('div', 'gp-rr-t')); t.appendChild(el('i')).style.width = Math.max(2, 100 * w / top) + '%'; r.appendChild(el('b', '', v)); };
        one('is-stop', sz.loss, 'Stop', eur(-sz.loss)); if (sz.gain != null) one('is-target', sz.gain, 'Target', eur(sz.gain, true));
        const facts = [`The stop is ${pc(100 * sz.away)} away`]; if (sz.rr != null) facts.push(`the target pays ${sz.rr.toFixed(1)} for 1 risked`); out.appendChild(el('div', 'gp-facts', facts.join(' · ') + '.'));
        if (same && same.keys.length) out.appendChild(el('div', 'gp-facts gp-same', `Same bet as ${same.keys.slice(0, 3).join(', ')}${same.keys.length > 3 ? ` +${same.keys.length - 3}` : ''}: ${pc(100 * same.money)} of your money is in it already.`));
        const warn = []; if (R.total > 0 && sz.value > R.total) warn.push('This size is more than your whole portfolio.'); else if (R.total > 0 && R.R.one > 0 && 100 * sz.value / R.total > R.R.one) warn.push(`This size is above your limit of ${R.R.one}% for one holding.`);
        if (R.total > 0 && R.R.risk > 0 && sz.loss > R.total * R.R.risk / 100 + 0.005) warn.push(`You would risk ${pc(100 * sz.loss / R.total)} of your portfolio: your limit is ${R.R.risk}%.`);
        for (const w of warn) out.appendChild(el('div', 'gp-warn', w));
      };
      for (const i of [iE, iS, iT, iR]) i.addEventListener('input', draw);
      bSave.addEventListener('click', () => { if (!last) return; const p = { id, s: sym, n: inst.name || '', at: old ? old.at : new Date().toISOString(), e: num(iE.value), st: num(iS.value), t: num(iT.value), risk: num(iR.value), q: last.sz.q, rate: last.rate };
        save((c) => { c.tradePlans = [...plans().filter((x) => +x.id !== id), p].slice(-30); }); close(); });
      draw();
    });
  }
  // ---- the sheet: your three limits ----
  function openRules() {
    const R = myRules();
    sheet('Your rules', 'gp-sheet gp-rules', (s) => {
      const g = s.appendChild(el('div', 'gp-grid'));
      const a = field(g, 'Largest holding, at most %', R.one > 0 ? R.one : '', 'off'), b = field(g, 'Cash, at least %', R.cash > 0 ? R.cash : '', 'off'), c = field(g, 'Risk of a plan, at most %', R.risk > 0 ? R.risk : '', 'off');
      const btns = s.appendChild(el('div', 'g-btns gp-btns')), ok = btns.appendChild(el('button', 'btn primary gp-save', 'Save')); ok.type = 'button';
      ok.addEventListener('click', () => { const v = (i) => { const x = num(i.value); return x > 0 && x <= 100 ? x : 0; }; save((cf) => { cf.limits = { one: v(a), cash: v(b), risk: v(c) }; }); close(); });
      s.appendChild(el('div', 'gp-note', 'Your own limits. The app shows each one kept or broken; it never trades. Leave one empty to switch it off.'));
    });
  }

  // ---- Today: the rules as chips, the plans against the live price ----
  function todayBlock(box) {
    const P = plans(), H = holdings(), R = rules(myRules(), H, P);
    if (!R.list.length && !P.length) return null;
    if (P.length && window.SRLive && SRLive.want) SRLive.want('plans', P.map((p) => +p.id));
    const s = box.appendChild(el('section', 'gp')), hd = s.appendChild(el('div', 'gp-h')); hd.appendChild(el('h3', '', 'Your game plan'));
    const add = hd.appendChild(el('button', 'g-link gp-add', '+ Plan a trade')); add.type = 'button'; add.addEventListener('click', () => { const b = document.getElementById('btn-search'); if (b) b.click(); });
    if (R.list.length) {
      const chips = s.appendChild(el('div', 'gp-chips'));
      for (const r of R.list) { const c = chips.appendChild(el('button', 'gp-chip ' + (r.ok ? 'is-ok' : 'is-bad'))); c.type = 'button'; c.dataset.rule = r.id; c.title = `${r.label}: ${r.limit}. Now ${r.actual}.`; c.appendChild(el('i', '', r.ok ? '✓' : '✕')); const t = c.appendChild(el('span')); t.appendChild(el('b', '', r.short)); t.appendChild(el('small', '', r.actual)); c.addEventListener('click', openRules); }
    }
    for (const p of P) {
      const q = quote(p.id), w = q ? where(p, q.price) : null, row = s.appendChild(el('button', 'gp-row' + (w ? ' is-' + w.zone : ''))); row.type = 'button'; row.dataset.id = p.id;
      row.appendChild(el('b', 'gp-sym', p.s));
      const t = row.appendChild(el('div', 'gp-track')); t.setAttribute('role', 'img'); t.setAttribute('aria-label', `Stop ${trim(p.st)}, entry ${trim(p.e)}${p.t != null ? `, target ${trim(p.t)}` : ''}${q ? `, now ${trim(q.price)}` : ''}`);
      if (w) { t.appendChild(el('i', 'gp-tick')).style.left = (100 * w.entry) + '%'; t.appendChild(el('i', 'gp-dot')).style.left = (100 * w.pos) + '%'; }
      row.appendChild(el('span', 'gp-state', !w ? '…' : w.zone === 'stop' ? 'at the stop' : w.zone === 'target' ? 'at the target' : `${w.toEntry >= 0 ? '+' : '−'}${Math.abs(100 * w.toEntry).toFixed(1)}% from entry`));
      row.addEventListener('click', () => open({ id: p.id, symbol: p.s, name: p.n }));
    }
    const sp = (() => { try { const d = SRApp._store && SRApp._store.SPY; return d && d.status === 'ok' ? weather(d.data) : null; } catch (e) { return null; } })();
    if (sp) s.appendChild(el('div', 'gp-weather', `S&P 500: ${Math.abs(100 * sp.gap).toFixed(1)}% ${sp.above ? 'above' : 'below'} its 200-day average.`));
    return s;
  }

  // the block in one line (today.js): a planned trade at its stop or target first, then the first limit that is broken
  function line() {
    const P = plans(), R = rules(myRules(), holdings(), P); if (!R.list.length && !P.length) return null; if (P.length && window.SRLive && SRLive.want) SRLive.want('plans', P.map((p) => +p.id));
    for (const p of P) { const q = quote(p.id), w = q ? where(p, q.price) : null; if (w && (w.zone === 'stop' || w.zone === 'target')) return { t: `${p.s} at the ${w.zone}`, c: w.zone === 'stop' ? 'down' : 'up' }; }
    const bad = R.list.filter((r) => !r.ok); if (bad.length) return { t: `${bad[0].short}: ${bad[0].actual}${bad.length > 1 ? ` and ${bad.length - 1} more` : ''}`, c: 'down' };
    return { t: `${R.list.length ? 'limits kept' : ''}${R.list.length && P.length ? ' · ' : ''}${P.length ? `${P.length} planned` : ''}` };
  }

  window.SRPlan = { sheet, line, money, whole, size, where, rules, weather, num, RULES0, plans, open, openRules, todayBlock, has: (id) => plans().some((p) => +p.id === +id), close };
})();
