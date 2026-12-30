// Today, Portfolio and Plan: the guided screens.
// Today answers in five seconds: do I act, on what (ticker, buy or sell, euros, % of portfolio) and why, in one line.
// Only tested rules create an "act": the plan's semis switch, the twice-yearly reset and, if kept on, swing trades.
// Moving other holdings into the plan is shown apart, with its fees. Every order explains itself on tap.
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (label, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const eur = (x, sign) => { if (x == null || !isFinite(x)) return '—'; const s = d3.format(',.0f')(Math.abs(x)); return (s === '0' ? '' : sign && x > 0 ? '+' : x < 0 ? '−' : '') + '€' + s; };
  // to the cent: the portfolio's values, as Revolut shows them
  const eurc = (x, sign) => { if (x == null || !isFinite(x)) return '—'; const s = d3.format(',.2f')(Math.abs(x)); return (s === '0.00' ? '' : sign && x > 0 ? '+' : x < 0 ? '−' : '') + '€' + s; };
  const pct = (x, d = 1) => { if (x == null || !isFinite(x)) return '—'; const s = d3.format(`.${d}%`)(Math.abs(x)); return (/^0\.0*%$/.test(s) ? '' : x > 0 ? '+' : '−') + s; };
  const p0 = (x) => (x > 0 && x < 0.005 ? '<1%' : d3.format('.0%')(x)), f0 = (v) => d3.format(',.0f')(v), f2 = (v) => d3.format(',.2f')(v);
  const day = (t) => d3.utcFormat(new Date(t).getUTCFullYear() === new Date().getUTCFullYear() ? '%a %-d %b' : '%-d %b %Y')(new Date(t));
  const cfg = () => SRApp.config();
  const plan = () => Object.assign({ id: null, done: {} }, cfg().plan || {});
  function savePlan(p) { const c = cfg(); c.plan = p; SRApp.saveConfig(c); if (window.SRSync) window.SRSync.pushSoon(); redraw(); }
  const redraw = () => { for (const n of ['today', 'pfolio', 'plan']) SRApp.renderDraw(n); };
  const go = (name) => { if (window.appGo) window.appGo(name); };   // by the place's name (app.js DEST), never by a part's number
  // what stays as it is between two redraws (the screens are redrawn every 10 seconds with live prices)
  const ui = { setupOpen: false, moneyOpen: false, add: 500, busy: false };

  // ---- the plans (tested on 2000-2026 and audited in Nov 2026, see the Plan tab's test) ----
  const DEFL = [['ZPDS', 'XLP', 'Consumer staples'], ['ZPDU', 'XLU', 'Utilities'], ['ZPDH', 'XLV', 'Health care']];
  const DEF_LINES = DEFL.map(([t, us, name]) => ({ t, us, name, w: 0.5 / 3 }));
  const PLANS = {
    smh: {
      name: 'Semis on trend + defensive', study: 'smhplan', signal: true,
      line: 'Half in semiconductors (SEC0) while they trend, in cash after a 15% fall. Half in staples, utilities and health care.',
      risk: 'Audited Nov 2026. Its real edge is smaller drops (worst −35% vs −55% for the S&P 500), not return: after costs and French tax it earned 6.3% a year vs 6.8% for the S&P 500 (2000–2026). About 14 orders a year. Semis were picked knowing they won.',
      targets: (inn) => [inn ? { t: 'SEC0', us: 'SMH', name: 'Semiconductors', w: 0.5 } : { t: 'CASH', name: 'Cash (Revolut)', w: 0.5 }, ...DEF_LINES],
    },
    core: {
      name: 'Nasdaq + defensive', study: 'qqqdef', reset: true,
      line: '50% Nasdaq-100, 50% staples, utilities and health care. Reset to target every January and July.',
      risk: 'Audited Nov 2026. After costs and French tax: 7.2% a year vs 6.8% for the S&P 500 (2000–2026), with slightly smaller swings. Few orders (about 8 a year), so little tax drag. But in the 2000–02 tech crash it fell further (−58% vs −55%).',
      targets: () => [{ t: 'SXRV', us: 'QQQ', name: 'Nasdaq-100', w: 0.5 }, ...DEF_LINES],
    },
    spx: {
      name: 'S&P 500, just held', study: 'spy',
      line: 'One fund (VUAA), nothing to trade. The yardstick the other two are measured against.',
      risk: 'Audited Nov 2026. 6.8% a year after costs and French tax (2000–2026), with the largest drops of the three (−55%). No orders, so no fees and no tax until you sell.',
      targets: () => [{ t: 'VUAA', us: 'SPY', name: 'S&P 500', w: 1 }],
    },
  };
  const NAME = { SXRV: 'Nasdaq-100', SEC0: 'Semiconductors', IS0E: 'Gold miners', CASH: 'Revolut cash', ZPDS: 'Consumer staples', ZPDU: 'Utilities', ZPDH: 'Health care', VUAA: 'S&P 500', ZPDT: 'Technology', ZPDD: 'Consumer discretionary', ZPDF: 'Financials' };
  const COLOR = { SEC0: '#7b61ff', CASH: '#a8b0ba', SXRV: '#2f6fed', VUAA: '#2f6fed', ZPDS: '#e05a8a', ZPDU: '#ea85a6', ZPDH: '#f2adc3', KEPT: '#6b7280', OUT: '#d4a017' };
  const allLines = (p) => { const P = PLANS[p.id]; return P ? [...P.targets(true), ...P.targets(false)] : []; };
  const planTickers = (p) => new Set(allLines(p).map((x) => x.t));
  const lineFor = (h, lines) => lines.find((l) => l.t === h.ticker) || lines.find((l) => l.us && h.tracks === l.us) || null;
  const keepSet = (p, H) => new Set(Array.isArray(p.keep) ? p.keep : H.filter((h) => h.long_term).map((h) => h.ticker));
  const nameOf = (t, H) => NAME[t] || ((H || []).find((h) => h.ticker === t) || {}).name || '';
  const study = (k) => { const R = dash.data('study_rules'); return (R.status === 'ok' ? R.data : []).find((r) => r.key === k) || null; };

  // ---- holdings with live values ----
  function holdings() {
    const P = dash.data('portfolio'), H = dash.data('holdings');
    const rows = P.status === 'ok' && P.data.length ? P.data : H.status === 'ok' ? H.data : [], HD = H.status === 'ok' ? H.data : [];
    return rows.map((h) => {
      const L = SR.liveFolio ? SR.liveFolio(h) : null;
      const own = HD.find((x) => x.ticker === h.ticker);
      const pend = !!(h.pending || (own && own.pending));   // an order not filled yet: shown apart, its money is still in the cash
      return { ...h, pending: pend, pendingEur: pend ? h.amount || (own && own.amount) || 0 : 0, account: own ? own.account || '' : h.account || '', paid: h.paid != null ? h.paid : own ? own.paid : null, value: pend ? 0 : L && L.value != null ? L.value : h.amount || 0, chg: L ? L.chg : null, live: !!(L && L.value != null), symbol: L ? L.symbol : h.tracks, times: (L ? L.times : own && own.times) || null };
    });
  }
  function openHolding(h) {
    const l = window.SRLive && window.SRLive.liveOf ? window.SRLive.liveOf(h) : null;
    if (l && window.SRLive.openAsset) window.SRLive.openAsset({ id: l.id, symbol: l.symbol, name: l.symbol === h.ticker ? h.name || '' : `Your ${h.ticker}, shown through its US twin ${l.symbol}`, exchange: '' });
    else if (SR.open) SR.open(h.tracks);
  }
  function openTicker(t, H) {
    const h = (H || []).find((x) => x.ticker === t); if (h) return openHolding(h);
    const r = (window.SR_REVOLUT || []).find((x) => x.revolut_ticker === t); if (SR.open) SR.open(r ? r.us : t);
  }
  // ---- costs: each fund's own yearly fee (TER, taken inside its price) and the French tax (31.4%) a sale would cost ----
  const TAX = 0.314, TER_MORE = { SEC0: 0.0035, EXI2: 0.0051, IS0E: 0.0055, PCFP: 0.0099 };
  const terOf = (t) => { if (TER_MORE[t] != null) return TER_MORE[t]; const r = (window.SR_REVOLUT || []).find((x) => x.revolut_ticker === t); return r && r.ter != null ? r.ter : null; };   // null: a share, no fund fee
  const gainOf = (h) => (h.live && h.paid > 0 && h.value >= 0 ? h.value - h.paid : null);
  const taxOf = (h, sold) => { const g = gainOf(h); return g == null ? null : g > 0 ? TAX * g * Math.min(1, (sold == null ? h.value : sold) / h.value) : 0; };
  // what a sale would leave (tax.js, build 152): the year's other sales and the earlier losses counted first, the selling fee
  // taken off. K.rows: each holding as if sold alone; K.all: everything at once; K.keep: the whole portfolio after tax.
  const keepNow = () => { try { return window.SRTax && window.SRTax.keepNow ? window.SRTax.keepNow() : null; } catch (e) { return null; } };
  const freeCash = (all) => Math.max(0, d3.sum(all.filter((h) => h.ticker === 'CASH'), (h) => h.value) - d3.sum(all, (h) => h.pendingEur || 0));
  // an amount as typed: 1500, 1,500, 1 500, 1500.50, 1.500,50 (the last separator before one or two digits is the decimal one)
  const amountOf = (t) => {
    let v = String(t || '').replace(/[\s€]/g, ''); const c = v.lastIndexOf(','), d = v.lastIndexOf('.');
    if (c >= 0 && d >= 0) v = c > d ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
    else if (c >= 0) v = /^\d{1,3}(,\d{3})+$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
    else if (d >= 0 && /^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
    const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0;
  };
  // ---- what a plan could become: every 5- and 10-year stretch of the 2000–2026 test, with money added each month ----
  let ocMemo = null;
  function outcomes(key, start, add) {
    const C = (window.SR_STUDY || {}).curve || [], R = study(key);
    if (ocMemo && ocMemo.key === key && ocMemo.start === start && ocMemo.add === add) return ocMemo.res;
    if (C.length < 600 || !R || !(R.cagr > -1)) return null;
    const k = Math.pow((1 + (R.cagr_tax != null ? R.cagr_tax : R.cagr)) / (1 + R.cagr), 1 / 52), res = {};   // the test's costs and tax, spread evenly over the weeks
    for (const yrs of [5, 10]) {
      const W = yrs * 52, out = [];
      let putLow = Infinity, putHigh = -Infinity;
      for (let i = 0; i + W < C.length; i++) {
        let v = start, put = start;
        for (let j = i + 1; j <= i + W; j++) {
          v *= (C[j][key] / C[j - 1][key]) * k;
          if (C[j].date.slice(5, 7) !== C[j - 1].date.slice(5, 7)) { v += add; put += add; }
        }
        out.push(v);
        putLow = Math.min(putLow, put); putHigh = Math.max(putHigh, put);
      }
      out.sort((a, b) => a - b); const q = (x) => out[Math.floor(x * (out.length - 1))];
      res[yrs] = { bad: q(0.1), mid: q(0.5), good: q(0.9), putLow, putHigh, n: out.length };
    }
    ocMemo = { key, start, add, res }; return res;
  }
  function totals(H) {
    const T = SR.liveTotals ? SR.liveTotals() : null;
    return T || { total: H.reduce((s, h) => s + (h.value || 0), 0), today: null, todayPct: null };
  }
  const quote = (us) => { const q = window.SRLive && window.SRLive.quotes.get(SRApp.idOf(us)); return q ? q.price : null; };

  // ---- the semiconductor signal: SMH weekly closes (completed weeks only) ----
  const SMH_ID = SRApp.idOf('SMH');
  let sig = null, sigAt = 0, sigBusy = false;
  function weekEnd(t) { // Friday 21:15 UTC of the week a candle belongs to (after the US close, summer or winter)
    const d = new Date(t + 2 * 864e5), mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * 864e5;
    return mon + 4 * 864e5 + (21 * 60 + 15) * 60e3;
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  // Semis trend on Friday closes. IN while the close is within 15% of the highest close of the last 52 weeks.
  // After an exit, back IN only when the close is again within 15% of that high AND above its 30-week average
  // (until build 24 the average alone brought it back, so it went in and out week after week during recoveries).
  function computeSignal(w) {
    if (w.length < 110) return { error: 'not enough history' };
    const closes = w.map((x) => x.close), L = w.length - 1;
    const stopAt = (i) => 0.85 * Math.max(...closes.slice(i - 51, i + 1)), smaAt = (i) => mean(closes.slice(i - 29, i + 1));
    let inn = true, since = w[51].end;
    for (let i = 51; i <= L; i++) {
      const c = closes[i], near = c >= stopAt(i), next = near && (inn || c > smaAt(i));
      if (next !== inn) { inn = next; since = w[i].end; }
    }
    // next Friday's levels: the new close joins both windows, so they are taken over the last 51 and 29 closes
    const stop = 0.85 * Math.max(...closes.slice(L - 50)), avg = mean(closes.slice(L - 28));
    return {
      inn, since, close: closes[L], at: w[L].end,
      exitAt: stop, backAt: Math.max(stop, avg), backWhy: avg >= stop ? 'avg' : 'high', avg, stop,
      hist: w.slice(-52).map((x, k) => ({ end: x.end, close: x.close, sma: smaAt(L - 51 + k), stop: stopAt(L - 51 + k) })),
    };
  }
  async function loadSignal(force) {
    if (sigBusy || !SMH_ID || !window.SRLive || !window.SRLive.candles) return;
    if (!force && sig && Date.now() - sigAt < 30 * 60e3) return;
    sigBusy = true;
    try {
      const rows = await window.SRLive.candles(SMH_ID, 'OneWeek', 200, 2);   // the Today verdict waits for it
      sig = computeSignal(rows.filter((r) => weekEnd(r.t) <= Date.now()).map((r) => ({ close: r.close, end: weekEnd(r.t) })));
    } catch (e) { sig = { error: 'eToro did not answer (' + (e.status || 'no connection') + ')' }; }
    sigAt = Date.now(); sigBusy = false; redraw();
  }

  // ---- what the plan asks for now ----
  // Orders carry a kind: 'signal' (the semis switch), 'reset' (twice-yearly reset, or a line 10 points off target),
  // 'setup' (holdings outside the plan, and the plan lines they fund). Only the first two are time-bound.
  function planState(H) {
    const p = plan(), P = PLANS[p.id], live = H.filter((h) => h.value > 0);
    const st = { p, P, orders: [], cur: {}, size: 0, inPlan: 0, T: null, inn: null, keep: keepSet(p, H), total: live.reduce((x, h) => x + h.value, 0), swing: null, swingOn: p.swing !== false };
    if (!P) return st;
    const PT = planTickers(p); st.keep = new Set([...st.keep].filter((t) => !PT.has(t))); // a plan line cannot be kept outside the plan
    const scope = live.filter((h) => !st.keep.has(h.ticker));
    st.size = scope.reduce((x, h) => x + h.value, 0);
    st.inn = P.signal ? (sig && !sig.error ? sig.inn : null) : true;
    if (st.inn == null) return st;
    // semis out of trend but a swing trade is on (bought a sharp dip): that half stays in SEC0 until the swing sells
    const sw = P.signal && st.inn === false && st.swingOn && SRApp.swing ? SRApp.swing().find((y) => y.us === 'SMH') : null;
    st.swing = sw && sw.inTrade ? sw : null;
    let T = P.targets(st.inn || !!st.swing);
    if (st.swing) T = T.map((l) => (l.t === 'SEC0' ? { ...l, name: 'Semiconductors (swing trade)' } : l));
    const other = {};
    for (const h of scope) { const l = lineFor(h, T); if (l) st.cur[l.t] = (st.cur[l.t] || 0) + h.value; else other[h.ticker] = (other[h.ticker] || 0) + h.value; }
    if (st.swing && st.size > 0) { // during a semis swing trade: keep the SEC0 you hold, don't add; the rest of that half waits in cash
      const held = Math.min(0.5, (st.cur.SEC0 || 0) / st.size);
      T = T.map((l) => (l.t === 'SEC0' ? { ...l, w: held } : l));
      if (0.5 - held > 0.001) T.push({ t: 'CASH', name: 'Cash (Revolut)', w: 0.5 - held });
    }
    st.T = T;
    st.inPlan = T.reduce((x, l) => x + (st.cur[l.t] || 0), 0);
    if (st.size < 50) return st;
    const all = allLines(p), hOf = (t) => scope.find((h) => h.ticker === t);
    const sigT = Object.keys(other).filter((t) => lineFor(hOf(t), all)), outT = Object.keys(other).filter((t) => !sigT.includes(t));
    const drift = Math.max(...T.map((l) => Math.abs((st.cur[l.t] || 0) / st.size - l.w)));
    const now = new Date(), m = now.getUTCMonth(), key = `reset-${now.getUTCFullYear()}-${m + 1}`;
    const resetDue = !!P.reset && (m === 0 || m === 6) && now.getUTCDate() <= 15 && !(p.done || {})[key];
    const rebalance = !outT.length && !sigT.length && (resetDue || drift > 0.10);
    if (!outT.length && !sigT.length && !rebalance) return st;
    const r10 = (x) => Math.round(x / 10) * 10, minOrder = Math.max(25, st.size * 0.01), O = [];
    for (const t of sigT) O.push({ side: 'sell', t, eur: Math.round(other[t]), all: true, kind: 'signal' });
    for (const t of outT) O.push({ side: 'sell', t, eur: Math.round(other[t]), all: true, kind: 'setup' });
    let sigCash = sigT.reduce((x, t) => x + other[t], 0); // what the signal's sale frees: it goes to cash (semis out) or to SEC0 (semis back)
    for (const l of T) {
      const tgt = st.size * l.w, held = st.cur[l.t] || 0, d = tgt - held;
      if (Math.abs(d) < minOrder) continue;
      const base = { side: d > 0 ? 'buy' : 'sell', t: l.t, line: l, target: tgt, held };
      if (rebalance) O.push({ ...base, eur: r10(Math.abs(d)), kind: 'reset', why: resetDue ? 'reset' : 'drift' });
      else if (d > 0 && sigCash > 0 && (l.t === 'CASH' || l.t === 'SEC0')) {
        const a = Math.min(d, sigCash); sigCash -= a;
        if (a >= minOrder) O.push({ ...base, eur: Math.round(a), kind: 'signal' });
        if (d - a >= minOrder) O.push({ ...base, eur: r10(d - a), kind: 'setup' });
      } else O.push({ ...base, eur: r10(Math.abs(d)), kind: 'setup' });
    }
    st.orders = O;
    return st;
  }
  // optional swing trades (Plan tab switch): a buy needs cash waiting in the plan; a sell only concerns what you hold
  function swingOrders(H, st) {
    if (!st.P || !st.swingOn || !SRApp.swing) return [];
    const out = [], waiting = st.P.signal && st.inn === false ? (st.cur.CASH || 0) : 0;
    for (const x of SRApp.swing()) {
      const held = H.find((h) => h.value > 0 && h.ticker === x.t), onLine = st.T && st.T.some((l) => l.t === x.t);
      if (x.signal && x.signal.type === 'sell' && held && !onLine && !st.orders.some((o) => o.t === x.t)) out.push({ side: 'sell', t: x.t, eur: Math.round(held.value), all: true, kind: 'swing', x });
      else if (x.signal && x.signal.type === 'buy' && waiting >= 150) out.push({ side: 'buy', t: x.t, eur: Math.round(waiting / 3 / 10) * 10, kind: 'swing', x });
    }
    return out;
  }
  const fee = (o) => (o.t === 'CASH' ? 0 : Math.max(1, 0.0025 * o.eur));
  function nextReset() { const n = new Date(), y = n.getUTCFullYear(), m = n.getUTCMonth(); return day(m < 6 ? Date.UTC(y, 6, 1) : Date.UTC(y + 1, 0, 1)); }
  function toast(msg) {
    const t = el('div', 'g-toast', msg); document.body.appendChild(t);
    setTimeout(() => t.classList.add('is-on'), 10); setTimeout(() => { t.classList.remove('is-on'); setTimeout(() => t.remove(), 400); }, 2600);
  }

  // ---- 12-month volatility of a mix (daily moves of what each part follows; cash does not move) ----
  function series(sym) { const d = SRApp._store[sym === 'GOLD' || sym === '8PSG.DE' ? 'GLD' : sym]; if (!d || d.status !== 'ok' || !d.data.length) return null; const m = new Map(); let prev = null; for (const r of d.data) { if (prev) m.set(r.date, r.close / prev - 1); prev = r.close; } return m; }
  function mixVol(parts) { // parts: [{ sym, eur, x }], sym 'CASH' or a US symbol; x: a fund that repeats x times each day's move
    const spy = series('SPY'), tot = parts.reduce((x, q) => x + q.eur, 0); if (!spy || !tot) return null;
    const dates = [...spy.keys()].slice(-252), S = parts.filter((q) => q.eur > 0).map((q) => ({ w: q.eur / tot, x: q.x || 1, m: q.sym === 'CASH' ? null : series(q.sym), cash: q.sym === 'CASH' }));
    const known = S.filter((q) => q.cash || q.m); if (known.reduce((x, q) => x + q.w, 0) < 0.6) return null;
    const r = dates.map((dt) => { let a = 0, w = 0; for (const q of known) { const v = q.cash ? 0 : q.m.get(dt); if (v != null) { a += q.w * q.x * v; w += q.w; } } return w > 0.5 ? a / w : null; }).filter((x) => x != null);
    if (r.length < 120) return null;
    const mu = d3.mean(r); return Math.sqrt(d3.sum(r, (x) => (x - mu) ** 2) / (r.length - 1)) * Math.sqrt(252);
  }
  const partsNow = (H) => H.filter((h) => h.value > 0).map((h) => ({ sym: h.ticker === 'CASH' ? 'CASH' : h.tracks, eur: h.value, x: h.times }));
  const partsPlan = (H, st) => [...H.filter((h) => h.value > 0 && st.keep.has(h.ticker)).map((h) => ({ sym: h.tracks, eur: h.value, x: h.times })), ...st.T.map((l) => ({ sym: l.us || 'CASH', eur: st.size * l.w }))];

  // ---- a bottom sheet: the "why" behind an order or a holding ----
  let sheetEl = null;
  function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } if (ui.pfOpen) { ui.pfOpen = null; for (const x of document.querySelectorAll('.g-row.is-open')) x.classList.remove('is-open'); } }
  function sheet(title, build) {
    closeSheet();
    const back = el('div', 'g-sheet-back'), s = back.appendChild(el('div', 'g-sheet'));
    s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', title);
    const h = s.appendChild(el('div', 'g-sheet-h')); h.appendChild(el('b', '', title));
    const x = h.appendChild(el('button', 'g-sheet-x', '✕')); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', closeSheet);
    build(s);
    back.addEventListener('click', (e) => { if (e.target === back) closeSheet(); });
    document.body.appendChild(back); sheetEl = back;
  }
  const kv = (box, k, text) => { const r = box.appendChild(el('div', 'g-kv')); r.appendChild(el('span', 'g-kv-k', k)); r.appendChild(el('span', 'g-kv-v', text)); return r; };
  function spark(box, s) {
    const W = Math.max(260, box.clientWidth || 320), Hh = 110, m = { l: 4, r: 4, t: 6, b: 6 };
    const d = s.hist, x = d3.scaleLinear().domain([0, d.length - 1]).range([m.l, W - m.r]);
    const lo = d3.min(d, (r) => Math.min(r.close, r.stop)), hi = d3.max(d, (r) => Math.max(r.close, r.sma));
    const y = d3.scaleLinear().domain([lo * 0.97, hi * 1.02]).range([Hh - m.b, m.t]);
    const svg = d3.select(box).append('svg').attr('class', 'g-spark').attr('viewBox', `0 0 ${W} ${Hh}`).attr('width', '100%').attr('height', Hh).attr('role', 'img')
      .attr('aria-label', 'SMH weekly closes over the last year, with its 30-week average and the 15% stop');
    const line = (k) => d3.line().x((r, i) => x(i)).y((r) => y(r[k]));
    svg.append('path').datum(d).attr('d', line('stop')).attr('class', 'g-sp-stop');
    svg.append('path').datum(d).attr('d', line('sma')).attr('class', 'g-sp-sma');
    svg.append('path').datum(d).attr('d', line('close')).attr('class', 'g-sp-close');
    svg.append('circle').attr('cx', x(d.length - 1)).attr('cy', y(d[d.length - 1].close)).attr('r', 3.5).attr('class', 'g-sp-dot');
    const k = box.appendChild(el('div', 'g-legend'));
    k.innerHTML = '<span><i class="g-k g-k-close"></i>SMH weekly close</span><span><i class="g-k g-k-sma"></i>30-week average</span><span><i class="g-k g-k-stop"></i>15% below the high</span>';
  }

  // ---- one order: side, ticker, euros, % of portfolio, and why in one line ----
  const sideLabel = (o) => (o.t === 'CASH' ? (o.side === 'buy' ? 'Keep' : 'Use') : o.side === 'buy' ? 'Buy' : 'Sell');
  function whyLine(o, st) {
    if (o.kind === 'signal') return st.inn ? `Semis are back in trend (since ${day(sig.since)}).` : o.t === 'CASH' ? 'Waits in cash until semis are back in trend.' : `Semis are out of trend (since ${day(sig.since)}).`;
    if (o.kind === 'reset') return o.why === 'reset' ? 'Twice-yearly reset to target.' : 'This line is 10 points off target.';
    if (o.kind === 'swing') return o.side === 'buy' ? `Sharp drop in a downtrend (RSI-2 at ${Math.round(o.x.signal.rsi2)}). Optional, 09:00 open only.` : `Swing trade over (${pct(o.x.signal.gain)}). At the 09:00 open.`;
    if (o.kind === 'money') return o.t === 'CASH' ? 'The semis half waits in cash for now.' : `Plan line, ${p0(o.line.w)} of the plan.`;
    if (o.t === 'CASH') return o.side === 'buy' ? 'The semis half waits in cash for now.' : 'Cash goes into the plan.';
    if (o.side === 'sell') return o.line ? 'Above its share of the plan.' : 'Outside your plan.';
    return `Plan line: target ${eur(o.target)}, you hold ${eur(o.held)}.`;
  }
  function orderRow(parent, o, st, H, mode) { // mode: 'quiet' = no "Why" label, 'compact' = no why line (the card says it once)
    const r = parent.appendChild(el('button', 'g-ord' + (mode === 'compact' ? ' is-compact' : ''))); r.type = 'button';
    r.appendChild(el('span', 'g-side g-' + (o.t === 'CASH' ? 'cash' : o.side), sideLabel(o)));
    const w = r.appendChild(el('span', 'g-ord-w')); w.appendChild(el('b', '', o.t === 'CASH' ? 'Cash' : o.t)); w.appendChild(el('span', 'g-muted', nameOf(o.t, H)));
    const v = r.appendChild(el('span', 'g-ord-v')); v.appendChild(el('b', '', (o.all && o.t !== 'CASH' ? 'all · ' : '') + eur(o.eur)));
    v.appendChild(el('span', 'g-muted', st.total ? p0(o.eur / st.total) + ' of portfolio' : ''));
    if (mode === 'compact') r.setAttribute('aria-label', `${sideLabel(o)} ${o.t} ${eur(o.eur)}: ${whyLine(o, st)}`);
    else { const y = r.appendChild(el('span', 'g-ord-y')); y.appendChild(el('span', '', whyLine(o, st))); if (mode !== 'quiet') y.appendChild(el('span', 'g-ord-go', 'Why ›')); }
    r.addEventListener('click', () => whySheet(o, st, H));
    return r;
  }
  function whySheet(o, st, H) {
    const cash = o.t === 'CASH', mine = study(st.P.study), spy = study('spy');
    sheet(`${sideLabel(o)} ${cash ? 'cash' : o.t} · ${eur(o.eur)}`, (s) => {
      s.appendChild(el('div', 'g-sheet-lead', whyLine(o, st)));
      if (o.kind === 'signal' && sig && !sig.error) {
        const top = Math.max(...sig.hist.map((x) => x.close));
        kv(s, 'Rule', `Half the plan is in semis only while SMH's weekly close is within 15% of its 52-week high. Friday it closed at ${f0(sig.close)}, ${pct(sig.close / top - 1, 0)} from the high. ${sig.inn ? `Out again below ${f0(sig.exitAt)}.` : `Back in above ${f0(sig.backAt)} at a Friday close.`}`);
        spark(s, sig);
        if (mine && spy) kv(s, 'Evidence', `2000–2026 test: with this switch the plan's worst drop was ${pct(mine.max_dd, 0)} (S&P 500: ${pct(spy.max_dd, 0)}). It did not add return: ${pct(mine.cagr_tax)} a year after tax against ${pct(spy.cagr_tax)}.`);
      } else if (o.kind === 'money' && !cash) {
        kv(s, 'Rule', `New money goes to the plan lines furthest below target, so nothing has to be sold. ${o.t} (${nameOf(o.t, H)}): target ${eur(o.target)} once the money is in, you hold ${eur(o.held)}.`);
      } else if (o.kind === 'reset') {
        kv(s, 'Rule', `Back to the plan's shares: ${o.t} should be ${eur(o.target)} (${p0(o.line.w)}), you hold ${eur(o.held)}.`);
        kv(s, 'Evidence', 'The plan was tested with a reset every 6 months. Resetting more often only adds fees and tax.');
      } else if (o.kind === 'swing') {
        kv(s, 'Rule', o.side === 'buy' ? `${o.x.us} is below its 200-day average and fell hard (RSI-2 below 5). Buy at the next open; sell at the first close above its 5-day average, or after 10 days.` : `${o.x.us} closed above its 5-day average: the bounce is taken. Sell at the next open.`);
        kv(s, 'Evidence', 'Audit, Xetra funds since 2010: +0.5% a trade after costs, only when traded at the 09:00 open. A day late, nothing. After tax it adds 0 to 1.5 points a year. Optional: switch it off in Plan.');
        if (o.side === 'buy') kv(s, 'Size', `A third of the ${eur(st.cur.CASH || 0)} waiting in cash for semis.`);
      } else if (o.side === 'sell' && !o.line && !cash) {
        kv(s, 'Rule', `${o.t} is not part of “${st.P.name}”. Selling it funds the plan's lines. This has no deadline.`);
        if (mine && spy) kv(s, 'Evidence', `Your plan in the 2000–2026 test: ${pct(mine.cagr_tax)} a year after tax, worst drop ${pct(mine.max_dd, 0)}. S&P 500: ${pct(spy.cagr_tax)}, ${pct(spy.max_dd, 0)}.`);
      } else if (cash) {
        kv(s, 'Rule', o.side === 'buy' ? 'While semis are out of trend, their half of the plan waits in cash on Revolut. Nothing to place.' : 'Cash you hold goes into the plan\'s lines.');
      } else {
        kv(s, 'Rule', `${o.t} (${nameOf(o.t, H)}) is ${p0(o.line.w)} of the plan: ${eur(o.target)} of the ${eur(st.size)} in it. You hold ${eur(o.held)}.`);
        if (mine && spy) kv(s, 'Evidence', `Your plan in the 2000–2026 test: ${pct(mine.cagr_tax)} a year after tax, worst drop ${pct(mine.max_dd, 0)}. S&P 500: ${pct(spy.cagr_tax)}, ${pct(spy.max_dd, 0)}.`);
      }
      if (!cash) {
        const f = fee(o), h = o.side === 'sell' ? (H || []).find((x) => x.ticker === o.t) : null, tx = h ? taxOf(h, o.eur) : null, yr = mine && mine.cagr_tax > 0 ? mine.cagr_tax : null, all = f + (tx || 0);
        kv(s, 'Cost', `Fee about €${f2(f)}${tx != null ? ` + tax about ${eur(tx)}` : ''} = ${d3.format('.1%')(all / o.eur)} of the order${yr && o.side === 'sell' ? `, about ${Math.max(1, Math.round(all / (o.eur * yr / 12)))} month${Math.round(all / (o.eur * yr / 12)) > 1 ? 's' : ''} of the plan's average gain` : ''}.${o.side === 'sell' && tx == null ? ' Add what you paid in Settings to see the tax.' : ''}`);
        const row = s.appendChild(el('div', 'g-btns'));
        if (o.kind === 'setup' && o.side === 'sell' && !o.line) row.appendChild(btn(`Keep ${o.t} instead`, 'primary', () => { const q = plan(), k = keepSet(q, H); k.add(o.t); q.keep = [...k]; closeSheet(); savePlan(q); toast(`${o.t} kept. Orders updated.`); }));
        row.appendChild(btn('Open chart', '', () => { closeSheet(); openTicker(o.t, H); }));
      }
    });
  }

  // ---- pieces ----
  const TL = (k) => (window.SRI18n ? window.SRI18n.t(k) : k);   // a label in the chosen language (i18n.js)
  function hero(box, H) {
    const T = totals(H), h = box.appendChild(el('div', 'g-hero'));
    h.appendChild(el('div', 'g-hero-k', TL('yourPortfolio')));
    h.appendChild(el('div', 'g-hero-v', eurc(T.total)));
    const c = h.appendChild(el('div', 'g-hero-chg ' + (T.today > 0 ? 'up' : T.today < 0 ? 'down' : '')));
    if (T.today == null) c.textContent = 'Waiting for live prices';
    else { c.appendChild(el('span', 'g-hero-abs', eurc(T.today, true))); c.appendChild(document.createTextNode('  ')); c.appendChild(el('span', 'g-hero-pill', pct(T.todayPct, 2))); c.appendChild(el('span', 'g-hero-day', ' ' + TL('todayWord'))); }
    c.title = 'Live, from eToro';
    return h;
  }
  // ---- the phone design on Today: the signals worth a look as cards to swipe (Markets' own cards and sheet), then the holdings
  // that moved most today ----
  let deckX = 0;
  function lookDeck(box) {
    if (!window.SRScreen || !window.SRScreen.deckCard || !window.SRTA) return;
    window.SRScreen.load(); window.SRScreen.loadWide();
    const P = window.SRScreen.top(5); if (!P.length) return;
    const s = box.appendChild(el('section', 'g-look')), hd = s.appendChild(el('div', 'g-look-h')); hd.appendChild(el('h3', '', TL('look'))); hd.appendChild(el('span', 'g-look-n', String(P.length)));
    const all = hd.appendChild(el('button', 'g-link g-look-all', TL('markets'))); all.type = 'button'; all.addEventListener('click', () => go('screener'));
    const d = s.appendChild(el('div', 'g-deck')); for (const r of P) d.appendChild(window.SRScreen.deckCard(r));
    d.addEventListener('scroll', () => { deckX = d.scrollLeft; }, { passive: true }); d.scrollLeft = deckX;
  }
  function moversBlock(box, H, st) {
    const M = moved(H).slice(0, 3); if (!M.length) return;
    const s = box.appendChild(el('section', 'g-movers')); s.appendChild(el('h3', '', TL('movers')));
    for (const h of M) {
      const r = s.appendChild(el('button', 'g-row g-mrow')); r.type = 'button'; r.dataset.ticker = h.ticker; r.addEventListener('click', () => holdingSheet(h, st, H));
      { const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null, lg = window.SRLogo ? window.SRLogo.logo(l ? l.id : 0, h.ticker, 38) : null; if (lg) { r.appendChild(lg); r.classList.add('has-logo'); } }
      const a = r.appendChild(el('div', 'g-row-a')); a.appendChild(el('b', '', h.ticker)); a.appendChild(el('span', 'g-muted g-row-n', NAME[h.ticker] || h.name || ''));
      const v = r.appendChild(el('div', 'g-row-v')); v.appendChild(el('b', '', eurc(h.value))); v.appendChild(el('span', 'g-mpill ' + (h.chg > 0 ? 'up' : 'down'), pct(h.chg, 2)));
    }
  }
  function card(box, kind, title, dest, sub) {
    const c = box.appendChild(el('div', 'g-card g-' + kind));
    if (title && dest) { const h = c.appendChild(el('button', 'g-card-t g-card-go')); h.type = 'button'; const t = h.appendChild(el('span', '', title)); if (sub) t.appendChild(el('small', '', sub)); h.appendChild(el('span', 'g-card-open', 'Open')); h.addEventListener('click', () => go(dest)); }
    else if (title) c.appendChild(el('div', 'g-card-t', title));
    return c;
  }

  // ---- Today, card 1: the answer ----
  // ---- the morning brief: what changed since yesterday, five short lines at most ----
  const ev = { at: 0, key: '', m: new Map(), busy: false };   // the next results date of what you hold and of the demo's trades (one read every 6 hours)
  function eventsSoon(ids) {
    const key = [...new Set(ids)].filter((x) => x > 0).sort((a, b) => a - b).join(',');
    if (!key || ev.busy || !SRApp.etoroGet || (key === ev.key && Date.now() - ev.at < 6 * 36e5)) return;
    ev.busy = true;
    SRApp.etoroGet(`/api/v1/market-data/search?fields=instrumentId,nextEarningDate&instrumentId=${key}&pageSize=100`, 2)
      .then((r) => { if (!r || r.status !== 200) return; ev.m = new Map((JSON.parse(r.body).items || []).map((it) => [+it.instrumentId, it.nextEarningDate || null])); ev.key = key; ev.at = Date.now(); SRApp.renderDraw('today'); })
      .catch(() => { /* asked again later */ }).finally(() => { ev.busy = false; });
  }
  // build 193: what Today shows now, in a few figures, to compare with the next time the app is opened (seen.js)
  let topMemo = { made: null, top: null };
  function snapshot(H, st, D) {
    const h = {}; for (const x of H) if (x.live && x.value > 0 && x.ticker !== 'CASH' && x.paid != null) h[x.ticker] = [Math.round(x.value * 100) / 100, x.paid];
    const X = window.SRScreen, made = X && X.scanMade ? X.scanMade() : null;
    if (made && topMemo.made !== made) topMemo = { made, top: X.topOf('rank', 60).filter((r) => r.buy && r.q).slice(0, 10).map((r) => r.sym) };
    const B = window.SRLabs && window.SRLabs.brief ? window.SRLabs.brief() : null;
    return { h: Object.keys(h).length ? h : null, inn: st.inn, sig: made && topMemo.top.length ? topMemo : null, demo: D && D.value > 0 ? { value: Math.round(D.value), live: !!D.live } : null,
      labs: B && B.labs.length ? Object.fromEntries(B.labs.map((x) => [x.key, [x.name, Math.round(x.equity * 100) / 100, x.word || '']])) : null };
  }
  function sinceLines(D, base, cur) {
    const S = window.SRSeen.diff(base, cur), out = [], sgn = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : ''), m$ = (x) => `${x >= 0 ? '+' : '−'}$${d3.format(',.0f')(Math.abs(x))}`;
    if (S.money && (Math.abs(S.money[0]) >= 1 || S.movers.length)) out.push(['Your money', [[`${S.money[0] >= 0 ? '+' : '−'}${eur(Math.abs(S.money[0]))} (${pct(S.money[1])})`, sgn(S.money[0])], ...S.movers.map(([t, v]) => [`${t} ${pct(v)}`, sgn(v)])], 'holdings']);
    if (S.inn != null) out.push(['Plan', [[S.inn ? 'Semis signal turned IN' : 'Semis signal turned OUT', '']], 'plan']);
    if (S.fresh.length) out.push(['New top 10', [...S.fresh.slice(0, 3).map((s) => [s, '']), ...(S.fresh.length > 3 ? [[`${S.fresh.length - 3} more`, '']] : [])], 'screener']);
    const C = ((D && D.all) || []).filter((c) => c[0] > base.at), net = d3.sum(C, (c) => c[1]);
    if (C.length || (S.demo != null && Math.abs(S.demo) >= 50)) out.push(['Demo', [...(S.demo != null ? [[m$(S.demo), sgn(S.demo)]] : []), ...(C.length ? [[`${C.length} closed (${m$(net)})`, sgn(net)]] : [])], 'demo']);
    if (S.words.length) out.push(['Labs', S.words.slice(0, 2).map(([n, a, b]) => [`${n}: ${a} → ${b}`, '']), 'labs']);
    else if (S.lab) out.push(['Labs', [[`${S.lab[0]} ${pct(S.lab[1])}`, sgn(S.lab[1])]], 'labs']);
    return out;
  }
  function briefCard(box, H, st) {
    const lines = [], live = H.filter((h) => h.value > 0 && h.chg != null && h.ticker !== 'CASH'), sgn = (x) => (x >= 0 ? 'up' : 'down');
    const D = window.SRTrade ? window.SRTrade.brief() : null, cur = window.SRSeen ? snapshot(H, st, D) : null, base = window.SRSeen ? window.SRSeen.base() : null;
    if (cur && !document.hidden) window.SRSeen.note(cur);
    if (base) { lines.push(...sinceLines(D, base, cur)); if (!lines.length) lines.push(['', [['Nothing worth a look.', '']]]); }
    const mv = live.slice().sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg)).filter((h) => Math.abs(h.chg) >= 0.005).slice(0, 3);
    if (!base && mv.length) lines.push(['Moved most', mv.map((h) => [`${h.ticker} ${pct(h.chg)}`, sgn(h.chg)])]);
    if (!base && D && D.live && D.day != null && D.dayBase > 0) lines.push(['Demo', [[`${D.day >= 0 ? '+' : '−'}$${d3.format(',.0f')(Math.abs(D.day))} (${pct(D.day / D.dayBase, 2)}) today`, sgn(D.day)], [`${D.n} open`, '']]]);
    if (!base && D && (D.opened || D.closed.length)) { const net = d3.sum(D.closed, (c) => c.net); lines.push(['Program, 24 h', [[`${D.opened} opened`, ''], [`${D.closed.length} closed${D.closed.length ? ` (${net >= 0 ? '+' : '−'}$${d3.format(',.0f')(Math.abs(net))})` : ''}`, D.closed.length ? sgn(net) : '']]]); }
    // (how far the plan's own trigger is stays in the plan card just below: not repeated here)
    // results within a week: your holdings (through the asset the app follows) and the demo's open trades
    const ids = new Map(); for (const h of H.filter((x) => x.value > 0 && x.ticker !== 'CASH')) { const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null; if (l && l.id) ids.set(l.id, h.ticker); }
    for (const [id, sym] of (D && D.ids) || []) if (!ids.has(id)) ids.set(id, sym);
    eventsSoon([...ids.keys()]);
    const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), wk = [];
    for (const [id, sym] of ids) {
      const d = ev.m.get(id), t = d ? Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') : NaN;
      if (t >= today && t < today + 7 * 864e5) wk.push([t, sym]);
    }
    { const E = window.SRChecks ? window.SRChecks.ahead() : []; if (E.length) lines.push(['Ahead', E.slice(0, 3).map((x) => [x, ''])]); }   // build 196: the Fed, US inflation, US jobs within a week
    if (wk.length) lines.push(['Results', wk.sort((a, b) => a[0] - b[0]).map(([t, sym]) => [`${sym} ${d3.utcFormat('%a %-d')(new Date(t))}`, ''])]);
    if (!lines.length) return;
    const c = card(box, 'brief', base ? 'Since you last looked' : 'Since yesterday'); if (base) c.firstChild.appendChild(el('small', 'g-bl-ago', window.SRSeen.ago(base.at)));
    for (const [k, parts, dest] of lines) { const r = c.appendChild(el(dest ? 'button' : 'div', 'g-bl' + (dest ? ' is-go' : ''))); if (dest) { r.type = 'button'; r.addEventListener('click', () => go(dest)); } if (k) r.appendChild(el('span', 'g-bl-k', k)); const v = r.appendChild(el('span', 'g-bl-v')); parts.forEach(([t, cl], i) => { if (i) v.appendChild(el('span', 'g-muted', ' · ')); v.appendChild(el('b', cl, t)); }); }
  }
  function verdictCard(box, H, st) {
    if (!st.P) return;   // build 206: no plan, no card
    if (st.inn == null) { const c = card(box, 'verd is-idle'); c.appendChild(el('div', 'g-verd-h', 'Checking the semis signal…')); if (sig && sig.error) c.appendChild(el('div', 'g-line g-muted', sig.error)); return; }
    const acts = [...st.orders.filter((o) => o.kind === 'signal' || o.kind === 'reset'), ...swingOrders(H, st)];
    const real = acts.filter((o) => o.t !== 'CASH');
    const c = card(box, 'verd ' + (real.length ? 'is-act' : 'is-ok'));
    const h = c.appendChild(el('div', 'g-verd-h')); h.appendChild(el('span', 'g-verd-dot'));
    h.appendChild(el('span', '', real.length ? `Act now · ${real.length} order${real.length > 1 ? 's' : ''}` : 'Nothing to do today'));
    if (real.length) {
      const list = c.appendChild(el('div', 'g-ords'));
      for (const o of real) orderRow(list, o, st, H);
      const toCash = acts.find((o) => o.t === 'CASH' && o.side === 'buy'), fromCash = acts.find((o) => o.t === 'CASH' && o.side === 'sell');
      c.appendChild(el('div', 'g-hint', (toCash ? `Leave the ${eur(toCash.eur)} in cash until semis are back in trend. ` : fromCash ? `Paid with the ${eur(fromCash.eur)} waiting in cash. ` : '')
        + `Revolut market hours${real.length > 1 ? ' · sells first' : ''}.`));
    } else if (st.swing) {
      c.appendChild(el('div', 'g-line', `A swing trade in SEC0 is on. Hold until SMH closes above ${f2(st.swing.sellAbove)}.`));
    }
    const nx = nextLine(st); if (nx) c.appendChild(el('div', 'g-verd-next', nx));
  }
  function nextLine(st) {
    // build 181: the rule's level is the first line of "What would change this", just under: not said twice
    if (st.P.signal && sig && !sig.error) return '';
    if (st.P.reset) return `Next reset to target: ${nextReset()}.`;
    return 'Nothing to check: this plan never trades.';
  }

  // ---- Today: what the screener scouted (buy signals that passed the history test, last 3 days) ----
  function scoutCard(box) {
    if (!window.SRScreen || !window.SRTA) return;
    window.SRScreen.load(); window.SRScreen.loadWide();
    const T = window.SRScreen.top(4), n = window.SRScreen.count();
    const c = SRApp.disclosure(box, 'today-scout', 'Scouted today', T.length ? 'Top buy signals' : n ? 'No buy signals' : 'Scan unavailable');
    const st = ((window.SR_TASTATS || {}).model || {})['1D'];
    for (const r of T) {
      const b = c.appendChild(el('button', 'g-wrow')); b.type = 'button'; b.addEventListener('click', () => window.SRScreen.open(r));
      { const pl = el('span', 'g-pill g-buy', r.sym); b.appendChild(window.SRLogo ? window.SRLogo.wrap(pl, r.id, r.sym, 22) : pl); }
      b.appendChild(el('span', 'g-wrow-t', `Buy signal · support ${pct(r.sup)}, resistance ${pct(r.res)}`));
      { const o = r.od || (st ? st.buy : null); if (o) b.appendChild(el('b', 'g-wrow-g', p0(o.win))); }
    }
    if (T.length) c.appendChild(el('div', 'g-hint', 'The %: how often a signal worked in the test for that kind of asset. Tap for the chart.'));
    const rec = window.SRScreen.record(); if (rec && rec.worked + rec.failed + rec.open > 0) c.appendChild(el('div', 'g-hint', `Record of scouted ideas so far: ${rec.worked} worked, ${rec.failed} failed, ${rec.open} still open (graded after 20 trading days).`));
    const l = c.appendChild(el('button', 'g-link', 'Open screener')); l.type = 'button'; l.addEventListener('click', () => go('screener'));
    const l2 = c.appendChild(el('button', 'g-link g-link2', 'Search assets')); l2.type = 'button'; l2.addEventListener('click', () => { const x = document.getElementById('btn-search'); if (x) x.click(); });
  }

  // ---- Today: the practice portfolio on the eToro demo account (virtual money) ----
  // Live from eToro every 5 seconds: positions with their running result, waiting orders, cash, closed trades.
  // From the VM's record: which rule opened each trade, the stop and target it planned, and the daily review.
  function practiceCard(box) {
    if (!window.SRScreen || !window.SRScreen.loadPractice) return;
    window.SRScreen.loadPractice();
    const c = card(box, 'practice', 'Demo account', 'demo', 'eToro · virtual money'), body = c.appendChild(el('div'));
    const usd = (x) => (x < 0 ? '−$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US'), usd2 = (x) => (x < 0 ? '−$' : '+$') + Math.abs(x).toFixed(2), px = (x) => (x >= 100 ? x.toFixed(2) : x >= 1 ? x.toFixed(3) : x.toFixed(4));
    const hhmm = (t, s) => new Date(t).toLocaleTimeString('en-GB', s ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
    const paint = () => {
      if (!c.isConnected) return false;
      const P = window.SRScreen.practice() || {}, L = window.SRScreen.demo(), D = L.p && !(L.err && Date.now() - L.at > 25000) ? L.p : null, rec = P.open || [],   // a reading older than 25 seconds with eToro refusing is no longer shown as live
         byId = new Map(window.SRScreen.all().map((r) => [r.id, r]));
      const known = (o) => rec.find((t) => (t.positionId && t.positionId === o.positionID) || (t.orderId && t.orderId === o.orderID)) || rec.find((t) => t.id === o.instrumentID && !t.positionId && !o.positionID) || null;
      const name = (o, t) => (t ? t.s : (byId.get(o.instrumentID) || {}).sym || '#' + o.instrumentID);
      if (!D && !P.made) { if (L.err) { body.textContent = ''; body.appendChild(el('div', 'g-line g-muted', L.err === 'no keys' ? 'Add your eToro keys in Settings to see the demo account here.' : `eToro did not give the demo account (answer ${L.err}).`)); } return true; }
      body.textContent = '';
      { const q = window.SRScreen.vmSilent(); if (q) body.appendChild(el('div', 'g-line g-warn', `No sign of the VM for ${q >= 120 ? Math.round(q / 60) + ' hours' : q + ' minutes'}: no new order and no close at a time limit until it is back. Stops and targets on eToro still work.`)); }
      const row = (o, t, text, right, cls) => {
        const b = body.appendChild(el('button', 'g-wrow')); b.type = 'button'; const sym = name(o, t);
        b.addEventListener('click', () => window.SRScreen.open({ sym, id: o.instrumentID || o.id, name: t ? t.n : (byId.get(o.instrumentID) || {}).name || sym }));
        { const pl = el('span', 'g-pill ' + ((o.isBuy != null ? o.isBuy : o.side > 0) ? 'g-buy' : 'g-sell'), sym); b.appendChild(window.SRLogo ? window.SRLogo.wrap(pl, o.instrumentID || o.id, sym, 22) : pl); } b.appendChild(el('span', 'g-wrow-t', text)); b.appendChild(el('b', 'g-wrow-g' + (cls ? ' ' + cls : ''), right));
      };
      if (D) {
        // a short view: the figures that matter and the open trades; everything else is on the Trading tab
        const pos = D.positions || [], wait = D.ordersForOpen || [], inv = pos.reduce((x, o) => x + (+o.amount || 0), 0), plOf = (o) => (window.SRLive && window.SRLive.positionPL ? window.SRLive.positionPL(o) : { pl: +(o.unrealizedPnL || {}).pnL || 0, rate: +(o.unrealizedPnL || {}).closeRate }), run = pos.reduce((x, o) => x + plOf(o).pl, 0), value = (+D.credit || 0) + inv + run;
        const H0 = (L.hist || []).filter((h) => !P.start || String(h.closeTimestamp) >= P.start), wins = H0.filter((h) => h.netProfit > 0), real = H0.reduce((x, h) => x + (+h.netProfit || 0), 0);
        const start = +P.startEquity > 0 ? +P.startEquity : null, pct = (x, of) => (of > 0 ? `${x >= 0 ? '+' : '−'}${Math.abs(100 * x / of).toFixed(2)}%` : ''), B = window.SRTrade ? window.SRTrade.brief() : null;
        const grid = body.appendChild(el('div', 'g-stats')), tile = (k, v, sub, cls) => { const d = grid.appendChild(el('div', 'g-stat')); d.appendChild(el('span', 'g-stat-k', k)); d.appendChild(el('b', 'g-stat-v' + (cls ? ' ' + cls : ''), v)); if (sub) d.appendChild(el('span', 'g-stat-s', sub)); }, sign = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
        tile('Value now', usd(value), start ? `${usd2(value - start)} (${pct(value - start, start)}) since the start` : 'virtual money');
        if (B && B.day != null && B.dayBase > 0) tile('Today', usd2(B.day), pct(B.day, B.dayBase), sign(B.day));
        tile('Open positions', usd2(run), `${pos.length} open, ${wait.length} waiting`, sign(run));
        tile('Closed trades', usd2(real), H0.length ? `${H0.length} closed, ${wins.length} with a gain (${Math.round(100 * wins.length / H0.length)}%)` : 'none closed yet', sign(real));
        // the three that moved most, not all of them (the audit of 24 Nov 2026: 27 rows on Today); the rest is on Trading
        const big = pos.map((o) => [o, Math.abs(plOf(o).pl)]).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
        if (big.length) body.appendChild(el('div', 'g-sec', pos.length > 3 ? `Biggest moves of the ${pos.length} open` : 'Open now'));
        for (const o of big) {
          const t = known(o), LP = plOf(o), pl = LP.pl, now = LP.rate, d = (r) => (r > 0 && now > 0 ? `${(Math.abs(r / now - 1) * 100).toFixed(1)}%` : null), lev = +o.leverage > 1 ? ` ×${o.leverage}` : '';
          row(o, t, `${o.isBuy ? 'Long' : 'Short'}${lev} ${px(+o.openRate)}${now ? ` → now ${px(now)}` : ''} · stop ${d(+o.stopLossRate) || 'not set yet'} · target ${d(+o.takeProfitRate) || 'not set yet'}${t ? '' : ' · not opened by the program'}`, `${usd2(pl)}`, sign(pl));
        }
        body.appendChild(el('div', 'g-hint g-live', `Live from eToro · ${hhmm(L.at, true)}${L.err ? ' (the last reading failed; trying again)' : ''}${wait.length ? ` · ${wait.length} order${wait.length === 1 ? '' : 's'} waiting for the market` : ''}`));
      } else {
        const A = P.account || {}, on = rec.filter((t) => t.status === 'open');
        body.appendChild(el('div', 'g-line', `${usd(A.value || A.equity || 0)} of virtual money. ${on.length} open, ${rec.length - on.length} waiting for the market.`));
        for (const t of rec.slice(0, 3)) row(t, t, `${t.side > 0 ? 'Bought' : 'Sold short'}${t.status === 'open' ? ` at ${px(t.entry)}` : ', waiting for the open'} · stop ${px(t.stop)} · target ${px(t.target)}`, usd(t.size));
        body.appendChild(el('div', 'g-hint g-warn', `Not live (${L.err === 'no keys' ? 'no eToro keys on this device' : L.err ? `eToro answered ${L.err}` : 'waiting for eToro'}): the VM's record of ${hhmm(P.made)}.`));
      }
      if (P.made) {
        const age = (Date.now() - Date.parse(P.made)) / 3600e3;
        if (P.mode !== 'live') body.appendChild(el('div', 'g-line g-warn', `The VM is in dry run: it sends no order (${P.why || 'the switch is off'}).`));
        if (age > 30) body.appendChild(el('div', 'g-line g-warn', `The VM has not run for ${Math.round(age)} hours: no new orders are being sent.`));
      }
      // the review's own alarms, and what it asks of Matteo, as one line each; its long report is under Trading, Log
      { const V = window.SRScreen.review(), e = V && V.entries && V.entries[V.entries.length - 1];
        if (e) { const fresh = Date.now() - Date.parse(e.date + 'T00:00:00Z') < 2 * 864e5;   // build 192: an alarm is dated and leaves Today after its next day (it stays in the Log)
          if (fresh) for (const x of (e.health || []).filter((y) => /^ALERT/.test(y)).slice(0, 2)) body.appendChild(el('div', 'g-line g-warn', `Review of ${new Date(e.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${x.replace(/^ALERT:?\s*/, '')}`));
          const asks = (e.next || []).filter((y) => /^Matteo\b/.test(y)).length;
          if (asks) { const a = body.appendChild(el('button', 'g-link g-ask', `The review of ${e.date} asks you ${asks} thing${asks === 1 ? '' : 's'}`)); a.type = 'button'; a.addEventListener('click', () => go('log')); } } }

      return true;
    };
    paint(); window.SRScreen.demoWatch(paint);
  }

  // ---- Today: the paper labs in one line each (paper only; their pages are under Trading, Labs) ----
  function labsCard(box) {
    const B = window.SRLabs && window.SRLabs.brief ? window.SRLabs.brief() : null; if (!B || !B.labs.length) return;
    const c = card(box, 'labsc', 'Paper labs', 'labs', 'no order is ever sent');
    for (const x of B.labs) {
      const b = c.appendChild(el('button', 'g-wrow g-labrow')); b.type = 'button'; b.dataset.lab = x.key;
      b.addEventListener('click', () => { window.SRLabs.pick(x.key); go('labs'); });
      b.appendChild(el('span', 'g-wrow-t', x.name));
      if (x.word) b.appendChild(el('span', 'g-labword', x.word)).dataset.verdict = x.verdict || '';
      const v = b.appendChild(el('b', 'g-wrow-g ' + (x.total > 0 ? 'up' : x.total < 0 ? 'down' : ''), `${x.pct >= 0 ? '+' : '−'}${Math.abs(x.pct).toFixed(1)}%`));
      v.title = `$${x.equity.toFixed(2)}${x.open ? ` · ${x.open} open` : ''}`;
    }
    if (B.slow) c.appendChild(el('div', 'g-hint g-warn', B.age == null ? 'No report from the VM yet.' : `The VM's last lab report is ${Math.round(B.age)} minutes old: check the lab runner.`));
  }

  // ---- Today, card 2: holdings outside the plan (no deadline), with what-if ----
  function setupCard(box, H, st) {
    const S = st.orders.filter((o) => o.kind === 'setup'); if (!S.length) return;
    const real = S.filter((o) => o.t !== 'CASH'), sells = real.filter((o) => o.side === 'sell').sort((a, b) => b.eur - a.eur), buys = real.filter((o) => o.side === 'buy'), cash = S.filter((o) => o.t === 'CASH');
    const moved = sells.reduce((x, o) => x + o.eur, 0) + cash.filter((o) => o.side === 'sell').reduce((x, o) => x + o.eur, 0), fees = real.reduce((x, o) => x + fee(o), 0);
    const c = card(box, 'setup', 'Set up your plan');
    // build 183 (Matteo: "give more space to visuals"): how much is outside the plan as a bar, the orders and fees in one line beside
    // the button that lists them
    const share = Math.max(0, Math.min(1, moved / st.total)), hd = c.appendChild(el('div', 'g-pbar-h'));
    hd.appendChild(el('b', '', `${p0(share)} outside the plan`)); hd.appendChild(el('span', 'g-muted', eur(moved)));
    const bar = c.appendChild(el('div', 'g-pbar')); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `${p0(1 - share)} in the plan, ${p0(share)} outside it`);
    bar.appendChild(el('i', 'g-pbar-in')).style.width = (100 * (1 - share)).toFixed(1) + '%';
    const row = c.appendChild(el('div', 'g-pbar-row'));
    row.appendChild(el('span', 'g-line', `${real.length} order${real.length > 1 ? 's' : ''} · fees ≈ ${eur(fees)} · no deadline`));
    const tg = row.appendChild(btn(ui.setupOpen ? 'Hide' : 'Show', '', () => { ui.setupOpen = !ui.setupOpen; SRApp.renderDraw('today'); }));
    tg.setAttribute('aria-expanded', String(ui.setupOpen));
    if (ui.setupOpen) {
      const list = c.appendChild(el('div', 'g-ords'));
      for (const o of [...sells, ...cash.filter((x) => x.side === 'sell'), ...buys, ...cash.filter((x) => x.side === 'buy')]) orderRow(list, o, st, H, 'compact');
      const own = sells.filter((o) => !o.line);
      if (own.length) {
        c.appendChild(el('div', 'g-sec', 'What if I keep…'));
        const chips = c.appendChild(el('div', 'g-chips'));
        for (const o of own) { const b = chips.appendChild(el('button', 'g-chip g-toggle', o.t)); b.type = 'button'; b.addEventListener('click', () => { const q = plan(), k = keepSet(q, H); k.add(o.t); q.keep = [...k]; savePlan(q); toast(`${o.t} kept. Orders updated.`); }); }
        c.appendChild(el('div', 'g-hint', 'Tap one and the orders are recalculated without it. Tap an order for the why and the fee. Sell first, then buy with the proceeds.'));
      }
    }
    const kept = [...st.keep].filter((t) => H.some((h) => h.ticker === t && h.value > 0));
    if (kept.length) {
      const kk = c.appendChild(el('div', 'g-keep')); kk.appendChild(el('span', 'g-muted', 'Kept outside the plan:'));
      for (const t of kept) { const b = kk.appendChild(el('button', 'g-chip g-toggle is-on', t + ' ✕')); b.type = 'button'; b.setAttribute('aria-label', `Stop keeping ${t}`); b.addEventListener('click', () => { const q = plan(), k = keepSet(q, H); k.delete(t); q.keep = [...k]; savePlan(q); toast(`${t} is back in the set-up.`); }); }
    }
  }

  // ---- Today, card 3: the levels that would change the answer ----
  function watchCard(box, H, st) {
    const rows = [];
    if (st.P && st.P.signal && sig && !sig.error) {
      const now = quote('SMH') || sig.close, lvl = sig.inn ? sig.exitAt : sig.backAt;
      rows.push(['SMH', sig.inn ? 'IN' : 'OUT', sig.inn ? 'g-in' : 'g-out', `Semis: ${sig.inn ? 'out' : 'back in'} at a Friday close ${sig.inn ? 'below' : 'above'} ${f0(lvl)}`, pct(lvl / now - 1)]);
    }
    if (st.P && st.swingOn && SRApp.swing) {
      const S = SRApp.swing();
      if (window.SRLive && window.SRLive.want) window.SRLive.want('swing', S.map((x) => SRApp.idOf(x.us)).filter(Boolean));
      for (const x of S) {
        const px = quote(x.us) || x.close, held = H.some((h) => h.value > 0 && h.ticker === x.t);
        if (x.inTrade && held) rows.push([x.us, 'SWING', 'g-watch', `${x.t}: sell after a close of ${x.us} above ${f2(x.sellAbove)} (day ${x.days + 1} of 10)`, pct(x.sellAbove / px - 1)]);
        else if (!x.inTrade && x.bear && x.buyBelow && px / x.buyBelow - 1 < 0.03) rows.push([x.us, 'SWING', 'g-watch', `${x.t}: buy signal after a close of ${x.us} below ${f2(x.buyBelow)}`, pct(x.buyBelow / px - 1)]);
      }
    }
    if (st.P && st.P.reset) rows.push([null, 'RESET', 'g-watch', `Back to target on ${nextReset()}`, '']);
    if (!rows.length) return;
    const c = card(box, 'watchc', 'What would change this');
    for (const [us, pill, cls, text, gap] of rows) {
      const r = c.appendChild(el('button', 'g-wrow')); r.type = 'button'; if (us) r.addEventListener('click', () => SR.open && SR.open(us));
      r.appendChild(el('span', 'g-pill ' + cls, pill)); r.appendChild(el('span', 'g-wrow-t', text)); r.appendChild(el('b', 'g-wrow-g', gap));
    }
  }

  // ---- Today, card 4: new money, as a slider (buys only: no sale, no tax) ----
  function moneyOrders(st, add) {
    if (!st.T || add <= 0) return [];
    const need = st.T.map((l) => Math.max(0, (st.size + add) * l.w - (st.cur[l.t] || 0))), tot = need.reduce((x, y) => x + y, 0) || 1;
    return st.T.map((l, i) => ({ side: 'buy', t: l.t, line: l, kind: 'money', eur: Math.round(add * need[i] / tot / 10) * 10, target: (st.size + add) * l.w, held: st.cur[l.t] || 0 })).filter((o) => o.eur >= 10).sort((a, b) => (a.t === 'CASH') - (b.t === 'CASH') || b.eur - a.eur);
  }
  function moneyCard(box, H, st) {
    if (!st.T) return;
    if (!ui.moneyOpen) {   // build 183: closed, one line: what it is and its button
      const c = card(box, 'money'), r = c.appendChild(el('div', 'g-pbar-row'));
      const t = r.appendChild(el('span', 'g-line')); t.appendChild(el('b', '', 'Adding money? ')); t.appendChild(el('span', 'g-muted', 'No tax.'));
      r.appendChild(btn('Try an amount', '', () => { ui.moneyOpen = true; SRApp.renderDraw('today'); })); return;
    }
    const c = card(box, 'money', 'Adding money?');
    const head = c.appendChild(el('div', 'g-slide-h')), amt = head.appendChild(el('b', 'g-slide-v', eur(ui.add)));
    const x = head.appendChild(el('button', 'g-link', 'close')); x.type = 'button'; x.addEventListener('click', () => { ui.moneyOpen = false; SRApp.renderDraw('today'); });
    const sl = c.appendChild(el('input', 'g-slider')); sl.type = 'range'; sl.min = '0'; sl.max = '3000'; sl.step = '50'; sl.value = String(ui.add); sl.setAttribute('aria-label', 'Amount to add, in euros');
    const out = c.appendChild(el('div', 'g-ords')), note = c.appendChild(el('div', 'g-hint'));
    const paint = () => {
      out.replaceChildren(); amt.textContent = eur(ui.add);
      const O = moneyOrders(st, ui.add), tot = { ...st, total: st.total + ui.add };
      for (const o of O) orderRow(out, o, tot, H, 'quiet');
      const v0 = mixVol(partsNow(H)), v1 = mixVol([...partsNow(H), ...O.map((o) => ({ sym: o.line.us || 'CASH', eur: o.eur }))]);
      note.textContent = !ui.add ? 'Move the slider.' : (v0 && v1 ? `Your portfolio's swings: ${p0(v0)} a year → ${p0(v1)}. ` : '') + 'Goes to the plan lines furthest below target. Orders under €400 pay the €1 minimum fee.';
    };
    sl.addEventListener('input', () => { ui.add = +sl.value; paint(); });
    sl.addEventListener('pointerdown', () => { ui.busy = true; }); sl.addEventListener('pointerup', () => { ui.busy = false; }); sl.addEventListener('pointercancel', () => { ui.busy = false; });
    paint();
  }

  // ---- Today ----
  dash.draw('today', (outer) => {
    const H = holdings(), st = planState(H), c0 = cfg();
    outer.replaceChildren();
    // a wide window (the Mac): what to do on the left, what the screener found on the right; one column on a phone
    const two = window.innerWidth >= 1100, box = two ? outer.appendChild(el('div', 'g-col')) : outer, right = two ? outer.appendChild(el('div', 'g-col')) : outer;
    outer.classList.toggle('g-two', two);
    hero(box, H);
    briefCard(box, H, st);   // build 193: first, what changed since the last look
    if (c0.source !== 'yahoo' && !(c0.apiKey && c0.userKey)) {
      const c = card(box, 'warn', 'Connect eToro for live prices');
      // someone new: their own eToro keys first; an account (optional) keeps them on all their phones
      if (!c0.syncToken && !c0.acct) c.appendChild(el('div', 'g-line g-muted', 'Paste your own eToro API keys (eToro: Settings → Trading → API keys; read-only is enough). Already have an account? Sign in to bring your keys and settings.'));
      const r = c.appendChild(el('div', 'g-btns'));
      r.appendChild(btn('Add eToro keys', 'primary', () => window.appOpenSettings && window.appOpenSettings('data')));
      if (!c0.syncToken && !c0.acct) r.appendChild(btn('Sign in or create account', '', () => window.appOpenSettings && window.appOpenSettings('acct')));
    }
    if (st.P && st.P.signal && !sig) loadSignal();
    window.SRToday.draw({ box, right, two, parts: parts(H, st), after: () => { verdictCard(box, H, st); watchCard(box, H, st); setupCard(box, H, st); }, end: () => moneyCard(box, H, st) });
  });

  // ---- build 208 (today.js): the parts of Today he can arrange; `line` is a part's main figure, for when it is one line ----
  const S = () => window.SRScreen || {};
  function parts(H, st) {
    return [
      { id: 'gareth', name: 'Gareth and his team', side: 'a', draw: (b) => window.SRVi && window.SRVi.card(b, card), line: () => { const D = window.SRVi && window.SRVi.line(); return D ? { t: D } : null; } },   // build 204: high on the page (Matteo, 28 Dec 2026: "make it available in the front of the app")
      { id: 'sectors', name: 'Sectors', side: 'a', draw: (b) => S().sectorsToday && S().sectorsToday(b), line: () => { const v = S().sectorsLine && S().sectorsLine(); return v ? { t: v } : null; } },   // the day's sectors at a glance, red to green; a tap opens the sector fund's chart (Matteo, 27 Nov 2026)
      { id: 'game', name: 'Your game plan', side: 'a', draw: (b) => window.SRPlan && window.SRPlan.todayBlock(b), line: () => window.SRPlan && window.SRPlan.line() },   // your limits kept or broken, your planned trades against the live price (plan.js, build 161)
      { id: 'look', name: TL('look'), side: 'a', draw: lookDeck, line: lookLine },
      { id: 'movers', name: TL('movers'), side: 'a', draw: (b) => moversBlock(b, H, st), line: () => { const h = moved(H)[0]; return h ? { t: `${h.ticker} ${pct(h.chg, 2)}`, c: h.chg > 0 ? 'up' : 'down' } : null; } },
      { id: 'demo', name: 'Demo account', side: 'b', draw: practiceCard, line: practiceLine, live: (f) => S().demoWatch && S().demoWatch(f) },
      { id: 'labs', name: 'Paper labs', side: 'b', draw: labsCard, line: () => { const B = window.SRLabs && window.SRLabs.brief ? window.SRLabs.brief() : null; return !B || !B.labs.length ? null : B.slow ? { t: 'the report is late', c: 'warn' } : { t: `${B.labs.filter((x) => x.total > 0).length} of ${B.labs.length} ahead` }; } },
      { id: 'scout', name: 'Scouted today', side: 'b', draw: scoutCard, line: () => { if (!S().load || !window.SRTA) return null; S().load(); S().loadWide(); const n = S().top(4).length; return { t: n ? `${n} buy signal${n === 1 ? '' : 's'}` : 'no buy signal' }; } }];
  }
  const moved = (H) => H.filter((h) => h.value > 0 && h.ticker !== 'CASH' && h.chg != null && Math.abs(h.chg) >= 0.00005).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg));
  function lookLine() { if (!S().deckCard || !window.SRTA) return null; S().load(); S().loadWide(); const L = S().top(5); return L.length ? { t: L.slice(0, 2).map((r) => r.sym).join(', ') + (L.length > 2 ? ` and ${L.length - 2} more` : '') } : null; }
  // the demo account in one line: an alarm first, then its day, then how many trades are open
  function practiceLine() {
    if (!S().loadPractice) return null; S().loadPractice(); const Q = S().practice() || {}, L = S().demo(), B = window.SRTrade ? window.SRTrade.brief() : null, q = S().vmSilent(), age = Q.made ? (Date.now() - Date.parse(Q.made)) / 36e5 : 0;
    if (!Q.made && !L.p) return null;
    if (q) return { t: `no sign of the VM for ${q >= 120 ? Math.round(q / 60) + ' hours' : q + ' min'}`, c: 'warn' }; if (age > 30) return { t: `the VM has not run for ${Math.round(age)} hours`, c: 'warn' }; if (Q.made && Q.mode !== 'live') return { t: 'dry run: no order is sent', c: 'warn' };
    const e = ((S().review && S().review()) || {}).entries, r = e && e[e.length - 1]; if (r && Date.now() - Date.parse(r.date + 'T00:00:00Z') < 2 * 864e5 && (r.health || []).some((y) => /^ALERT/.test(y))) return { t: 'an alarm in the review', c: 'warn' };
    if (B && B.live && B.day != null && B.dayBase > 0) return { t: `${pct(B.day / B.dayBase, 2)} today`, c: B.day > 0 ? 'up' : B.day < 0 ? 'down' : '' };
    const n = L.p ? (L.p.positions || []).length : (Q.open || []).filter((t) => t.status === 'open').length; return { t: `${n} open` };
  }

  // ---- Portfolio: now against the plan, then every holding (tap for why) ----
  function bucketBars(c, H, st) {
    const live = H.filter((h) => h.value > 0), tot = st.total || 1, now = [], tgt = [];
    let kept = 0, out = 0;
    for (const h of live) { if (st.keep.has(h.ticker)) kept += h.value; else if (!lineFor(h, st.T)) out += h.value; }
    for (const l of st.T) { now.push([l.t, (st.cur[l.t] || 0) / tot]); tgt.push([l.t, st.size * l.w / tot]); }
    now.push(['OUT', out / tot], ['KEPT', kept / tot]); tgt.push(['KEPT', kept / tot]);
    const bar = (label, segs) => {
      const r = c.appendChild(el('div', 'g-stack-row')); r.appendChild(el('span', 'g-stack-l', label));
      const b = r.appendChild(el('div', 'g-stackbar'));
      for (const [k, w] of segs) if (w > 0.004) { const s = b.appendChild(el('span')); s.style.width = w * 100 + '%'; s.style.background = COLOR[k] || '#94a3b8'; s.title = `${k} ${p0(w)}`; }
    };
    bar('Now', now); bar('Plan', tgt);
    const lg = c.appendChild(el('div', 'g-legend'));
    const seen = new Map(); for (const [k, w] of [...now, ...tgt]) seen.set(k, Math.max(seen.get(k) || 0, w));
    for (const [k, w] of seen) if (w > 0.004) { const s = lg.appendChild(el('span')); const i = s.appendChild(el('i', 'g-dot')); i.style.background = COLOR[k] || '#94a3b8'; s.appendChild(document.createTextNode(' ' + (k === 'OUT' ? 'Outside the plan' : k === 'KEPT' ? 'Kept' : k === 'CASH' ? 'Cash' : k))); }
  }
  // ---- staking on Revolut X (rewards about every day): coin amounts, euros at Revolut X's prices, the pace of the last 7 days ----
  const fq = (q) => (q == null || !isFinite(q) ? '—' : q >= 100 ? d3.format(',.2f')(q) : q >= 1 ? d3.format(',.4~f')(q) : q.toLocaleString('en-US', { maximumSignificantDigits: 3 }));
  const eurs = (x) => (x != null && x > 0 && x < 0.005 ? '<€0.01' : eurc(x));
  const rateOf = (x) => (x == null || !isFinite(x) ? '' : d3.format('.1%')(x));
  const whenOf = (t) => {
    const d = new Date(t), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), k = Math.round((day(now) - day(d)) / 864e5);
    const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return k === 0 ? 'today ' + hm : k === 1 ? 'yesterday ' + hm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  function stakeInfo(H) {
    if (!(window.SRRevx && window.SRRevx.staking)) return null;
    const q = (SRApp.config().revx || {}).qty || {};
    try { return window.SRRevx.staking((c) => { const h = (H || []).find((x) => x.ticker === c && x.tracks === c); return h && q[c] > 0 && h.value > 0 ? h.value / q[c] : null; }); } catch (e) { return null; }
  }
  function stakeLines(s, h, S) {
    const x = S && h.tracks === h.ticker ? S.coins[h.ticker] : null;
    if (!x) return;
    const qty = ((SRApp.config().revx || {}).qty || {})[h.ticker], c = h.ticker;
    if (x.auto) kv(s, 'Staking', `${fq(x.staked)} ${c} earning on auto-earn (nothing locked: it stays available to sell)${x.rate ? ` · ${x.expect ? `Revolut's rate ${rateOf(x.rate)}` : `about ${rateOf(x.rate)} at the last 7 days' pace`} a year` : ''}`);
    else kv(s, 'Staking', `${fq(x.staked)} ${c} staked${qty > 0 && x.staked > 0 ? (x.staked >= qty * 0.999 ? ' (all of it)' : ` of ${fq(qty)}`) : ''}${x.rate ? ` · about ${rateOf(x.rate)} a year at the last 7 days' pace` : ''}`);
    const firstOn = x.first ? (x.first > Date.now() ? `around ${new Date(x.first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'any day now') : 'about 20 days after buying';
    if (x.expect) kv(s, 'It pays', `about ${fq(x.perDay)} ${c} a day at that rate (${eurs(x.perDayEur)}), ${eurs(x.perDayEur * 30)} a month. First reward ${firstOn}: Cardano pays only after a delay.`);
    else kv(s, 'It pays', x.perDay > 0 ? `about ${fq(x.perDay)} ${c} a day (${eurs(x.perDayEur)}), ${eurs(x.perDayEur * 30)} a month` : 'No reward in the last 30 days yet: a new stake starts earning after a few days.');
    if (x.last) kv(s, 'Last reward', `+${fq(x.last.q)} ${c} (${eurs(x.lastEur)}), ${whenOf(x.last.t)}`);
    if (x.n30) kv(s, 'Last 30 days', `+${fq(x.d30)} ${c} (${eurs(x.d30Eur)}) in ${x.n30} payment${x.n30 === 1 ? '' : 's'}`);
    if (x.all > 0) kv(s, 'Earned so far', `+${fq(x.all)} ${c}, worth ${eurs(x.allEur)} now${x.since ? `, since ${new Date(x.since + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`);
    if (S.at) s.appendChild(el('div', 'g-hint', `Rewards read by ${S.by || 'a device'} ${whenOf(S.at)}. The yearly rate is the pace of the last 7 days on today's staked amount, before compounding.`));
  }
  // the same sheet by the ticker alone (place.js: back to it after an update, or shown on request)
  function openSheetOf(t) { const H = holdings(), h = H.find((x) => x.ticker === t); if (h) { holdingSheet(h, planState(H), H); return true; } return false; }
  function holdingSheet(h, st, H) {
    const line = st.T ? lineFor(h, st.T) : null, kept = st.keep.has(h.ticker);
    setTimeout(() => { if (sheetEl) { sheetEl.dataset.k = 'holding'; sheetEl.dataset.t = h.ticker; } }, 0);
    sheet(`${h.ticker} · ${eurc(h.value)}`, (s) => {
      s.appendChild(el('div', 'g-sheet-lead', `${nameOf(h.ticker, H) || h.name || h.ticker}${h.tracks && h.tracks !== h.ticker && !h.times ? ` (follows ${h.tracks})` : ''}`));
      if (h.times) { const n = { GOLD: 'gold', SILVER: 'silver' }[h.tracks] || h.tracks; s.appendChild(el('div', 'g-hint g-times', `${h.times}× ${n}'s move of each day. Over weeks it can differ from ${h.times}× ${n}.`)); kv(s, 'Counts as', `${eur(h.times * h.value)} of ${n} in your risk: ${h.times}× its money`); }
      kv(s, 'Share', `${p0(h.value / (st.total || 1))} of your portfolio${h.chg != null ? ` · ${pct(h.chg)} today` : ''}`);
      if (window.SRRoom) window.SRRoom.holding(s, h);
      stakeLines(s, h, stakeInfo(H));
      if (st.P) kv(s, 'In the plan', kept ? 'Kept outside the plan: the app never asks you to sell it.' : line ? `Plan line ${line.t}: target ${eur(st.size * line.w)}, you hold ${eur(st.cur[line.t] || 0)}.` : st.T && lineFor(h, allLines(st.p)) ? 'Part of the plan, but its signal is off: Today asks you to sell it.' : `Outside “${st.P.name}”: the set-up on Today would sell it. No deadline.`);
      { const t = terOf(h.ticker), K = h.value > 0 && h.ticker !== 'CASH' ? keepNow() : null, r = K && K.rows.get(h.ticker), hh = r ? K.H.find((x) => x.ticker === h.ticker) : null;
        // a coin under the whole-portfolio rule: its gain is the price times one ratio for all coins; a share with no price paid typed: what its trades cost
        const pool = !!(hh && hh.crypto && K.coinRatio != null), g = r ? (pool ? h.value * K.coinRatio : h.value - hh.paid) : gainOf(h), paidOf = r ? h.value - g : h.paid;
        if (r) {   // the year's other sales and earlier losses first, the selling fee off (tax.js): the same figures as the list's After tax
          kv(s, 'If sold', `${g >= 0 ? 'Gain' : 'Loss'} ${eurc(Math.abs(g))}${paidOf > 0 ? ` (${pct(g / paidOf)})` : ''} · fee ${eurc(r.fees)} · tax ${r.tax < -0.005 ? eurc(-r.tax) + ' back' : eurc(r.tax)} · you keep ${eurc(r.keep)}`).classList.add('g-kv-sold');
          const why = r.tax < -0.005 ? 'Selling at a loss lowers the tax already due on this year’s gains.' : r.later > 0.005 ? `The loss with its fee (${eurc(r.later)}) can be set against gains of the next 10 years.` : r.covered > 0.005 ? (r.tax < 0.005 ? 'No tax: your losses so far cover this gain.' : `Your losses so far cover ${eurc(r.covered)} of the gain.`) : '';
          if (why) s.appendChild(el('div', 'g-hint g-sold-why', why));
          if (pool) s.appendChild(el('div', 'g-hint g-sold-why g-sold-pool', 'Coins: the gain is the same share of the price whichever coin you sell (the French rule counts all your coins together).'));
          else if (hh && hh.paidFrom === 'trades') s.appendChild(el('div', 'g-hint g-sold-why g-sold-from', `The price paid (${eurc(hh.paid)}) comes from your trades in the app.`));
        } else if (g != null) kv(s, 'If sold', `${g >= 0 ? 'Gain' : 'Loss'} ${eur(Math.abs(g))} (${pct(g / h.paid)}) · tax ${eur(taxOf(h))} · you keep ${eur(h.value - taxOf(h))}`);
        else if (h.ticker !== 'CASH' && !(h.paid > 0)) kv(s, 'If sold', 'Add what you paid (Edit) to see the tax and what you keep.');
        if (t > 0) kv(s, 'Fund fee', `${d3.format('.2%')(t)} a year, about ${eur(t * h.value)}`); }
      if (h.overheated) kv(s, 'Flag', 'Overheated (weekly RSI above 70): in the tests, sector funds earned less over the next 3 months. Don\'t add.');
      const row = s.appendChild(el('div', 'g-btns'));
      if (st.P && !line) row.appendChild(btn(kept ? 'Let the plan use it' : `Keep ${h.ticker}`, 'primary', () => { const q = plan(), k = keepSet(q, H); if (kept) k.delete(h.ticker); else k.add(h.ticker); q.keep = [...k]; closeSheet(); savePlan(q); toast(kept ? `${h.ticker} is back in the set-up.` : `${h.ticker} kept.`); }));
      row.appendChild(btn('Open chart', '', () => { closeSheet(); openHolding(h); }));
    });
  }
  // ---- Portfolio in the phone design (build 148): under the large figure the gain since bought, then the split as ONE bar,
  // a piece per holding. The eight largest carry the eight colours, taken in the order the holdings are typed (so a holding
  // keeps its colour while prices move); the smaller ones are one grey piece, cash a paler one. Each row below wears its
  // piece's colour: the rows are the bar's legend. The colours and their order were checked with the dataviz validator. ----
  function gainLine(hr, H) {
    const sold = H.filter((h) => h.ticker !== 'CASH'), known = sold.filter((h) => gainOf(h) != null); if (!known.length) return;
    const g = d3.sum(known, gainOf), paid = d3.sum(known, (h) => h.paid), l = hr.appendChild(el('div', 'g-hero-gain ' + (g > 0.005 ? 'up' : g < -0.005 ? 'down' : '')));
    l.appendChild(el('span', 'g-hero-pill', pct(paid ? g / paid : 0, 1))); l.appendChild(el('span', '', `${TL('gain')} ${eurc(g, true)}${known.length < sold.length ? ` (${known.length} of ${sold.length})` : ''}`));
  }
  // after tax (build 152): what the whole portfolio would leave if sold now, and the way to "I need €…"
  function afterLine(hr, K, all, st, total) {
    if (!K) return;
    const l = hr.appendChild(el('div', 'g-hero-after'));
    if (!K.known) {
      if (!all.some((h) => h.value > 0 && h.ticker !== 'CASH')) { l.remove(); return; }
      const b = l.appendChild(el('button', 'g-after-add', `${TL('afterTax')}: add what you paid`)); b.type = 'button'; b.addEventListener('click', () => { if (window.appOpenSettings) window.appOpenSettings('holdings'); });
      return;
    }
    const t = l.appendChild(el('div', 'g-after-t')); t.appendChild(el('span', 'g-after-k', TL('afterTax'))); t.appendChild(el('b', '', eurc(total - K.all.fees - K.all.tax)));
    if (K.unknown.length) { const n = t.appendChild(el('span', 'g-after-n', `${K.known} of ${K.known + K.unknown.length}`)); n.title = `No price paid: ${K.unknown.join(', ')}. They stay at their full value.`; }
    t.title = `If you sold everything now: fees ${eurc(K.all.fees)}, tax ${eurc(K.all.tax)}`;
    const b = l.appendChild(el('button', 'g-need-b', `${TL('iNeed')} €…`)); b.type = 'button'; b.addEventListener('click', () => needSheet(all, st));
  }
  // "I need €…": type an amount, see what to sell to lose the least to tax and fees (tax.js need()). Figures only: the app never sells.
  function needSheet(all, st) {
    sheet(`${TL('iNeed')} €…`, (s) => {
      s.classList.add('g-need');
      const f = s.appendChild(el('label', 'g-need-f')); f.appendChild(el('span', '', '€'));
      const inp = f.appendChild(el('input')); inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.placeholder = '0'; inp.value = ui.need || (() => { try { return localStorage.getItem('sr.need') || ''; } catch (e) { return ''; } })();   // the amount typed last time inp.setAttribute('aria-label', 'The amount you need, in euros');
      const out = s.appendChild(el('div', 'g-need-out')); out.setAttribute('aria-live', 'polite');
      const row = (a, sub, v, vsub, cls) => { const r = out.appendChild(el('div', 'g-need-row')); const l = r.appendChild(el('div')); l.appendChild(el('b', '', a)); l.appendChild(el('span', '', sub)); const w = r.appendChild(el('div', 'g-need-v')); w.appendChild(el('b', '', v)); w.appendChild(el('span', cls || '', vsub)); return r; };
      const keptT = st.P ? st.keep : new Set();   // a holding kept outside the plan is never offered for sale
      const draw = () => {
        const x = amountOf(inp.value), K = keepNow(); out.replaceChildren();
        if (!K) return;
        if (!(x > 0)) { out.appendChild(el('div', 'g-need-say', 'Type an amount. You see what to sell to lose the least to tax and fees.')); return; }
        const N = window.SRTax.need(x, K.base, freeCash(all), K.H.filter((h) => !keptT.has(h.ticker)));
        if (!N.ok) out.appendChild(el('div', 'g-need-warn', `Not enough: your cash and these holdings leave at most ${eurc(N.max)} after tax.`));
        if (N.sells.length) {   // the answer first: how much to sell, what it costs
          const st3 = out.appendChild(el('div', 'g-need-3'));
          for (const [k, v, cls] of [[TL('sell'), eurc(N.money), ''], [TL('fees'), eurc(N.fees), ''], [TL('tax'), N.tax < -0.005 ? `+${eurc(-N.tax)}` : eurc(N.tax), N.tax < -0.005 ? 'up' : '']]) { const c = st3.appendChild(el('div')); c.appendChild(el('span', '', k)); c.appendChild(el('b', cls, v)); }
        }
        { const k = out.appendChild(el('div', 'g-need-keep')); k.appendChild(el('span', '', TL('youKeep'))); k.appendChild(el('b', '', eurc(N.keep))); }
        const say = N.tax < -0.005 ? 'Selling at a loss lowers the tax already due on this year’s gains.' : N.tax > 0.005 ? `Set ${eurc(N.tax)} aside: the tax is paid next year, with your return.` : N.sells.length && N.gain > 0.005 && N.covered > 0.005 ? 'No tax: your losses so far cover the gain.' : N.sells.some((z) => z.gain > 0.005) && N.sells.some((z) => z.gain < -0.005) ? 'No tax: the losses sold cover the gains.' : !N.sells.length ? 'Your cash covers it: nothing to sell, no tax.' : '';
        if (say) out.appendChild(el('div', 'g-need-say', say));
        { const less = N.even ? N.even.tax + N.even.fees - N.tax - N.fees : 0; if (N.ok && less > 1) out.appendChild(el('div', 'g-need-save', `${eurc(less)} less in tax and fees than selling a part of every holding.`)); }
        if (N.cash > 0.005 && N.sells.length) row(TL('cash'), 'no sale, no tax', eurc(N.cash), '');
        for (const z of N.sells) row(z.ticker === 'COINS' ? 'Coins' : z.ticker, z.ticker === 'COINS' ? 'any coin: the tax is the same whichever you sell' : z.all ? `${TL('sell')} all` : `${TL('sell')} a part of ${eurc(z.of)}`, eurc(z.value), `${z.gain >= 0 ? 'gain' : 'loss'} ${eurc(Math.abs(z.gain))}`, z.gain > 0.005 ? 'up' : z.gain < -0.005 ? 'down' : '').dataset.t = z.ticker;
        if (N.later > 0.005 && !(N.tax < -0.005)) out.appendChild(el('div', 'g-hint', `The net loss with the fees (${eurc(N.later)}) can be set against gains of the next 10 years.`));
        // what is not offered, and why
        const kept = all.filter((h) => h.value > 0 && h.ticker !== 'CASH' && keptT.has(h.ticker)).map((h) => h.ticker), coins = K.base.coinRatio != null ? [] : K.H.filter((h) => h.crypto && h.value > 0 && !keptT.has(h.ticker)).map((h) => h.ticker), blind = K.unknown.filter((t) => !keptT.has(t) && !coins.includes(t));
        const left = [kept.length ? `${kept.join(', ')} (kept)` : '', coins.length ? `${coins.join(', ')} (coins: which coin is sold does not change French tax)` : '', blind.length ? `${blind.join(', ')} (no price paid)` : ''].filter(Boolean);
        if (left.length) out.appendChild(el('div', 'g-hint g-need-left', `Left out: ${left.join(' · ')}.`));
      };
      let wait = 0; inp.addEventListener('input', () => { ui.need = inp.value; try { localStorage.setItem('sr.need', inp.value); } catch (e) { /* not kept */ } clearTimeout(wait); wait = setTimeout(draw, 120); });   // a pause in the typing, then the sum
      draw();
      s.appendChild(el('div', 'g-hint g-need-note', 'Figures only: the app never sells. An estimate at 31.4% with Revolut’s standard fee; the rules are not yet checked by an accountant.'));
      setTimeout(() => { try { inp.focus(); } catch (e) { /* not shown */ } }, 60);
    });
  }
  function pfColors(all) {
    const top = new Set(all.filter((h) => h.value > 0 && h.ticker !== 'CASH').slice().sort((a, b) => b.value - a.value).slice(0, 8).map((h) => h.ticker)), M = new Map(); let k = 0;
    for (const h of all) if (top.has(h.ticker) && !M.has(h.ticker)) M.set(h.ticker, ++k);
    return (h) => (h.ticker === 'CASH' ? 'cash' : M.get(h.ticker) || 0);
  }
  function splitBar(box, all, colorOf, st) {
    const live = all.filter((h) => h.value > 0), tot = d3.sum(live, (h) => h.value); if (!(tot > 0) || live.length < 2) return;
    const bar = box.appendChild(el('div', 'pf-split')); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Your portfolio, a piece per holding');
    const piece = (w, k, label, on) => {
      if (!(w / tot > 0.004)) return;
      const x = bar.appendChild(el(on ? 'button' : 'span', 'pf-seg')); if (on) { x.type = 'button'; x.addEventListener('click', on); }
      x.style.flexGrow = String(w / tot); x.style.setProperty('--pf-c', `var(--pf-${k})`); x.title = label; x.setAttribute('aria-label', label);
    };
    const rest = live.filter((h) => colorOf(h) === 0), cash = live.filter((h) => colorOf(h) === 'cash'), sum = (L) => d3.sum(L, (h) => h.value);
    for (const h of live) if (colorOf(h) > 0) piece(h.value, colorOf(h), `${h.ticker} ${p0(h.value / tot)}`, () => holdingSheet(h, st, all));
    if (rest.length) piece(sum(rest), 0, `${rest.length} smaller holding${rest.length === 1 ? '' : 's'} ${p0(sum(rest) / tot)}`);
    if (cash.length) piece(sum(cash), 'cash', `Cash ${p0(sum(cash) / tot)}`);
  }
  // is a holding's market open (eToro's word, asked for all the holdings at once); coins and cash say nothing
  const mkt = (h) => { if (h.ticker === 'CASH' || h.pending || !window.SRLive || !SRLive.market || !SRLive.liveOf) return null; const l = SRLive.liveOf(h); return l && !(SRLive.isCoin && SRLive.isCoin(h)) ? SRLive.market(l.id) : null; };
  if (window.SRLive && SRLive.onMarket) SRLive.onMarket(() => { const p = document.querySelector('#pfolio'); if (p && !p.closest('[hidden]')) SRApp.renderDraw('pfolio'); });
  dash.draw('pfolio', (outer) => {
    const all = holdings();
    if (window.SRLive && SRLive.marketAsk && SRLive.liveOf) SRLive.marketAsk(all.map((h) => { const l = SRLive.liveOf(h); return l && l.id; }));
    // the list's order: by value unless a word of the header line was tapped (Symbol, Value, Today)
    const sortKey = ui.pfSort || 'value', noChg = (h) => h.chg == null || h.ticker === 'CASH';
    // After tax (the switch above the list): the value column is what selling the holding alone would leave, the last one its tax
    const K = keepNow(), after = !!(ui.pfAfter && K && K.known), kr = (h) => (after ? K.rows.get(h.ticker) : null) || null;
    const val = (h) => (kr(h) ? kr(h).keep : h.value), noTax = (h) => !kr(h), taxV = (h) => (kr(h) ? kr(h).tax : 0);
    const ORD = { value: (a, b) => val(b) - val(a), valueLo: (a, b) => val(a) - val(b), az: (a, b) => a.ticker.localeCompare(b.ticker), za: (a, b) => b.ticker.localeCompare(a.ticker),
      day: after ? (a, b) => noTax(a) - noTax(b) || taxV(b) - taxV(a) : (a, b) => noChg(a) - noChg(b) || (noChg(a) ? 0 : b.chg - a.chg), dayLo: after ? (a, b) => noTax(a) - noTax(b) || taxV(a) - taxV(b) : (a, b) => noChg(a) - noChg(b) || (noChg(a) ? 0 : a.chg - b.chg) };
    const H = all.filter((h) => h.value > 0).sort(ORD[sortKey] || ORD.value), T = totals(H), st = planState(all), colorOf = pfColors(all);
    outer.replaceChildren();
    // a wide window (the Mac): the total and the plan on the left, every holding on the right; one column on a phone
    const two = window.innerWidth >= 1100, box = two ? outer.appendChild(el('div', 'g-col')) : outer, right = two ? outer.appendChild(el('div', 'g-col')) : outer;
    outer.classList.toggle('g-two', two);
    { const hr = hero(box, H); gainLine(hr, H); afterLine(hr, K, all, st, T.total); }
    splitBar(box, all, colorOf, st);
    if (window.SRChecks) window.SRChecks.tiles(box, all);   // builds 195 and 196: same bets, the worst fall of today's mix, what was sold; a tap opens each
    // against the plan, and the tax so far: beside the list on a wide window, AFTER it on a phone (the holdings come first)
    const cards = (box) => {
    if (st.T && st.size > 0) {
      const c = card(box, 'mix', 'Allocation vs plan');
      bucketBars(c, all, st);
      const v0 = mixVol(partsNow(all)), v1 = mixVol(partsPlan(all, st)), vs = mixVol([{ sym: 'SPY', eur: 1 }]);
      if (v0 && vs) c.appendChild(el('div', 'g-line g-vol', `Volatility (past year): ${p0(v0)} now${v1 ? ` · ${p0(v1)} on plan` : ''} · ${p0(vs)} for the S&P 500.`));
    }
    // the tax so far this year and if everything were sold now (live), from tax.js; tap for the Taxes tab
    { const T = K ? K.S : null;
      if (T) { const c = card(box, 'tax'); const both = T.comb ? T.comb.tax : T.R.due.tax, all = T.combAll ? T.combAll.tax : T.R.all.tax;
        // build 183: one line, the card itself opens the Taxes tab (its button only repeated the tab's name)
        const r = c.appendChild(el('button', 'g-taxrow')); r.type = 'button'; r.addEventListener('click', () => go('taxes')); r.setAttribute('aria-label', `${TL('taxes')}: tax for ${T.y} so far ${eurc(both)}, if you sold everything now ${eurc(all)}`);
        r.appendChild(el('span', 'g-line', `Tax for ${T.y} so far: ${eurc(both)}${T.comb ? ' (Revolut and eToro)' : ''} · if you sold everything now: ${eurc(all)}`)); r.appendChild(el('b', 'g-taxrow-go', '›')); } }
    };
    if (two) cards(box);
    const toolbar = right.appendChild(el('div', 'g-holdings-head'));
    toolbar.appendChild(el('h2', '', TL('holdings')));
    if (K && K.known) {   // Value | After tax: one tap turns the whole list
      const sw = toolbar.appendChild(el('div', 'pf-view')); sw.setAttribute('role', 'group'); toolbar.classList.add('has-view'); sw.setAttribute('aria-label', 'Show each holding at its value or after tax');
      for (const [label, on] of [[TL('value'), false], [TL('afterTax'), true]]) { const b = sw.appendChild(el('button', 'pf-view-b' + (after === on ? ' is-on' : ''), label)); b.type = 'button'; b.setAttribute('aria-pressed', String(after === on)); b.addEventListener('click', () => { ui.pfAfter = on; SRApp.renderDraw('pfolio'); }); }
    }
    toolbar.appendChild(btn(TL('edit'), 'pf-edit', () => { if (window.appOpenSettings) window.appOpenSettings('holdings'); })).setAttribute('aria-label', 'Edit holdings');
    if (H.length) {   // Symbol · Value · Today: a tap sorts by it, a second tap turns it round, a third goes back to the largest first
      const hd = right.appendChild(el('div', 'pf-head')); hd.setAttribute('role', 'group'); hd.setAttribute('aria-label', 'Sort the holdings');
      for (const [label, cls, first, second] of [[TL('symbol'), 'pf-th-a', 'az', 'za'], [after ? TL('afterTax') : TL('value'), 'pf-th-v', 'value', 'valueLo'], [after ? TL('tax') : TL('today'), 'pf-th-c', 'day', 'dayLo']]) {
        const on = sortKey === first ? 1 : sortKey === second ? 2 : 0, hb = hd.appendChild(el('button', 'pf-th ' + cls + (on ? ' is-on' : ''))); hb.type = 'button'; hb.dataset.sort = first; hb.setAttribute('aria-pressed', String(!!on));
        hb.appendChild(el('span', '', label)); if (on) hb.appendChild(el('i', '', (first === 'az') === (on === 1) ? '▴' : '▾'));
        hb.addEventListener('click', () => { ui.pfSort = on === 1 ? second : on === 2 ? 'value' : first; SRApp.renderDraw('pfolio'); });
      }
    }
    const costs = () => { const funds = H.filter((h) => terOf(h.ticker) > 0), fv = d3.sum(funds, (h) => h.value), terE = d3.sum(funds, (h) => h.value * terOf(h.ticker)), sold = H.filter((h) => h.ticker !== 'CASH'), known = sold.filter((h) => gainOf(h) != null), g = d3.sum(known, gainOf);
      const c = SRApp.disclosure(box, 'portfolio-costs', 'Costs and tax');
      if (fv > 0) c.appendChild(el('div', 'g-line', `Fund fees: ${eur(terE)} a year (${d3.format('.2%')(terE / fv)}), inside their prices.`));
      if (K && K.known) c.appendChild(el('div', 'g-line', `If sold today: ${K.all.tax > 0.005 ? `${eur(K.all.tax)} more tax` : K.all.tax < -0.005 ? `${eur(-K.all.tax)} less tax` : 'no more tax'} on ${K.all.gain >= 0 ? `${eur(K.all.gain)} of gains` : `a loss of ${eur(-K.all.gain)}`}, after ${eur(K.all.fees)} of selling fees${K.unknown.length ? ` (${K.known} of ${K.known + K.unknown.length} holdings)` : ''}.`));
      else if (known.length) c.appendChild(el('div', 'g-line', `If sold today: ${g > 0 ? `${eur(TAX * g)} tax on ${eur(g)} of gains` : 'no tax'}${known.length < sold.length ? ` (${known.length} of ${sold.length} holdings)` : ''}.`));
      else if (sold.some((h) => h.paid > 0)) c.appendChild(el('div', 'g-hint', 'Tax needs a live value and an amount paid.'));
      else c.appendChild(el('div', 'g-hint', 'Add what you paid in Settings to see estimated tax.')); };
    if (two) costs();
    // grouped by account when the holdings name them ("Investments:", "Revolut X:"), in the order they are typed, each with its live total
    // with no group lines, coins held as such go under Revolut X and everything else under Investments (as in Revolut)
    const named = all.some((h) => h.account), coin = (h) => !!(window.SRLive && SRLive.isCoin && SRLive.isCoin(h));
    const acc = (h) => named ? h.account || 'Other' : coin(h) ? 'Revolut X' : 'Investments';
    const order = named ? [...new Set(all.map(acc))] : ['Investments', 'Revolut X'];
    const groups = order.map((a) => ({ key: a, name: a, H: H.filter((h) => acc(h) === a) })).filter((g) => g.H.length);
    const S0 = stakeInfo(H);
    if (groups.length === 1 && !named) groups[0].name = '';
    for (const g of groups) {
    const list = right.appendChild(el('div', 'g-list'));
    if (g.name) {
      const sum = d3.sum(g.H, (h) => h.value), withChg = g.H.filter((h) => h.chg != null), was = d3.sum(withChg, (h) => h.value / (1 + h.chg)), now = d3.sum(withChg, (h) => h.value), d = now - was;
      const head = list.appendChild(el('div', 'g-group-h'));
      const l = head.appendChild(el('div')); l.appendChild(el('b', '', g.name)); const all$ = d3.sum(H, (h) => h.value); l.appendChild(el('span', 'g-muted', all$ ? ` ${p0(sum / all$)}` : ''));
      const v = head.appendChild(el('div', 'g-group-v')), GA = after ? (() => { const tk = new Set(g.H.map((h) => h.ticker)); try { return window.SRTax.afterTax(K.H.filter((h) => tk.has(h.ticker)), K.base); } catch (e) { return null; } })() : null;
      if (GA) { v.appendChild(el('b', '', eurc(sum - GA.all.fees - GA.all.tax))); v.appendChild(el('span', 'g-row-c pf-tax ' + (GA.all.tax < -0.005 ? 'up' : ''), GA.known ? (GA.all.tax < -0.005 ? `+${eurc(-GA.all.tax)}` : eurc(GA.all.tax)) : '')); }
      else {
      v.appendChild(el('b', '', eurc(sum)));
      { const gc = v.appendChild(el('span', 'g-row-c ' + (d > 0.005 ? 'up' : d < -0.005 ? 'down' : ''), withChg.length ? pct(was ? d / was : 0, 2) : 'not live')); if (withChg.length) gc.title = `${eurc(d, true)} today`; }
      }
      // the coins' staking, under their group's total: what it pays a day and a month, the yearly rate, the last reward
      const S = g.H.some((h) => S0 && S0.coins[h.ticker] && h.tracks === h.ticker) ? S0 : null;
      if (S && S.perDayEur > 0) {
        const n = list.appendChild(el('div', 'g-group-note'));
        n.textContent = `Staking pays about ${eurs(S.perDayEur)} a day (${eurs(S.perDayEur * 30)} a month)${S.rate ? `, about ${rateOf(S.rate)} a year` : ''}${S.allEur > 0 ? ` · earned so far ${eurs(S.allEur)}` : ''}${S.last ? ` · last reward ${whenOf(S.last.t)} (${S.last.c})` : ''}`;
      } else if (S) list.appendChild(el('div', 'g-group-note', 'Staked on Revolut X: the rewards show here once a device has read them.'));
    }
    for (const h of g.H) {
      const r = list.appendChild(el('button', 'g-row pf-row' + (ui.pfOpen === h.ticker ? ' is-open' : ''))); r.type = 'button'; r.style.setProperty('--pf-c', `var(--pf-${colorOf(h)})`);
      r.addEventListener('click', () => { holdingSheet(h, st, all); ui.pfOpen = h.ticker; r.classList.add('is-open'); });
      { const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null, lg = window.SRLogo ? window.SRLogo.logo(l ? l.id : 0, h.ticker, 34) : null; if (lg) { r.appendChild(lg); r.classList.add('has-logo'); } }
      const a = r.appendChild(el('div', 'g-row-a'));
      a.appendChild(el('b', '', h.ticker));
      const tags = a.appendChild(el('div', 'g-row-tags'));
      { const nm = NAME[h.ticker] || h.name || (h.tracks !== h.ticker ? 'follows ' + h.tracks : ''); a.appendChild(el('span', 'g-muted g-row-n', [T.total ? p0(h.value / T.total) : '', nm].filter(Boolean).join(' · '))); }
      const v = r.appendChild(el('div', 'g-row-v'));
      if (after) {   // what selling this holding alone would leave, and its tax (a loss that lowers the year's tax reads "back")
        const k = kr(h), cash = h.ticker === 'CASH';
        v.appendChild(el('b', k || cash ? '' : 'pf-nokeep', k ? eurc(k.keep) : cash ? eurc(h.value) : '—'));
        v.appendChild(el('span', 'g-row-c pf-tax ' + (k && k.tax < -0.005 ? 'up' : ''), k ? (k.tax < -0.005 ? `+${eurc(-k.tax)}` : eurc(k.tax)) : ''));
        if (!k && !cash) { const n = a.querySelector('.g-row-n'); n.textContent = 'no price paid'; n.classList.add('pf-why'); }
        r.dataset.keep = k ? k.keep.toFixed(2) : '';
      } else {
      v.appendChild(el('b', '', eurc(h.value)));
      v.appendChild(el('span', 'g-row-c ' + (h.chg >= 0.00005 ? 'up' : h.chg <= -0.00005 ? 'down' : ''), h.ticker === 'CASH' ? '' : h.chg == null ? (h.live ? '' : 'not live') : pct(h.chg, 2)));
      }
      if (h.ticker === 'CASH') { const res = d3.sum(all.filter((x) => x.pendingEur > 0 && acc(x) === g.key), (x) => x.pendingEur); if (res > 0) a.querySelector('.g-row-n').textContent = `Revolut cash · ${eurc(res)} reserved for your order, ${eurc(h.value - res)} free`; }
      if (h.overheated) tags.appendChild(el('span', 'g-chip g-chip-hot', 'Overheated'));
      if (st.P && h.ticker !== 'CASH') {   // only what asks for attention. Whether a holding is in the plan or outside it is said in its sheet and under Plan (the mix, build 149)
        if (st.keep.has(h.ticker)) tags.appendChild(el('span', 'g-chip', 'Kept'));
        else if (!(st.T ? lineFor(h, st.T) : planTickers(st.p).has(h.ticker)) && st.T && lineFor(h, allLines(st.p))) tags.appendChild(el('span', 'g-chip g-chip-hot', 'Signal: sell'));
      }
      { const x = S0 && h.tracks === h.ticker ? S0.coins[h.ticker] : null; if (x && (x.staked > 0 || x.n30)) tags.appendChild(el('span', 'g-chip g-chip-stake', x.rate ? `Staking ${rateOf(x.rate)}` : 'Staked')); }
      { const M = mkt(h); if (M) { const t = M.delisted ? 'Delisted' : M.tradable === false ? 'Not tradable now' : M.open === false ? 'Market closed' : ''; if (t) tags.appendChild(el('span', 'g-chip g-chip-shut', t)); } }
    }
    // orders not filled yet: shown under their account, not counted (their money is in the cash above)
    for (const h of all.filter((x) => x.pendingEur > 0 && acc(x) === g.key)) {
      const r = list.appendChild(el('div', 'g-row pf-row g-row-pending')); r.style.setProperty('--pf-c', 'transparent');
      { const lg = window.SRLogo ? window.SRLogo.logo(0, h.ticker, 34) : null; if (lg) { r.appendChild(lg); r.classList.add('has-logo'); } }
      const a = r.appendChild(el('div', 'g-row-a')); a.appendChild(el('b', '', h.ticker)); a.appendChild(el('div', 'g-row-tags')).appendChild(el('span', 'g-chip', 'Order pending')); a.appendChild(el('span', 'g-muted g-row-n', 'Paid from your cash, not counted twice'));
      const v = r.appendChild(el('div', 'g-row-v')); v.appendChild(el('b', '', eurc(h.pendingEur))); v.appendChild(el('span', 'g-row-c', ''));
    }
    }
    if (!H.length) right.appendChild(el('div', 'g-line g-muted', 'No holdings yet.'));
    if (!two) { cards(box); costs(); }
  });

  // ---- Plan: three choices with the same three numbers, then your switches ----
  dash.draw('plan', (outer) => {
    const p = plan(), H = holdings(), st = planState(H);
    outer.replaceChildren();
    // a wide window (the Mac): the choice on the left, what it means for you on the right; one column on a phone
    const two = window.innerWidth >= 1100, box = two ? outer.appendChild(el('div', 'g-col')) : outer, right = two ? outer.appendChild(el('div', 'g-col')) : outer;
    outer.classList.toggle('g-two', two);
    box.appendChild(el('h2', 'g-h2', 'Your plan'));
    box.appendChild(el('p', 'g-muted g-sub', 'Historical results, 2000–2026, after fees and French tax.'));
    const grid = box.appendChild(el('div', 'g-plans'));
    const opt = (id, name, line, k) => {
      const b = grid.appendChild(el('button', 'g-plan' + (p.id === id ? ' is-on' : ''))); b.type = 'button'; b.setAttribute('aria-pressed', String(p.id === id));
      const h = b.appendChild(el('div', 'g-plan-h')); h.appendChild(el('b', '', name)); if (p.id === id) h.appendChild(el('span', 'g-pill g-in', 'Selected'));
      b.appendChild(el('div', 'g-plan-l', line));
      const s = k && study(k);
      if (s) {
        const n = b.appendChild(el('div', 'g-plan-n'));
        for (const [v, lab] of [[pct(s.cagr_tax != null ? s.cagr_tax : s.cagr), 'a year after tax'], [pct(s.max_dd, 0), 'worst drop'], [s.orders != null ? f0(s.orders) : '—', 'orders a year']]) { const d = n.appendChild(el('div')); d.appendChild(el('b', '', v)); d.appendChild(el('span', '', lab)); }
      }
      b.addEventListener('click', () => { const q = plan(); q.id = id; savePlan(q); if (id === 'smh') loadSignal(); });
    };
    for (const id of ['smh', 'core', 'spx']) opt(id, PLANS[id].name, PLANS[id].line, PLANS[id].study);
    opt(null, 'No plan', 'Just track my holdings and the market.', null);
    box.appendChild(el('p', 'g-muted g-sub', 'Past results do not predict returns.'));
    { const key = (PLANS[p.id] || PLANS.spx).study, start = st.P ? st.size : st.total, add = [0, 200, 500, 1000].includes(p.monthly) ? p.monthly : 0;
      const oc = card(right, 'range', '5- and 10-year outcomes'), ch = oc.appendChild(el('div', 'g-chips'));
      for (const a of [0, 200, 500, 1000]) { const b = ch.appendChild(el('button', 'g-chip g-toggle' + (a === add ? ' is-on' : ''), a ? `+${eur(a)}/month` : 'Nothing added')); b.type = 'button'; b.setAttribute('aria-pressed', String(a === add)); b.addEventListener('click', () => { const q = plan(); q.monthly = a; savePlan(q); }); }
      oc.insertBefore(el('p', 'g-hint g-outcome-plan', (PLANS[p.id] || PLANS.spx).name), ch);
      const O = start > 0 || add > 0 ? outcomes(key, start, add) : null;
      if (O) {
        for (const y of [5, 10]) {
          const row = oc.appendChild(el('div', 'g-outcome')), o = O[y], lo = eur(o.putLow), hi = eur(o.putHigh);
          row.appendChild(el('h3', '', `${y} years`));
          const nums = row.appendChild(el('div', 'g-outcome-values'));
          for (const [label, v] of [['Low', o.bad], ['Typical', o.mid], ['High', o.good]]) {
            const cell = nums.appendChild(el('div'));
            cell.appendChild(el('span', 'g-muted', label)); cell.appendChild(el('b', '', eur(v)));
          }
          row.appendChild(el('p', 'g-hint', `Contributed: ${lo === hi ? lo : `${lo}–${hi}`}`));
        }
        const d = SRApp.disclosure(oc, 'plan-outcome-method', 'How this was tested');
        d.appendChild(el('p', 'g-hint', 'Every 5- and 10-year stretch of 2000–2026, after 0.35% per order and 31.4% French tax. Low: 1 in 10 stretches did worse. The stretches overlap. Actual losses can be worse.'));
      }
      else oc.appendChild(el('div', 'g-hint', 'Add amounts to your holdings in Settings, or money each month.')); }
    if (!st.P) return;
    const PT = planTickers(p), keep = keepSet(p, H), own = H.filter((h) => h.value > 0 && !PT.has(h.ticker));
    if (own.length) {
      const kc = card(right, 'keepc', 'Keep outside the plan');
      kc.appendChild(el('div', 'g-line g-muted', 'Select holdings to leave out of the plan setup.'));
      const chips = kc.appendChild(el('div', 'g-chips'));
      for (const h of own) {
        const on = keep.has(h.ticker), b = chips.appendChild(el('button', 'g-chip g-toggle' + (on ? ' is-on' : ''), (on ? '✓ ' : '') + h.ticker)); b.type = 'button';
        b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => { const q = plan(), k = keepSet(q, H); if (k.has(h.ticker)) k.delete(h.ticker); else k.add(h.ticker); q.keep = [...k]; savePlan(q); });
      }
    }
    if (p.id !== 'spx') {
      const sc = card(right, 'swingc', 'Swing trades'), on = p.swing !== false;
      sc.appendChild(el('div', 'g-line g-muted', 'Optional. Buys sharp drops in a downtrend with the cash waiting for semis, for a few days. In the audit it added 0 to 1.5 points a year after fees and tax, and only when traded at the 09:00 open.'));
      const b = sc.appendChild(el('button', 'g-switch' + (on ? ' is-on' : ''), on ? 'On: swing signals count on Today' : 'Off: plan signals only')); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on));
      b.addEventListener('click', () => { const q = plan(); q.swing = !on; savePlan(q); });
    }
    const tc = card(right, 'hold', `What to hold · ${eur(st.size)}`);
    if (p.id === 'smh') tc.appendChild(el('div', 'g-line g-muted', st.inn == null ? 'Checking the semis signal…' : st.inn ? 'Semis are IN: that half sits in SEC0.' : st.swing ? 'Semis are OUT, but a swing trade in SEC0 is on.' : 'Semis are OUT: that half waits in cash.'));
    if (st.T) {
      const t = tc.appendChild(el('table', 'g-table'));
      t.innerHTML = '<thead><tr><th>Revolut</th><th></th><th class="num">Target</th><th class="num">You hold</th></tr></thead>';
      const tb = t.appendChild(el('tbody'));
      for (const x of st.T) {
        const tr = tb.appendChild(el('tr'));
        tr.appendChild(el('td', '', x.t === 'CASH' ? 'Cash' : x.t)).style.fontWeight = '600';
        tr.appendChild(el('td', 'g-muted', x.name));
        tr.appendChild(el('td', 'num', eur(st.size * x.w)));
        tr.appendChild(el('td', 'num', eur(st.cur[x.t] || 0)));
      }
    }
    tc.appendChild(el('div', 'g-hint', st.P.risk));
  });

  // live: Today and Portfolio follow the prices (every 10 s while open); the semis signal every 30 minutes
  setInterval(() => { if (document.hidden || ui.busy) return; SRApp.renderDraw('today'); SRApp.renderDraw('pfolio'); }, 10000);
  setInterval(() => { if (!document.hidden && plan().id === 'smh') loadSignal(); }, 5 * 60000);
  SRApp.onChange(() => { if (plan().id === 'smh') { if (window.SRLive && window.SRLive.want) window.SRLive.want('guide', [SMH_ID]); loadSignal(); } });
  window.SRGuide = { PLANS, holdings, openSheetOf, closeSheet, planState: () => planState(holdings()), swingOrders: () => { const H = holdings(); return swingOrders(H, planState(H)); }, signal: () => sig, computeSignal, weekEnd };
})();
