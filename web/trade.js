// The Trading tab: the eToro demo account as a trading desk. Everything on it is read from eToro every 5 seconds (positions,
// running result, orders, closed trades); the VM's record adds what eToro does not know: which rule opened a trade, the money
// it risked, the stop the program watches, what was skipped and why, and the daily review. Nothing here can place an order.
(function () {
  'use strict';
  const S = () => window.SRScreen;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const usd = (x) => (x < 0 ? '−$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');
  const usd2 = (x) => (x < 0 ? '−$' : '+$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pc = (x, d) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(d == null ? 2 : d) + '%';
  const px = (x) => (!(x > 0) ? '–' : x >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : x >= 100 ? x.toFixed(2) : x >= 1 ? x.toFixed(3) : x.toFixed(5));
  const sign = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
  const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const span = (ms) => { const h = ms / 3600e3; return h < 1 ? Math.max(1, Math.round(ms / 60e3)) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' days'; };
  const ARM = { buy: 'Nightly buys', short: 'Nightly shorts', 'fast-buy': 'Fast buys (1-hour)', 'fast-short': 'Fast shorts (1-hour)', core: 'Trend core (SPY, QQQ)', hand: 'Opened by hand' };   // core: build 187 (the program's version 7)
  const FASTCLS = { 27: 'Indices', 28: 'Indices', 29: 'Indices', 32: 'Indices', 30: 'Indices', 31: 'Indices', 36: 'Indices', 18: 'Commodity', 19: 'Commodity', 17: 'Commodity', 1: 'Forex', 2: 'Forex', 5: 'Forex', 6: 'Forex', 4: 'Forex', 7: 'Forex' };
  const FASTSYM = { 27: 'SPX500', 28: 'NSDQ100', 29: 'DJ30', 32: 'GER40', 30: 'UK100', 31: 'FRA40', 36: 'JPN225', 18: 'GOLD', 19: 'SILVER', 17: 'OIL', 1: 'EURUSD', 2: 'GBPUSD', 5: 'USDJPY', 6: 'USDCHF', 4: 'USDCAD', 7: 'AUDUSD' };
  const ui = { range: 'all', arm: 'all', sort: 'pl', tf: '60', style: 'candles', bench: false, ndx: false, histAll: false, open: {} };
  // a fold that stays as it was left: every reading of eToro (5 s) draws the parts again
  const fold = (box, key, cls, title, def) => { const d = box.appendChild(el('details', cls)); d.open = key in ui.open ? ui.open[key] : !!def; d.appendChild(el('summary', '', title)); d.addEventListener('toggle', () => { ui.open[key] = d.open; }); return d; };
  try { const k = JSON.parse(localStorage.getItem('sr.pfChart') || '{}'); if (['1', '5', '15', '30', '60', '240', '1440'].includes(k.tf)) ui.tf = k.tf; if (k.style === 'line') ui.style = 'line'; ui.bench = !!k.bench; ui.ndx = !!k.ndx; } catch (e) { /* defaults */ }
  const keepUi = () => { try { localStorage.setItem('sr.pfChart', JSON.stringify({ tf: ui.tf, style: ui.style, bench: ui.bench, ndx: ui.ndx })); } catch (e) { /* not kept */ } };
  // the account's value between two readings of eToro (every 5 s), moved with each price eToro pushes for the open positions: minute by minute extremes kept in memory
  const liveMin = new Map(); let liveA = null, liveOff = null;
  // a lone bad reading of the account (its value off by more than a fifth from both neighbours, which agree within 5%) is left out
  const loneOut = (C) => C.filter((p, i) => { const a = C[i - 1], b = C[i + 1]; if (!a || !b) return true; const ra = p[1] / a[1] - 1, rb = p[1] / b[1] - 1; return !(Math.abs(ra) > 0.2 && Math.abs(rb) > 0.2 && ra * rb > 0 && Math.abs(a[1] / b[1] - 1) < 0.05); });

  // ---- what eToro says of the open positions' assets, read once every 5 minutes: the day's change with the price it was read at
  //      (which gives the last close), the sector and the exchange ----
  const pf = { at: 0, key: '', m: new Map(), busy: false };
  function posFacts(ids) {
    const key = [...new Set(ids)].filter((x) => x > 0).sort((a, b) => a - b).join(',');
    if (!key || pf.busy || !window.SRApp || !SRApp.etoroGet || (key === pf.key && Date.now() - pf.at < 300000)) return;
    pf.busy = true;
    SRApp.etoroGet(`/api/v1/market-data/search?fields=instrumentId,dailyPriceChange,currentRate,sector,internalExchangeName,internalAssetClassName&instrumentId=${key}&pageSize=100`, 2)
      .then((r) => { if (!r || r.status !== 200) return; const j = JSON.parse(r.body);
        const facts = new Map();
        for (const it of j.items || []) {
          const d = it.dailyPriceChange == null || it.dailyPriceChange === '' ? NaN : Number(it.dailyPriceChange), c = Number(it.currentRate);
          facts.set(+it.instrumentId, { close: Number.isFinite(c) && c > 0 && Number.isFinite(d) && d > -100 ? c / (1 + d / 100) : null, sec: it.sector || null, ex: it.internalExchangeName || '', cls: it.internalAssetClassName || '' });
        }
        pf.m = facts;
        pf.key = key; pf.at = Date.now(); })
      .catch(() => { /* asked again at the next reading */ }).finally(() => { pf.busy = false; });
  }
  // where an asset is listed: its country and currency (indices and currency pairs by their name)
  const EXC = [[/nasdaq iceland/i, 'Iceland', 'ISK'], [/nasdaq tallinn/i, 'Estonia', 'EUR'], [/nasdaq vilnius/i, 'Lithuania', 'EUR'], [/nasdaq riga/i, 'Latvia', 'EUR'],
    [/lse/i, 'UK', 'GBP'], [/frankfurt|^fra$|xetra/i, 'Germany', 'EUR'], [/paris/i, 'France', 'EUR'],
    [/madrid/i, 'Spain', 'EUR'], [/italiana/i, 'Italy', 'EUR'], [/six/i, 'Switzerland', 'CHF'], [/tyo|tokyo/i, 'Japan', 'JPY'], [/oslo/i, 'Norway', 'NOK'], [/stockholm/i, 'Sweden', 'SEK'], [/copenhagen/i, 'Denmark', 'DKK'], [/helsinki/i, 'Finland', 'EUR'],
    [/toronto|tsx/i, 'Canada', 'CAD'], [/hong kong/i, 'Hong Kong', 'HKD'], [/lisbon/i, 'Portugal', 'EUR'], [/brussels/i, 'Belgium', 'EUR'], [/amsterdam/i, 'Netherlands', 'EUR'], [/sydney/i, 'Australia', 'AUD'], [/vienna/i, 'Austria', 'EUR'], [/dublin/i, 'Ireland', 'EUR'],
    [/tadawul/i, 'Saudi Arabia', 'SAR'], [/dubai|abu dhabi/i, 'UAE', 'AED'], [/warsaw/i, 'Poland', 'PLN'], [/prague/i, 'Czechia', 'CZK'], [/budapest/i, 'Hungary', 'HUF'], [/shenz?hen|shanghai/i, 'China', 'CNY'], [/india/i, 'India', 'INR'], [/singapore/i, 'Singapore', 'SGD'], [/korea/i, 'Korea', 'KRW'], [/taiwan/i, 'Taiwan', 'TWD'], [/tel aviv/i, 'Israel', 'ILS'],
    [/nasdaq|nyse|otc|chicago|cboe|cme|regular trading|texas/i, 'US', 'USD']];
  const IDX = { SPX500: ['US', 'USD'], NSDQ100: ['US', 'USD'], DJ30: ['US', 'USD'], US2000: ['US', 'USD'], GER40: ['Germany', 'EUR'], UK100: ['UK', 'GBP'], FRA40: ['France', 'EUR'], JPN225: ['Japan', 'JPY'], AUS200: ['Australia', 'AUD'], HKG50: ['Hong Kong', 'HKD'], EUSTX50: ['Euro area', 'EUR'], ESP35: ['Spain', 'EUR'], ITA40: ['Italy', 'EUR'], CHINA50: ['China', 'CNY'] };
  function placeOf(p) {   // [country, [[currency, sign], ...]]
    const f = pf.m.get(p.id) || {}, sym = String(p.sym || '').toUpperCase().replace(/\..*$/, '');
    if (p.cls === 'Forex' || /^FX$/i.test(f.ex) || /currenc/i.test(f.cls)) return /^[A-Z]{6}$/.test(sym) ? ['Currencies', [[sym.slice(0, 3), 1], [sym.slice(3), -1]]] : ['Currencies', [['Unknown', 1]]];
    if (IDX[sym]) return [IDX[sym][0], [[IDX[sym][1], 1]]];
    if (/crypto|digital/i.test(p.cls + ' ' + f.ex + ' ' + f.cls)) return ['Crypto', [['USD', 1]]];
    if (/commod/i.test(p.cls + ' ' + f.ex + ' ' + f.cls)) return ['World', [['USD', 1]]];
    for (const [re, c, cur] of EXC) if (re.test(f.ex || '')) return [c, [[cur, 1]]];
    const suf = /\.([A-Z]+)$/.exec(String(p.sym || '').toUpperCase()), BY = { L: ['UK', 'GBP'], DE: ['Germany', 'EUR'], PA: ['France', 'EUR'], MI: ['Italy', 'EUR'], MC: ['Spain', 'EUR'], AS: ['Netherlands', 'EUR'], SW: ['Switzerland', 'CHF'], ZU: ['Switzerland', 'CHF'], T: ['Japan', 'JPY'], HK: ['Hong Kong', 'HKD'], OL: ['Norway', 'NOK'], ST: ['Sweden', 'SEK'], CO: ['Denmark', 'DKK'] };
    if (suf && BY[suf[1]]) return [BY[suf[1]][0], [[BY[suf[1]][1], 1]]];
    return ['Unknown', [['Unknown', 1]]];
  }
  // how much the open positions move together: daily moves of the last 60 sessions, from the charts already on the phone (no read)
  const cor = { key: '', at: 0, pairs: [], total: 0, busy: false };
  const corrKey = (p) => [p.id, p.side, p.o.positionID, p.o.orderID].join(':');
  function corrSoon(pos, key) {
    if (cor.busy || pos.length < 2 || !window.SRLive || !SRLive.kept || (key === cor.key && Date.now() - cor.at < 600000)) return;
    cor.busy = true;
    Promise.all(pos.map((p) => SRLive.kept(p.id, 'OneDay').catch(() => null))).then((ks) => {
      const ret = ks.map((k) => {
        const m = new Map(); if (!k || !k.rows) return m;
        const r = k.rows.slice(-61);
        for (let i = 1; i < r.length; i++) if (r[i - 1].close > 0 && r[i].close > 0 && Number.isFinite(r[i].t)) m.set(new Date(r[i].t).toISOString().slice(0, 10), r[i].close / r[i - 1].close - 1);
        return m;
      });
      const pairs = []; let total = 0;
      for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
        if (pos[i].id === pos[j].id) continue;
        total++;
        const a = [], b = []; for (const [d, x] of ret[i]) if (ret[j].has(d)) { a.push(x); b.push(ret[j].get(d)); } if (a.length < 30) continue;
        const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; let sab = 0, saa = 0, sbb = 0; for (let k = 0; k < a.length; k++) { sab += (a[k] - ma) * (b[k] - mb); saa += (a[k] - ma) ** 2; sbb += (b[k] - mb) ** 2; }
        if (saa > 0 && sbb > 0) pairs.push({ i, j, s: sab / Math.sqrt(saa * sbb) * pos[i].side * pos[j].side });
      }
      Object.assign(cor, { key, at: Date.now(), pairs: pairs.sort((x, y) => y.s - x.s), total });
    }).catch(() => { /* retry at the next reading */ }).finally(() => { cor.busy = false; });
  }

  // ---- one reading of everything, worked into the figures every part of the tab uses ----
  function calc() {
    const P = S().practice() || {}, L = S().demo(), live = !!(L.p && !(L.err && Date.now() - L.at > 25000)), D = live ? L.p : null;
    const rec = P.open || [], recClosed = P.closed || [], rows = new Map(S().all().map((r) => [r.id, r]));
    const symOf = (id, t) => (t && t.s) || FASTSYM[id] || (rows.get(id) || {}).sym || '#' + id, clsOf = (id, t) => (t && t.cls) || FASTCLS[id] || (rows.get(id) || {}).cls || 'Other';
    const known = (o) => rec.find((t) => (t.positionId && t.positionId === o.positionID) || (t.orderId && t.orderId === o.orderID)) || rec.find((t) => t.id === o.instrumentID && !t.positionId && !o.positionID) || null;
    const out = { P, L, live, D, positions: [], waiting: [], closed: [], rules: P.rules || {}, start: +P.startEquity > 0 ? +P.startEquity : null };
    if (D) {
      for (const o of D.positions || []) {
        const t = known(o), u = o.unrealizedPnL || {}, LP = window.SRLive && window.SRLive.positionPL ? window.SRLive.positionPL(o) : { pl: +u.pnL || 0, rate: +u.closeRate || null }, plv = LP.pl;   // from the live price, as eToro works it out
        const now = LP.rate || +u.closeRate || +o.openRate, side = o.isBuy ? 1 : -1, expo = Math.abs(+u.exposureInAccountCurrency || (+o.amount || 0) * (+o.leverage || 1)) * (+u.closeRate > 0 ? now / +u.closeRate : 1);
        const core = !!(t && t.core), stop = core ? 0 : t && t.softStop ? t.stop : +o.stopLossRate > 0 ? +o.stopLossRate : t ? t.stop : 0, target = core ? 0 : +o.takeProfitRate > 0 ? +o.takeProfitRate : t ? t.target : 0;   // a lot of the trend core has neither: its exit is the trend
        const risk = stop > 0 ? expo * Math.abs(now - stop) / now : 0;                        // what is lost from here if the stop is hit
        out.positions.push({ o, t, id: o.instrumentID, sym: symOf(o.instrumentID, t), cls: clsOf(o.instrumentID, t), arm: t ? t.arm : 'hand', side, lev: +o.leverage || 1, entry: +o.openRate, now, stop, target, soft: !!(t && t.softStop), etoroStop: +o.stopLossRate || 0,
          amount: +o.amount || 0, expo, pl: plv, plLive: !!LP.live, plPct: (+o.amount || 0) > 0 ? 100 * plv / +o.amount : 0, move: 100 * side * (now / +o.openRate - 1), r: t && t.riskMoney > 0 ? plv / t.riskMoney : null, risk, opened: Date.parse(o.openDateTime), due: t ? Date.parse(t.due) : null, fees: (+o.totalExternalFees || 0) + (+o.totalFees || 0), score: t ? t.score : null });
      }
      posFacts(out.positions.map((p) => p.id)); const mid = new Date(); mid.setHours(0, 0, 0, 0);
      for (const p of out.positions) { const f = pf.m.get(p.id), row = rows.get(p.id), rate = p.now;
        // Since the last close, or since it opened today.
        p.day = null;
        if (Number.isFinite(p.opened)) {
          if (p.opened >= mid.getTime()) {
            if (Number.isFinite(p.pl)) p.day = p.pl;
          } else if (pf.at >= mid.getTime() && f && f.close > 0 && Number.isFinite(rate) && rate > 0) {
            p.day = p.side * p.expo * (rate - f.close) / rate;
          }
        }
        p.sec = (f && f.sec) || (p.t && p.t.sec) || (row && row.sec) || null; p.msNow = row && row.ms != null ? row.ms : null; p.buyNow = row ? !!row.buy : null; }
      for (const o of D.ordersForOpen || []) { const t = known(o); out.waiting.push({ o, t, id: o.instrumentID, sym: symOf(o.instrumentID, t), arm: t ? t.arm : 'hand', side: o.isBuy ? 1 : -1, amount: +o.amount || 0, frozen: +o.frozenAmount || +o.amount || 0, stop: t ? t.stop : 0, target: t ? t.target : 0, placed: Date.parse(o.openDateTime) || (t ? Date.parse(t.placed) : NaN) }); }
    }
    for (const h of (L.hist || [])) {
      if (P.start && String(h.closeTimestamp) < P.start) continue;
      const t = recClosed.find((q) => q.positionId === h.positionId) || rec.find((q) => q.positionId === h.positionId) || null, side = h.isBuy === false ? -1 : 1, net = +h.netProfit || 0;
      const core = !!(t && t.core), sl = core ? 0 : +h.stopLossRate || (t ? t.stop : 0), tp = core ? 0 : +h.takeProfitRate || (t ? t.target : 0), x = +h.closeRate;
      const how = t && t.how ? t.how : tp > 0 && (side > 0 ? x >= tp * 0.9995 : x <= tp * 1.0005) ? 'target' : sl > 0 && (side > 0 ? x <= sl * 1.0005 : x >= sl * 0.9995) ? 'stop' : 'closed before either';
      out.closed.push({ h, t, id: h.instrumentId, sym: symOf(h.instrumentId, t), cls: clsOf(h.instrumentId, t), arm: t ? t.arm : 'hand', side, lev: +h.leverage || 1, entry: +h.openRate, exit: x, net, fees: +h.fees || 0, r: t && t.riskMoney > 0 ? net / t.riskMoney : null, how, opened: Date.parse(h.openTimestamp), at: Date.parse(h.closeTimestamp), amount: +h.investment || +h.initialInvestment || (+h.units > 0 && +h.openRate > 0 ? +h.units * +h.openRate / (+h.leverage || 1) : 0) });   // eToro's history has investment and units
    }
    // Build 192: eToro not read (no key, no answer): the VM's record has every closed trade, so nothing says "0 closed" when 200 are
    if (!D && !(L.hist || []).length) for (const t of recClosed) {
      if (t.net == null || !t.closed) continue;
      out.closed.push({ h: { positionId: t.positionId }, t, id: t.id, sym: symOf(t.id, t), cls: clsOf(t.id, t), arm: t.arm, side: t.side, lev: +t.lev || 1, entry: +t.entry, exit: +t.exit, net: +t.net || 0, fees: +t.fees || 0, r: t.r != null ? t.r : null, how: t.how || 'closed before either', opened: Date.parse(t.opened), at: Date.parse(t.closed), amount: +t.amount || 0 });
    }
    out.recOpen = D ? null : rec.filter((t) => t.status === 'open'); out.recWait = D ? 0 : rec.length - out.recOpen.length;
    out.closed.sort((a, b) => b.at - a.at);
    const pos = out.positions, cl = out.closed, sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
    out.cash = D ? +D.credit || 0 : P.account ? P.account.cash : 0; out.frozen = sum(out.waiting, (w) => w.frozen); out.margin = sum(pos, (p) => p.amount); out.run = D ? sum(pos, (p) => p.pl) : P.account && P.account.value > 0 ? P.account.value - P.account.equity : 0;   // each position from the live price (eToro's own figure when there is none)
    out.value = D ? out.cash + out.margin + out.run : P.account ? +(P.account.value || P.account.equity) : 0;   // the record's equity is cash and money invested; its value counts the open result too
    out.long = sum(pos.filter((p) => p.side > 0), (p) => p.expo); out.short = sum(pos.filter((p) => p.side < 0), (p) => p.expo); out.gross = out.long + out.short; out.net = out.long - out.short;
    out.riskOpen = sum(pos, (p) => p.risk); out.feesOpen = sum(pos, (p) => p.fees); out.dayOpen = pos.some((p) => p.day != null) ? sum(pos, (p) => p.day || 0) : null;
    // exposure: net (long minus short), in dollars, by sector, by country and by currency
    out.expo = { sec: new Map(), cty: new Map(), cur: new Map() }; const addE = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    for (const p of pos) { const [cty, curs] = placeOf(p), v = p.side * p.expo; addE(out.expo.sec, p.sec || ({ Forex: 'Currencies', Indices: 'Indices', Commodity: 'Commodities' }[p.cls] || p.cls || 'Other'), v); addE(out.expo.cty, cty, v); for (const [c, sg] of curs) addE(out.expo.cur, c, v * sg); }
    const wins = cl.filter((c) => c.net > 0), loss = cl.filter((c) => c.net <= 0), gp = sum(wins, (c) => c.net), gl = -sum(loss, (c) => c.net), rs = cl.filter((c) => c.r != null);
    out.stats = { n: cl.length, wins: wins.length, winPct: cl.length ? 100 * wins.length / cl.length : null, realized: gp - gl, gp, gl, pf: gl > 0 ? gp / gl : wins.length ? Infinity : null, avgWin: wins.length ? gp / wins.length : null, avgLoss: loss.length ? -gl / loss.length : null,
      expR: rs.length ? sum(rs, (c) => c.r) / rs.length : null, best: cl.length ? cl.reduce((a, b) => (b.net > a.net ? b : a)) : null, worst: cl.length ? cl.reduce((a, b) => (b.net < a.net ? b : a)) : null, hold: cl.filter((c) => c.at > c.opened).length ? sum(cl.filter((c) => c.at > c.opened), (c) => c.at - c.opened) / cl.filter((c) => c.at > c.opened).length : null, fees: sum(cl, (c) => c.fees) + out.feesOpen,
      target: cl.filter((c) => c.how === 'target').length, stop: cl.filter((c) => c.how === 'stop').length, time: cl.filter((c) => c.how === 'time limit').length };
    // the account's value over time: the VM's half-hourly points, plus what this device has seen, plus now
    // (a point may carry the highest and lowest value seen since the point before it: the candles' wicks)
    // each point: [time, value, 0, highest, lowest, minutes between points of its source] — the VM's half-hourly points (30), its 5-minute looks (5), this device (1)
    const m = new Map(); for (const p of (P.curve || [])) m.set(Math.floor(p[0] / 60e3), [p[1], p[3], p[4], 30]); for (const p of (P.fine || [])) m.set(Math.floor(p[0] / 60e3), [p[1], 0, 0, 5]);
    for (const p of (L.curve || [])) m.set(Math.floor(p[0] / 60e3), [p[1], p[2], p[3], 1]); if (D) m.set(Math.floor(Date.now() / 60e3), [Math.round(out.value * 100) / 100, 0, 0, 1]);
    for (const [k, x] of liveMin) { const o = m.get(k); m.set(k, [o && k === Math.floor(Date.now() / 60e3) ? o[0] : x.last, Math.max(x.hi, o && o[1] > 0 ? o[1] : 0), Math.min(x.lo, o && o[2] > 0 ? o[2] : Infinity), 1]); }
    out.curve = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k * 60e3, v[0], 0, v[1], v[2], v[3]]).filter((p) => p[1] > 0);
    out.curve = loneOut(out.curve);   // build 198: one bad reading of eToro (23 Dec 2026, 23:30 UTC, about half the account) drew a fall of half and a worst fall to match
    const C = out.curve, base = out.start || (C.length ? C[0][1] : null), last = C.length ? C[C.length - 1][1] : out.value;
    const at = (ms) => { let v = null; for (const p of C) { if (p[0] <= ms) v = p[1]; else break; } return v; }, mid = new Date(); mid.setHours(0, 0, 0, 0);
    let peak = base || 0, dd = 0; for (const p of C) { if (p[1] > peak) peak = p[1]; if (peak > 0) dd = Math.min(dd, p[1] / peak - 1); }
    const days = new Map(); for (const p of C) days.set(new Date(p[0]).toISOString().slice(0, 10), p[1]); const dv = [...days.values()], rets = []; for (let i = 1; i < dv.length; i++) rets.push(dv[i] / dv[i - 1] - 1);
    const mean = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0, sd = rets.length > 1 ? Math.sqrt(rets.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (rets.length - 1)) : 0;
    out.perf = { base, total: base ? last - base : null, totalPct: base ? 100 * (last / base - 1) : null, day: at(mid.getTime()) ? last - at(mid.getTime()) : null, dayBase: at(mid.getTime()), week: at(Date.now() - 7 * 864e5) ? last - at(Date.now() - 7 * 864e5) : null, dd: 100 * dd, peak, days: dv.length, sharpe: rets.length >= 20 && sd > 0 ? mean / sd * Math.sqrt(252) : null };
    return out;
  }

  const tile = (grid, k, v, sub, cls) => { const d = grid.appendChild(el('div', 'g-stat')); d.appendChild(el('span', 'g-stat-k', k)); d.appendChild(el('b', 'g-stat-v' + (cls ? ' ' + cls : ''), v)); if (sub) d.appendChild(el('span', 'g-stat-s', sub)); return d; };
  const head = (box, text) => box.appendChild(el('h3', 't-h', text));
  const openAsset = (x) => S().open({ sym: x.sym, id: x.id, name: (x.t && x.t.n) || x.sym });
  // one line for the state of things (the audit of 24 Nov 2026: three lines and an orange box on every part); the why behind a tap
  function status(box, M) {
    const P = M.P, quiet = S().vmSilent(), bad = !M.live || quiet || (P.made && P.mode !== 'live');
    const d = box.appendChild(el('details', 't-statusd' + (bad ? ' is-warn' : ''))), s = d.appendChild(el('summary', 't-status')); d.open = !!ui.open.status; d.addEventListener('toggle', () => { ui.open.status = d.open; });
    s.appendChild(el('span', 't-dot ' + (M.live && !quiet ? 'on' : 'off')));
    s.appendChild(el('span', '', [M.live ? `Live · ${clock(M.L.at)}` : M.L.err === 'no keys' ? 'Not live: no eToro keys' : M.L.err ? `Not live (eToro ${M.L.err})` : 'Connecting…',
      P.made ? `VM ${quiet ? 'silent ' + span(quiet * 60e3) : when(P.made)}${P.mode !== 'live' ? ', dry run' : ''}` : null, 'virtual money'].filter(Boolean).join(' · ')));
    const why = [];
    if (!M.live) why.push(M.L.err === 'no keys' ? 'Add your eToro keys in Settings to read the demo account live.' : M.L.err ? `eToro answered ${M.L.err}: the key in this app needs the "Trading – Demo, Read" right. Showing the VM's record instead.` : 'Waiting for eToro\'s first answer.');
    if (quiet) why.push(`No sign of the VM for ${span(quiet * 60e3)} (its record should be at most half an hour old). Until it is back: no new order, no close at a time limit, and no watch on the stops eToro does not hold. The stops and targets that sit on eToro still work.`);
    if (P.made && P.mode !== 'live') why.push(`The program is on dry runs: it looks, but sends no order${P.why ? ` (${P.why})` : ''}.`);
    if (P.made) why.push(`The VM's last record: ${when(P.made)}. eToro's own figures are read every 5 seconds; orders come only from the program on the VM.`);
    for (const w of why) d.appendChild(el('div', 'g-hint', w));
    if (quiet) box.appendChild(el('div', 'g-line g-warn t-alarm', `No sign of the VM for ${span(quiet * 60e3)}: no new orders until it is back. Stops on eToro still work.`));
  }

  // ---- the account's value on the same chart as the markets (SRChart: drag, pinch or scroll to zoom, drawing tools, indicators, full view) ----
  // The chart is made once and stays in place: the 5-second readings only update its last candles, so a drag, a zoom or a drawing is never cut.
  let tv = null;
  const isDark = () => (window.SRTheme ? window.SRTheme.dark() : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));   // the app's own choice (Settings), dark by default
  const cssVar = (n, fb) => (getComputedStyle(document.documentElement).getPropertyValue(n) || '').trim() || fb;
  const cp = (k) => ({ time: k.time, open: k.open, high: k.high, low: k.low, close: k.close, volume: 0 });
  // ---- the account's value rebuilt for every candle from eToro's own candles of what it held ----
  // close = starting value + the results of the trades closed by then + each open position's gain at the candle's closing price
  // (in dollars at the rate eToro applied to that trade); open = the same at the opening prices; high and low = the positions' own
  // swings inside the candle, combined as independent moves. One fixed amount (the median gap to the real readings: spreads and fees)
  // brings it onto the readings, and the last candle ends on the live value.
  const IV = { 1: 'OneMinute', 5: 'FiveMinutes', 15: 'FifteenMinutes', 30: 'ThirtyMinutes', 60: 'OneHour', 240: 'FourHours', 1440: 'OneDay' };
  // the S&P 500's own candles from eToro for the line over the account (the VM's half-hourly readings of it miss nights, weekends
  // and the hours since its last record, so the line went straight across them: Matteo, 22 Nov 2026). Kept a minute.
  // Build 186: one store per index (the S&P 500 and the Nasdaq 100 can both be on; one shared store made them ask in turn for ever).
  const REFC = new Map(), NDX = 28;
  function spxRows(id, step, from) {
    const S = REFC.get(id) || REFC.set(id, { key: '', rows: null, at: 0, busy: false, err: 0 }).get(id), key = id + '|' + step, now = Date.now();
    if (!(S.key === key && S.rows && now - S.at < 60000) && !S.busy && now - S.err > 30000 && window.SRLive && SRLive.candles && IV[step]) {
      S.busy = true; const n = Math.max(5, Math.min(1000, Math.ceil((now - from) / (step * 60e3)) + 3));
      SRLive.candles(id, IV[step], n, 1.5).then((rows) => { S.key = key; S.rows = rows || []; S.at = Date.now(); S.busy = false; SRApp.renderDraw('trade'); })
        .catch(() => { S.busy = false; S.err = Date.now(); });
    }
    return S.key === key ? S.rows : null;
  }
  // Build 186 (Matteo, 14 Dec 2026: "Add also the performance against nasdaq100"): the VM records only the S&P 500 beside the account, so
  // the Nasdaq 100 is set to the account's value at the same moment (bench.t) from eToro's own candles of it: the price inside the candle
  // that holds that moment, between its open and close by the time gone; before eToro's first candle there, the last close before it.
  // Asked once (hourly candles, four-hourly or daily when the start is further back than 1,000 of them); kept for the session.
  const NDXA = { key: '', px: null, busy: false, err: 0 };
  function ndxAnchor(t0) {
    const key = String(t0), now = Date.now();
    if (NDXA.key !== key && !NDXA.busy && now - NDXA.err > 30000 && window.SRLive && SRLive.candles && t0 > 0) {
      const iv = [[60, 'OneHour'], [240, 'FourHours'], [1440, 'OneDay']].find(([m]) => (now - t0) / (m * 60e3) + 3 <= 1000) || [1440, 'OneDay'], sec = iv[0] * 60e3;
      NDXA.busy = true;
      SRLive.candles(NDX, iv[1], Math.max(5, Math.min(1000, Math.ceil((now - t0) / sec) + 3)), 1.5).then((rows) => {
        NDXA.busy = false; let px = null; const rs = (rows || []).filter((r) => r.close > 0).sort((a, b) => a.t - b.t);
        for (const r of rs) { if (r.t > t0) break; px = r.t + sec > t0 && r.open > 0 ? r.open + (r.close - r.open) * (t0 - r.t) / sec : r.close; }
        NDXA.key = key; NDXA.px = px > 0 ? px : null; NDXA.last = rs.length ? rs[rs.length - 1].close : null; if (!NDXA.px) NDXA.err = Date.now(); SRApp.renderDraw('trade');
      }).catch(() => { NDXA.busy = false; NDXA.err = Date.now(); });
    }
    return NDXA.key === key ? NDXA.px : null;
  }
  // its price now: the live quote when it streams, else the newest candle this device holds of it
  // the account's average net position since t: at each point of its curve, the open trades' value (size, leverage counted) long
  // minus short, over the account's value then; null with fewer than 2 points
  function netExpo(P, t0) {
    const T = (P.open || []).concat((P.closed || []).filter((t) => t.status === 'closed')).map((t) => ({ o: Date.parse(t.opened), c: t.closed ? Date.parse(t.closed) : Infinity, v: (t.side || 1) * (t.size || (t.amount || 0) * (t.lev || 1)) })).filter((t) => t.o > 0 && t.v);
    const pts = (P.curve || []).filter((p) => p.length > 2 && p[0] >= t0 && p[1] > 0);
    if (pts.length < 2) return null;
    let s = 0; for (const p of pts) { let v = 0; for (const t of T) if (t.o <= p[0] && p[0] < t.c) v += t.v; s += v / p[1]; }
    return s / pts.length;
  }
  function ndxNow() {
    const q = window.SRLive && SRLive.quotes && SRLive.quotes.get(NDX); if (q && q.price > 0 && Date.now() - (q.at || 0) < 5 * 60e3) return q.price;
    const S = REFC.get(NDX), r = S && S.rows && S.rows.filter((x) => x.close > 0).slice(-1)[0]; return r ? r.close : NDXA.last || null;
  }
  window.__srNdxAnchor = NDXA;   // for the tests
  window.__srNetExpo = netExpo;   // for the tests
  const RB = new Map(); let rbGen = 0;   // rbGen: a reset leaves the answers of the builds before it unused
  function heldTrades(M) {
    const Q = window.SRLive && SRLive.quotes, cv = (id) => { const q = Q && Q.get(id); return q && q.conv > 0 ? q.conv : 1; }, out = [];
    const rate = (k, d, money, id, entry) => { const c = Math.abs(d) > entry * 1e-6 ? money / (k * d) : NaN; return c > 0 && c < 1e4 ? c : cv(id); };
    for (const p of M.positions) { const u = +(p.o && p.o.units) || (p.entry > 0 ? p.amount * p.lev / p.entry : 0), k = p.side * u; if (p.id > 0 && isFinite(p.opened) && u > 0 && p.entry > 0) out.push({ id: p.id, k: k * rate(k, p.now - p.entry, p.pl, p.id, p.entry), entry: p.entry, from: p.opened, to: Infinity, net: 0, cost: p.fees || 0 }); }   // cost: what eToro took when it opened (out of the cash)
    for (const x of M.closed) { const h = x.h || {}, u = +h.units || (x.entry > 0 ? +h.investment * x.lev / x.entry : 0), k = x.side * u; if (x.id > 0 && isFinite(x.opened) && isFinite(x.at) && u > 0 && x.entry > 0) out.push({ id: x.id, k: k * rate(k, x.exit - x.entry, x.net + (x.fees || 0), x.id, x.entry), entry: x.entry, from: x.opened, to: x.at, net: x.net, cost: 0 }); }
    return out;
  }
  function rebuildFrom(T, rows, step, E0, readings, now, live) {
    const tf = step * 60e3, first = Math.min(...T.map((x) => x.from)), from = Math.max(first, now - 990 * tf), at = (id, S) => { const r = rows.get(id) || []; let lo = 0, hi = r.length - 1, best = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (r[m].t <= S) { best = r[m]; lo = m + 1; } else hi = m - 1; } return best; };
    const done = T.filter((x) => x.to < Infinity).sort((a, b) => a.to - b.to), realized = (E) => { let s = 0; for (const x of done) { if (x.to > E) break; s += x.net; } return s; };
    const px = (id, Tm, entry) => { const r = at(id, Tm); if (!r) return entry; return Tm < r.t + tf ? r.open + (r.close - r.open) * (Tm - r.t) / tf : r.close; };   // the price at a moment: inside its candle, between its open and its close by the time gone
    const value = (Tm) => { let v = E0 + realized(Tm); for (const x of T) if (x.from <= Tm && x.to > Tm) v += x.k * (px(x.id, Tm, x.entry) - x.entry) - (x.cost || 0); return v; };
    const starts = new Set(); for (const [id, r] of rows) for (const c of r) if (c.t >= Math.floor(from / tf) * tf && T.some((x) => x.id === id && x.from < c.t + tf && x.to > c.t)) starts.add(c.t);
    const bars = [];
    for (const S of [...starts].sort((a, b) => a - b)) {
      const E = S + tf; let O = E0 + realized(S), Cl = E0 + realized(Math.min(E, now)), up = 0, dn = 0;
      for (const x of T) {
        if (!(x.from < E && x.to > S)) continue;
        const r = at(x.id, S), exact = r && r.t === S, o = r ? (exact ? r.open : r.close) : x.entry, c = r ? r.close : x.entry;
        if (x.from <= S) O += x.k * (o - x.entry) - (x.cost || 0);
        if (x.to >= E || x.to === Infinity) Cl += x.k * (c - x.entry) - (x.cost || 0);
        if (exact && x.from <= S && (x.to >= E || x.to === Infinity)) { const a = x.k * (r.high - Math.max(r.open, r.close)), b = x.k * (r.low - Math.min(r.open, r.close)); up += Math.max(a, b, 0) ** 2; dn += Math.min(a, b, 0) ** 2; }
      }
      bars.push({ b: S, time: S / 1000, open: O, close: Cl, high: Math.max(O, Cl) + Math.sqrt(up), low: Math.min(O, Cl) - Math.sqrt(dn) });
    }
    // set on the real readings of the account (the VM's every 5 minutes and half hour, this device's every minute, the value now): the gap to
    // each reading (spreads, costs eToro does not itemise) is applied where it was measured and drawn straight between two readings, so the
    // candles pass through every real value and end on the live one. A gap far from the others (a reading taken on old prices) is left out.
    const raw = readings.filter((p) => p[0] >= from && p[0] <= now && p[1] > 0).map((p) => [p[0], p[1] - value(p[0])]); if (live > 0) raw.push([now, live - value(now)]);
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, mid = med(raw.map((a) => a[1])), mad = med(raw.map((a) => Math.abs(a[1] - mid)));
    const A = raw.filter((a) => Math.abs(a[1] - mid) <= Math.max(25, 6 * mad)).sort((a, b) => a[0] - b[0]);
    const offAt = (t) => { if (!A.length) return 0; if (t <= A[0][0]) return A[0][1]; const z = A.length - 1; if (t >= A[z][0]) return A[z][1]; let lo = 0, hi = z; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m][0] <= t) lo = m; else hi = m; } return A[lo][1] + (A[hi][1] - A[lo][1]) * (t - A[lo][0]) / ((A[hi][0] - A[lo][0]) || 1); };
    for (const k of bars) { const o = offAt(Math.min(k.b + tf, now)); k.open += o; k.close += o; k.high += o; k.low += o; }
    return { bars, off: mid, n: A.length };
  }
  // Started as soon as the account and its closed trades are read (and again at once when a trade opens or closes, else every minute); the first
  // time the candles are asked as what the screen waits for. An asset whose candles do not come is asked again 10 s later; the candles
  // already built stay until then.
  function rbFor(M, step) {
    const now = Date.now(), cur = RB.get(step) || {};
    if (!M.D || !M.L || !M.L.hist || !window.SRLive || !SRLive.candles || !IV[step]) return cur;
    const T = heldTrades(M), sig = T.map((x) => `${x.id}:${x.from}:${x.to}`).join(',');
    if (!cur.busy && (cur.sig !== sig || !cur.at || now - cur.at > (cur.err ? 10000 : 60000))) {
      cur.busy = true; RB.set(step, cur); const gen = rbGen;
      const prio = cur.bars && cur.bars.length ? 1 : 2, tf = step * 60e3, from = T.length ? Math.max(Math.min(...T.map((x) => x.from)), now - 990 * tf) : now, ids = [...new Set(T.filter((x) => x.to > from).map((x) => x.id))];
      (async () => {
        if (!T.length) return null;
        const rows = new Map(), got = await Promise.allSettled(ids.map(async (id) => { const span = Math.max(...T.filter((x) => x.id === id && x.to > from).map((x) => now - Math.max(from, x.from))); rows.set(id, await SRLive.candles(id, IV[step], Math.max(5, Math.min(1000, Math.ceil(span / tf) + 3)), prio)); }));
        const bad = got.filter((g) => g.status === 'rejected');
        if (bad.length) { const e = new Error(`eToro did not send the candles of ${bad.length} of the ${ids.length} assets (${(bad[0].reason && bad[0].reason.message) || 'no answer'})`); e.soft = true; throw e; }
        return rebuildFrom(T, rows, step, M.start || 0, M.curve, Date.now(), M.value);
      })().then((r) => { if (gen !== rbGen) return; RB.set(step, { at: Date.now(), sig, bars: r ? r.bars : [], off: r ? r.off : 0, n: r ? r.n : 0, assets: ids.length }); SRApp.renderDraw('trade'); })
        .catch((e) => { if (gen !== rbGen) return; RB.set(step, { at: Date.now(), sig, bars: cur.bars || [], off: cur.off || 0, n: cur.n || 0, assets: cur.assets || ids.length, err: e && e.soft ? e.message : 'the candles could not be worked out' }); if (window.console && !(e && e.soft)) console.error(e); SRApp.renderDraw('trade'); });
    }
    return RB.get(step) || cur;
  }
  window.__srRebuild = rebuildFrom; rebuildFrom.reset = () => { RB.clear(); rbGen++; };   // for the tests: the arithmetic alone, on known candles; and a fresh start
  function makeChart(B) {
    B.textContent = '';
    const hdr = B.appendChild(el('div', 't-chhdr')), host = B.appendChild(el('div', 't-tv')), note = B.appendChild(el('div', 'g-hint t-chnote'));
    const T = { B, hdr, host, note, sig: '', n: 0, bars: [], hover: null, startLine: null, startAt: null, tf: 36e5 };
    T.api = SRChart.create(host, { id: 'demo-account', account: true, rangeLabel: 'Value change', priceFormat: (v) => '$' + Math.round(v).toLocaleString('en-US'), height: () => (window.innerWidth >= 900 ? Math.max(420, Math.min(620, window.innerHeight - 380)) : 0),
      onFull: (on) => { if (on) T.api.slot.replaceChildren(hdr); else B.insertBefore(hdr, host); },   // in full view the time frames and the figures move above the chart, as on an asset
      onHover: (b) => { T.hover = b ? T.bars.find((k) => k.time === b.time) || null : null; T.say(); },
      onRange: (shared, range) => { const v = range ? [range.first.time, range.last.time] : null; if (!T.view || !v || v[0] !== T.view[0] || v[1] !== T.view[1]) { T.view = v; T.say(); } } });
    const L = window.LightweightCharts, { chart: ch, candles } = T.api.lw(), blue = cssVar('--sr-c1', '#2563eb');
    T.candles = candles;
    T.line = ch.addSeries(L.AreaSeries || L.LineSeries, { lineColor: blue, topColor: 'rgba(37,99,235,0.22)', bottomColor: 'rgba(37,99,235,0.02)', color: blue, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, visible: false }, 0);
    T.bench = ch.addSeries(L.LineSeries, { color: '#f59e0b', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: false }, 0);
    T.ndx = ch.addSeries(L.LineSeries, { color: cssVar('--sr-c3', '#8e5bd9'), lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: false }, 0);
    T.marks = !!(L.createSeriesMarkers && T.api.setMarks);   // the chart draws them: none, dots, or dots with their figures, by its view and the room there is
    T.offBack = window.SRLive && SRLive.onBack ? SRLive.onBack(() => T.host.isConnected && T.api.back()) : null;   // Back leaves the full view or a drawing tool first
    T.destroy = () => { if (T.offBack) T.offBack(); try { T.api.destroy(); } catch (e) { /* gone */ } };
    T.say = () => { const lg = T.legend, k = T.hover || T.bars[T.bars.length - 1]; if (!lg || !k) return; const d = k.close - k.open, f = (v) => Math.round(v).toLocaleString('en-US');
      lg.textContent = ''; lg.appendChild(el('span', 't-leg-t', new Date(k.b).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
      for (const [n, v] of [['O', k.open], ['H', k.high], ['L', k.low], ['C', k.close]]) { lg.appendChild(el('span', 't-leg-k', n)); lg.appendChild(el('span', '', f(v))); }
      lg.appendChild(el('span', sign(d), `${usd2(d)} (${pc(k.open ? 100 * d / k.open : 0)})`)); T.sayIdx(); };
    // build 186: under the chart's "Value change in view" (the account's), each index that is on, from the first to the last of its points
    // in the same view, so the three read side by side; its mark is its line's colour
    T.sayIdx = () => { const X = T.api.rangeExtra; if (!X) return; const parts = [];
      for (const [on, D, name, cls] of [[ui.bench, T.benchData, 'S&P 500', ''], [ui.ndx, T.ndxData, 'Nasdaq 100', ' t-ref-ndx']]) { const w = on ? inView(T, D) : null; if (w != null) parts.push([name, cls, w]); }
      const sig = parts.map((x) => x[0] + x[2].toFixed(2)).join('|'); if (X.dataset.sig === sig) return; X.dataset.sig = sig; X.textContent = ''; X.hidden = !parts.length;
      parts.forEach(([name, cls, w], i) => { if (i) X.appendChild(document.createTextNode(' · ')); const r = X.appendChild(el('span', 't-leg-ref' + cls, name + ' ')); r.appendChild(el('span', 't-leg-refv ' + sign(w), pc(w))); r.dataset.v = String(Math.round(w * 100) / 100); }); };
    return T;
  }
  function inView(T, D) {
    if (!D || !T.bars.length) return null; const v = T.view || [T.bars[0].time, T.bars[T.bars.length - 1].time]; let a = null, b = null;
    for (const k of T.bars) { if (k.time < v[0]) continue; if (k.time > v[1]) break; const x = D.get(k.time); if (x == null) continue; if (a == null) a = x; b = x; }
    return a > 0 && b > 0 ? 100 * (b / a - 1) : null;
  }
  function chart(B, M) {
    const C = M.curve;
    if (!window.SRChart || !window.LightweightCharts) { B.textContent = ''; return chartPlain(B, M); }
    if (!tv || tv.B !== B || !B.contains(tv.host)) { if (tv) tv.destroy(); tv = makeChart(B); }
    // what is drawn again at each reading: the time frames, the figures of the candle, the line under the chart
    const H = tv.hdr; H.textContent = '';
    const fv = H.appendChild(el('div', 't-fullval')), fb = fv.appendChild(el('b', '', 'Demo account ')); showValue(fb.appendChild(el('span', 't-fullv')), tv.liveV > 0 && Math.abs(tv.liveV - M.value) < M.value * 0.01 ? tv.liveV : M.value, true); if (M.perf.total != null) { fv.appendChild(el('span', sign(M.perf.total), ` ${usd2(M.perf.total)} (${pc(M.perf.totalPct)})`)); fv.appendChild(el('span', 't-since', ' since the start')); }
    const bar = H.appendChild(el('div', 't-chips t-tfs')), chip = (key, val, label) => { const b = bar.appendChild(el('button', 't-chip' + (ui[key] === val ? ' on' : ''), label)); b.type = 'button'; b.addEventListener('click', () => { ui[key] = key === 'bench' || key === 'ndx' ? !ui[key] : val; keepUi(); SRApp.renderDraw('trade'); }); return b; };
    for (const [k, l] of [['1', '1m'], ['5', '5m'], ['15', '15m'], ['30', '30m'], ['60', '1h'], ['240', '4h'], ['1440', '1D']]) chip('tf', k, l);
    bar.appendChild(el('span', 't-sep', '·')); chip('style', 'candles', 'Candles'); chip('style', 'line', 'Line');
    bar.appendChild(el('span', 't-sep', '·')); const bb = chip('bench', true, 'S&P 500'); bb.classList.toggle('on', !!ui.bench); bb.classList.add('t-chip-ref'); bb.setAttribute('aria-pressed', String(!!ui.bench));
    const bn = chip('ndx', true, 'Nasdaq 100'); bn.classList.toggle('on', !!ui.ndx); bn.classList.add('t-chip-ref', 't-ref-ndx'); bn.setAttribute('aria-pressed', String(!!ui.ndx));   // build 186: its colour is its line's, so the chips are the key
    tv.legend = H.appendChild(el('div', 't-legend')); tv.note.textContent = '';
    if (C.length < 2) { tv.host.hidden = true; tv.note.textContent = 'The chart fills in as the account is followed: one point every 5 minutes from the VM, and every reading of this device.'; return; }
    tv.host.hidden = false;
    const tf = +ui.tf * 60e3, bars = [];
    // A candle is built only from points at least as fine as itself: 1-minute candles from the minutes this device saw (its readings and the
    // streamed prices), 5- and 15-minute ones also from the VM's look every 5 minutes, 30 minutes and more also from its half-hourly points
    // (dropped where finer points exist). Where nothing was recorded there is no candle (no invented flat ones); a candle opens at the last
    // value before it only when that value is less than one candle old, else at its first value.
    const step = +ui.tf, RBk = rbFor(M, step), rebuilt = !!(RBk && RBk.bars && RBk.bars.length >= 2);
    if (rebuilt) {   // rebuilt from eToro's candles of what the account held, then the live value on the last one
      for (const k of RBk.bars) bars.push({ ...k });
      const now = Date.now(), bk = Math.floor(now / tf) * tf, last = bars[bars.length - 1], v = M.value;
      if (v > 0 && last.b === bk) { last.close = v; last.high = Math.max(last.high, v); last.low = Math.min(last.low, v); }
      else if (v > 0 && bk > last.b) bars.push({ b: bk, time: bk / 1000, open: last.close, high: Math.max(last.close, v), low: Math.min(last.close, v), close: v });
    }
    const fine = C.filter((p) => p[5] <= Math.min(5, step)), fineT = fine.map((p) => p[0]);
    const near = (T) => { let lo = 0, hi = fineT.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (fineT[m] < T - 30 * 60e3) lo = m + 1; else if (fineT[m] > T) hi = m - 1; else return true; } return false; };
    const pts = bars.length ? [] : C.filter((p) => p[5] <= step && (p[5] < 30 || !near(p[0])));
    let lastT = null;
    for (const p of pts) { const k0 = bars[bars.length - 1], bk = Math.floor(p[0] / tf) * tf, hi = p[3] > 0 ? Math.max(p[3], p[1]) : p[1], lo = p[4] > 0 ? Math.min(p[4], p[1]) : p[1];
      if (!k0 || k0.b !== bk) { const o = k0 && lastT != null && p[0] - lastT <= tf ? k0.close : p[1]; bars.push({ b: bk, time: bk / 1000, open: o, high: Math.max(o, hi), low: Math.min(o, lo), close: p[1] }); } else { k0.high = Math.max(k0.high, hi); k0.low = Math.min(k0.low, lo); k0.close = p[1]; }
      lastT = p[0]; }
    if (!bars.length) { tv.host.hidden = true; tv.note.textContent = RBk && RBk.busy ? 'Working out the candles from eToro\'s prices of what the account held…' : RBk && RBk.err ? `No candles of this size yet: ${RBk.err}. Asked again in 10 s.` : step === 1 ? 'No 1-minute candles yet: they come from the minutes this device follows the account (keep the app open), the VM records only every 5 minutes.' : 'No candles of this size yet.'; return; }
    const up = cssVar('--av-up', '#089981'), down = cssVar('--av-down', '#f23645'), muted = isDark() ? '#a0a6b0' : '#5f6672', L = window.LightweightCharts;
    tv.host.dataset.source = rebuilt ? 'rebuilt' : 'points'; tv.host.dataset.offset = rebuilt ? String(Math.round(RBk.off)) : ''; tv.host.dataset.why = RBk && RBk.err ? RBk.err : RBk && RBk.busy && !rebuilt ? 'building' : '';
    const sig = ui.tf + '|' + tv.host.dataset.source + '|' + bars[0].b, lineOf = (k) => ({ time: k.time, value: k.close });
    if (tv.sig !== sig || bars.length < tv.n) { tv.api.setBars(bars.map(cp), { sec: tf / 1000, show: 120 }, true); tv.line.setData(bars.map(lineOf)); }
    else for (let i = Math.max(0, tv.n - 1); i < bars.length; i++) { tv.api.update(cp(bars[i]), i >= tv.n); tv.line.update(lineOf(bars[i])); }
    tv.sig = sig; tv.n = bars.length; tv.bars = bars; tv.tf = tf; tv.host.__bars = bars.map((k) => [k.time, k.open, k.high, k.low, k.close]);   // for the tests
    tv.candles.applyOptions({ visible: ui.style !== 'line' }); tv.line.applyOptions({ visible: ui.style === 'line' });
    if (M.start > 0 && tv.startAt !== M.start) { if (tv.startLine) tv.candles.removePriceLine(tv.startLine); tv.startAt = M.start; tv.startLine = tv.candles.createPriceLine({ price: M.start, color: muted, lineWidth: 1, lineStyle: L.LineStyle ? L.LineStyle.Dashed : 2, axisLabelVisible: true, title: 'start' }); }
    // the S&P 500 over the same hours, set to the account's value at the first point they share: eToro's candles of it, else
    // (until they come) the VM's readings of it
    const Bn = M.P.bench, bp = new Map(), sp = ui.bench && Bn && Bn.px > 0 && Bn.value > 0 ? spxRows(Bn.id || 27, step, bars[0].b) : null;
    if (sp && sp.length) { for (const r of sp) if (r.close > 0) bp.set(Math.floor(r.t / tf) * tf / 1000, +(Bn.value * r.close / Bn.px).toFixed(2)); }
    else if (Bn && Bn.px > 0 && Bn.value > 0) for (const p of (M.P.curve || [])) if (p[2] > 0) bp.set(Math.floor(p[0] / tf) * tf / 1000, +(Bn.value * p[2] / Bn.px).toFixed(2));
    // only at the account's own candles: a point between them would add a slot to the chart's time line and push the candles apart
    const bd = bars.filter((k) => bp.has(k.time)).map((k) => ({ time: k.time, value: bp.get(k.time) }));
    tv.bench.setData(bd); tv.bench.applyOptions({ visible: !!ui.bench && bd.length > 1 }); tv.benchData = bd.length > 1 ? new Map(bd.map((p) => [p.time, p.value])) : null;
    tv.host.__bench = bd.map((p) => p.time); tv.host.dataset.benchFrom = sp && sp.length ? 'candles' : 'vm';   // for the tests
    // build 186: the Nasdaq 100 the same way, from the account's value when the S&P 500 was first recorded (bench.t, bench.value)
    const na = ui.ndx && Bn && Bn.value > 0 && Bn.t > 0 ? ndxAnchor(Bn.t) : null, nr = na ? spxRows(NDX, step, bars[0].b) : null, np = new Map();
    if (nr) for (const r of nr) if (r.close > 0) np.set(Math.floor(r.t / tf) * tf / 1000, +(Bn.value * r.close / na).toFixed(2));
    const nd = bars.filter((k) => np.has(k.time)).map((k) => ({ time: k.time, value: np.get(k.time) }));
    tv.ndx.setData(nd); tv.ndx.applyOptions({ visible: !!ui.ndx && nd.length > 1 }); tv.ndxData = nd.length > 1 ? new Map(nd.map((p) => [p.time, p.value])) : null;
    tv.host.dataset.ndx = String(ui.ndx ? nd.length : 0); tv.host.__ndx = nd.map((p) => [p.time, p.value]);   // for the tests
    // where the program's trades opened and closed
    if (tv.marks) { const have = new Set(bars.map((k) => k.time)), at = (ms) => Math.floor(ms / tf) * tf / 1000, mk = [];
      for (const p of M.positions) if (p.t && isFinite(p.opened) && have.has(at(p.opened))) mk.push({ time: at(p.opened), position: 'belowBar', color: p.side > 0 ? up : down, shape: p.side > 0 ? 'arrowUp' : 'arrowDown', text: p.sym });
      for (const c of M.closed) if (c.t && isFinite(c.at) && have.has(at(c.at))) mk.push({ time: at(c.at), position: 'aboveBar', color: c.net >= 0 ? up : down, shape: 'circle', text: `${c.sym} ${c.net >= 0 ? '+' : '−'}$${Math.round(Math.abs(c.net))}` });
      mk.sort((x, y) => x.time - y.time); tv.api.setMarks(mk.slice(-80)); tv.host.dataset.marks = String(mk.length); }
    tv.host.dataset.bars = String(bars.length); tv.host.dataset.wicks = String(bars.filter((k) => k.high > Math.max(k.open, k.close) + 0.005 || k.low < Math.min(k.open, k.close) - 0.005).length); tv.host.dataset.bench = String(ui.bench ? bd.length : 0); tv.say();
    const lo0 = Math.min(...bars.map((k) => k.low)), hi0 = Math.max(...bars.map((k) => k.high));
    const how = rebuilt ? `Candles worked out from eToro's own ${({ 1: '1-minute', 5: '5-minute', 15: '15-minute', 30: '30-minute', 60: '1-hour', 240: '4-hour', 1440: 'daily' })[step]} candles of the ${RBk.assets || ''} assets the account held, set on ${RBk.n} real readings of the account; the last one moves with the live value.${RBk.err ? ' ' + RBk.err + ': asked again in 10 s.' : ''} `
      : RBk && RBk.err ? `Only the readings of the account are drawn: ${RBk.err}. Asked again in 10 s. ` : RBk && RBk.busy ? 'Working out the candles from eToro\'s prices of what the account held… meanwhile only the readings of the account are drawn. ' : '';
    tv.note.textContent = `${how}Since the first reading: ${usd2(C[C.length - 1][1] - C[0][1])} (${pc(100 * (C[C.length - 1][1] / C[0][1] - 1))}), low ${usd(lo0)}, high ${usd(hi0)}. The same chart as the markets: drag to move, pinch or scroll to zoom, the tools above it to draw and measure, the square for the full view. Arrows: a trade of the program opened; dots: one closed, with its result. The dashed line is the starting value${ui.ndx ? '; the purple line is the Nasdaq 100 over the same hours, set to the account\'s value when the S&P 500 was first recorded' : ''}${ui.bench ? '; the orange line is the S&P 500 over the same hours' : ''}.`;
  }

  // ---- the value between two readings of the account, from the prices eToro pushes (its WebSocket, as on the asset charts): up to four
  //      times a second. Cash and the money in the positions come from the last reading (every 5 s); each position's running result is
  //      worked out from the live bid and ask, as eToro does (SRLive.positionPL) ----
  function liveFollow(root, M) {
    const S = window.SRLive; if (!S || !S.onTick || !S.want || !S.positionPL || !M.D || !(M.value > 0)) return;
    const ids = [...new Set(M.positions.map((p) => p.id).filter((x) => x > 0))];
    liveA = { base: M.cash + M.margin, os: M.positions.map((p) => p.o), at: Date.now() };
    S.want('demo', ids);
    if (!liveOff) liveOff = S.onTick(liveTick);
  }
  // the value with its cents (they move first), green or red for a moment when it goes up or down
  let shownV = null;
  function showValue(node, v, quiet) {
    const c = Math.round(Math.abs(v) * 100), whole = Math.floor(c / 100), cents = String(c % 100).padStart(2, '0');
    node.replaceChildren(document.createTextNode((v < 0 ? '−$' : '$') + whole.toLocaleString('en-US')), el('span', 't-cents', '.' + cents));
    if (quiet) return;
    if (shownV != null && Math.abs(v - shownV) >= 0.005) { node.classList.remove('is-up', 'is-down'); void node.offsetWidth; node.classList.add(v > shownV ? 'is-up' : 'is-down'); }
    shownV = v;
  }
  function liveTick() {
    const S = window.SRLive, A = liveA, page = document.querySelector('#trade .t-value');
    if (!A || !page || !tv || !tv.host.isConnected) { if (liveOff) { liveOff(); liveOff = null; } if (S && S.want) S.want('demo', []); return; }
    let run = 0; for (const o of A.os) run += S.positionPL(o).pl;
    const v = Math.round((A.base + run) * 100) / 100, now = Date.now(), mk = Math.floor(now / 60e3); if (v === tv.liveV) return; tv.liveV = v;
    const x = liveMin.get(mk); if (x) { x.hi = Math.max(x.hi, v); x.lo = Math.min(x.lo, v); x.last = v; } else liveMin.set(mk, { hi: v, lo: v, last: v });
    for (const k of liveMin.keys()) if (k < mk - 360) liveMin.delete(k);                     // six hours in memory; the device's own points keep the rest
    showValue(page, v); page.classList.add('t-tick'); for (const f of document.querySelectorAll('#trade .t-fullv')) showValue(f, v, true); tv.host.dataset.live = String((+tv.host.dataset.live || 0) + 1); tv.host.dataset.v = String(v);
    const bk = Math.floor(now / tv.tf) * tv.tf, last = tv.bars[tv.bars.length - 1]; if (!last || tv.host.hidden) return; let k = last, isNew = false;
    if (last.b === bk) { last.close = v; last.high = Math.max(last.high, v); last.low = Math.min(last.low, v); }
    else if (bk > last.b) { k = { b: bk, time: bk / 1000, open: last.close, high: Math.max(last.close, v), low: Math.min(last.close, v), close: v }; tv.bars.push(k); tv.n = tv.bars.length; isNew = true; }
    else return;
    try { tv.api.update(cp(k), isNew); tv.line.update({ time: k.time, value: k.close }); } catch (e) { /* a candle older than the chart's last: the next reading redraws */ }
    if (!tv.hover) tv.say();
  }

  // the plain curve, used only if the chart library is not there
  function chartPlain(box, M) {
    const bar = box.appendChild(el('div', 't-chips'));
    for (const [k, l] of [['1d', '1 day'], ['1w', '1 week'], ['1m', '1 month'], ['all', 'All']]) { const b = bar.appendChild(el('button', 't-chip' + (ui.range === k ? ' on' : ''), l)); b.type = 'button'; b.addEventListener('click', () => { ui.range = k; SRApp.renderDraw('trade'); }); }
    const from = ui.range === '1d' ? Date.now() - 864e5 : ui.range === '1w' ? Date.now() - 7 * 864e5 : ui.range === '1m' ? Date.now() - 30 * 864e5 : 0, C = M.curve.filter((p) => p[0] >= from);
    if (C.length < 2) { box.appendChild(el('div', 'g-hint', 'The curve fills in as the account is followed: one point every half hour from the VM, and every reading of this device.')); return; }
    const W = 640, H = 190, ml = 6, mr = 58, mt = 8, mb = 20, lo0 = Math.min(...C.map((p) => p[1])), hi0 = Math.max(...C.map((p) => p[1])), pad = Math.max((hi0 - lo0) * 0.12, hi0 * 0.0004), lo = lo0 - pad, hi = hi0 + pad;
    const x = (t) => ml + (W - ml - mr) * (t - C[0][0]) / (C[C.length - 1][0] - C[0][0] || 1), y = (v) => mt + (H - mt - mb) * (1 - (v - lo) / (hi - lo || 1));
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), mk = (n, a) => { const e = document.createElementNS(ns, n); for (const k in a) e.setAttribute(k, a[k]); return svg.appendChild(e); };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 't-chart'); const up = C[C.length - 1][1] >= C[0][1], line = C.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    for (const v of [lo0, (lo0 + hi0) / 2, hi0]) { mk('line', { x1: ml, x2: W - mr, y1: y(v), y2: y(v), class: 't-grid' }); const t = mk('text', { x: W - mr + 6, y: y(v) + 4, class: 't-axis' }); t.textContent = usd(v); }
    if (M.start && M.start >= lo && M.start <= hi) { mk('line', { x1: ml, x2: W - mr, y1: y(M.start), y2: y(M.start), class: 't-base' }); }
    mk('polygon', { points: `${x(C[0][0]).toFixed(1)},${H - mb} ${line} ${x(C[C.length - 1][0]).toFixed(1)},${H - mb}`, class: 't-area ' + (up ? 'up' : 'down') }); mk('polyline', { points: line, class: 't-line ' + (up ? 'up' : 'down') });
    mk('circle', { cx: x(C[C.length - 1][0]), cy: y(C[C.length - 1][1]), r: 3.2, class: 't-last ' + (up ? 'up' : 'down') });
    const a = mk('text', { x: ml, y: H - 5, class: 't-axis' }); a.textContent = when(C[0][0]); const b = mk('text', { x: W - mr, y: H - 5, class: 't-axis', 'text-anchor': 'end' }); b.textContent = when(C[C.length - 1][0]);
    box.appendChild(svg);
    box.appendChild(el('div', 'g-hint', `${ui.range === 'all' ? 'Since the first reading' : 'In this period'}: ${usd2(C[C.length - 1][1] - C[0][1])} (${pc(100 * (C[C.length - 1][1] / C[0][1] - 1))}), low ${usd(lo0)}, high ${usd(hi0)}.${M.start ? ' The dashed line is the starting value.' : ''}`));
  }

  // ---- Overview ----
  function overview(root) {
    const M = calc(), f = M.perf, st = M.stats;
    // three parts: the figures on top and everything under the chart are drawn again at each reading; the chart in between stays (a drag or a pinch on it is never cut)
    let A = root.querySelector(':scope > .t-ov-a'), Bc = root.querySelector(':scope > .t-ov-b'), Z = root.querySelector(':scope > .t-ov-c');
    if (!A || !Bc || !Z) { root.textContent = ''; A = root.appendChild(el('div', 't-ov-a')); Bc = root.appendChild(el('div', 't-ov-b')); Z = root.appendChild(el('div', 't-ov-c')); }
    A.textContent = ''; Z.textContent = ''; status(A, M);
    const top = A.appendChild(el('div', 't-top')); showValue(top.appendChild(el('div', 't-value')), M.value);
    const sub = top.appendChild(el('div', 't-sub'));
    if (f.total != null) { sub.appendChild(el('b', sign(f.total), `${usd2(f.total)} (${pc(f.totalPct)})`)); sub.appendChild(document.createTextNode(' since the start')); }
    if (f.day != null) { sub.appendChild(el('span', 't-sep', '·')); sub.appendChild(el('b', sign(f.day), `${usd2(f.day)} (${pc(100 * f.day / f.dayBase)})`)); sub.appendChild(document.createTextNode(' today')); }
    chart(Bc, M); liveFollow(Bc, M); root = Z;
    head(root, 'Result'); let g = root.appendChild(el('div', 'g-stats'));
    tile(g, 'Open positions', usd2(M.run), `${M.live ? M.positions.length : M.recOpen.length} open, ${M.live ? M.waiting.length : M.recWait} waiting`, sign(M.run));
    tile(g, 'Closed trades', usd2(st.realized), st.n ? `${st.n} closed since the start` : 'none closed yet', sign(st.realized));
    tile(g, 'This week', f.week != null ? usd2(f.week) : '–', f.week != null ? 'change in value over 7 days' : 'needs a week of readings', f.week != null ? sign(f.week) : '');
    tile(g, 'Costs paid', usd(st.fees), 'fees booked by eToro');
    // risk, exposure and the trade statistics: one fold (the audit of 24 Nov 2026: 15 tiles under the chart)
    for (const [k, v] of Object.entries(M.P.paused || {})) root.appendChild(el('div', 'g-line g-warn', `Paused by the program: ${ARM[k] || k} since ${dayKey(v.since + 'T12:00:00Z')} (${String(v.why || '').replace(/-(?=\d)/g, '−')}).`));
    // build 187: the trend core in one line, each fund in or out; the two averages and the date of the last turn behind a tap
    { const C = M.P.core || {}, fs = [3000, 3006].map((id) => C[id]).filter((x) => x && x.s); if (fs.length) { const d = SRApp.disclosure(root, 'demo-core', `Trend core: ${fs.map((x) => `${x.s} ${x.up ? 'in' : 'out'}`).join(' · ')}`); d.classList.add('t-core');
      for (const x of fs) d.appendChild(el('div', 'g-line', `${x.s}: 50-day average ${x.fast} ${x.up ? 'above' : 'under'} its 200-day ${x.slow} since ${x.since}, so ${x.up ? 'held' : 'in cash'}.`));
      d.appendChild(el('div', 'g-hint', 'About a quarter of the account in each fund while its 50-day average is above its 200-day, bought as cash allows; sold when it falls under. No stop or target.')); } }
    const more = SRApp.disclosure(root, 'trading-more', 'Risk, exposure and statistics'); root = more;
    head(root, 'Risk'); g = root.appendChild(el('div', 'g-stats'));
    tile(g, 'Worst fall so far', f.dd < 0 ? pc(f.dd) : '0%', `from a high of ${usd(f.peak || M.value)}`, f.dd < -0.005 ? 'down' : '');
    tile(g, 'If every stop is hit', usd(-M.riskOpen), M.value ? `${(100 * M.riskOpen / M.value).toFixed(2)}% of the account, from here` : '', M.riskOpen > 0 ? 'down' : '');
    tile(g, 'In the market', M.value ? `${Math.round(100 * M.gross / M.value)}%` : '–', `long ${usd(M.long)} · short ${usd(M.short)}`);
    tile(g, 'Net direction', M.value ? pc(100 * M.net / M.value, 0) : '–', M.net >= 0 ? 'net long' : 'net short');
    tile(g, 'Money set aside', usd(M.margin), `${M.gross > 0 && M.margin > 0 ? (M.gross / M.margin).toFixed(1) + '× leverage on average' : 'no position'}`);
    tile(g, 'Free cash', usd(M.cash - M.frozen), M.frozen ? `${usd(M.frozen)} held for waiting orders` : '');
    tile(g, 'Sharpe ratio', f.sharpe != null && f.days >= 60 ? f.sharpe.toFixed(2) : '–', f.sharpe != null && f.days >= 60 ? `from ${f.days} days, on a year` : `needs 60 days of history (${f.days} so far)`);
    // exposure by sector, country and currency (net: long minus short), and the positions that move together
    if (M.positions.length && M.value > 0) {
      head(root, 'Exposure, net');
      const ex = (m, k) => { const L = [...m.entries()].filter(([, v]) => Math.abs(v) >= M.value * 0.005).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); if (!L.length) return; const d = root.appendChild(el('div', 't-expo')); d.appendChild(el('span', 't-expo-k', k));
        for (const [n, v] of L.slice(0, 5)) d.appendChild(el('span', 't-expo-v ' + (v >= 0 ? 'up' : 'down'), `${n} ${v >= 0 ? '+' : '−'}${Math.round(100 * Math.abs(v) / M.value)}%`)); if (L.length > 5) d.appendChild(el('span', 't-expo-v', `+${L.length - 5} more`)); };
      ex(M.expo.sec, 'Sector'); ex(M.expo.cty, 'Country'); ex(M.expo.cur, 'Currency');
      const pos = M.positions.slice().sort((a, b) => corrKey(a).localeCompare(corrKey(b)));
      const key = pos.map(corrKey).join(',');
      corrSoon(pos, key);
      if (key === cor.key) {
        const tog = cor.pairs.filter((x) => x.s > 0.7).slice(0, 3), off = cor.pairs.filter((x) => x.s < -0.7).slice(0, 2);
        for (const { i, j, s } of tog) {
          const a = pos[i], b = pos[j];
          root.appendChild(el('div', 'g-line g-warn', `${a.sym} and ${b.sym} move together (${s.toFixed(2)}). ${usd(a.risk + b.risk)} at risk at their stops.`));
        }
        for (const { i, j, s } of off) root.appendChild(el('div', 'g-hint', `${pos[i].sym} and ${pos[j].sym} offset each other (${s.toFixed(2).replace('-', '−')}).`));
        if (cor.total && cor.pairs.length === cor.total && !tog.length) root.appendChild(el('div', 'g-hint', 'No two positions move closely together (60 days).'));
      }
    }
    head(root, 'Trade statistics'); const quality = root;
    g = quality.appendChild(el('div', 'g-stats'));
    tile(g, 'Trades with a gain', st.winPct != null ? `${Math.round(st.winPct)}%` : '–', st.n ? `${st.wins} of ${st.n}` : 'no closed trade yet');
    tile(g, 'Profit factor', st.pf == null ? '–' : st.pf === Infinity ? 'no loss yet' : st.pf.toFixed(2), 'gains divided by losses; above 1 earns');
    tile(g, 'Average gain / loss', `${st.avgWin != null ? usd2(st.avgWin) : '–'} / ${st.avgLoss != null ? usd2(st.avgLoss) : '–'}`, 'per closed trade, after costs');
    tile(g, 'Result per trade', st.expR != null ? `${st.expR >= 0 ? '+' : '−'}${Math.abs(st.expR).toFixed(2)} R` : '–', 'average, in units of the money risked', st.expR != null ? sign(st.expR) : '');
    tile(g, 'How they ended', st.n ? `${st.target} target · ${st.stop} stop · ${st.time} time` : '–', st.n ? `${st.n - st.target - st.stop - st.time} otherwise` : '');
    tile(g, 'Average holding time', st.hold != null ? span(st.hold) : '–', '');
    tile(g, 'Best trade', st.best ? usd2(st.best.net) : '–', st.best ? st.best.sym : '', st.best ? sign(st.best.net) : '');
    tile(g, 'Worst trade', st.worst ? usd2(st.worst.net) : '–', st.worst ? st.worst.sym : '', st.worst ? sign(st.worst.net) : '');
    const breakdown = root;
    const group = (key, names) => { const G = {}; for (const p of M.positions) { const o = G[key(p)] = G[key(p)] || { open: 0, run: 0, expo: 0, n: 0, won: 0, net: 0, r: 0, rn: 0 }; o.open++; o.run += p.pl; o.expo += p.expo; } for (const c of M.closed) { const o = G[key(c)] = G[key(c)] || { open: 0, run: 0, expo: 0, n: 0, won: 0, net: 0, r: 0, rn: 0 }; o.n++; o.won += c.net > 0 ? 1 : 0; o.net += c.net; if (c.r != null) { o.r += c.r; o.rn++; } }
      const tb = breakdown.appendChild(el('div', 't-table')); const hd = tb.appendChild(el('div', 't-tr t-th')); for (const h of ['', 'Open', 'Running', 'Closed', 'Gain %', 'Result', 'Per trade']) hd.appendChild(el('span', '', h));
      for (const [k, o] of Object.entries(G).sort((a, b) => (b[1].net + b[1].run) - (a[1].net + a[1].run))) { const r = tb.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', (names && names[k]) || k)); r.appendChild(el('span', '', String(o.open))); r.appendChild(el('span', sign(o.run), o.open ? usd2(o.run) : '–')); r.appendChild(el('span', '', String(o.n))); r.appendChild(el('span', '', o.n ? Math.round(100 * o.won / o.n) + '%' : '–')); r.appendChild(el('span', sign(o.net), o.n ? usd2(o.net) : '–')); r.appendChild(el('span', '', o.rn ? `${o.r / o.rn >= 0 ? '+' : '−'}${Math.abs(o.r / o.rn).toFixed(2)} R` : '–')); }
      if (!Object.keys(G).length) tb.appendChild(el('div', 'g-hint', 'Nothing yet.')); };
    head(breakdown, 'By rule'); group((x) => x.arm, ARM);
    head(breakdown, 'By asset class'); group((x) => x.cls);
    if ([...M.positions, ...M.closed].some((x) => x.t && x.t.fast && x.t.now)) {
      head(breakdown, 'Fast trades: did the signal hold?');
      group((x) => (!(x.t && x.t.fast) ? 'Other trades' : x.t.faded ? 'Signal faded or reversed' : 'Signal held'));
      breakdown.appendChild(el('div', 'g-hint', 'The program checks fast signals hourly. It does not close a trade when the signal fades.'));
    }
    return true;
  }

  // ---- Positions ----
  // Build 167 (Matteo, 28 Nov 2026: "I would like to visualize the open position more compactly, and if I click on the single asset
  // have more information. The first thing I want to see is the entire portfolio with the open asset positions split in percentage
  // (also show the percentage of cash) something similar to etoro, but more customizable"): the split first (book.js), then one
  // compact row a position with the figures the reader picks; a tap opens eToro's figures, the stop and target, why, the chart.
  const pcs = (x) => (window.SRBook ? SRBook.share(x) : x.toFixed(1) + '%');
  function posDetail(panel, p, M) {
    const B = window.SRBook, u = +(p.o && p.o.units) || (p.entry > 0 ? p.amount * p.lev / p.entry : 0), val = p.amount + p.pl;
    B.grid(panel, [['Units', u > 0 ? u.toLocaleString('en-US', { maximumFractionDigits: u >= 100 ? 2 : 5 }) : null], ['Open', px(p.entry)], ['Now', px(p.now)], ['Stop (SL)', p.stop > 0 ? px(p.stop) : '–', 'down'], ['Target (TP)', p.target > 0 ? px(p.target) : '–', 'up'],
      ['Invested', usd(p.amount)], ['Net value', usd(val)], ['Today', p.day != null ? usd2(p.day) : '–', p.day != null ? sign(p.day) : ''], ['P/L', `${usd2(p.pl)} (${pc(p.plPct)})`, sign(p.pl)], ['Share', M.value > 0 ? pcs(100 * val / M.value) : '–'],
      ['Position', `${usd(p.expo)}${p.lev > 1 ? ' ×' + p.lev : ''}`], ['Opened', p.opened > 0 ? new Date(p.opened).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null], ['Ends in', p.due ? span(Math.max(0, p.due - Date.now())) : null]]);
    // where the price stands between the stop and the target
    if (p.stop > 0 && p.target > 0) { const lo = Math.min(p.stop, p.target), hi = Math.max(p.stop, p.target), at = (v) => Math.max(0, Math.min(100, 100 * (v - lo) / (hi - lo || 1))), flip = p.side < 0;
      const tr = panel.appendChild(el('div', 't-track')); const fill = tr.appendChild(el('i', 't-fill ' + sign(p.pl))); const a = at(p.entry), c = at(p.now); fill.style.left = Math.min(a, c) + '%'; fill.style.width = Math.abs(c - a) + '%';
      const e = tr.appendChild(el('i', 't-entry')); e.style.left = a + '%'; const n = tr.appendChild(el('i', 't-now ' + sign(p.pl))); n.style.left = c + '%';
      const ends = panel.appendChild(el('div', 't-ends')); ends.appendChild(el('span', flip ? 'up' : 'down', `${flip ? 'target' : 'stop'} ${px(lo)}`)); ends.appendChild(el('span', '', `now ${px(p.now)}`)); ends.appendChild(el('span', flip ? 'down' : 'up', `${flip ? 'stop' : 'target'} ${px(hi)}`)); }
    panel.appendChild(el('div', 't-l2', `${ARM[p.arm] || (p.arm === 'hand' ? 'Opened by hand' : p.arm)}${p.cls ? ' · ' + p.cls : ''}${p.sec ? ' · ' + p.sec : ''}`));
    const sc = (x) => (Math.round(x * 1000) / 10).toFixed(1), bar = ((window.SRTA && window.SRTA.model && window.SRTA.model()) || {}).buy;
    if (p.t && p.score != null) { const n = p.t.now, nowS = n ? n.score : p.msNow, faded = n ? n.state !== 'holds' : p.side > 0 && p.buyNow === false;
      panel.appendChild(el('div', 't-l2' + (faded ? ' g-warn' : ''), `Why: score ${sc(p.score)} at entry${nowS != null ? ` → ${sc(nowS)} now` : ''}${p.side > 0 && bar ? ` (buy from ${sc(bar)})` : p.side < 0 && !p.t.fast ? ' (lowest among big US shares)' : ''}${n ? ` · ${n.state === 'holds' ? 'holds' : n.state === 'gone' ? 'faded' : 'reversed'}` : faded ? ' · faded' : ''}`)); }
    const ex2 = [p.risk > 0 ? `If stopped ${usd(-p.risk)}` : null, p.t && p.t.best != null ? `best ${rtxt(p.t.best)}` : null, p.t && p.t.worst != null ? `worst ${rtxt(p.t.worst)}` : null].filter(Boolean);
    if (ex2.length) panel.appendChild(el('div', 't-l2', ex2.join(' · ')));
    if (p.soft) panel.appendChild(el('div', 't-l2 g-warn', `Stop watched by the program at ${px(p.stop)} (eToro's own: ${px(p.etoroStop)}).`));
    const go = panel.appendChild(el('button', 'bk-go', 'Chart and more ›')); go.type = 'button'; go.addEventListener('click', () => openAsset(p));
  }
  function positions(root) {
    const dm = (t) => (isFinite(t) ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '–');
    const M = calc(); root.textContent = ''; const B = window.SRBook, redraw = () => SRApp.renderDraw('tradepos');
    if (B && M.value > 0 && (M.live || !M.recOpen.length)) {   // without eToro there is no value for each position: no split drawn from nothing
      head(root, 'Portfolio split');
      B.split(root, { id: 'demo', total: M.value, cash: M.cash, redraw, items: M.positions.map((p) => ({ value: p.amount + p.pl, order: p.opened || 0, by: { asset: p.sym, cls: p.cls || 'Other', sec: p.sec || (p.cls && p.cls !== 'Stocks' ? p.cls : 'Not known'), rule: ARM[p.arm] || (p.arm === 'hand' ? 'By hand' : p.arm), side: p.side > 0 ? 'Long' : 'Short' } })),
        groups: [['asset', 'Asset'], ['cls', 'Class'], ['sec', 'Sector'], ['rule', 'Rule'], ['side', 'Long / short']] });
    }
    // build 168: the rows sort by a tap on a column's name (book.js); the sort chips that were here are gone (each was a column:
    // Result = P/L, Size = Position, Nearest stop = To stop, Newest = Opened). With no column chosen, the best result first.
    head(root, `Open positions (${M.live ? M.positions.length : M.recOpen.length})`);
    const pos = M.positions.slice().sort((a, b) => b.pl - a.pl);
    if (!M.live && M.recOpen.length && B) {
      root.appendChild(el('div', 'g-hint', `From the VM's record of ${when(M.P.made)}. Gains need eToro's answer.`));
      B.rows(root, { id: 'demo-rec', head: 'Asset', redraw, fields: [['size', 'Position'], ['entry', 'Open'], ['stop', 'Stop'], ['target', 'Target'], ['opened', 'Opened']], defaults: ['size', 'entry', 'stop'],
        items: M.recOpen.map((t) => ({ key: String(t.positionId || t.id), name: t.s, tag: `${t.side > 0 ? '' : 'Short'}${t.lev > 1 ? ' ×' + t.lev : ''}`.trim(), lead: (n) => { if (window.SRLogo) window.SRLogo.lead(n, t.id, t.s, 22); },
          cells: { size: [usd(t.size), '', +t.size || null], entry: [px(t.entry), '', +t.entry || null], stop: [t.stop > 0 ? px(t.stop) : '–', '', t.stop || null], target: [t.target > 0 ? px(t.target) : '–', '', t.target || null], opened: [dm(Date.parse(t.opened)), '', Date.parse(t.opened) || null] },
          detail: (panel) => { panel.appendChild(el('div', 't-l2', `${ARM[t.arm] || t.arm} · invested ${usd(t.amount)}`)); const go = panel.appendChild(el('button', 'bk-go', 'Chart and more ›')); go.type = 'button'; go.addEventListener('click', () => openAsset({ sym: t.s, id: t.id, t })); } })) });
    } else if (!pos.length) root.appendChild(el('div', 'g-hint', M.live ? 'No open position.' : 'Waiting for eToro.'));
    else if (B) B.rows(root, { id: 'demo-pos', head: 'Asset', redraw,
      fields: [['pl', 'P/L'], ['pct', 'P/L %'], ['share', 'Share'], ['day', 'Today'], ['value', 'Value'], ['move', 'Move %'], ['r', 'R'], ['price', 'Price'], ['stop', 'To stop'], ['left', 'Ends in'], ['size', 'Position'], ['opened', 'Opened']],
      defaults: ['pl', 'pct', 'share'],
      items: pos.map((p) => { const val = p.amount + p.pl, toStop = p.stop > 0 && p.now > 0 ? 100 * Math.abs(p.now - p.stop) / p.now : null;
        return { key: String((p.o && p.o.positionID) || p.id), name: p.sym, tag: `${p.side > 0 ? '' : 'Short'}${p.lev > 1 ? ' ×' + p.lev : ''}`.trim(), lead: (n) => { if (window.SRLogo) window.SRLogo.lead(n, p.id, p.sym, 22); },
          cells: { pl: [usd2(p.pl), sign(p.pl), p.pl], pct: [pc(p.plPct), sign(p.pl), p.plPct], share: [M.value > 0 ? pcs(100 * val / M.value) : '–', '', M.value > 0 ? val / M.value : null], day: p.day != null ? [usd2(p.day), sign(p.day), p.day] : ['–', '', null], value: [usd(val), '', val],
            move: [Number.isFinite(p.move) ? pc(p.move) : '–', sign(p.move), Number.isFinite(p.move) ? p.move : null],
            r: [p.r != null ? `${p.r >= 0 ? '+' : '−'}${Math.abs(p.r).toFixed(2)}` : '–', p.r != null ? sign(p.r) : '', p.r != null ? p.r : null], price: [px(p.now), '', p.now], stop: [toStop != null ? toStop.toFixed(1) + '%' : '–', toStop != null && toStop < 2 ? 'down' : '', toStop],
            left: [p.due ? span(Math.max(0, p.due - Date.now())) : '–', '', p.due || null], size: [usd(p.expo), '', p.expo], opened: [p.opened > 0 ? dm(p.opened) : '–', '', p.opened > 0 ? p.opened : null] },
          detail: (panel) => posDetail(panel, p, M) }; }) });
    if (M.waiting.length) head(root, `Orders waiting for the market (${M.waiting.length})`);
    if (M.waiting.length && B) B.rows(root, { id: 'demo-wait', head: 'Order', redraw,
      fields: [['amount', 'Amount'], ['stop', 'Stop'], ['target', 'Target'], ['sent', 'Sent']], defaults: ['amount', 'sent'], limit: 5,
      items: M.waiting.map((w, i) => ({ key: String(w.t && w.t.placed ? w.sym + w.t.placed : w.sym + i), name: w.sym, tag: `${w.side > 0 ? 'Buy' : 'Short'} · ${ARM[w.arm] || w.arm}`, lead: (n) => { if (window.SRLogo) window.SRLogo.lead(n, w.id, w.sym, 22); },
        cells: { amount: [usd(w.amount), '', +w.amount || null], stop: [w.stop ? px(w.stop) : '–', '', w.stop || null], target: [w.target ? px(w.target) : '–', '', w.target || null], sent: [dm(w.placed), '', isFinite(w.placed) ? w.placed : null] },
        detail: (panel) => { panel.appendChild(el('div', 't-l2', `${isFinite(w.placed) ? 'Sent ' + when(w.placed) + ' · ' : ''}opens when its market opens${w.stop ? ` · planned stop ${px(w.stop)} · target ${px(w.target)}` : ''}`));
          const go = panel.appendChild(el('button', 'bk-go', 'Chart and more ›')); go.type = 'button'; go.addEventListener('click', () => openAsset(w)); } })) });
    const stuck = (M.P.open || []).filter((t) => t.status !== 'open' && M.live && !M.waiting.some((w) => w.t === t) && !M.positions.some((p) => p.t === t));
    if (stuck.length) { head(root, 'Orders eToro did not open'); for (const t of stuck) root.appendChild(el('div', 'g-hint', `${t.s}: sent ${when(t.placed)}; eToro neither opened it nor keeps it waiting. No money was taken. The program clears it at its next look.`)); }
    return true;
  }

  // ---- History (build 167, Matteo: "also the history of trades should be added", with eToro's History as the picture) ----
  function history(root) {
    const M = calc(); root.textContent = ''; const B = window.SRBook, redraw = () => SRApp.renderDraw('tradehist');
    const arms = ['all', ...new Set(M.closed.map((c) => c.arm))];
    const list = M.closed.filter((c) => ui.arm === 'all' || c.arm === ui.arm);
    head(root, `Closed trades (${list.length})`);
    if (arms.length > 2) { const bar = root.appendChild(el('div', 't-chips'));
      for (const k of arms) { const b = bar.appendChild(el('button', 't-chip' + (ui.arm === k ? ' on' : ''), k === 'all' ? 'All rules' : ARM[k] || k)); b.type = 'button'; b.addEventListener('click', () => { ui.arm = k; SRApp.renderDraw('tradehist'); }); } }
    if (!B) return true;
    // the account's value at a moment: its starting value before the first trade, else the nearest point of its curve (within a day)
    const first = Math.min(...[...M.closed, ...M.positions].map((x) => x.opened).filter((t) => t > 0), Date.now());
    const valueAt = (t) => { if (ui.arm !== 'all') return null; if (M.start && t <= first) return M.start; const C = M.curve || []; let best = null; for (const q of C) if (Math.abs(q[0] - t) < 864e5 && (!best || Math.abs(q[0] - t) < Math.abs(best[0] - t))) best = q; return best ? best[1] : null; };
    B.history(root, { id: 'demo-hist' + (ui.arm === 'all' ? '' : '-' + ui.arm), redraw, valueAt, valueNow: ui.arm === 'all' ? M.value : 0,
      trades: list.map((c) => ({ market: String(c.id || c.sym), name: c.sym, lead: (n) => { if (window.SRLogo) window.SRLogo.lead(n, c.id, c.sym, 22); }, at: c.at, opened: c.opened, invested: c.amount || 0, net: c.net, fees: c.fees || 0,
        line: (L) => { const r = L.appendChild(el('button', 'bk-tr')); r.type = 'button'; r.addEventListener('click', () => openAsset(c));
          r.appendChild(el('span', '', `${c.side > 0 ? 'Buy' : 'Short'}${c.lev > 1 ? ' ×' + c.lev : ''} · ${px(c.entry)} → ${px(c.exit)} (${pc(100 * c.side * (c.exit / c.entry - 1))})`));
          r.appendChild(el('b', sign(c.net), `${usd2(c.net)}${c.r != null ? ` · ${c.r >= 0 ? '+' : '−'}${Math.abs(c.r).toFixed(2)} R` : ''}`));
          r.appendChild(el('span', 'bk-tr-s', `ended by ${c.how}${isFinite(c.opened) ? ` · held ${span(c.at - c.opened)}` : ''} · closed ${when(c.at)}${c.fees ? ` · fees ${usd2(-c.fees).replace('−', '')}` : ''} · ${ARM[c.arm] || c.arm}`)); } })) });
    return true;
  }

  // ---- Log: what the program did, one fold a day with its count on the fold (the audit of 24 Nov 2026: a wall of "skipped") ----
  const dayKey = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const reasonOf = (x) => { const i = x.indexOf(': '); return i < 0 ? ['', x] : [x.slice(0, i), x.slice(i + 2).replace(/\s*\([^)]*\)/g, '').trim()]; };
  function programLog(root) {
    const M = calc(), V = S().review(), E = V && V.entries ? V.entries : []; root.textContent = '';
    // what the last review asks of Matteo, first on the page (it was inside the review's text, under "Next")
    const asks = E.length ? (E[E.length - 1].next || []).filter((x) => /^Matteo\b/.test(x)).map((x) => x.replace(/^Matteo\s*:\s*/, '')) : [];
    if (asks.length) { head(root, `For you (${asks.length})`); for (const x of asks) root.appendChild(el('div', 'g-line t-ask', x.charAt(0).toUpperCase() + x.slice(1))); }
    head(root, 'What the program did');
    const all = (M.P.log || []).slice().reverse(), log = all.filter((l) => l.sent || l.dry || (l.opened || []).length || (l.closed || []).length || (l.skipped || []).length || (l.notes || []).length).slice(0, 60);
    const lastRun = all[0];
    if (lastRun && lastRun.mode === 'dry') root.appendChild(el('div', 'g-hint g-warn t-drywhy', `The program is on dry runs: it looks, but sends no order.${lastRun.why ? ' Reason: ' + lastRun.why + '.' : ''}`));
    // looks with nothing to do are not listed; when that is all there is, say so (20 Nov 2026: 40 quiet looks read "Nothing recorded yet")
    if (!log.length) { root.appendChild(el('div', 'g-hint t-logquiet', all.length ? `Nothing to do in its last ${all.length} look${all.length === 1 ? '' : 's'} (since ${when(all[all.length - 1].at)}): no order sent, no trade closed.` : 'Nothing recorded yet.')); return true; }
    const days = new Map(); for (const l of log) { const k = dayKey(l.at); if (!days.has(k)) days.set(k, []); days.get(k).push(l); }
    let first = true;
    for (const [k, L] of days) {
      const sent = L.reduce((x, l) => x + (l.opened || []).length, 0), closed = L.reduce((x, l) => x + (l.closed || []).length, 0), skipped = L.reduce((x, l) => x + (l.skipped || []).length, 0), dry = L.reduce((x, l) => x + (l.mode === 'dry' && l.dry ? l.dry : 0), 0);
      const d = fold(root, 'log:' + k, 't-logday', `${k} · ${[sent ? `${sent} sent` : null, closed ? `${closed} closed` : null, skipped ? `${skipped} skipped` : null, dry ? `${dry} on a dry run` : null].filter(Boolean).join(' · ') || 'notes only'}`, first); first = false;
      for (const l of L) {
        const x = d.appendChild(el('div', 't-log')); x.appendChild(el('b', '', clock(new Date(l.at).getTime()))); const parts = [];
        if ((l.opened || []).length) parts.push('sent ' + l.opened.map((y) => y.replace(' fast-short', ' (fast short)').replace(' fast-buy', ' (fast buy)').replace(' short', ' (short)').replace(' buy', ' (buy)')).join(', '));
        for (const c of l.closed || []) parts.push(`${c.s} closed by ${c.how}${c.net != null ? ' ' + usd2(c.net) : ''}`);
        // the skipped ones grouped by their reason: "not enough cash left: VAR.OL, SU, CNQ"
        const by = new Map(); for (const y of l.skipped || []) { const [sym, why] = reasonOf(y); if (!by.has(why)) by.set(why, []); by.get(why).push(sym); }
        for (const [why, syms] of by) parts.push(`skipped ${syms.length > 1 ? syms.length + ' ' : ''}(${why || 'no reason given'}): ${syms.filter(Boolean).join(', ')}`);
        if (l.mode === 'dry' && l.dry) parts.push(`dry run: would have sent ${l.dry} order${l.dry === 1 ? '' : 's'}, sent none`);
        if (parts.length) x.appendChild(el('span', '', ' ' + parts.join(' · ')));
        if ((l.notes || []).length) x.appendChild(el('div', 'g-hint', l.notes.join(' · ')));
      }
    }
    return true;
  }

  // ---- Rules and review ----
  function review(root) {
    const M = calc(), P = M.P, R = M.rules, V = S().review(), E = V && V.entries ? V.entries.slice().reverse() : []; root.textContent = '';
    head(root, 'Reviews');
    if (!E.length) root.appendChild(el('div', 'g-hint', 'The first review appears here after its first morning run (06:47).'));
    // build 187: the weekly review (a scheduled session that reads every record and improves what it may) writes into the same file,
    // with what the week showed, what it changed and what needs Matteo's yes; it is named as such, its proposals counted in its title
    E.slice(0, 7).forEach((e) => { const wk = e.kind === 'weekly', d = fold(root, 'rev:' + (wk ? 'w' : '') + e.date, 't-rev' + (wk ? ' t-revw' : ''), '', false); d.firstChild.remove(); d.appendChild(el('summary', '', `${wk ? 'Weekly review · ' : ''}${dayKey(e.date + 'T12:00:00Z')}${e.account && e.account.equity ? ` · ${usd(e.account.equity)}` : ''}${(e.proposals || []).length ? ` · ${e.proposals.length} need${e.proposals.length > 1 ? '' : 's'} your yes` : ''}${(e.decisions || []).length ? ` · ${e.decisions.length} decision${e.decisions.length > 1 ? 's' : ''}` : ''}`));
      for (const [k, t] of [['health', 'Health'], ['findings', 'What the week showed'], ['changes', 'Changed'], ['proposals', 'Needs your yes'], ['decisions', 'Decisions'], ['questions', 'Questions asked'], ['next', 'Next']]) { if (!(e[k] || []).length) continue; d.appendChild(el('div', 't-revh', t)); for (const x of e[k]) d.appendChild(el('div', /^ALERT/.test(x) ? 'g-line g-warn' : 'g-line', x)); } });
    const A = S().audit();
    if (A && A.live) {
      const tr = A.live.trades || [], bad = tr.filter((x) => (x.issues || []).length), ms = A.live.missed || [];
      const outer = root; root = fold(outer, 'audit', 't-rev t-audit', `Check of the orders · ${tr.length} trade${tr.length === 1 ? '' : 's'}, ${bad.length ? bad.length + ' with a difference' : 'no difference'}, ${ms.length} signal${ms.length === 1 ? '' : 's'} not taken`, false);
      root.appendChild(el('div', 'g-line' + (bad.length ? ' g-warn' : ''), `${when(A.made)}: ${tr.length} fast trade${tr.length === 1 ? '' : 's'} compared with a replay of the rule on eToro's 1-hour candles: ${bad.length ? bad.length + ' with a difference' : 'no difference'}${tr.length ? `; opened ${Math.round(tr.reduce((x, y) => x + (y.delay || 0), 0) / tr.length)} seconds after the signal on average` : ''}.`));
      for (const x of bad) root.appendChild(el('div', 'g-line g-warn', `${x.s} ${x.side > 0 ? 'buy' : 'short'} of ${when(x.signal)}: ${x.issues.join('; ')}`));
      root.appendChild(el('div', 'g-line' + (ms.length ? ' g-warn' : ''), ms.length ? `Signals the program did not take: ${ms.map((x) => `${x.s} ${x.side > 0 ? 'buy' : 'short'} ${when(x.signal)}`).join(', ')}.` : 'No signal of the replay was left untaken.'));
      const V = A.variants || {}, W = A.whole || {};
      if (Object.keys(V).length) { root.appendChild(el('div', 't-revh', `The same rule on ${Math.round((W.hours || 0) / 168)} weeks of candles, before costs`));
        const tb = root.appendChild(el('div', 't-table t-t4')); const hd = tb.appendChild(el('div', 't-tr t-th')); for (const h of ['While a trade is on', 'Trades', 'Gain %', 'Per trade']) hd.appendChild(el('span', '', h));
        for (const [k, v] of Object.entries(V)) { const r = tb.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', k.charAt(0).toUpperCase() + k.slice(1))); r.appendChild(el('span', '', String(v.n))); r.appendChild(el('span', '', v.share != null ? Math.round(v.share * 100) + '%' : '–')); r.appendChild(el('span', sign(v.avgR), v.avgR != null ? `${v.avgR >= 0 ? '+' : '−'}${Math.abs(v.avgR).toFixed(2)} R` : '–')); }
        root.appendChild(el('div', 'g-hint', 'R is the money risked on a trade. Costs take about 0.02 to 0.07 R per trade, and on this many trades anything within 0.07 R of zero is chance. Run again every night on the VM.')); }
      root = outer;
    }
    const base = root; root = fold(base, 'rules', 't-rev', `The rules in force · version ${(R && R.version) || 1}`, false);
    if (R.arms) for (const [k, v] of Object.entries(R.arms)) root.appendChild(el('div', 'g-line', `${ARM[k] || k}${(P.paused || {})[k] ? ' (PAUSED)' : ''}: ${v}`));
    if (R.risk) { const F = R.fast || {}; root.appendChild(el('div', 'g-hint', `Nightly trades: ${(R.risk * 100).toFixed(2)}% of the account at risk each, at most ${(R.maxPosition * 100).toFixed(0)}% per position, ${R.maxNew} new a night, ${R.maxOpen} open, stop and target ${R.stopATR} ATR away, ${R.days} days at most, no leverage, companies of at least $${(R.minCap / 1e9).toFixed(0)} billion${R.resultsDays ? `, no new share when its results are due within ${R.resultsDays} trading days` : ''}.`));
      if (F.risk) root.appendChild(el('div', 'g-hint', `Fast trades: ${(F.risk * 100).toFixed(2)}% at risk each, about ${(F.margin * 100).toFixed(0)}% set aside (so with leverage), at most ${F.maxOpen} open and ${F.maxNew} new per hour, ${F.hours} hours at most, nothing new around the nightly rollover, flat for the weekend.`));
      root.appendChild(el('div', 'g-hint', `A rule with ${R.pauseAfter} closed trades and an average under ${R.pauseBelow} R is paused by the program itself. Rules version ${R.version}.`)); }
    root = base;
    head(root, 'System');
    const g = root.appendChild(el('div', 'g-stats'));
    tile(g, 'eToro reading', M.live ? 'live' : 'not live', M.live ? `every 5 seconds · ${clock(M.L.at)}` : String(M.L.err || 'connecting'), M.live ? 'up' : 'down');
    tile(g, 'VM record', P.made ? when(P.made) : '–', S().vmSilent() ? 'SILENT: see the note at the top' : P.mode === 'live' ? 'orders are being sent (demo)' : P.mode ? 'dry run: no orders' : '', S().vmSilent() ? 'down' : '');
    tile(g, 'VM timetable', '5 min · 02:15', 'a look every 5 minutes on weekdays, also during the scan; scan, orders and the check of the orders at 02:15');
    tile(g, 'Daily review', E.length ? dayKey(E[0].date + 'T12:00:00Z') : '–', 'every morning but Monday, 06:47');
    return true;
  }

  // ---- Progress: is the system getting better? ----
  // Three questions, each answered from the record: does a rule earn money beyond chance, does the program do what its rule says,
  // and are fewer faults found as the days pass. Nothing here is a forecast.
  const NEED = 30;                                                             // closed trades before a rule is judged at all
  const judge = (rs) => {
    const n = rs.length, mean = n ? rs.reduce((a, b) => a + b, 0) / n : null, sd = n > 1 ? Math.sqrt(rs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (n - 1)) : null, m = n >= 5 && sd != null ? 1.96 * sd / Math.sqrt(n) : null;
    const v = n < NEED ? ['wait', `Too early: ${n} of ${NEED} trades`] : mean - m > 0 ? ['up', 'Earns, beyond chance'] : mean + m < 0 ? ['down', 'Loses, beyond chance'] : ['', 'No proof either way'];
    return { n, mean, m, cls: v[0], text: v[1] };
  };
  const rtxt = (x) => (x == null ? '–' : `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)} R`);
  // ---- Sharpe ratios: the yearly gain divided by its yearly swings, from daily results ----
  const sharpe = (r) => { const n = r.length; if (n < 10) return null; const m = r.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1)); if (!(sd > 0)) return null; const s = (m / sd) * Math.sqrt(252); return { s, n, give: 1.96 * Math.sqrt((1 + (s * s) / 2) / (n / 252)), yr: 252 * m, vol: sd * Math.sqrt(252) }; };   // give: 95% range of the estimate
  const corr = (a, b) => { const n = Math.min(a.length, b.length); if (n < 10) return null; const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : null; };
  const stx = (x) => (x == null ? '–' : (x.s < 0 ? '−' : '') + Math.abs(x.s).toFixed(2));
  function sharpeTable(root, rows) {
    const w = root.appendChild(el('div', 't-table t-t4')), h = w.appendChild(el('div', 't-tr t-th')); for (const x of ['Holding', 'Sharpe', 'Give or take', 'Moves with S&P']) h.appendChild(el('span', '', x));
    for (const [name, sub, x, c] of rows) { const r = w.appendChild(el('div', 't-tr')), nm = r.appendChild(el('span', 't-name', name)); if (sub) nm.appendChild(el('small', 't-sub', sub)); r.appendChild(el('span', x ? sign(x.s) : '', stx(x))); r.appendChild(el('span', '', x ? '±' + x.give.toFixed(1) : '–')); r.appendChild(el('span', '', c == null ? '–' : (c < -0.005 ? '−' : '') + Math.abs(c).toFixed(2))); }
    return w;
  }
  // the best size of a trading part laid over the 1x holding, on these days: from none to 20 times today's
  const bestSize = (sp, f) => { let best = { k: 0, s: sharpe(sp) }; for (let k = 0.5; k <= 20; k += 0.5) { const x = sharpe(sp.map((v, i) => v + k * f[i])); if (x && best.s && x.s > best.s.s + 1e-9) best = { k, s: x }; } return best; };
  function sharpeTest(root, M, A, costR) {
    const P = M.P, D = A && A.daily && Array.isArray(A.daily.days) ? A.daily : null;
    // 1. the fast rule, replayed by the nightly check on eToro's 1-hour candles, day by day beside the S&P 500 (weekend days count on the Monday)
    if (!D || D.days.length < 21) root.appendChild(el('div', 'g-hint', "The nightly check replays the fast rule on eToro's candles day by day; this test appears after its next run."));
    else {
      const risk = D.risk || 0.001, c = costR != null && isFinite(costR) ? costR : 0, sp = [], f = [], fn = []; let carry = [0, 0, 0, 0], prev = null, from = null, to = null;
      for (const [k, px, R, n, Rn, nn] of D.days) {
        const wd = new Date(k + 'T12:00:00Z').getUTCDay(); carry = [carry[0] + R, carry[1] + n, carry[2] + Rn, carry[3] + nn];
        if (wd === 0 || wd === 6 || !(px > 0)) continue;
        if (prev) { sp.push(px / prev - 1); f.push(risk * (carry[0] - c * carry[1])); fn.push(risk * (carry[2] - c * carry[3])); if (!from) from = k; to = k; }
        prev = px; carry = [0, 0, 0, 0];
      }
      const sS = sharpe(sp), sF = sharpe(f), sN = sharpe(fn), mix = (k, g) => sharpe(sp.map((v, i) => v + k * g[i])), bF = bestSize(sp, f), bN = bestSize(sp, fn);
      root.appendChild(el('div', 'g-line', `On ${sp.length} market days (${from} to ${to}) of the fast rule replayed on eToro's candles, ${c ? `after the costs measured on the demo's trades (${rtxt(-c)} each)` : 'before costs (none measured yet)'}, each trade risking ${(risk * 100).toFixed(1)}% of the account:`));
      sharpeTable(root, [
        ['S&P 500 alone, 1x', 'the plain holding', sS, 1],
        ['Fast rule alone', 'as it trades today', sF, corr(f, sp)],
        ['S&P 500 + fast rule', "at today's size", mix(1, f), corr(sp.map((v, i) => v + f[i]), sp)],
        ['S&P 500 + fast rule', '5 times the size', mix(5, f), corr(sp.map((v, i) => v + 5 * f[i]), sp)],
        ['Fast rule without target', 'alone', sN, corr(fn, sp)],
        ['S&P 500 + no-target rule', '5 times the size', mix(5, fn), corr(sp.map((v, i) => v + 5 * fn[i]), sp)],
      ]).classList.add('t-sharpe');
      const d = (mix(1, f) && sS) ? mix(1, f).s - sS.s : null, say = (b, nm) => (b.k === 0 ? `adding the ${nm} at any size lowers the ratio: on these days it does not help` : `the ratio is highest with the ${nm} at about ${b.k} times today's size (${stx(b.s)})`);
      root.appendChild(el('div', 'g-line', `${d == null ? '' : `At today's size the fast rule moves the S&P 500's ratio by ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}, against a range of ±${sS.give.toFixed(1)} that chance alone gives on so few days. `}On these days ${say(bF, 'rule as it is')}; ${say(bN, 'no-target version')}. ${sS && Math.abs((bF.s ? bF.s.s : sS.s) - sS.s) < sS.give ? 'Every difference is far inside the range of chance: nothing is proven either way yet.' : 'The difference is larger than chance alone would give on these days, but the replay is not real trading: confirm it on the demo first.'}`));
      root.appendChild(el('div', 'g-hint', "Sharpe ratio: the yearly gain divided by its yearly swings (above 1 is good, the S&P 500 has given about 0.4–0.5 over decades). \"Give or take\" is the 95% range of the estimate from this many days: two holdings are told apart only when they differ by more. \"Moves with S&P\" is the correlation of the daily results: 0 = independent, 1 = the same moves; an independent part that earns raises the ratio of the whole, one that loses after costs lowers it. Leverage alone never raises the ratio: it scales the gain and the swings together, and its financing costs lower it. The replay is before slippage and leaves out the nightly part."));
    }
    // 2. the demo itself, from its own value at the end of each day and the S&P 500 recorded beside it
    const C = (P.curve || []).filter((p) => p[1] > 0 && p[2] > 0), byDay = new Map(); for (const p of C) byDay.set(new Date(p[0]).toISOString().slice(0, 10), p);
    const dd = [...byDay.values()].sort((a, b) => a[0] - b[0]), ra = [], rs = []; for (let i = 1; i < dd.length; i++) { ra.push(dd[i][1] / dd[i - 1][1] - 1); rs.push(dd[i][2] / dd[i - 1][2] - 1); }
    if (ra.length < 20) root.appendChild(el('div', 'g-hint', `The demo itself: ${ra.length} ${ra.length === 1 ? 'day' : 'days'} with the S&P 500 beside it so far. Its own figures appear here after 20 days, and mean something after several months.`));
    else { root.appendChild(el('div', 'g-line', `The demo itself, on ${ra.length} days (its money is mostly cash, so "S&P 500 + demo" is the 1x holding plus the demo's daily change):`)); sharpeTable(root, [['S&P 500 alone, 1x', '', sharpe(rs), 1], ['Demo account', 'both parts', sharpe(ra), corr(ra, rs)], ['S&P 500 + demo', '', sharpe(rs.map((v, i) => v + ra[i])), corr(rs.map((v, i) => v + ra[i]), rs)]]); }
    const nightly = M.closed.filter((c) => c.t && c.r != null && !c.t.fast).length;
    if (!nightly) root.appendChild(el('div', 'g-hint', 'The nightly part has no closed trade yet, and no replay of it exists: it is left out of this test until it has a record.'));
  }

  function progress(root) {
    const M = calc(), P = M.P, V = S().review(), A = S().audit(); root.textContent = '';
    // the verdict open; each question after it is a fold, its title on the fold (the audit of 24 Nov 2026: 4.8 screens of tables)
    const base = root, sec = (t) => { root = fold(base, 'prog:' + t, 't-rev t-progsec', t, false); };
    const mine = M.closed.filter((c) => c.t && c.r != null), all = judge(mine.map((c) => c.r));
    // 1. the verdict
    head(root, 'Is there an edge yet?');
    const top = root.appendChild(el('div', 't-verdict ' + (all.cls === 'wait' ? '' : all.cls)));
    top.appendChild(el('div', 't-vbig', all.n < NEED ? 'Too early to say' : all.text));
    top.appendChild(el('div', 't-vsub', all.n < NEED ? `${all.n} of the ${NEED} closed trades needed before any rule can be judged. Until then every figure below is mostly chance.` : `${all.n} closed trades: ${rtxt(all.mean)} per trade, give or take ${all.m.toFixed(2)} R.`));
    const bar = top.appendChild(el('div', 't-need')); bar.appendChild(el('i')).style.width = Math.min(100, 100 * all.n / NEED) + '%';
    const tb = root.appendChild(el('div', 't-table t-t4')), hd = tb.appendChild(el('div', 't-tr t-th')); for (const h of ['Rule', 'Trades', 'Per trade', 'Give or take']) hd.appendChild(el('span', '', h));
    const rowsOf = (name, list) => { const j = judge(list.map((c) => c.r)), r = tb.appendChild(el('div', 't-tr')); const nm = r.appendChild(el('span', 't-name', name)); nm.appendChild(el('small', 't-sub ' + (j.cls === 'wait' ? '' : j.cls), j.text)); r.appendChild(el('span', '', String(j.n))); r.appendChild(el('span', sign(j.mean), rtxt(j.mean))); r.appendChild(el('span', '', j.m == null ? '–' : '±' + j.m.toFixed(2))); };
    for (const a of ['buy', 'short', 'fast-buy', 'fast-short']) rowsOf(ARM[a] + (P.paused && P.paused[a] ? ' (paused)' : ''), mine.filter((c) => c.arm === a));
    rowsOf('All rules', mine);
    root.appendChild(el('div', 'g-hint', 'R is the money risked on a trade: +1 R is a trade that won what it risked. "Give or take" is the range chance alone can produce on this many trades; a rule is said to earn only when its result stays above zero after taking that range off. A rule with 30 trades and a clearly negative result pauses itself.'));
    // 2. week by week, and by version of the rules
    sec('Week by week');
    const wk = new Map(); for (const c of mine) { const d = new Date(c.at); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); const k = d.toISOString().slice(0, 10); if (!wk.has(k)) wk.set(k, []); wk.get(k).push(c); }
    if (!wk.size) root.appendChild(el('div', 'g-hint', 'No closed trade of the program yet.'));
    else { const w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Week of', 'Trades', 'In R', 'In money']) h2.appendChild(el('span', '', h));
      for (const [k, list] of [...wk.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 12)) { const r = w.appendChild(el('div', 't-tr')), sr = list.reduce((a, c) => a + c.r, 0), sn = list.reduce((a, c) => a + c.net, 0); r.appendChild(el('span', 't-name', new Date(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))); r.appendChild(el('span', '', `${list.length} (${list.filter((c) => c.net > 0).length} won)`)); r.appendChild(el('span', sign(sr), rtxt(sr))); r.appendChild(el('span', sign(sn), usd2(sn))); } }
    const vers = new Map(); for (const c of mine) { const k = c.t.rules || 1; if (!vers.has(k)) vers.set(k, []); vers.get(k).push(c); }
    if (vers.size > 1 || (M.rules && M.rules.version > 1)) { head(root, 'By version of the rules'); const w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Version', 'Trades', 'Gain %', 'Per trade']) h2.appendChild(el('span', '', h));
      for (const [k, list] of [...vers.entries()].sort((a, b) => b[0] - a[0])) { const j = judge(list.map((c) => c.r)), r = w.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', `Version ${k}${M.rules && M.rules.version === k ? ' (in force)' : ''}`)); r.appendChild(el('span', '', String(j.n))); r.appendChild(el('span', '', Math.round(100 * list.filter((c) => c.net > 0).length / list.length) + '%')); r.appendChild(el('span', sign(j.mean), rtxt(j.mean))); } }
    else root.appendChild(el('div', 'g-hint', `Rules: version ${M.rules && M.rules.version ? M.rules.version : 1}, unchanged since the start. When a review changes a rule, the versions are compared here.`));
    // 3. does the program do what its rule says?
    sec('Does the program follow its rule?');
    const H = A && A.history ? A.history.slice().reverse() : [];
    if (!H.length) root.appendChild(el('div', 'g-hint', 'The first nightly check appears here tomorrow morning.'));
    else { const last = H[0]; root.appendChild(el('div', 'g-line' + (last.differences || last.missed ? ' g-warn' : ''), `Last check (${last.date}): ${last.trades} trades compared with the rule replayed on eToro's candles; ${last.differences} with a difference, ${last.missed} signal${last.missed === 1 ? '' : 's'} not taken${last.delay != null ? `; orders opened ${Math.round(last.delay)} seconds after the signal` : ''}${last.slipR != null ? `, ${Math.abs(last.slipR).toFixed(2)} R ${last.slipR <= 0 ? 'lost' : 'gained'} on the price` : ''}.`));
      const w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Night', 'Trades', 'Not as the rule', 'Missed']) h2.appendChild(el('span', '', h));
      for (const x of H.slice(0, 14)) { const r = w.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', new Date(x.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))); r.appendChild(el('span', '', String(x.trades))); r.appendChild(el('span', x.differences ? 'down' : '', String(x.differences))); r.appendChild(el('span', x.missed ? 'down' : '', String(x.missed))); }
      const fastMine = mine.filter((c) => c.t.fast), fj = judge(fastMine.map((c) => c.r));
      if (last.replayR != null) root.appendChild(el('div', 'g-line', `What the replay expects from the fast rule: ${rtxt(last.replayR)} per trade before costs, on ${last.replayN} trades. What the real fast trades gave: ${fj.n ? rtxt(fj.mean) + ' after costs, on ' + fj.n + (fj.n < NEED ? ' (too few to compare)' : '') : 'none closed yet'}.`)); }
    // 4. the question left open on purpose: closing when the signal fades
    sec('Would closing on a faded signal have helped?');
    const fd = mine.filter((c) => c.t.fast && c.t.fadedPx > 0 && c.t.stop > 0 && c.t.entry > 0 && Math.abs(c.t.entry - c.t.stop) > 0), shadow = (c) => c.side * (c.t.fadedPx - c.t.entry) / Math.abs(c.t.entry - c.t.stop);
    if (!fd.length) root.appendChild(el('div', 'g-hint', 'No closed trade yet whose signal faded while it was on. The program reads the signal every 5 minutes and notes the price when it first stops holding; the comparison appears here.'));
    else { const got = fd.reduce((a, c) => a + c.r, 0), sh = fd.reduce((a, c) => a + shadow(c), 0); root.appendChild(el('div', 'g-line', `${fd.length} closed trade${fd.length === 1 ? '' : 's'} whose signal faded while on: left alone they gave ${rtxt(got)} in all; closed at that moment they would have given ${rtxt(sh)} (before the cost of closing). ${fd.length < 20 ? 'Too few to decide.' : sh > got ? 'Closing would have been better so far.' : 'Leaving them alone was better so far.'}`)); }
    // 4b. against a yardstick, the twin without a target, and how far trades went
    sec('Against a yardstick');
    const B = P.bench, lastC = (P.curve || []).filter((p) => p.length > 2).slice(-1)[0];
    if (B && lastC && B.px > 0 && B.value > 0) { const a = 100 * (lastC[1] / B.value - 1), b = 100 * (lastC[2] / B.px - 1), n0 = B.t > 0 ? ndxAnchor(B.t) : null, n1 = n0 ? ndxNow() : null, c = n0 && n1 ? 100 * (n1 / n0 - 1) : null;
      // weekly review of 15 Dec 2026: never the account beside the index without its position. The average net position (longs minus
      // shorts, leverage counted, at each half-hour point since the start, over the account's value) and the S&P 500 at that size
      const x = netExpo(P, B.t), at = x == null ? '' : ` Its average net position: ${x < 0 ? '−' : ''}${Math.abs(Math.round(100 * x))}% of the account; the S&P 500 at that size ${pc(x * b)}.`;
      root.appendChild(el('div', 'g-line fold-me', `Since ${when(B.t)}: the account ${pc(a)}, the S&P 500 ${pc(b)}${c != null ? `, the Nasdaq 100 ${pc(c)}` : ''}.${at || ' The account keeps most of its money in cash, so it lags strong days and falls less on weak ones.'}`)); }
    else root.appendChild(el('div', 'g-hint', 'The S&P 500 is recorded beside the account from the next half hour on; the comparison appears here.'));
    const withCost = mine.filter((c) => c.t.riskMoney > 0 && c.t.cost), costR = withCost.length ? withCost.reduce((a, c) => a + ((c.fees || 0) + (c.t.cost.spread || 0)) / c.t.riskMoney, 0) / withCost.length : null;
    root.appendChild(el('div', 'g-line', costR == null ? 'A coin flip on the same trades would lose their costs; the figure appears with the first closed trades.' : `A coin flip on the same ${withCost.length} trades (same assets, same moments, same stops and targets) would have given about ${rtxt(-costR)} per trade: it loses the costs and nothing else. The program gave ${rtxt(judge(withCost.map((c) => c.r)).mean)}.`));
    // the owner's question (12 Nov): would short trades improve the Sharpe ratio of a plain 1x S&P 500 holding?
    sec('Does the trading improve a plain S&P 500 holding?'); sharpeTest(root, M, A, costR);
    sec('Do targets cut the winners?');
    const tw = (P.shadow || []).filter((x) => x.status === 'closed' && x.real && x.real.r != null && x.r != null), twOpen = (P.shadow || []).filter((x) => x.status === 'open').length;
    if (!tw.length) root.appendChild(el('div', 'g-hint', `Every trade has a twin on paper with the same entry, stop and time limit but no target (${twOpen} running now). When both have ended they are compared here, pair by pair. No order is sent for a twin.`));
    else { const d = judge(tw.map((x) => x.r - x.real.r)), a = judge(tw.map((x) => x.real.r)), b = judge(tw.map((x) => x.r)), w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Same entries', 'Pairs', 'Gain %', 'Per trade']) h2.appendChild(el('span', '', h));
      for (const [nm, j, arr] of [['As traded (with the target)', a, tw.map((x) => x.real.r)], ['Twin without a target', b, tw.map((x) => x.r)]]) { const r = w.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', nm)); r.appendChild(el('span', '', String(j.n))); r.appendChild(el('span', '', Math.round(100 * arr.filter((x) => x > 0).length / arr.length) + '%')); r.appendChild(el('span', sign(j.mean), rtxt(j.mean))); }
      root.appendChild(el('div', 'g-line', `Difference, pair by pair: ${rtxt(d.mean)} per trade for the twin${d.m != null ? `, give or take ${d.m.toFixed(2)}` : ''}. ${d.n < NEED ? `Too early: ${d.n} of ${NEED} pairs.` : d.mean - d.m > 0 ? 'Without the target has done better, beyond chance.' : d.mean + d.m < 0 ? 'The target has done better, beyond chance.' : 'No proof either way yet.'} ${twOpen} twin${twOpen === 1 ? '' : 's'} still running.`)); }
    // the twins' two other exits (from 13 November): a stop moved to the entry once a trade is ahead by its risk, and a trailing stop
    {
      const vb = (P.shadow || []).filter((x) => x.real && x.real.r != null && x.be && x.be.status === 'closed' && x.tr && x.tr.status === 'closed'), vOpen = (P.shadow || []).filter((x) => x.be && x.be.status === 'open').length;
      sec('Other exits, tried on paper');
      if (!vb.length) root.appendChild(el('div', 'g-hint', `From 13 November each twin also follows two other exits, still without a target: its stop moved to the entry once the trade has been ahead by its risk, and a stop that trails one risk behind the best price. ${vOpen} running now. When the trade and its twins have ended they are compared here with the trade as it was made. No order is sent for them.`));
      else {
        const w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Exit', 'Trades', 'Gain %', 'Per trade']) h2.appendChild(el('span', '', h));
        for (const [nm, arr] of [['As traded (with the target)', vb.map((x) => x.real.r)], ['Stop at the entry after +1 risk', vb.map((x) => x.be.r)], ['Trailing stop, one risk behind', vb.map((x) => x.tr.r)]]) {
          const j = judge(arr), r = w.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', nm)); r.appendChild(el('span', '', String(j.n))); r.appendChild(el('span', '', Math.round(100 * arr.filter((x) => x > 0).length / arr.length) + '%')); r.appendChild(el('span', j.mean > 0 ? 'up' : j.mean < 0 ? 'down' : '', rtxt(j.mean)));
        }
        const dB = judge(vb.map((x) => x.be.r - x.real.r)), dT = judge(vb.map((x) => x.tr.r - x.real.r)), say = (d) => (d.n < NEED ? 'too early' : d.mean - d.m > 0 ? 'better, beyond chance' : d.mean + d.m < 0 ? 'worse, beyond chance' : 'no proof either way');
        root.appendChild(el('div', 'g-line', `Against the trade as made, pair by pair: stop at the entry ${rtxt(dB.mean)} per trade (${say(dB)}), trailing stop ${rtxt(dT.mean)} (${say(dT)}). ${vb.length} of ${NEED} pairs needed. ${vOpen} still running.`));
      }
    }
    sec('How far trades went before they ended');
    const ex = mine.filter((c) => c.t.best != null && c.t.worst != null), wn = ex.filter((c) => c.r > 0), ls = ex.filter((c) => c.r <= 0), avg = (a, f) => (a.length ? a.reduce((x, c) => x + f(c), 0) / a.length : null);
    if (!ex.length) root.appendChild(el('div', 'g-hint', 'From today each trade keeps its best and its worst point, in units of its risk. With the first closed trades this shows whether losers had been ahead and whether winners had to survive a fall first.'));
    else { const w = root.appendChild(el('div', 't-table t-t4')), h2 = w.appendChild(el('div', 't-tr t-th')); for (const h of ['Trades', 'Number', 'Best point', 'Worst point']) h2.appendChild(el('span', '', h));
      for (const [nm, a] of [['That ended with a gain', wn], ['That ended with a loss', ls]]) { const r = w.appendChild(el('div', 't-tr')); r.appendChild(el('span', 't-name', nm)); r.appendChild(el('span', '', String(a.length))); r.appendChild(el('span', 'up', rtxt(avg(a, (c) => c.t.best)))); r.appendChild(el('span', 'down', rtxt(avg(a, (c) => c.t.worst)))); }
      const ahead = ls.filter((c) => c.t.best >= 0.5).length; root.appendChild(el('div', 'g-line', `${ahead} of the ${ls.length} losing trade${ls.length === 1 ? '' : 's'} had been ahead by half their risk or more before turning.`)); }
    // 5. faults found and fixed
    sec('Faults found and fixed');
    const E = V && V.entries ? V.entries : [], days = new Map(); for (const e of E) { const n = (e.decisions || []).filter((x) => /^(Found|Fixed|ALERT)/i.test(x)).length; days.set(e.date, (days.get(e.date) || 0) + n); }
    if (!days.size) root.appendChild(el('div', 'g-hint', 'No review yet.'));
    else { const w = root.appendChild(el('div', 't-fix')); for (const [d, n] of [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 14)) { const r = w.appendChild(el('div', 't-fixrow')); r.appendChild(el('span', '', new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))); const b = r.appendChild(el('span', 't-fixbar')); b.appendChild(el('i')).style.width = Math.min(100, n * 12) + '%'; r.appendChild(el('span', '', n ? String(n) : 'none')); }
      root.appendChild(el('div', 'g-hint', 'Each morning review and each check lists what it found wrong in the program and corrected. A system that is settling shows fewer of them as the days pass; the details are under Review.')); }
    return true;
  }

  // (Trading → Labs, the paper portfolios run by the VM: labs.js)

  // one watcher for the whole tab: each reading repaints the part on screen; when no part is on screen the readings stop
  const roots = {}; let watching = false;
  const live = (name, fn) => dash.draw(name, (root) => {
    roots[name] = [root, fn]; S().loadPractice(); fn(root);
    if (watching) return; watching = true;
    S().demoWatch(() => { let any = false; for (const k in roots) { const [r, f] = roots[k]; if (r.isConnected && !r.closest('[hidden]')) { any = true; if (!document.body.classList.contains('sheet-open')) f(r); } } if (!any) watching = false; return any; });
  });
  live('trade', overview); live('tradepos', positions); live('tradehist', history); live('tradelog', programLog); live('tradereview', review); live('tradeprog', progress);
  // for the morning brief on Today: the demo account in a few figures (worked out at most every 10 seconds)
  let briefMemo = null;
  window.SRTrade = { loneOut, brief() {
    if (briefMemo && Date.now() - briefMemo.at < 10000) return briefMemo.b;
    let b = null; try { const M = calc(), day0 = Date.now() - 864e5;
      const program = (p) => p.t && p.arm !== 'hand';
      const recent = [...M.positions, ...M.closed].filter((p) => program(p) && p.opened > day0);
      const opened = new Set(recent.map((p) => {
        const id = p.o ? p.o.positionID : p.h.positionId;
        return id ? String(id) : p;
      })).size;
      b = { live: M.live, value: M.value, day: M.perf.day, dayBase: M.perf.dayBase, n: M.positions.length, ids: M.positions.map((p) => [p.id, p.sym]),
        opened, closed: M.closed.filter((c) => program(c) && c.at > day0), all: M.closed.filter(program).map((c) => [c.at, c.net]), lastRun: M.P.made ? Date.parse(M.P.made) : null }; } catch (e) { b = null; }
    briefMemo = { at: Date.now(), b }; return b; } };
})();
