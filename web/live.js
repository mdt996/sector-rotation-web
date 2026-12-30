// Live prices from eToro (real time, nothing delayed): quotes, search over every eToro asset,
// an asset page with a clean chart, the Price view of the Chart tab, and live values for your holdings.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const S = () => SRApp._store;
  const POLL_MS = 10000;
  const FX = 1; // EURUSD on eToro

  // ---- formatting ---------------------------------------------------------------
  const fmtP = (x) => { if (x == null || !isFinite(x)) return '—'; const a = Math.abs(x); return a >= 1000 ? d3.format(',.2f')(x) : a >= 1 ? d3.format('.2f')(x) : d3.format('.4~g')(x); };   // by size, not sign: a chart's axis below zero read "−2e+4"
  // build 178 (Matteo, 6 Dec 2026: "So add the missing things to the charts"): the US economy's series as a chart's second line, from the
  // nightly scan (sync repo macro.js: FRED, the Federal Reserve Bank of St. Louis; not prices: the prices stay eToro's).
  // div: FRED's unit to the one shown (billions or millions of $ to trillions); real: a price ÷ it is the price in today's dollars;
  // rate: drawn at its own level only (a price ÷ a yield means nothing)
  const MACRO = {
    M2: { short: 'M2', label: 'US money supply (M2)', unit: 'T$', div: 1000, words: ['m2', 'money', 'supply', 'liquidity'] },
    CPI: { short: 'CPI', label: 'US consumer prices (CPI)', unit: '', div: 1, real: true, words: ['cpi', 'inflation', 'consumer', 'real'] },
    FED: { short: 'Fed balance sheet', label: 'Fed balance sheet', unit: 'T$', div: 1e6, words: ['fed', 'balance', 'qe', 'walcl'] },
    GDP: { short: 'GDP', label: 'US GDP', unit: 'T$', div: 1000, words: ['gdp', 'economy'] },
    US10Y: { short: '10-year yield', label: 'US 10-year yield', unit: '%', div: 1, rate: true, words: ['10y', '10-year', 'yield', 'treasury', 'bond', 'rates'] },
    FFR: { short: 'Fed funds', label: 'Fed funds rate', unit: '%', div: 1, rate: true, words: ['fed funds', 'ffr', 'interest', 'rate', 'rates'] },
    CURVE: { short: 'Yield curve', label: 'US yield curve (10-year minus 2-year)', unit: '%', div: 1, rate: true, words: ['yield curve', 'curve', 'inversion', '10y2y'] },
    HY: { short: 'Credit stress', label: 'US credit stress (extra yield of junk bonds)', unit: '%', div: 1, rate: true, words: ['credit', 'stress', 'spread', 'junk', 'leverage'] },
  };
  // build 179 (Matteo, 6 Dec 2026: "Show also liquidation maps for crypto assets"): the coins' estimated liquidation maps (sync repo
  // liq.js, branch liq, every two hours): the list read once in 20 minutes, a coin's map when its chart opens. Not on phones without
  // the app's GitHub link (the Worker passes the market files only)
  const kindShort = (k) => String(k).replace(/^(\d+)-day average$/, 'MA $1').replace(/^Fibonacci /, 'Fib ');   // build 181: a level's kind in short
  let avPartNow = 'Signal';   // the asset page's part shown (build 181: one at a time), for as long as the app runs
  // build 183 (Matteo, 6 Dec 2026: "optimize spaces to give more space to visuals rather than tabs that are just meant to be clicked",
  // "All of them"): the asset page's buttons are small icons, their words kept for screen readers (and the checks) in .sr-only
  const HICON = { bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    bellOn: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" fill="currentColor"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    plan: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.8" fill="currentColor"/>',
    planOn: '<circle cx="12" cy="12" r="8"/><path d="M8.2 12.3l2.6 2.6 5-5.4"/>',
    sect: '<path d="M4 20V9l5-3v14M9 20V4l6 3v13M15 20v-9l5 2v7M3 20h18"/>',
    find: '<circle cx="11" cy="11" r="6.6"/><path d="M20 20l-4.2-4.2"/>' };
  const hicon = (k) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HICON[k]}</svg>`;
  const iconBtn = (b, k, words) => { b.innerHTML = hicon(k); b.appendChild(el('span', 'sr-only', words)); b.setAttribute('aria-label', words); b.title = words; };
  const LIQ = { idx: null, at: 0, maps: new Map() };
  async function liqOf(sym) {
    if (!window.SRSync || !window.SRSync.getFile) return null;
    const S = String(sym || '').toUpperCase();
    if (!LIQ.idx || Date.now() - LIQ.at > 20 * 60e3) { LIQ.at = Date.now(); const j = await window.SRSync.getFile('liq/index.json').catch(() => null); if (j && Array.isArray(j.index)) LIQ.idx = j; }
    const e = LIQ.idx && LIQ.idx.index.find((x) => String(x.s).toUpperCase() === S && x.src); if (!e) return null;
    const k = LIQ.maps.get(S); if (k && k.at === e.at) return k.m;
    const m = await window.SRSync.getFile('liq/' + S.replace(/[^A-Z0-9._-]/g, '_') + '.json').catch(() => null);
    if (m && m.at) LIQ.maps.set(S, { at: e.at, m }); return m && m.at ? m : null;
  }
  // the map in words: the dollars within 10% each way, the biggest cluster of each side, where it comes from and how old it is
  function liqSay(m, px) {
    const M = (v) => (window.SRChart && SRChart.moneyShort ? SRChart.moneyShort(v) : '$' + Math.round(v));
    const near = (a, f) => a.filter((x) => f(x[0])).reduce((s, x) => s + x[1], 0), big = (a) => a.reduce((b, x) => (x[1] > b[1] ? x : b), [0, 0]);
    const L = (m.long || []).filter((x) => x[0] < px), S = (m.short || []).filter((x) => x[0] > px), bl = big(L), bs = big(S);
    const ago = Math.max(0, Math.round((Date.now() - Date.parse(m.at)) / 60000)), when = ago < 90 ? `${ago} min ago` : `${Math.round(ago / 60)} h ago`;
    return `Liquidations ±10%: longs ${M(near(L, (p) => p >= px * 0.9))} ↓ · shorts ${M(near(S, (p) => p <= px * 1.1))} ↑ (estimate).`
      + (bl[1] ? ` Largest: longs at ${fmtP(bl[0])} (${M(bl[1])})` : '') + (bs[1] ? `, shorts at ${fmtP(bs[0])} (${M(bs[1])})` : '') + (bl[1] || bs[1] ? '.' : '')
      + ` From ${m.src}'s futures, ${when}: a model of positions nobody can see (leverage 5x to 100x on its open interest), not advice.`;
  }
  const macroAsset = (k) => ({ macro: k, id: 'm:' + k, symbol: MACRO[k].short, name: MACRO[k].label });
  const macroWords = (term) => { const T = String(term || '').toLowerCase().trim(); if (T.length < 2) return []; return Object.keys(MACRO).filter((k) => MACRO[k].words.some((w) => (T.length >= 3 && w.startsWith(T)) || T.startsWith(w))); };
  const macroMemo = new Map();
  async function macroOf(k) {
    const get = () => (window.SRScreen && window.SRScreen.macro ? window.SRScreen.macro() : null);
    let m = get();
    if (!(m && m.s && m.s[k]) && window.SRScreen && window.SRScreen.loadWide) { await window.SRScreen.loadWide().catch(() => {}); m = get(); }
    const s = m && m.s && m.s[k]; if (!s || !Array.isArray(s.d) || s.d.length < 2) return null;
    const key = k + '/' + m.at; if (macroMemo.has(key)) return macroMemo.get(key);
    const M = MACRO[k], d = s.d.map(([t, v]) => [t, v / M.div]), when = new Date(s.d[s.d.length - 1][0] * 864e5);
    const lastWhen = s.f === 'Q' ? `Q${Math.floor(when.getUTCMonth() / 3) + 1} ${when.getUTCFullYear()}` : s.f === 'M' ? when.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const out = { d, f: s.f, last: d[d.length - 1][1], lastWhen, label: M.label, real: !!M.real, every: { M: 'monthly', W: 'weekly', Q: 'quarterly', D: 'weekly' }[s.f] || '' };
    macroMemo.set(key, out); return out;
  }
  const fmtPct = (x) => { if (x == null || !isFinite(x)) return '—'; const s = d3.format('.2%')(Math.abs(x)); return (/^0\.0*%$/.test(s) ? '' : x > 0 ? '+' : '−') + s; };   // no sign on what rounds to zero
  const fmtEur = (x, signed) => { if (x == null || !isFinite(x)) return '—'; const s = d3.format(',.0f')(Math.abs(x)); return (signed && s !== '0' ? (x > 0 ? '+' : '−') : '') + '€' + s; };
  const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
  const el = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
  const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  // the US trading day (America/New_York): a day's change is measured against the close before it
  const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }); let etAt = 0, etDay = '';
  const todayET = () => { const now = Date.now(); if (now - etAt > 30000) { etDay = ET.format(new Date(now)); etAt = now; } return etDay; };   // one formatter, the day read again every 30 s (it was built anew on every call: thousands of times a minute)
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* not kept */ } };
  const hasKeys = () => { const c = SRApp.config(); return !!(c.apiKey && c.userKey); };
  async function getJSON(path, prio) {
    const r = await SRApp.etoroGet(path, prio);
    if (r.status !== 200) { const e = new Error('eToro ' + (r.status || 'unreachable')); e.status = r.status; throw e; }
    return JSON.parse(r.body);
  }

  // ---- live quotes: one request for every instrument on screen, every 10 seconds ----
  const quotes = new Map(); // id -> { price, usd (price in dollars), at }
  const wanted = new Map(); // who -> Set of ids
  const ticks = new Set(), slowTicks = new Set();   // ticks: the open asset and the search list (light); slowTicks: the portfolio and the screens built on it (heavier)
  let lastSlow = 0;
  const runTicks = (all) => { const run = (fn) => { try { fn(); } catch (e) { if (window.console) console.error(e); } }; ticks.forEach(run); if ((all || Date.now() - lastSlow >= 5000) && !(!all && document.querySelector('.g-sheet'))) { lastSlow = Date.now(); slowTicks.forEach(run); } };   // never under an open explanation: it would be redrawn away
  let busy = false, timer = null, soon = null, lastIds = '';
  function want(who, ids) {
    const set = new Set((ids || []).filter((x) => x > 0));
    if (set.size) wanted.set(who, set); else wanted.delete(who);
    const key = [...allIds()].sort().join(',');
    if (key !== lastIds) { lastIds = key; clearTimeout(soon); soon = setTimeout(() => poll(missing()), 150); streamSync(); }   // something new on screen: its price soon, at once and ahead of the queue when it has none yet
    streamOpen();
    if (!timer) { const loop = () => { timer = setTimeout(() => { poll(); loop(); }, streaming() ? 30000 : views.size && SRApp.etoroState && SRApp.etoroState().lastMinute < 60 ? 3000 : POLL_MS); }; loop(); }   // with the stream alive, one read every 30 s is enough (currency conversion);   // every 4 s while an asset is open and the minute's request budget is not tight, every 10 s otherwise
  }
  const missing = () => [...allIds()].some((i) => !quotes.has(i));   // an asset on screen with no price yet
  function allIds() { const s = new Set([FX]); for (const set of wanted.values()) for (const i of set) s.add(i); return s; }
  const PRD = { ok: 0, err: '', errAt: 0 };   // the last read of prices: when it worked, and the last failure (shown when a price is old)
  let again = false;
  async function poll(urgent) {
    if (document.hidden || !hasKeys()) return;
    if (busy) { if (urgent) again = true; return; }   // a read already on its way: one more right after it, so that a new asset is not left waiting for the next round (30 s with the stream)
    busy = true; again = false;
    try {
      const ids = [...allIds()].slice(0, 200);   // a hundred a read; Markets' board of tiles can pass that (build 159): then two reads, never more
      let j; try { j = await getJSON('/api/v1/market-data/instruments/rates?instrumentIds=' + ids.slice(0, 100).join(','), urgent ? 2.5 : 2); if (ids.length > 100) { const j2 = await getJSON('/api/v1/market-data/instruments/rates?instrumentIds=' + ids.slice(100).join(','), 2); j = { rates: [...(j.rates || []), ...(j2.rates || [])] }; } PRD.ok = Date.now(); PRD.err = ''; } catch (e) { PRD.err = e.status === 429 ? "eToro's limit of 120 reads a minute" : e.status ? 'eToro answered ' + e.status : 'no answer from eToro'; PRD.errAt = Date.now(); throw e; }
      for (const q of j.rates || []) {
        const p = q.bid > 0 && q.ask > 0 ? (q.bid + q.ask) / 2 : q.lastExecution || q.bid || q.ask;
        const conv = q.conversionRateBid > 0 ? q.conversionRateBid : 1;
        if (p > 0) quotes.set(q.instrumentID, { price: p, bid: +q.bid || null, ask: +q.ask || null, usd: p * conv, conv, convAsk: +q.conversionRateAsk > 0 ? +q.conversionRateAsk : null, at: Date.parse(q.date) || Date.now(), got: Date.now() });
      }
      runTicks(true);
    } catch (e) { /* the next round tries again */ } finally { busy = false; if (again) { again = false; if (missing()) setTimeout(() => poll(true), 0); } }
  }
  // ---- live prices pushed by eToro (its public WebSocket): prices tick as in eToro's own app and no longer cost a read every
  // few seconds. Polling stays as the fallback, and as the slow source of the currency conversion the stream does not carry.
  const STREAM = { ws: null, ok: false, subs: new Set(), lastTick: 0, lastMsg: 0, tries: 0, refused: false, refusals: 0, paint: null, lastPaint: 0, state: 'not started', open: new Map() };   // open: instrument -> its market is open (eToro's snapshot)

  // ---- is each asset's market open, for every asset the app shows: eToro's own word. The stream says it with every price of an
  //      asset on screen (IsMarketOpen); for the others eToro's search says isExchangeOpen, isCurrentlyTradable and isDelisted,
  //      read for the assets shown at most every 5 minutes, 100 at a time, at the lowest priority. Coins trade around the clock. ----
  const MK = { m: new Map(), want: new Set(), busy: false, t: null };
  function marketAsk(ids) {
    let added = false;
    // coins too since build 164: their market is always open, but the read brings eToro's change today
    for (const x of ids || []) { const id = +x; if (id > 0) { const f = MK.m.get(id); if (!f || Date.now() - f.at > 300000) { MK.want.add(id); added = true; } } }
    if (added && !MK.t) MK.t = setTimeout(marketRead, 300);
  }
  async function marketRead() {
    MK.t = null;
    if (MK.busy || !hasKeys() || !SRApp.etoroGet) return;
    const ids = [...MK.want].slice(0, 100);
    if (!ids.length) return;
    MK.busy = true;
    try {
      // build 164 (Matteo, 28 Nov 2026: "When i open the app for the first time it takes too long to load prices"): the same read
      // also brings eToro's own daily change (dailyPriceChange, in %) for up to 100 assets at once, so every tile has its number
      // a second after the screen opens, instead of after one candle read per asset (48 a minute at most, behind the fund history)
      const r = await SRApp.etoroGet(`/api/v1/market-data/search?fields=instrumentId,isExchangeOpen,isCurrentlyTradable,isDelisted,isActiveInPlatform,dailyPriceChange,currentRate&instrumentId=${ids.join(',')}&pageSize=100`, 2);
      if (r && r.status === 200) {
        const j = JSON.parse(r.body), at = Date.now(), b = (v) => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined);
        for (const it of (j && j.items) || []) { const id = +it.instrumentId, dp = it.dailyPriceChange == null || it.dailyPriceChange === '' ? NaN : +it.dailyPriceChange, q = quotes.get(id);
          MK.m.set(id, { open: b(it.isExchangeOpen), tradable: b(it.isCurrentlyTradable), idle: b(it.isActiveInPlatform) === false, delisted: b(it.isDelisted), at,   // idle: see marketOf
            chg: Number.isFinite(dp) && Math.abs(dp) < 90 ? dp / 100 : null, px0: q && q.price > 0 ? q.price : null }); }
        for (const id of ids) { MK.want.delete(id); if (!MK.m.has(id)) MK.m.set(id, { at }); }
        for (const f of marketSeen) { try { f(); } catch (e) { /* the next one */ } }
      }
    } catch (e) { /* asked again with the next assets shown */ } finally { MK.busy = false; if (MK.want.size && !MK.t) MK.t = setTimeout(marketRead, 400); }
  }
  // an asset's change today in eToro's own figure (from the read above, at most 15 minutes old), moved by the app's own price since
  // that read while its market is open; null when eToro gave none (the tiles then use the daily candles, as before)
  function dayChange(id) {
    id = +id; const f = MK.m.get(id); if (!f || f.chg == null || Date.now() - f.at > 15 * 60e3) return null;
    const q = quotes.get(id), open = marketOf(id).open;
    if (q && q.price > 0 && !(f.px0 > 0)) f.px0 = q.price;   // the first price seen after the read is where the move is counted from
    const moved = open !== false && q && q.price > 0 && f.px0 > 0 ? q.price / f.px0 : 1;
    return { chg: (1 + f.chg) * moved - 1, open, quoteAt: q ? q.at : null };
  }
  const marketSeen = new Set();   // what redraws when eToro has said which markets are open
  // open: true / false / undefined (not known yet); a price that moved in the last 2 minutes means open, whatever was read before
  function marketOf(id) {
    id = +id;
    const q = quotes.get(id), f = MK.m.get(id) || {}, s = STREAM.open.has(id) ? STREAM.open.get(id) : undefined, coin = id >= 100000 && id < 200000;
    const fresh = !!(q && Date.now() - q.at < 120000);
    // build 204: eToro says "not active" both of a share it switched off and of a whole exchange after its hours (Intesa at 19:07, two hours after Milan
    // closed, was said to be "not tradable"): switched off only when its last price is over five days old; before that its market is closed
    const idle = !!f.idle && !fresh, off = idle && !!q && Date.now() - q.at > 5 * 864e5;
    const open = coin ? true : s !== undefined ? s : fresh ? true : idle ? false : f.open;
    return { open, tradable: off ? false : f.tradable, delisted: f.delisted, at: q ? q.at : null, fresh };
  }
  // how long ago, in words a person reads at a glance: "3 min", "5 h", "2 days (Fri 22:00)"
  function agoText(t) {
    if (!(t > 0)) return '';
    const m = (Date.now() - t) / 60000;
    if (m < 1) return 'just now';
    if (m < 60) return `${Math.round(m)} min ago`;
    if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
    const d = new Date(t);
    return `${Math.round(m / 1440)} days ago (${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})`;
  }
  // the line under an asset's price when its price is not live: closed, open but silent, or no longer traded
  function marketLine(id) {
    const M = marketOf(id), ago = agoText(M.at);
    if (M.delisted) return { k: 'off', text: `Delisted on eToro${ago ? ' · last price ' + ago : ''}` };
    if (M.tradable === false) return { k: 'off', text: `Not tradable on eToro now${ago ? ' · last price ' + ago : ''}` };
    if (M.open === false) return { k: 'closed', text: `Market closed${ago ? ' · last price ' + ago : ''}` };
    if (M.open === true) return { k: 'silent', text: `Market open, but no new price${ago ? ' for ' + ago.replace(' ago', '') : ''}: eToro may have paused it` };
    return { k: 'unknown', text: `Last price ${ago || '—'} · checking whether the market is open` };
  }
  const streaming = () => STREAM.ok && Date.now() - STREAM.lastTick < 20000;
  // in words, for the line under an asset's price: why the prices come by request instead of by the stream
  const streamWhy = () => (typeof WebSocket === 'undefined' ? 'no stream in this app' : !hasKeys() ? 'no keys' : STREAM.ok ? (STREAM.lastTick ? 'stream quiet' : 'stream: waiting for a price') : STREAM.state);
  // eToro wants a GUID as the id of each request on its stream (anything else is refused with "InvalidId")
  const uid = () => { try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* not offered on this page */ }
    const b = new Uint8Array(16); try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
  function streamSend(operation, data) { try { if (STREAM.ws && STREAM.ws.readyState === 1) STREAM.ws.send(JSON.stringify({ id: uid(), operation, data })); } catch (e) { /* the socket closed meanwhile */ } }
  function streamSync() {   // follow exactly what is on screen
    if (!STREAM.ok) return;
    const now = new Set([...allIds()].slice(0, 100)), add = [...now].filter((i) => !STREAM.subs.has(i)), del = [...STREAM.subs].filter((i) => !now.has(i));
    if (add.length) streamSend('Subscribe', { topics: add.map((i) => 'instrument:' + i), snapshot: true });
    if (del.length) streamSend('Unsubscribe', { topics: del.map((i) => 'instrument:' + i) });
    STREAM.subs = now;
  }
  function streamClose() { const ws = STREAM.ws; STREAM.ws = null; STREAM.ok = false; STREAM.subs = new Set(); if (ws) { try { ws.onclose = ws.onerror = ws.onmessage = null; ws.close(1000, 'Done'); } catch (e) { /* already closed */ } } }
  function streamOpen() {
    if (STREAM.ws || STREAM.refused || document.hidden || !hasKeys() || typeof WebSocket === 'undefined' || !allIds().size) return;
    let ws; try { ws = new WebSocket('wss://ws.etoro.com/ws'); } catch (e) { STREAM.state = 'stream could not open'; return; }
    STREAM.state = 'stream connecting';
    const cfg = SRApp.config(), authId = uid();
    STREAM.ws = ws;
    const lost = (ev) => { if (STREAM.ws !== ws) return; STREAM.ws = null; STREAM.ok = false; STREAM.subs = new Set(); const wait = Math.min(60000, 3000 * Math.pow(2, STREAM.tries++)); if (!STREAM.refused) { STREAM.state = `stream closed${ev && ev.code ? ' (' + ev.code + ')' : ''}, again in ${Math.round(wait / 1000)} s`; setTimeout(streamOpen, wait); } };
    ws.onopen = () => { try { ws.send(JSON.stringify({ id: authId, operation: 'Authenticate', data: { userKey: cfg.userKey, apiKey: cfg.apiKey } })); } catch (e) { lost(); } };
    ws.onerror = lost; ws.onclose = lost;
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m) return;
      STREAM.lastMsg = Date.now();
      if (m.id === authId) {
        if (m.success) { STREAM.ok = true; STREAM.tries = 0; STREAM.refusals = 0; STREAM.state = 'stream signed in'; streamSync(); return; }
        // refused: the reason is shown; asked again later (a busy moment, "TooManyRequests"), up to five times this session; wrong keys stop it
        const code = String(m.errorCode || m.errorMessage || 'refused'); STREAM.refusals++; const stop = /InvalidKey|Unauthorized|Forbidden|Required/i.test(code) || STREAM.refusals >= 5;
        STREAM.state = `stream refused by eToro (${code})${stop ? '' : ', asked again in a minute'}`; streamClose();
        if (stop) STREAM.refused = true; else setTimeout(streamOpen, 60000 * STREAM.refusals); return;
      }
      if (m.operation && m.success === false) { STREAM.state = `stream: ${m.operation} refused (${m.errorCode || m.errorMessage || '?'})`; return; }
      let got = false;
      for (const x of m.messages || []) {
        if (!x || !x.topic || (x.type !== 'Trading.Instrument.Rate' && x.type !== 'Snapshot')) continue;   // Snapshot: the price at once on subscribing
        let c; try { c = typeof x.content === 'string' ? JSON.parse(x.content) : x.content; } catch (e) { continue; }
        if (!c) continue;
        const id = +String(x.topic).split(':')[1], bid = +(c.Bid || c.BidDiscounted), ask = +(c.Ask || c.AskDiscounted), last = +c.LastExecution, price = bid > 0 && ask > 0 ? (bid + ask) / 2 : last || bid || ask;
        if (c.IsMarketOpen != null) { const o = String(c.IsMarketOpen) === 'true'; if (STREAM.open.get(id) !== o) { STREAM.open.set(id, o); for (const f of marketSeen) { try { f(); } catch (e) { /* the next one */ } } } }
        if (!(id > 0) || !(price > 0)) continue;
        // the rate to dollars: from the message itself, else the one already known; without either the price still shows (the asset page needs only the price),
        // and what needs dollars (holdings, the demo account) waits for the next read (a price in pounds taken as dollars would value a holding wrongly)
        const old = quotes.get(id), cvm = +c.ConversionRateBid, conv = cvm > 0 ? cvm : old && old.conv > 0 ? old.conv : null;
        const cva = +c.ConversionRateAsk > 0 ? +c.ConversionRateAsk : old && old.convAsk > 0 ? old.convAsk : null;
        quotes.set(id, { price, bid: bid > 0 ? bid : null, ask: ask > 0 ? ask : null, usd: conv ? price * conv : null, conv, convAsk: cva, at: Date.parse(c.Date) || Date.now(), got: Date.now() }); got = true;
      }
      if (got) { STREAM.lastTick = Date.now(); STREAM.state = 'streaming'; paintSoon(); }   // the open asset repaints up to four times a second; the portfolio screens every 5 s, so that a list being read does not move
    };
  }
  // a price is drawn at the next frame of the screen (eToro sends about one a second per asset); several arriving together are drawn once
  function paintSoon() {
    if (STREAM.paint) return;
    const go = () => { STREAM.paint = null; STREAM.lastPaint = Date.now(); runTicks(false); }, wait = 60 - (Date.now() - STREAM.lastPaint);
    STREAM.paint = wait > 0 ? setTimeout(() => { STREAM.paint = requestAnimationFrame(go); }, wait) : requestAnimationFrame(go);
  }
  // a connection that went silent (a phone changing network often leaves it open but dead): opened again when an asset whose market is open has sent nothing for 30 s
  setInterval(() => {
    if (!STREAM.ok || document.hidden) return;
    const openSub = [...STREAM.subs].some((i) => STREAM.open.get(i) === true);
    if (openSub && Date.now() - Math.max(STREAM.lastTick, STREAM.lastMsg) > 30000) { STREAM.state = 'stream silent, opened again'; streamClose(); STREAM.tries = 0; streamOpen(); }
  }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) streamClose(); else { poll(); streamOpen(); } });

  // ---- candles ------------------------------------------------------------------
  // Kept on the device (IndexedDB) so that a chart opened before appears at once, and only the candles since the last one
  // kept are asked for. Kept per instrument and timeframe; refreshed in full once a week, or at once when a kept candle no
  // longer matches eToro's (a split or an adjustment).
  const SEC = { OneMinute: 60, FiveMinutes: 300, FifteenMinutes: 900, ThirtyMinutes: 1800, OneHour: 3600, FourHours: 14400, OneDay: 86400, OneWeek: 604800 };
  const DB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res) => {
      const giveUp = setTimeout(() => res(null), 1500);   // a browser that never answers: work without the store
      try { const r = indexedDB.open('sr-candles', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => { clearTimeout(giveUp); res(r.result); }; r.onerror = r.onblocked = () => { clearTimeout(giveUp); res(null); }; } catch (e) { clearTimeout(giveUp); res(null); }
    }));
    const get = async (k) => { const db = await open(); if (!db) return null; return new Promise((res) => { try { const q = db.transaction('c').objectStore('c').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); };
    const set = async (k, v) => { const db = await open(); if (!db) return; try { db.transaction('c', 'readwrite').objectStore('c').put(v, k); } catch (e) { /* not kept */ } };
    // once per session: forget what has not been opened for 45 days
    setTimeout(async () => { const db = await open(); if (!db) return; try { const c = db.transaction('c', 'readwrite').objectStore('c').openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return; if (!cur.value || Date.now() - (cur.value.at || 0) > 45 * 864e5) cur.delete(); cur.continue(); }; } catch (e) { /* later */ } }, 20000);
    return { get, set };
  })();
  const cache = new Map(), flying = new Map();
  const pack = (rows) => rows.map((r) => [r.t, r.open, r.high, r.low, r.close, r.volume || 0]);
  const unpack = (a) => a.map((x) => ({ t: x[0], date: new Date(x[0]).toISOString().slice(0, 10), open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] || 0 }));
  async function kept(id, interval) {   // what the device has for this series, however old (null when nothing)
    const key = id + '/' + interval; let hit = cache.get(key);
    // v 2: kept since build 133 (one kept before may hold a hole, see candles(): it is read again)
    if (!hit) { const k = await DB.get(key); if (k && k.v === 2 && k.rows && k.rows.length) { hit = { at: k.at, fullAt: k.fullAt || 0, all: !!k.all, ok: Array.isArray(k.ok) ? k.ok : [], rows: unpack(k.rows) }; cache.set(key, hit); } }
    // build 225: what the phone kept from before is repaired too, once for each list of splits (splits.js), and kept so
    if (hit && window.SRSplits && hit.sv !== SRSplits.rev) { hit.sv = SRSplits.rev; const m = SRSplits.mend(hit.rows, SRSplits.of(id), SEC[interval]); if (m.n || m.cut) { hit.rows = m.rows; stats2.mended += m.n; keep(key, hit); } }
    return hit || null;
  }
  const keep = (key, e) => { cache.set(key, e); DB.set(key, { v: 2, at: e.at, fullAt: e.fullAt, all: e.all, ok: e.ok || [], rows: pack(e.rows) }); };
  // Splits (Matteo, 23 Nov 2026: "some times assets do stocks price split, and it's for example the case of SanDisk"). eToro
  // rewrites an asset's whole history after a split (SanDisk, 8 for 1 on 20 Nov: every earlier candle divided by 8), so a history
  // kept from before, or a published pack, no longer matches it: joined to the new candles it drew a fall from 1,000 to 100.
  // A kept history is checked against eToro's whenever the two meet (their common candles must agree), and a jump the size of a
  // split between two of its candles is checked once: when eToro's own history has no such jump, eToro's replaces it.
  const jumpsOf = (rows, ok) => { const J = []; for (let i = 1; i < rows.length; i++) { const pc = rows[i - 1].close, o = rows[i].open, c = rows[i].close; if (pc > 0 && o > 0 && c > 0 && ((o / pc < 0.55 && c / pc < 0.6) || (o / pc > 1.8 && c / pc > 1.7)) && !(ok || []).includes(rows[i].t)) J.push(rows[i].t); } return J; };
  // the candles two histories share agree (the newest kept one may still have been forming, so it is not compared)
  const agree = (kept, got) => { const by = new Map(got.map((r) => [r.t, r.close])); let n = 0, bad = 0; for (let i = 0; i < kept.length - 1; i++) { const v = by.get(kept[i].t); if (v > 0 && kept[i].close > 0) { n++; if (Math.abs(kept[i].close / v - 1) > 0.03) bad++; } } return bad <= Math.max(0, Math.floor(n * 0.02)); };
  const stats2 = { split: 0, real: 0, mended: 0, weeks: 0 };   // for the tests: histories replaced after a split, jumps found to be real moves
  async function fetchRows(id, interval, count, prio) {
    const j = await getJSON(`/api/v1/market-data/instruments/${id}/history/candles/desc/${interval}/${count}`, prio);
    const list = (j.candles && j.candles[0] && j.candles[0].candles) || [];
    const rows = list.map((c) => ({ t: Date.parse(c.fromDate), date: String(c.fromDate).slice(0, 10), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })).filter((r) => r.close > 0).sort((a, b) => a.t - b.t);
    if (!window.SRSplits) return rows; const m = SRSplits.mend(rows, SRSplits.of(id), SEC[interval]); stats2.mended += m.n; return m.rows;   // build 225: a split eToro worked in twice, or not at all
  }
  const stats = { full: 0, delta: 0, fromDevice: 0, pack: 0 };   // how the candles were obtained this session
  // Packs: the scan job publishes the daily candles of every scanned asset as one small file in your private repository.
  // A device that has never opened such an asset takes its history from there (one read, not counted by eToro), then asks
  // eToro only for the latest candles.
  const packTried = new Map();
  async function fromPack(id) {
    const has = window.SRScreen && window.SRScreen.packs ? window.SRScreen.packs() : null;
    if (!has || !has.has(id) || !window.SRSync || !window.SRSync.getFile || Date.now() - (packTried.get(id) || 0) < 600000) return false;
    packTried.set(id, Date.now());
    try {
      const p = await window.SRSync.getFile('packs/' + id + '.json'), cur = cache.get(id + '/OneDay');
      if (!p || !Array.isArray(p.rows) || p.rows.length < 80 || (cur && cur.rows.length >= p.rows.length)) return false;
      keep(id + '/OneDay', { at: p.at || 0, fullAt: p.at || 0, all: true, rows: unpack(p.rows) }); stats.pack++;   // a pack is the whole published history (eToro gives 1000 daily candles at most): only the latest candles are asked after it
      return true;
    } catch (e) { return false; }
  }
  // a kept history with a jump the size of a split, read again from eToro once: eToro's replaces it unless eToro has the same jump
  async function checkJumps(id, interval, key, hit, prio) {
    const J = jumpsOf(hit.rows, hit.ok); if (!J.length) return hit;
    const ask = Math.min(1000, Math.max(hit.rows.length, 50)), got = await fetchRows(id, interval, ask, prio); stats.full++;
    if (!got.length) return hit;
    const by = new Map(got.map((r, i) => [r.t, i])), hitBy = new Map(hit.rows.map((r, i) => [r.t, i]));
    const real = J.filter((t) => { const i = by.get(t), k = hitBy.get(t); if (i == null || i < 1 || k == null || k < 1) return false; return got[i - 1].t === hit.rows[k - 1].t && Math.abs(got[i].close / got[i - 1].close - hit.rows[k].close / hit.rows[k - 1].close) < 0.05 * (hit.rows[k].close / hit.rows[k - 1].close); });
    if (real.length === J.length && agree(hit.rows, got)) { hit.ok = (hit.ok || []).concat(real).slice(-50); keep(key, hit); stats2.real++; return hit; }
    const e = { at: Date.now(), fullAt: Date.now(), all: got.length < ask, ok: [], rows: got }; keep(key, e); stats2.split++; return e;
  }
  // a week eToro leaves out is made from its own days (build 225: the one after XLB's split was missing too); no extra read unless a split is beside it
  async function candles(id, interval, count, prio) {
    const rows = await candles0(id, interval, count, prio); if (interval !== 'OneWeek' || !window.SRSplits || rows.length < 2) return rows;
    const from = Date.now() - 1000 * 864e5, sp = SRSplits.of(id).filter((x) => x[1] > 0).map((x) => Date.parse(x[0])).filter((t) => t > from), by = (t) => sp.some((s) => s > t - 8 * 864e5 && s < t + 15 * 864e5), odd = rows.filter((r) => r.t > from && by(r.t)).map((r) => r.t);
    if (!odd.length && !rows.some((r, i) => i && r.t > from && r.t - rows[i - 1].t > 8.5 * 864e5)) return rows;
    try { let k = await kept(id, 'OneDay'); if (!k) { await fromPack(id); k = await kept(id, 'OneDay'); } const days = k ? k.rows : odd.length ? await candles0(id, 'OneDay', 1000, prio) : null; if (!days) return rows; const w = SRSplits.weeksFrom(rows, days, odd); stats2.weeks += w.n; return w.n || odd.length ? w.rows : rows; } catch (e) { return rows; }
  }
  async function candles0(id, interval, count, prio) {
    const key = id + '/' + interval, ttl = /Day|Week/.test(interval) ? 600000 : 60000, now = Date.now(); let hit = await kept(id, interval);
    let enough = hit && (hit.rows.length >= count || hit.all);
    if (!enough && interval === 'OneDay' && count > 20 && await fromPack(id)) { hit = await kept(id, interval); enough = hit && (hit.rows.length >= count || hit.all); }   // the published history first
    if (hit && !hit.checked) { hit.checked = true; try { hit = await checkJumps(id, interval, key, hit, prio); } catch (e) { /* checked again next session */ hit.checked = false; } enough = hit && (hit.rows.length >= count || hit.all); }
    if (enough && now - hit.at < ttl) { stats.fromDevice++; return hit.rows.slice(-count); }
    const fkey = key + '/' + count;
    if (flying.has(fkey)) { if ((prio == null || prio >= 2) && SRApp.etoroBoost) SRApp.etoroBoost(`/instruments/${id}/history/candles/desc/${interval}/`, prio || 2); return flying.get(fkey); }   // already on its way: the screen's need moves it to the front
    const job = (async () => {
      if (enough && now - hit.fullAt < 10 * 864e5) {   // only the candles since the last one kept
        const lastT = hit.rows[hit.rows.length - 1].t, n = Math.max(5, Math.ceil((now - lastT) / ((SEC[interval] || 86400) * 1000)) + 3);
        if (n < count) {
          const fresh = await fetchRows(id, interval, n, prio), byT = new Map(hit.rows.map((r) => [r.t, r]));
          const overlap = fresh.filter((r) => byT.has(r.t) && r.t !== lastT), same = overlap.every((r) => Math.abs(byT.get(r.t).close / r.close - 1) < 0.02);
          if (fresh.length && fresh[0].t <= lastT && same) {
            for (const r of fresh) byT.set(r.t, r);
            const rows = [...byT.values()].sort((a, b) => a.t - b.t).slice(-Math.max(count, hit.rows.length));
            keep(key, { at: Date.now(), fullAt: hit.fullAt, all: hit.all, ok: hit.ok || [], checked: true, rows }); stats.delta++;
            return rows.slice(-count);
          }
        }
      }
      // a kept history that ends before this read would start: read back to its last candle (up to eToro's 1,000), so the two join;
      // if that is not possible the new read replaces it. Joining them across a hole made every chart of that asset lose those
      // days (Matteo, 22 Nov 2026: gold's line straight from 17 to 20 Nov on a lab's 15-minute chart).
      const old = hit && hit.rows.length ? hit.rows[hit.rows.length - 1].t : null, gap = old ? Math.ceil((now - old) / ((SEC[interval] || 86400) * 1000)) + 3 : 0;
      const ask = gap > count && gap <= 1000 ? gap : count;
      const got = await fetchRows(id, interval, ask, prio), cur = cache.get(key); stats.full++;
      const rows = ask > count ? got.slice(-count) : got;
      if (!got.length) return rows;   // nothing came: what is kept stays as it is
      const meets = cur && cur.rows.length && got[0].t <= cur.rows[cur.rows.length - 1].t, joins = meets && agree(cur.rows, got);   // the same history (not one from before a split)
      if (meets && !joins) stats2.split++;
      if (joins && cur.rows.length > got.length) {   // a longer history arrived meanwhile from another request: add to it, never shorten it
        const byT = new Map(cur.rows.map((r) => [r.t, r])); for (const r of got) byT.set(r.t, r);
        keep(key, { at: Date.now(), fullAt: cur.fullAt, all: cur.all || got.length < ask, ok: cur.ok || [], checked: true, rows: [...byT.values()].sort((a, b) => a.t - b.t) });
      } else keep(key, { at: Date.now(), fullAt: Date.now(), all: got.length < ask, ok: [], checked: true, rows: got });
      return rows;
    })();
    flying.set(fkey, job);
    try { return await job; } finally { flying.delete(fkey); }
  }
  // holdings and scouted assets are fetched ahead, behind everything else, so that their charts open at once
  async function warm(ids) {
    for (const id of ids) { try { const k = await kept(id, 'OneDay'); if (!k || k.rows.length < 300 || Date.now() - k.at > 12 * 3600e3) await candles(id, 'OneDay', 1000, 0); } catch (e) { /* next launch */ } }
  }
  // the close before today's trading day: from the app's own daily data when it has the instrument, else asked once a day
  const prevCache = new Map();
  try { const k = JSON.parse(localStorage.getItem('sr.prev') || '{}'); if (k.day === todayET()) for (const [id, price] of Object.entries(k.p || {})) prevCache.set(+id, { day: k.day, price }); } catch (e) { /* asked again */ }
  const prevKeep = () => { try { const p = {}; for (const [id, v] of prevCache) if (v.day === todayET() && v.price != null) p[id] = v.price; localStorage.setItem('sr.prev', JSON.stringify({ day: todayET(), p })); } catch (e) { /* not kept */ } };
  function prevFromRows(rows) { const t = todayET(); let p = null; for (const r of rows || []) if (r.date < t) p = r; return p ? p.close : null; }
  function storedRows(id) { const sym = (SRApp.DATASETS.find((d) => d[1] === id) || [])[0]; const d = sym && S()[sym]; return d && d.status === 'ok' && d.data.length ? d.data : null; }
  async function prevClose(id, prio) {
    const own = storedRows(id);
    if (own) return prevFromRows(own);
    const hit = prevCache.get(id);
    if (hit && hit.day === todayET()) return hit.price;
    const k0 = await kept(id, 'OneDay'), rows = k0 && k0.rows.length && Date.now() - k0.at < 12 * 3600e3 ? k0.rows : null;   // daily candles already on the device
    const price = prevFromRows(rows || await candles(id, 'OneDay', 6, prio));
    prevCache.set(id, { day: todayET(), price }); prevKeep();
    return price;
  }
  const prevSync = (id) => { const own = storedRows(id); if (own) return prevFromRows(own); const h = prevCache.get(id); return h && h.day === todayET() ? h.price : null; };

  // ---- price zones: where the price sat against its 200-day average over the last 2 years ----
  // accumulate = its cheapest 10–25%, fair value = the middle half, take profit = its richest 75–90%
  const zcache = lsGet('sr.zones', {});
  function computeZones(rows) {
    const t = todayET(), closes = rows.filter((r) => r.date < t).map((r) => r.close);
    if (closes.length < 260) return null;
    const ratios = [];
    let sum = 0;
    for (let i = 0; i < closes.length; i++) { sum += closes[i]; if (i >= 200) sum -= closes[i - 200]; if (i >= 199) ratios.push(closes[i] / (sum / 200)); }
    const sorted = ratios.slice(-500).sort((a, b) => a - b), q = (p) => sorted[Math.round(p * (sorted.length - 1))];
    return { sma: sum / 200, q10: q(0.1), q25: q(0.25), q75: q(0.75), q90: q(0.9), n: sorted.length };
  }
  function zoneLevels(z) {
    if (!z || z.none) return null;
    const s = z.sma;
    return { acc: [s * z.q10, s * z.q25], fair: [s * z.q25, s * z.q75], tp: [s * z.q75, s * z.q90] };
  }
  function zoneOf(price, L) {
    if (price == null || !L) return null;
    if (price < L.acc[0]) return { key: 'deep', label: 'Bottom of its 2-year range' };
    if (price < L.acc[1]) return { key: 'acc', label: 'Low in its 2-year range' };
    if (price <= L.fair[1]) return { key: 'fair', label: 'Middle of its 2-year range' };
    if (price <= L.tp[1]) return { key: 'tp', label: 'High in its 2-year range' };
    return { key: 'hot', label: 'Top of its 2-year range' };
  }
  function zonesFrom(id, rows) { const z = computeZones(rows); zcache[id] = Object.assign({ day: todayET() }, z || { none: true }); lsSet('sr.zones', zcache); return zcache[id]; }
  async function zones(id) {
    const hit = zcache[id];
    if (hit && hit.day === todayET()) return hit;
    return zonesFrom(id, await candles(id, 'OneDay', 1000, 1));   // background read, once a day per holding
  }
  // weekly RSI (14, Wilder) on completed weeks (a week counts once its Friday has closed)
  function weeklyRsi(rows) {
    if (!rows || rows.length < 80) return null;
    const mon = (d) => { const t = Date.parse(d + 'T00:00:00Z'); return t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5; };
    const w = [];
    for (let i = 0; i < rows.length; i++) { const n = rows[i + 1]; if (n ? mon(n.date) !== mon(rows[i].date) : new Date(rows[i].date + 'T00:00:00Z').getUTCDay() === 5 && rows[i].date < todayET()) w.push(rows[i].close); }
    let g = 0, l = 0, v = null;
    for (let i = 1; i < w.length; i++) {
      const d = w[i] - w[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= 14) { g += up / 14; l += dn / 14; if (i === 14) v = l === 0 ? 100 : 100 - 100 / (1 + g / l); } else { g = (g * 13 + up) / 14; l = (l * 13 + dn) / 14; v = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    }
    return v;
  }
  const zonesSync = (id) => { const z = zcache[id]; return z && z.day === todayET() ? z : null; };

  // ---- the asset page: live price, an eToro-style candle chart, zones and a few facts ----
  const FRAMES = [
    { k: '5m', iv: 'FiveMinutes', n: 1000, sec: 300, show: 140 },
    { k: '15m', iv: 'FifteenMinutes', n: 1000, sec: 900, show: 140 },
    { k: '30m', iv: 'ThirtyMinutes', n: 1000, sec: 1800, show: 140 },
    { k: '1H', iv: 'OneHour', n: 1000, sec: 3600, show: 140 },
    { k: '4H', iv: 'FourHours', n: 1000, sec: 14400, show: 140 },
    { k: '1D', iv: 'OneDay', n: 1000, sec: 86400, show: 160 },
    { k: '1W', iv: 'OneWeek', n: 1000, sec: 604800, show: 160 },
    // months (build 175; Matteo, 3 Dec 2026: "it would be nice to add to the chart the montly candles"): eToro has no monthly
    // candles; they are made from the daily ones where those reach and from the weeks before (deep.js months)
    { k: '1M', iv: 'OneWeek', n: 1000, sec: 2629746, show: 120, month: true },
  ];
  // build 209: the candle size of a period, so that it shows some 40 to 260 candles; a market that never closes has more of them
  function candleOf(k, coin, now) {
    if (k === 'YTD') { const d = (now - Date.UTC(now.getUTCFullYear(), 0, 1)) / 864e5; return d < 8 ? (coin ? '1H' : '30m') : d < 45 ? (coin ? '4H' : '1H') : '1D'; }
    return { '1D': coin ? '15m' : '5m', '1W': coin ? '1H' : '30m', '1M': coin ? '4H' : '1H', '3M': '1D', '6M': '1D', '1Y': '1D', '3Y': '1W', '5Y': '1W', Max: '1M' }[k] || '1D';
  }
  // how many of the candles (oldest first, `time` in seconds) belong to the period: counted back from the last one, as the line does; a market that closes at night shows its last session
  function periodBars(B, r, now) {
    const n = B.length, end = B[n - 1].time * 1000; if (r.span === Infinity) return n; let from = r.ytd ? Date.UTC(new Date(now).getUTCFullYear(), 0, 1) : end - r.span, i = n - 1;
    if (r.day) for (let k = n - 1; k > 0 && B[k].time * 1000 > from; k--) if (B[k].time - B[k - 1].time > 3 * 3600) { from = B[k].time * 1000; break; }
    while (i > 0 && B[i - 1].time * 1000 >= from) i--; return Math.min(n, Math.max(20, n - i));   // at least twenty: the first minutes of a day, or the first days of a year
  }
  let vid = 0;
  const views = new Set(); // open asset pages, for Back (fullscreen, drawing mode)
  function assetView(root, inst, opts) {
    opts = opts || {};
    const who = 'view' + (++vid), compareWho = who + '-compare';
    let frame = FRAMES.find((f) => f.k === lsGet('sr.frame', '1D')) || FRAMES.find((f) => f.k === '1D'), bars = [], daily = [], prev = null, L = null, dead = false, hovering = false;
    root.replaceChildren();
    const page = root.appendChild(el('div', 'av-page' + (opts.embed ? ' is-embed' : ''))); let chFit = null;
    const fitPage = () => { const w = page.clientWidth >= 980; if (w !== page.classList.contains('is-wide')) { page.classList.toggle('is-wide', w); if (chFit) chFit(); setTimeout(() => { try { drawJump(); } catch (e) { /* not drawn yet */ } }, 0); } };   // two columns when the page itself is wide enough
    const pageRO = window.ResizeObserver ? new ResizeObserver(fitPage) : null; if (pageRO) pageRO.observe(page); fitPage();
    const wrap = page.appendChild(el('div', 'av'));
    const side = page.appendChild(el('div', 'av av-side'));
    // The page's parts one tap away (Matteo, 24 Nov 2026: "so that info are easier to reach"): a row of names between the chart and
    // the details, which stays on top while they scroll. Only the parts this asset has; not on the wide two-column page.
    const jump = page.insertBefore(el('nav', 'av-jump'), side); jump.setAttribute('aria-label', 'Parts of this page'); jump.hidden = true;
    let capeV = null, roomV = null, bookBox = null, obk = null;   // a coin's order book on Revolut X (obook.js, build 189): the part Book
    // Build 181 (Matteo, 6 Dec 2026: less text, "show one line, and open the rest on a tap"): the row is now TABS: one part shown
    // at a time (Signal first), the others a tap away; the choice holds while the app runs (`avPartNow`). On the wide two-column
    // page, or with `sr.avParts` = "all" (the UI checks' pages, written before this build), every part shows as before.
    const drawJump = () => {
      if (dead) return;
      const cand = [['Signal', verdictEl], ['Book', bookBox], ['Value', gauge], ['About', aboutBox], ['Analysis', taBox], ['Figures', stats]];
      const has = (e) => e && !e.hidden && (e.classList.contains('av-off') ? e.childElementCount > 0 : e.offsetHeight > 20);
      const parts = cand.filter(([, e]) => has(e)), all = parts.length < 3 || page.classList.contains('is-wide') || lsGet('sr.avParts', '') === 'all';
      // the part chosen, or the first there is while it is not drawn yet (the signal comes with the candles, after the rest): the
      // choice itself is kept, so the signal shows once it is drawn
      const cur = parts.some(([t]) => t === avPartNow) ? avPartNow : parts.length ? parts[0][0] : null;
      for (const [t, e] of cand) if (e) e.classList.toggle('av-off', !all && t !== cur && parts.some(([x]) => x === t));
      if (roomV) roomV.classList.toggle('av-off', verdictEl.classList.contains('av-off'));   // build 224: a line under the Signal part
      if (capeV) capeV.classList.toggle('av-off', gauge.hidden || gauge.classList.contains('av-off'));   // build 204: a line of the Value part
      const sig = parts.map((x) => x[0]).join() + '|' + (all ? '*' : cur); if (jump.dataset.sig === sig) return; jump.dataset.sig = sig; jump.replaceChildren(); jump.hidden = parts.length < 3;
      jump.setAttribute('role', all ? 'navigation' : 'tablist'); jump.classList.toggle('is-tabs', !all);
      for (const [t, e] of parts) {
        const b = jump.appendChild(el('button', '', t)); b.type = 'button';
        if (!all) { b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t === cur)); }
        b.addEventListener('click', () => { if (!all) { avPartNow = t; partHis = null; drawJump(); } (all ? e : jump).scrollIntoView({ block: 'start', behavior: all ? 'smooth' : 'auto' }); });
      }
    };
    for (const ms of [1200, 3000, 7000, 15000]) setTimeout(drawJump, ms);
    page.__jump = drawJump;   // for the checks
    const top = wrap.appendChild(el('div', 'av-top'));
    const idt = top.appendChild(el('div', 'av-id'));
    idt.appendChild(el('div', 'av-sym', inst.symbol));
    if (window.SRLogo && window.SRLogo.lead(idt, inst.id, inst.symbol, 28)) idt.classList.add('has-logo');   // build 183: 28 px, in the one-line header
    idt.appendChild(el('div', 'av-name', [inst.name, inst.exchange].filter(Boolean).join(' · ')));
    const links = idt.appendChild(el('div', 'av-links'));   // one tap from this asset: its sector's companies, your plan for a trade on it
    if (window.SRScreen && window.SRScreen.sectorOf && window.SRScreen.sectorOf(inst.symbol)) {   // a sector's fund: its companies are one tap away
      const b = links.appendChild(el('button', 'av-sect')); b.type = 'button'; iconBtn(b, 'sect', (window.SRI18n ? window.SRI18n.t('companies') : 'Companies') + ' ›'); b.title = `The companies of this sector, on Markets`;
      b.addEventListener('click', () => window.SRScreen.showSector(inst.symbol));
    }
    if (window.SRPlan && inst.id && !opts.embed) {   // plan a trade before making it (plan.js): entry, stop, target, the size from what you accept to lose
      const pb = links.appendChild(el('button', 'av-sect av-plan')); pb.type = 'button';
      const lab = () => { if (!pb.isConnected && pb.dataset.on) { window.removeEventListener('sr-plans', lab); return; } const has = window.SRPlan.has(inst.id); iconBtn(pb, has ? 'planOn' : 'plan', has ? 'Your plan ✓' : 'Plan a trade'); pb.classList.toggle('is-on', has); pb.dataset.on = '1'; };
      lab(); pb.addEventListener('click', () => window.SRPlan.open({ id: inst.id, symbol: inst.symbol, name: inst.name })); window.addEventListener('sr-plans', lab);
    }
    if (opts.picker) top.appendChild(opts.picker);
    if (window.SRScreen && window.SRScreen.watch && inst.id) top.appendChild(window.SRScreen.watch.button({ id: inst.id, sym: inst.symbol, name: inst.name }));   // the star: on your watchlist (screen.js)
    // signal alert for this asset on the candle size shown (the phone's hourly background check sends it)
    const bell = top.appendChild(el('button', 'av-bell')); bell.type = 'button';
    const ALERT_OK = ['30m', '1H', '4H', '1D', '1W'];
    const drawBell = () => { const can = ALERT_OK.includes(frame.k), on = can && SRApp.hasAlert && SRApp.hasAlert(inst.id, frame.k); bell.hidden = !can || !SRApp.toggleAlert; bell.classList.toggle('is-on', !!on); iconBtn(bell, on ? 'bellOn' : 'bell', on ? `Alert on · ${frame.k}` : `Alert me · ${frame.k}`); bell.setAttribute('aria-pressed', String(!!on)); bell.title = 'A notification on this phone when a buy or sell signal appears on these candles'; };
    bell.addEventListener('click', () => {
      const on = SRApp.toggleAlert(inst, frame.k); drawBell();
      try { if (on && window.Native && Native.notificationsAllowed && !Native.notificationsAllowed() && Native.requestNotificationPermission) Native.requestNotificationPermission(); } catch (e) { /* asked in Settings instead */ }
      if (window.SRSync && window.SRSync.pushSoon) window.SRSync.pushSoon();
      bellNote.textContent = on ? `Alert set: this phone will notify you when a buy or sell signal appears on ${inst.symbol}, ${frame.k} candles. Checked every hour in the background.` : `Alert removed for ${inst.symbol}, ${frame.k} candles.`; bellNote.hidden = false;
      clearTimeout(bellTimer); bellTimer = setTimeout(() => { bellNote.hidden = true; }, 7000);
    });
    // build 183: one line: logo, symbol and name, the price, today's change, a dot for live; star, alert, plan and companies as icons
    // at its end. The status says itself only when it is not "live" (a line under it); a live price is the green dot.
    const priceRow = top.insertBefore(el('div', 'av-price'), idt.nextSibling);
    top.appendChild(links);
    // build 210 (Matteo, 29 Dec 2026: "Yes", to the search as an icon): on the search sheet this line takes the search box's place, beside
    // Back: one row less above every chart, and the name and the price stay while the page scrolls. The box comes back on a tap (findOver)
    const headRow = !opts.embed && page.closest('#search') ? page.closest('#search').querySelector('.search-head') : null;
    if (headRow) { const fb = top.appendChild(el('button', 'av-sect av-find')); fb.type = 'button'; iconBtn(fb, 'find', 'Search'); fb.addEventListener('click', findOver); headRow.insertBefore(top, $('search-q')); }
    const bellNote = wrap.appendChild(el('div', 'av-bellnote')); bellNote.hidden = true; let bellTimer = 0;
    const last = priceRow.appendChild(el('span', 'av-last', '—'));
    const now = priceRow.appendChild(el('span', 'av-now')), chg = now.appendChild(el('span', 'av-chg', ''));   // the change and the live dot stay together when they go under the price
    const dot = now.appendChild(el('span', 'av-dot')); dot.setAttribute('aria-hidden', 'true');
    const meta = wrap.appendChild(el('div', 'av-meta'));
    const sub = meta.appendChild(el('div', 'av-sub', hasKeys() ? 'Connecting…' : 'Add your eToro keys in Settings for live prices.'));
    const badge = meta.appendChild(el('span', 'av-zone', ''));
    const frames = wrap.appendChild(el('div', 'av-ranges'));
    for (const f of FRAMES) { const b = frames.appendChild(el('button', '', f.k)); b.type = 'button'; b.addEventListener('click', () => { per = null; lsSet('sr.cper', 'size'); lsSet('sr.frame', f.k); useFrame(f); openFrames(false); }); }
    drawBell();
    // ---- the price over a period, as on eToro: one line, the change, the high and the low. The candles, the signals and the
    //      drawing tools are one tap away ("detail"); the choice is kept ----
    const QR = [
      { k: '1D', iv: 'FiveMinutes', n: 320, span: 864e5, day: true, say: 'today' }, { k: '1W', iv: 'ThirtyMinutes', n: 400, span: 7 * 864e5, say: 'in a week' },
      { k: '1M', iv: 'FourHours', n: 220, span: 31 * 864e5, say: 'in a month' }, { k: '3M', iv: 'OneDay', n: 110, span: 92 * 864e5, say: 'in 3 months' },
      { k: '6M', iv: 'OneDay', n: 200, span: 183 * 864e5, say: 'in 6 months' }, { k: 'YTD', iv: 'OneDay', n: 370, ytd: true, say: 'this year' },
      { k: '1Y', iv: 'OneDay', n: 400, span: 366 * 864e5, say: 'in a year' }, { k: '3Y', iv: 'OneWeek', n: 170, span: 3 * 366 * 864e5, say: 'in 3 years' },
      { k: '5Y', iv: 'OneWeek', n: 280, span: 5 * 366 * 864e5, say: 'in 5 years' }, { k: 'Max', iv: 'OneWeek', n: 1000, span: Infinity, say: 'since' }];
    // build 209 (idea 1 of the three; Matteo, 29 Dec 2026: "Build the idea you recommend"): the line's period buttons under the candles too, in the same place. The period picks the
    // candle size (one made for its number of candles); a size chosen by hand (Tools, Candles) keeps its own view and no period is lit. The choice is `sr.cper` (NEW KEY: a period, or
    // "size"); `sr.frame` stays the size chosen by hand, and the one behind the simple line, whose signal so stays on daily candles.
    const coinLike = /crypto/i.test(String(inst.type || inst.cls || '')) || (+inst.id >= 100000 && +inst.id < 200000);   // eToro's coins: ids 100000 to 100594 (Dec 2026)
    const byKey = (k) => FRAMES.find((f) => f.k === k) || FRAMES.find((f) => f.k === '1D'), frameFor = (r) => byKey(candleOf(r.k, coinLike, new Date()));
    const cperOf = () => { const v = lsGet('sr.cper', null); return v || (lsGet('sr.frame', '1D') === '1D' ? '6M' : 'size'); };
    const useFrame = (f) => { frame = f; drawBell(); syncFrameBtn(); pSync(); resetComparisonFrame(); load(true); };
    let per = null, perAt = null;   // the period on the candles, and the view it was drawn with (his own zoom or drag puts the button out)
    let mode = lsGet('sr.avMode', 'quick') === 'detail' ? 'detail' : 'quick', qr = QR.find((r) => r.k === lsGet('sr.qrange', '1D')) || QR[0], qPts = null, qSeq = 0, qAt = 0, qHover = null;
    const quick = el('section', 'av-quick'); wrap.insertBefore(quick, frames);
    const qHead = quick.appendChild(el('div', 'av-qhead'));
    const qBox = quick.appendChild(el('div', 'av-qchart'));
    const qBtns = quick.appendChild(el('div', 'av-qr'));
    for (const r of QR) { const b = qBtns.appendChild(el('button', r === qr ? 'is-on' : '', r.k)); b.type = 'button'; b.setAttribute('aria-pressed', String(r === qr)); b.addEventListener('click', () => { qr = r; lsSet('sr.qrange', r.k); for (const x of qBtns.children) { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); } qLoad(); }); }
    const pRow = el('div', 'av-qr av-pr'); pRow.setAttribute('role', 'group'); pRow.setAttribute('aria-label', 'Period of the chart');
    for (const r of QR) { const b = pRow.appendChild(el('button', '', r.k)); b.type = 'button'; b.addEventListener('click', () => usePeriod(r.k, true)); }
    const pSync = () => { for (const b of pRow.children) { const on = !!per && b.textContent === per.k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); } };
    function usePeriod(k, his) { const r = QR.find((x) => x.k === k); if (!r) return; per = r; if (his) { lsSet('sr.cper', k); if (qr !== r) { const b = [...qBtns.children].find((x) => x.textContent === k); qr = r; lsSet('sr.qrange', k); for (const x of qBtns.children) { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); } } } const f = frameFor(r); if (f !== frame) useFrame(f); else { pSync(); toPeriod(); } }
    // the candles of the period, to the right edge: set again after each drawing, until he moves the chart himself
    function toPeriod() {
      if (!per || !bars.length) return; const n = bars.length, w = periodBars(bars, per, Date.now()); perAt = { w: w + Math.max(1, Math.round(w * 0.03)), r: Math.max(1, Math.round(w * 0.03)) };
      try { ch.span({ from: n + perAt.r - perAt.w, to: n + perAt.r }); } catch (e) { perAt = null; }
    }
    const perMoved = () => { if (!per || !perAt || !bars.length || dead) return; let v = null; try { v = ch.lw().chart.timeScale().getVisibleLogicalRange(); } catch (e) { return; } if (v && (Math.abs((v.to - v.from) - perAt.w) > Math.max(1.5, perAt.w * 0.04) || Math.abs((v.to - bars.length) - perAt.r) > Math.max(1.5, perAt.w * 0.04))) { per = null; pSync(); } };
    const qRow = quick.appendChild(el('div', 'av-qrow')), qMore = qRow.appendChild(el('button', 'av-qmore', 'Candles and tools ›')); qMore.type = 'button';
    const capeQ = window.SRCape ? qRow.appendChild(window.SRCape.chip(false, inst)) : null, capeC = window.SRCape ? window.SRCape.chip(true, inst) : null;   // build 199, 201: the Shiller P/E on both charts, the company's own or the US market's
    const qBack = el('button', 'av-qmore av-qback', '‹ Simple price chart'); qBack.type = 'button'; wrap.insertBefore(qBack, frames);
    function setMode(m) { mode = m; lsSet('sr.avMode', m); page.classList.toggle('is-quick', m === 'quick'); quick.hidden = m !== 'quick'; qBack.hidden = m === 'quick'; pRow.hidden = m === 'quick'; if (m === 'quick') qLoad(); else { if (chFit) chFit(); if (ch.fit) ch.fit(); } }
    // from the line to the candles: the same period from three months up; for a shorter one the period last used on the candles (they open on daily candles, not on this morning's)
    const toCandles = () => { setMode('detail'); const k = cperOf(); if (k === 'size') return; const long = qr.span >= 90 * 864e5 || qr.ytd; usePeriod(long ? qr.k : k, !!long); };
    const toLine = () => { per = null; setMode('quick'); const f = byKey(lsGet('sr.frame', '1D')); if (f !== frame) useFrame(f); };   // the signal under the line stays the usual one
    qMore.addEventListener('click', toCandles); qBack.addEventListener('click', toLine);
    // ---- "meanwhile" (build 151; Matteo, 26 Nov 2026: "sometimes it takes too long to load, do you have any chart to show
    // meanwhile you sync with eToro?"): while eToro's candles are on their way, a plain line of what the phone ALREADY has, in the
    // chart's place: this asset's daily closes kept on the device, or the three months of the nightly scan. Both are eToro's own
    // closes (never another source: the app's prices are eToro's only). It says what it is and leaves when the chart is painted. ----
    const OPEN = 2.4;   // the priority of the opened asset's reads in eToro's queue (runtime.js)
    const mwEls = new Set(); let mwTries = 0;
    const mwDim = (host) => (host === qBox ? qBox : box);   // the element the loading rule dims: not while the line is shown
    const mwOff = (host) => { for (const o of [...mwEls]) if (!host || o.parentNode === host || !o.isConnected) { o.remove(); mwEls.delete(o); } if (host) mwDim(host).classList.remove('has-mw'); };
    const mwStop = () => { for (const o of mwEls) { const w = o.querySelector('.av-mw-wait'); if (w) w.remove(); } };   // eToro did not answer: the line stays, without "loading"
    async function meanwhile(host) {
      if (dead || !host || [...mwEls].some((o) => o.parentNode === host)) return;
      let v = null, say = '';
      const kd = await kept(inst.id, 'OneDay').catch(() => null);
      if (kd && kd.rows.length >= 20) { const R = kd.rows.slice(-130); v = R.map((x) => x.close); say = `Daily closes kept on this device, to ${new Date(R[R.length - 1].t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`; }
      else {
        const sp = window.SRScreen && window.SRScreen.spark ? window.SRScreen.spark(inst.id) : null;
        if (sp && sp.v.length >= 8) { v = sp.v; say = 'The last three months, from the nightly scan'; }
        else if (mwTries++ < 12) { if (window.SRScreen && window.SRScreen.loadWide) window.SRScreen.loadWide(); setTimeout(() => { if (!dead && host.classList.contains('is-loading')) meanwhile(host); }, 700); }   // the scan may still be arriving
      }
      if (!v || dead || !host.isConnected || !host.classList.contains('is-loading') || [...mwEls].some((o) => o.parentNode === host)) return;
      const W = Math.max(220, host.clientWidth || 340), H = Math.max(160, Math.min(host.clientHeight || 220, 420)), pt = 30, pb = 40, lo = Math.min(...v), hi = Math.max(...v), n = v.length;
      const x = (i) => (i / (n - 1)) * W, y = (q) => pt + (1 - (hi > lo ? (q - lo) / (hi - lo) : 0.5)) * (H - pt - pb);
      const d = v.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join(' ');
      const o = el('div', 'av-mw ' + (v[n - 1] >= v[0] ? 'up' : 'down')); o.setAttribute('role', 'img'); o.setAttribute('aria-label', `${say}. eToro's live candles are loading.`); if (host === qBox) o.style.height = H + 'px';
      o.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="av-mw-a" d="${d} L${W} ${H - pb} L0 ${H - pb} Z"/><path class="av-mw-l" d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
      o.appendChild(el('div', 'av-mw-say', say)); o.appendChild(el('div', 'av-mw-wait', 'Live candles loading'));
      host.appendChild(o); mwEls.add(o); mwDim(host).classList.add('has-mw');
    }
    async function qLoad() {
      const my = ++qSeq, r = qr;
      if (!hasKeys()) { qHead.textContent = ''; qBox.replaceChildren(el('div', 'av-qnote', 'Add your eToro keys in Settings for prices.')); return; }
      qBox.classList.add('is-loading');
      if (!qBox.dataset.points) meanwhile(qBox);   // nothing drawn yet: the line the phone already has, meanwhile
      let rows = null; try { rows = await candles(inst.id, r.iv, r.n, OPEN); } catch (e) { rows = null; }
      if (dead || my !== qSeq) return;
      qBox.classList.remove('is-loading');
      if (!rows || rows.length < 2) { qPts = null; qHead.textContent = ''; qBox.replaceChildren(el('div', 'av-qnote', 'No prices from eToro for this period.')); return; }
      if (/Day|Week/.test(r.iv) && window.SROwn) rows = window.SROwn.sound(rows);   // build 201: eToro's old faults (Apple before 2013) made "+57,312% since 2007"
      const end = rows[rows.length - 1].t; let from = r.ytd ? Date.UTC(new Date().getUTCFullYear(), 0, 1) : end - r.span;
      if (r.day) for (let i = rows.length - 1; i > 0 && rows[i].t > from; i--) if (rows[i].t - rows[i - 1].t > 3 * 36e5) { from = rows[i].t; break; }   // a market that closes at night: its last session only
      // the line follows the closes; each point also keeps its candle's real high and low, for the highest and lowest prices of the period
      const pt = (x) => ({ t: x.t, v: x.close, h: Math.max(x.close, x.high > 0 ? x.high : x.close), l: Math.min(x.close, x.low > 0 ? x.low : x.close) });
      let pts = rows.filter((x) => x.t >= from && x.close > 0).map(pt); if (pts.length < 2) pts = rows.slice(-2).map(pt);
      qPts = { k: r.k, pts }; qDraw();
    }
    function qDraw() {
      if (!qPts || mode !== 'quick' || dead) return; qAt = Date.now();
      const q = live(), pts = qPts.pts.slice(), r = qr, intraday = /Minutes|Hour/.test(r.iv);
      if (q && q.price > 0 && Date.now() > pts[pts.length - 1].t) pts.push({ t: Date.now(), v: q.price, h: q.price, l: q.price });   // ends on the live price
      const W = Math.max(220, qBox.clientWidth || 340), H = 200, padT = 24, padB = 24, n = pts.length;
      const base = r.day && prev > 0 ? prev : pts[0].v, lastV = pts[n - 1].v, up = lastV >= base, col = up ? '#089981' : '#d64545';
      let lo = Infinity, hi = -Infinity, iLo = 0, iHi = 0; pts.forEach((p, i) => { const l = p.l != null ? p.l : p.v, h = p.h != null ? p.h : p.v; if (l < lo) { lo = l; iLo = i; } if (h > hi) { hi = h; iHi = i; } });   // the real extremes (candle highs and lows), not the highest and lowest close
      const x = (i) => (n > 1 ? (i / (n - 1)) * (W - 2) + 1 : W / 2), y = (v) => (hi === lo ? H / 2 : padT + (hi - v) / (hi - lo) * (H - padT - padB));   // closed hours take no room, as on eToro
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(''), gid = 'qg-' + who;
      const when = (t) => new Date(t).toLocaleString('en-GB', intraday ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' });
      const pill = (i, v, below) => { const tx = Math.max(30, Math.min(W - 30, x(i))); return `<g class="av-qpill"><rect x="${tx - 34}" y="${below ? y(v) + 6 : y(v) - 22}" width="68" height="16" rx="8"/><text x="${tx}" y="${below ? y(v) + 18 : y(v) - 10}" text-anchor="middle">${fmtP(v)}</text></g>`; };
      const baseY = base >= lo && base <= hi ? `<line class="av-qbase" x1="0" x2="${W}" y1="${y(base).toFixed(1)}" y2="${y(base).toFixed(1)}"/>` : '';
      // the Shiller P/E over the same days (the company's own, or the market's), from three months up, on a scale of its own: a small move stays small
      let capePath = ''; const capeL = window.SRCape ? window.SRCape.line(inst.id) : null; if (capeL && pts[n - 1].t - pts[0].t > 80 * 864e5) {
        const c = capeL.all(pts.map((p) => ({ t: p.t, close: p.v, high: p.h, low: p.l }))), k = c.filter((v) => v != null); if (k.length > 1) { const a = Math.min(...k), b = Math.max(...k), m = (a + b) / 2, h = Math.max((b - a) / 2, m * 0.25), yc = (v) => padT + (m + h - v) / (2 * h) * (H - padT - padB); let pen = false;
          capePath = `<path class="cp-q" d="${c.map((v, i) => { if (v == null) { pen = false; return ''; } const z = `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${yc(v).toFixed(1)}`; pen = true; return z; }).join('')}"/>`; } }
      qBox.dataset.cape = capePath ? capeL.kind : '';
      qBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${inst.symbol} price ${r.k}"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="0.22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${baseY}${capePath}<path d="${line}L${x(n - 1).toFixed(1)},${H}L${x(0).toFixed(1)},${H}Z" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/>${pill(iHi, hi, false)}${pill(iLo, lo, true)}<g class="av-qcross" visibility="hidden"><line y1="0" y2="${H}"/><circle r="4" fill="${col}"/></g></svg>`;
      const d = lastV - base, since = r.k === 'Max' ? `since ${new Date(pts[0].t).getFullYear()}` : r.say;
      const head = (v, i) => { const dd = v - base; if (i == null && r.day) { qHead.replaceChildren(el('span', 'av-qwhen', `Range today ${fmtP(lo)} – ${fmtP(hi)}`)); return; }   // today's change is already beside the price
        qHead.replaceChildren(el('b', 'av-qchg ' + (dd >= 0 ? 'up' : 'down'), `${dd >= 0 ? '+' : '−'}${fmtP(Math.abs(dd))} (${fmtPct(v / base - 1)})`), el('span', 'av-qwhen', i == null ? ' ' + since : ` ${fmtP(v)} · ${when(pts[i].t)}`)); };
      head(lastV, null);
      const svg = qBox.firstChild, cross = svg.querySelector('.av-qcross'), cl = cross.firstChild, dot = cross.lastChild;
      const at = (ev) => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width * W - 1) / (W - 2) * (n - 1)))); qHover = i;
        cl.setAttribute('x1', x(i)); cl.setAttribute('x2', x(i)); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i].v)); cross.setAttribute('visibility', 'visible'); head(pts[i].v, i); };
      const off = () => { qHover = null; cross.setAttribute('visibility', 'hidden'); head(lastV, null); };
      svg.addEventListener('pointerdown', at); svg.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' || ev.buttons) at(ev); }); svg.addEventListener('pointerleave', off); svg.addEventListener('pointerup', (ev) => { if (ev.pointerType !== 'mouse') setTimeout(off, 1500); });
      qBox.dataset.range = r.k; qBox.dataset.points = String(n);
    }
    if (window.ResizeObserver) { let qw = 0; new ResizeObserver(() => { const w = qBox.clientWidth; if (w && Math.abs(w - qw) > 4) { qw = w; qDraw(); } }).observe(qBox); }
    const verdictEl = wrap.appendChild(el('div', 'av-verdict'));
    const miniEl = wrap.insertBefore(el('button', 'av-mini'), verdictEl); miniEl.type = 'button'; miniEl.hidden = true;   // summary above the chart; details below
    verdictEl.tabIndex = -1;
    miniEl.setAttribute('aria-label', 'View signal details');
    miniEl.addEventListener('click', () => { if (mode === 'quick') setMode('detail'); if (!(ch.isFull && ch.isFull())) { avPartNow = 'Signal'; drawJump(); } verdictEl.focus({ preventScroll: true }); verdictEl.scrollIntoView({ block: 'nearest' }); });   // build 183: the Signal tab, opened   // the action on the timeframe shown, with its probability and the record of past entries
    const box = wrap.appendChild(el('div', 'av-chart')); wrap.appendChild(pRow); for (const t of ['pointerup', 'pointercancel', 'touchend', 'wheel']) box.addEventListener(t, () => setTimeout(perMoved, 350), { passive: true });
    const taBox = side.appendChild(el('div', 'av-ta'));
    const aboutBox = side.insertBefore(el('section', 'av-about'), taBox); aboutBox.hidden = true;
    setTimeout(() => { if (dead) return; posSoon(); const tPos = setInterval(() => { if (dead) clearInterval(tPos); else posSoon(); }, 10000); }, 600);
    setTimeout(() => { if (dead) return; try { ch.setMine(myTrades(inst)); } catch (err) { if (window.console) console.warn('my trades', err); } }, 0);   // once the chart exists
    if (window.SRAbout && window.SRAbout.facts) window.SRAbout.facts(inst.id).then((f) => {
      if (dead || !f) return;
      // a share with no study made by hand: the model value, on the chart and beside it
      if (!(window.SR_FAIR && window.SR_FAIR[inst.symbol]) && window.SRAbout.valuation) {
        try { modelFair = window.SRAbout.valuation(f, window.SRAbout.sectorPE(f.umbrellasector)) || window.SRAbout.assetValue(f, window.SRAbout.sectorPS(f.umbrellasector)); } catch (e) { modelFair = null; }
        const cls = String(f.internalassetclassname || '');
        if (!modelFair) fairWhy = /^stocks?$/i.test(cls) && +f['eps-ttm'] > 0 ? `No fair value for ${inst.symbol}: none of its yardsticks (its usual P/E, its sector's, analysts' target) lands close enough to the price to trust: often earnings at a peak, or about to change.` : /^stocks?$/i.test(cls) ? `No fair value for ${inst.symbol}: eToro gives no earnings, book value or sales to work from.` : `No fair value for ${inst.symbol}: ${/etf|fund/i.test(cls) ? 'a fund' : /crypto/i.test(cls) ? 'a coin' : /commod/i.test(cls) ? 'a commodity' : /curr/i.test(cls) ? 'a currency pair' : /indic|index/i.test(cls) ? 'an index' : 'this asset'} has no earnings or sales to value.`;
        try { ch.setFair(fairOf()); facts(); } catch (e) { /* the page was closed meanwhile */ }
      }
      // the next results date, in the empty days after the last candle
      if (!f.nextearningdate) return; const d = String(f.nextearningdate).slice(0, 10), t = Date.parse(d + 'T13:30:00Z') / 1000; if (!(t * 1000 > Date.now() - 864e5)) return;
      const lbl = new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); ch.setEvents([{ t, label: `Results ${lbl}`, short: `Results ${lbl}` }]);
    }).catch(() => {});   // what the asset is, and eToro's facts about it (about.js)
    if (window.SRAbout && window.SRAbout.render) { try { window.SRAbout.render(aboutBox, inst); } catch (e) { aboutBox.hidden = true; } }
    const stats = side.appendChild(el('dl', 'av-stats'));
    const stat = (k, c) => { const d = stats.appendChild(el('div', c || '')); d.appendChild(el('dt', '', k)); return d.appendChild(el('dd', '', '—')); };
    const sPrev = stat('Previous close'), sDay = stat('Today'), sYear = stat('52 weeks'), s1y = stat('1 year');
    const sRsi = stat('Weekly RSI (14)'), sFv = stat('Fair value: bear · base · bull', 'z-fv'), sVs = stat('Price vs base fair value', 'z-fv');
    const sAcc = stat('Low part of 2-year range', 'z-acc'), sFair = stat('Middle', 'z-fair'), sTp = stat('High part', 'z-tp');
    const how = side.appendChild(el('button', 'sr-more av-how', 'What these mean')); how.type = 'button';
    const howText = side.appendChild(el('p', 'av-note', 'Weekly RSI above 70 = overheated, for the US sector funds only: over 1999–2026 the 3 months after such a week averaged +0.6% against +2.5% otherwise, and it also held on the years never used to build it (1999–2010). A reason not to add; trimming is optional. It did not hold for semiconductors, the Nasdaq, the S&P 500 or single stocks, so it is not flagged there. The 2-year range bands only describe where the price sits against its 200-day average over the last 2 years; they did not predict returns. Fundamental fair value (blue, dashed): a bear / base / bull valuation from cash flows, earnings or assets, refreshed by hand.'));
    howText.hidden = true;
    const fvText = side.appendChild(el('p', 'av-note', '')); fvText.hidden = true;
    const sFvK = sFv.parentElement.querySelector('dt'); let fairWhy = '';   // why there is no value, when there is none
    // the value as a picture instead of two lines of figures: the band from bear to bull, the base, and where the price stands
    // the fair value at the top of the page's details, right under the signal (the audit of 24 Nov 2026: it sat under the technical lists)
    const gauge = side.insertBefore(el('div', 'fv-g'), aboutBox); gauge.hidden = true;
    if (window.SRRoom && !opts.embed && inst.id) { roomV = side.insertBefore(el('div', 'av-room av-off'), gauge); window.SRRoom.asset(roomV, inst); }   // build 224: how often its normal moves alone hit a stop; the tap opens the squares and its own 3D map
    if (window.SRCape && !opts.embed) { capeV = side.insertBefore(window.SRCape.valueRow(inst), aboutBox); capeV.classList.add('av-off'); }
    const paintGauge = (fv, px) => {
      if (!fv && fairWhy) { gauge.hidden = false; if (gauge.dataset.key !== fairWhy) { gauge.dataset.key = fairWhy; gauge.replaceChildren(el('div', 'fv-g-none', fairWhy)); gauge.removeAttribute('role'); gauge.removeAttribute('aria-label'); gauge.title = ''; } return; }
      gauge.hidden = !fv || !(px > 0); if (gauge.hidden) return;
      const lo = Math.min(fv.bear, px), hi = Math.max(fv.bull, px), pad = (hi - lo) * 0.06 || 1, a = lo - pad, w = hi + pad - a, at = (v) => (100 * (v - a) / w).toFixed(2) + '%', vs = px / fv.base - 1;
      const say = Math.abs(vs) < 0.005 ? 'at the base' : `${Math.round(100 * Math.abs(vs))}% ${vs > 0 ? 'above' : 'below'} the base`, name = fv.model ? 'Model value' : 'Fair value';
      const key = [name, fv.bear, fv.base, fv.bull, fmtP(px)].join('|'); if (gauge.dataset.key === key) return; gauge.dataset.key = key; gauge.replaceChildren();
      gauge.setAttribute('role', 'img'); gauge.setAttribute('aria-label', `${name}, ${fv.confidence || 'low'} confidence: bear ${fmtP(fv.bear)}, base ${fmtP(fv.base)}, bull ${fmtP(fv.bull)}. Price ${fmtP(px)}, ${say}.`); gauge.title = fv.method || '';
      const H = gauge.appendChild(el('div', 'fv-g-h')); H.appendChild(el('b', '', name)); H.appendChild(el('span', '', `${fv.confidence || 'low'} confidence`)); H.appendChild(el('em', vs > 0.005 ? 'is-over' : vs < -0.005 ? 'is-under' : '', `Price ${say}`));
      const T = gauge.appendChild(el('div', 'fv-g-t')), band = T.appendChild(el('i', 'fv-g-band')), base = T.appendChild(el('i', 'fv-g-base')), dot = T.appendChild(el('i', 'fv-g-px'));
      band.style.left = at(fv.bear); band.style.width = (100 * (fv.bull - fv.bear) / w).toFixed(2) + '%'; base.style.left = at(fv.base); dot.style.left = at(px);
      const X = gauge.appendChild(el('div', 'fv-g-x')); for (const [k, v] of [['Bear', fv.bear], ['Base', fv.base], ['Bull', fv.bull]]) { const c = X.appendChild(el('span', '')); c.appendChild(el('i', '', k)); c.appendChild(el('b', '', fmtP(v))); }
    };
    how.addEventListener('click', () => { howText.hidden = !howText.hidden; fvText.hidden = howText.hidden || !fvText.textContent; });

    // the chart: eToro/TradingView style, with drawing tools and indicators (chart.js)
    // a tap on a marker, a level or a line: what it is, in a small card on the chart beside the tap (no scrolling to find it); closed by its ×,
    // a tap elsewhere or moving the chart
    let pickBox = null;
    function showPick(hit) {
      const main = box.querySelector('.ch-main'); if (!main) return;
      if (!pickBox) {
        pickBox = el('div', 'av-pick av-pop'); pickBox.hidden = true;
        // a tap outside the note (and outside the chart, whose taps choose another level) closes it
        const off = (e) => { if (!pickBox || pickBox.hidden || !pickBox.isConnected) { if (pickBox && !pickBox.isConnected) document.removeEventListener('pointerdown', off, true); return; } if (pickBox.contains(e.target) || (e.target.closest && e.target.closest('.ch-main'))) return; pickBox.hidden = true; };
        document.addEventListener('pointerdown', off, true);
      }
      if (pickBox.parentNode !== main) main.appendChild(pickBox);
      if (ch && ch.note) ch.note('');
      pickBox.hidden = !hit; if (!hit) return;
      const q = live(), px = q ? q.price : (daily.length ? daily[daily.length - 1].close : null), x = el('button', 'av-pop-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', (e) => { e.stopPropagation(); pickBox.hidden = true; });
      pickBox.classList.toggle('is-card', !!(hit.tr || hit.shape));
      if (hit.tr) pickBox.replaceChildren(x, tradeCard(hit.tr));   // a buy or sell marker: its card
      else if (hit.shape) pickBox.replaceChildren(x, shapeCard(hit.shape));   // a wedge, a triangle, a flag: what it is and its record
      else pickBox.replaceChildren(x, el('div', 'av-pop-t', `${hit.kind === 'res' ? 'Resistance' : hit.kind === 'sup' ? 'Support' : 'Level'} ${fmtP(hit.p)}${px ? ' (' + fmtPct(hit.p / px - 1) + ' from the price)' : ''}: ${hit.label}.`));
      const W = main.clientWidth - 62, H = main.clientHeight, at = hit.at || { x: W / 2, y: H / 2 }, pw = pickBox.offsetWidth, ph = pickBox.offsetHeight;
      const top = at.y > H / 2 ? at.y - ph - 14 : at.y + 18;   // above the tap in the lower half, below it in the upper half
      pickBox.style.left = Math.round(Math.max(4, Math.min(W - pw - 4, at.x - pw / 2))) + 'px'; pickBox.style.top = Math.round(Math.max(4, Math.min(H - ph - 4, top))) + 'px';
    }
    const fullTitle = el('div', 'ch-title', inst.symbol);
    const onFull = (on) => { const host = page.closest('.sc-detail'); if (host) host.classList.toggle('is-raised', on);   // the Mac screener panel covers the header only for its own full view
      if (on) { ch.slot.replaceChildren(fullTitle, frames, verdictEl); frames.hidden = false; } else { wrap.insertBefore(frames, box); frames.hidden = true; frameBtn.setAttribute('aria-expanded', 'false'); placeVerdict(); } };
    // Keep the plot high on both phone and desktop; only its height depends on the phone layout.
    const phone = () => !opts.embed && !page.classList.contains('is-wide') && window.innerWidth < 700 && !!page.closest('.sheet');
    const ovRow = el('div', 'ch-ovr');   // the chart's own buttons, side by side where they fit
    function placeVerdict() { const ov = ch.overlay; if (ov && miniEl.parentNode !== ovRow) { ov.insertBefore(ovRow, ov.querySelector('.ch-liqkey')); ovRow.appendChild(miniEl); if (capeC) ovRow.appendChild(capeC); }   /* build 183: the signal is a chip on the chart */ if (ch.isFull && ch.isFull()) return;
      // the signal's card: under the chart on a wide page; on a phone the first of the parts, under their tabs, so the tabs follow the chart (build 183)
      if (page.classList.contains('is-wide') || opts.embed) { if (pRow.nextSibling !== verdictEl) wrap.insertBefore(verdictEl, pRow.nextSibling); } else if (side.firstChild !== verdictEl) side.prepend(verdictEl); }
    const phoneH = () => { const m = box.querySelector('.ch-main'), S = page.closest('.sheet'), head = S && S.querySelector('.search-head'); if (!m) return 0;
      const above = m.getBoundingClientRect().top - page.getBoundingClientRect().top, top = head ? head.getBoundingClientRect().bottom : 0;
      return Math.round(Math.max(300, Math.min(760, Math.round(window.innerHeight * 0.72) - pRow.offsetHeight, window.innerHeight - top - above - 14 - pRow.offsetHeight))); };   // build 183: at most 72% of the screen, so the parts' tabs show under it (and the periods, build 209)
    const ch = SRChart.create(box, { id: inst.id, coin: coinLike, compact: true, onSimple: () => toLine(), priceFormat: fmtP, onFull, onRange: showComparisonRange, onCompare: () => setCompareOpen(comparePanel.hidden), height: () => (opts.embed && window.innerWidth >= 1100 ? Math.max(400, window.innerHeight - 380) : page.classList.contains('is-wide') ? Math.max(460, window.innerHeight - 250) : phone() ? phoneH() : 0), onPick: (hit) => showPick(hit), onPan: () => { if (pickBox && !pickBox.hidden) pickBox.hidden = true; }, onHover: (bar) => { hovering = !!bar; if (!bar) header(); } });

    // build 183: the time frames behind one button at the start of the chart's tools ("1D ▾"); their row opens above the tools and
    // closes once a frame is chosen. In the full view the row shows as before.
    const frameBtn = el('button', 'ch-btn av-frbtn'); frameBtn.type = 'button'; frameBtn.setAttribute('aria-haspopup', 'true'); frameBtn.setAttribute('aria-expanded', 'false');
    const syncFrameBtn = () => { frameBtn.replaceChildren(el('small', '', 'Candles '), document.createTextNode(frame.k + ' ▾')); frameBtn.setAttribute('aria-label', 'Time frame: ' + frame.k); frameBtn.title = 'Time frame'; };
    const openFrames = (on) => { if (ch.isFull && ch.isFull()) return; frames.hidden = !on; frameBtn.setAttribute('aria-expanded', String(on)); if (chFit) chFit(); };
    frameBtn.addEventListener('click', () => openFrames(frames.hidden));
    if (ch.lead) { ch.lead(frameBtn); frames.hidden = true; } syncFrameBtn();
    const capeTool = window.SRCape ? ch.addTool('ratio', 'Shiller P/E', () => window.SRCape.setOn(!window.SRCape.on())) : null;   // build 204: off until asked for, one switch in the chart's tools
    let liqMap = null;
    if (coinLike) liqOf(inst.symbol).then((m) => { if (dead || !m) return; liqMap = m; ch.setLiq(m); drawTA(); }).catch(() => {});
    if (coinLike && window.SROBook && !opts.embed) { bookBox = side.insertBefore(el('section', 'av-book'), gauge); try { obk = window.SROBook.part(bookBox, inst); } catch (e) { bookBox.hidden = true; } }
    const comparePanel = ch.compareSlot;
    const compareRow = comparePanel.appendChild(el('div', 'ch-compare-row'));
    const compareInput = compareRow.appendChild(el('input', 'ch-compare-input'));
    compareInput.type = 'search'; compareInput.placeholder = 'Search for a second asset'; compareInput.setAttribute('aria-label', 'Find an asset to compare');
    const compareMode = compareRow.appendChild(el('select', 'ch-compare-mode'));
    compareMode.setAttribute('aria-label', 'Comparison view');
    for (const [value, label] of [['returns', 'Price change'], ['ratio', 'Relative, %'], ['raw', 'Ratio'], ['level', 'Own scale']]) { const opt = compareMode.appendChild(el('option', '', label)); opt.value = value; }
    const compareClear = compareRow.appendChild(el('button', 'ch-compare-clear', 'Clear')); compareClear.type = 'button'; compareClear.hidden = true;
    const compareResults = comparePanel.appendChild(el('div', 'ch-compare-results')); compareResults.hidden = true;
    // build 178: the US economy's series as a second line (FRED, read by the nightly scan into scan.json): shown as small buttons
    // only while nothing is chosen and nothing typed
    const compareEco = comparePanel.appendChild(el('div', 'ch-compare-eco')); compareEco.hidden = true;
    compareEco.appendChild(el('span', 'ch-eco-l', 'Economy'));
    for (const k of Object.keys(MACRO)) {
      const b = compareEco.appendChild(el('button', 'ch-eco', MACRO[k].short)); b.type = 'button'; b.dataset.k = k; b.title = MACRO[k].label;
      b.addEventListener('click', () => pickCompare(macroAsset(k)));
    }
    const compareStatus = comparePanel.appendChild(el('div', 'ch-compare-status')); compareStatus.setAttribute('aria-live', 'polite');
    let compareAsset = null, compareTimer, compareSearchSeq = 0, compareSeq = 0, compareFrame = null, compareRows = null, compareKey = '', compareReady = null, compareShown = '';
    const compareDate = (t) => new Date(t * 1000).toLocaleString([], frame.sec >= 86400
      ? { dateStyle: 'medium', timeZone: 'UTC' }
      : { dateStyle: 'short', timeStyle: 'short' });
    function setCompareStatus(message) {
      compareShown = '';
      if (compareStatus.textContent !== message) compareStatus.textContent = message;
      delete compareStatus.dataset.from; delete compareStatus.dataset.to;
    }
    function clearComparison() {
      compareReady = null; compareKey = ''; ch.setComparison(null);
    }
    function setCompareOpen(open) {
      comparePanel.hidden = !open; ch.compareButton.setAttribute('aria-expanded', String(open));
      want(compareWho, open && compareAsset && !compareAsset.macro ? [compareAsset.id] : []);
      if (open) {
        compareEco.hidden = !!compareAsset || !!compareInput.value.trim();
        if (compareAsset) renderComparison();
        else {
          setCompareStatus(hasKeys() ? 'Compare eToro price changes from the same starting candle.' : 'Add your eToro keys in Settings to compare assets.');
          compareInput.focus();
        }
      } else {
        ++compareSearchSeq; clearTimeout(compareTimer); compareResults.hidden = true;
        clearComparison();
      }
      ch.fit();
    }
    function renderComparison() {
      if (comparePanel.hidden || !compareAsset || !compareRows || compareFrame !== frame) return;
      const M = compareAsset.macro ? MACRO[compareAsset.macro] : null;
      let other, opt = {};
      if (M) { other = SRChart.seriesBars(compareRows, bars, frame); if (M.real) opt.real = compareRows.last; if (M.rate) opt.any = true; }
      else other = compareRows = SRChart.quoteBars(compareRows, quotes.get(compareAsset.id), frame);
      const data = SRChart.comparePrices(bars, other, frame, { a: quotes.get(inst.id) }, opt);
      if (!data) { clearComparison(); setCompareStatus(M ? `No ${M.label} for these candles.` : 'Not enough shared candles for this time frame.'); return; }
      const a = inst.symbol, b = compareAsset.symbol, mode = compareMode.value, { last } = data;
      const key = [compareAsset.id, mode, data.start, data.points.length, last.time, last.a, last.b, data.points.filter((p) => p.y).length].join('/');
      if (key === compareKey) return;
      compareKey = key;
      // Ratio's unit and words: a price ÷ CPI is the price in today's dollars; ÷ an amount in trillions, points per trillion
      const rawTitle = M && M.real ? `${a} in ${compareRows.lastWhen} dollars` : `${a} ÷ ${M ? M.short : b}`, rawLine = M && M.real ? `${a} in ${compareRows.lastWhen} $` : rawTitle, rawUnit = M && M.real ? '$' : '';
      compareReady = { a, b: M ? M.label : b, bs: M ? M.short : b, mode, data, unit: M ? M.unit : '', rawTitle, rawLine, rawUnit, rate: !!(M && M.rate), macro: M ? compareRows : null };
      ch.setComparison(compareReady);
    }
    // build 182 (Matteo, 6 Dec 2026: "I also cannot read completely the sentence up...and that's uselessly verbose. Just allow extra
    // info if wanted, not by default" and "I don't want things shown that can distract me from the fast info I need visually"): the
    // comparison says its figures in one short line; how the line is drawn, where the numbers come from, the faded years and the lead
    // are behind the ⓘ button, closed at first and kept open or closed while the page is open (compareMoreOpen)
    const pctShort = (x) => { const v = Math.abs(x); return (x < 0 ? '−' : '+') + (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 100 ? v.toFixed(1) : v.toFixed(2)) + '%'; };
    let compareMoreOpen = false;
    function showComparisonRange(shared, range) {
      if (!compareReady || comparePanel.hidden) return;
      const { a, b, bs, mode, data } = compareReady;
      if (!shared) { setCompareStatus('Fewer than two shared prices in view.'); return; }
      const { first, last } = shared;
      const gap = last.a - last.b;
      const lead = Math.abs(gap) < 0.005 ? 'Even' : (gap > 0 ? a : b) + ' leads by ' + Math.abs(gap).toFixed(2) + ' pp';
      const startsLate = range.first.time < data.start;
      const shown = [a, b, mode, first.time, last.time, last.a, last.b, last.ratio, startsLate].join('/');
      if (shown === compareShown) return;
      compareShown = shown;
      compareStatus.dataset.from = String(first.time); compareStatus.dataset.to = String(last.time);
      compareStatus.replaceChildren();
      const summary = compareStatus.appendChild(el('div', 'ch-compare-summary'));
      const N = SRChart.compareNum, { lastP } = shared; let how = '', said = '';
      if (mode === 'raw' || mode === 'level') {   // build 178: the line as it is, not from a start
        const f = mode === 'raw' ? 'r' : 'lv', unit = mode === 'raw' ? compareReady.rawUnit : compareReady.unit, ch0 = lastP[f] / first[f] - 1;
        summary.appendChild(el('b', 'ch-compare-b', `${mode === 'raw' ? compareReady.rawTitle : bs} ${N(lastP[f], unit)}`));
        { const dv = lastP[f] - first[f]; summary.appendChild(el('span', 'ch-compare-ch', compareReady.rate ? `${dv < 0 ? '−' : '+'}${Math.abs(dv).toFixed(2)} points` : pctShort(ch0 * 100))); }
        said = `${N(first[f], unit)} on ${compareDate(first.time)}.`;
        how = (mode === 'level' ? `The orange line: ${b} at its own level`
          : compareReady.macro && compareReady.macro.real ? `The orange line: ${a}'s price in dollars of ${compareReady.macro.lastWhen}: each candle × (CPI of ${compareReady.macro.lastWhen} ÷ CPI of its month), so inflation is taken out`
            : `The orange line: ${a}'s price ÷ ${b}'s, as it is`) + ', on the chart\'s left scale.';
      } else if (mode === 'ratio') {   // the line is a's price divided by b's, as a % of what it was on its first day: 0 is "as at the start"
        summary.appendChild(el('b', 'ch-compare-b', a + ' / ' + bs + ' ' + pctShort(last.ratio)));
        const rv = last.ratio; said = Math.abs(rv) < 0.005 ? `${a} did as well as ${b}.` : `${a} did ${fmtPct(Math.abs(rv) / 100).replace(/^[+−-]/, '')} ${rv > 0 ? 'better' : 'worse'} than ${b} in this view.`;
        // the number above is from the first day in view; the line itself is from the first shared day, so both are said
        how = `The orange line, on the chart's left scale: ${a}'s price ÷ ${b}'s, in % of what it was on ${compareDate(first.time)} (0 = the same as then). Above 0, ${a} did better since then; below 0, ${b} did.`;
      } else {
        summary.appendChild(el('b', 'ch-compare-a', a + ' ' + pctShort(last.a)));
        summary.appendChild(el('b', 'ch-compare-b', bs + ' ' + pctShort(last.b)));
        said = lead + '.';
        // build 180: the other asset is a line over the candles, from the candles' close of the first day in view
        how = `The orange line: ${b} over ${a}'s candles, from ${a}'s close on ${compareDate(first.time)}. Above the candles, ${b} did better since then; below, ${a} did.`;
      }
      const mac = compareReady.macro, y0 = data.points.findIndex((p) => p.a != null && !p.y);
      const more = [said, how, mac ? `${inst.symbol}: eToro's prices; ${mac.label}: FRED (US Federal Reserve), ${mac.every}, latest ${mac.lastWhen}, held to later candles.` : 'eToro prices in each asset’s currency.'];
      if (y0 > 0) more.push(`Faded before ${compareDate(data.points[y0].time)}: Yahoo's prices for the years before eToro's.`);
      if (startsLate) more.push((mac ? `No ${mac.label} before ` : 'No shared prices before ') + compareDate(data.start) + '.');
      const info = summary.appendChild(el('button', 'ch-compare-info', 'ⓘ')); info.type = 'button';
      info.setAttribute('aria-label', 'How this line is drawn'); info.setAttribute('aria-expanded', String(compareMoreOpen));
      const box = compareStatus.appendChild(el('div', 'ch-compare-more', more.filter(Boolean).join(' '))); box.hidden = !compareMoreOpen;
      info.addEventListener('click', () => { compareMoreOpen = !compareMoreOpen; box.hidden = !compareMoreOpen; info.setAttribute('aria-expanded', String(compareMoreOpen)); });
    }
    async function loadComparison() {
      if (!compareAsset || compareFrame !== frame || !bars.length) return;
      const mine = ++compareSeq, f = frame, asset = compareAsset;
      compareRows = null; clearComparison(); setCompareStatus('Loading ' + (asset.macro ? MACRO[asset.macro].label : asset.symbol + ' candles') + '…');
      if (asset.macro) {
        const m = await macroOf(asset.macro);
        if (dead || mine !== compareSeq || frame !== f) return;
        if (!m) { setCompareStatus(`${MACRO[asset.macro].label} comes with the nightly scan, which has not brought it to this phone yet.`); return; }
        compareRows = m; renderComparison(); return;
      }
      try {
        const rows = await candles(asset.id, f.iv, f.n, 2);
        if (dead || mine !== compareSeq || frame !== f) return;
        const deepOk = window.SRDeep && (f.k === '1W' || f.month), ai = { id: asset.id, symbol: asset.symbol, type: asset.type };
        const shape = (r) => toBars(f.month && window.SRDeep ? window.SRDeep.months(r, null) : r);
        let ext = null; if (deepOk) ext = await window.SRDeep.extend(ai, rows, { store: DB, cachedOnly: true }).catch(() => null);   // older years kept on the phone at once, the rest below
        if (dead || mine !== compareSeq || frame !== f) return;
        compareRows = shape(ext ? ext.rows : rows); renderComparison();
        if (deepOk) window.SRDeep.extend(ai, rows, { store: DB, prio: OPEN }).then((x) => {
          if (dead || mine !== compareSeq || frame !== f || !x) return;
          const nb = shape(x.rows); if (compareRows && nb.length === compareRows.length && (!nb.length || nb[0].time === compareRows[0].time)) return;
          compareRows = nb; compareKey = ''; renderComparison();
        }).catch(() => {});
      } catch (e) {
        if (!dead && mine === compareSeq && frame === f) setCompareStatus('Could not load ' + asset.symbol + ' candles from eToro.');
      }
    }
    function pickCompare(asset) {
      compareAsset = asset; compareInput.value = asset.symbol; compareResults.hidden = true; compareClear.hidden = false; compareEco.hidden = true;
      // a rate (the 10-year yield, the Fed funds rate) is drawn at its own level only: a price ÷ a yield means nothing
      const rate = !!(asset.macro && MACRO[asset.macro].rate);
      for (const o of compareMode.options) o.disabled = rate && o.value !== 'level';
      if (rate) compareMode.value = 'level';
      want(compareWho, asset.macro ? [] : [asset.id]);
      loadComparison(); ch.fit();
    }
    function resetComparisonFrame() {
      ++compareSeq; compareFrame = null; compareRows = null; clearComparison();
      if (compareAsset) setCompareStatus('Loading ' + frame.k + ' comparison…');
    }
    compareInput.addEventListener('input', () => {
      const term = compareInput.value.trim(), mine = ++compareSearchSeq;
      clearTimeout(compareTimer); compareResults.replaceChildren(); compareResults.hidden = term.length === 0;
      compareEco.hidden = !!term || !!compareAsset;
      if (!term) return;
      compareResults.textContent = 'Searching…';
      compareTimer = setTimeout(async () => {
        const items = (await search(term).catch(() => [])).filter((x) => +x.id !== +inst.id).slice(0, 6);
        if (dead || mine !== compareSearchSeq) return;
        compareResults.replaceChildren();
        const eco = macroWords(term);
        for (const k of eco) { const pick = compareResults.appendChild(el('button', 'sr-res is-eco', MACRO[k].label + ' · US economy')); pick.type = 'button'; pick.addEventListener('click', () => pickCompare(macroAsset(k))); }
        if (!items.length && !eco.length) { compareResults.textContent = 'No other eToro assets found.'; return; }
        for (const asset of items) {
          const pick = compareResults.appendChild(el('button', 'sr-res', asset.symbol + ' · ' + asset.name)); pick.type = 'button'; if (window.SRLogo) window.SRLogo.lead(pick, asset.id, asset.symbol, 22);
          pick.addEventListener('click', () => pickCompare(asset));
        }
      }, 250);
    });
    compareMode.addEventListener('change', renderComparison);
    compareClear.addEventListener('click', () => {
      compareAsset = null; ++compareSeq; ++compareSearchSeq; clearTimeout(compareTimer);
      compareRows = null; compareInput.value = ''; compareResults.hidden = true; compareClear.hidden = true;
      for (const o of compareMode.options) o.disabled = false;
      if (compareMode.value === 'level') compareMode.value = 'returns';
      clearComparison(); setCompareOpen(true);
    });

    chFit = () => { placeVerdict(); if (ch.fit) ch.fit(); };
    placeVerdict(); requestAnimationFrame(() => { if (!dead) chFit(); });   // sized once the page is laid out
    const live = () => quotes.get(inst.id);
    function header() {
      if (dead) return;
      const q = live(), price = q ? q.price : bars.length ? bars[bars.length - 1].close : null;
      const was = last.__p; last.textContent = fmtP(price); last.__p = price;
      if (was != null && price != null && price !== was) { last.classList.remove('is-up', 'is-down'); void last.offsetWidth; last.classList.add(price > was ? 'is-up' : 'is-down'); }
      const c = price != null && prev ? price / prev - 1 : null;
      chg.textContent = c == null ? '' : fmtPct(c); chg.title = c == null ? '' : `${price - prev >= 0 ? '+' : '−'}${fmtP(Math.abs(price - prev))} today`;   // build 183: the % only; the amount on a long press
      chg.className = 'av-chg ' + cls(c);
      fullTitle.replaceChildren(el('b', '', inst.symbol), el('span', '', ' ' + fmtP(price) + ' '), el('span', 'av-chg ' + cls(c), c == null ? '' : fmtPct(c)));
      const wr = weeklyRsi(daily);
      badge.textContent = wr > 70 ? `Overheated · RSI ${Math.round(wr)} weekly` : ''; badge.className = 'av-zone' + (wr > 70 ? ' z-hot' : '');
      if (nodata || drawErr || (box.classList.contains('is-loading') && SRApp.etoroState && SRApp.etoroState().wait > 0)) return;   // not frozen while the crosshair stays on the chart after a touch; eToro's limit message stays while the chart waits
      const stale = q && Date.now() - q.at > 120000;
      const missed = PRD.err && PRD.errAt > PRD.ok;
      marketAsk([inst.id]);
      const ML = stale || (!q && bars.length) ? marketLine(inst.id) : null;
      const status = stale && missed ? `Last price ${agoText(q.at)} · latest read failed (${PRD.err})` : ML && (stale || ML.k !== 'unknown') ? ML.text
        : q ? `Market open · Live · ${streaming() ? 'streaming' : `prices every ${views.size ? 3 : 10} s (${streamWhy()})`}` : hasKeys() ? 'Waiting for a live price…' : 'Add eToro keys in Settings for live prices.';
      sub.textContent = status;
      sub.title = q ? `Price time: ${new Date(q.at).toLocaleTimeString()}${lastLoad ? ` · chart in ${(lastLoad.ms / 1000).toFixed(1)} s${lastLoad.quick ? ' from this device' : ''}` : ''}` : '';
      sub.className = 'av-sub' + (q && !stale ? ' is-live' : stale && !(ML && ML.k === 'closed' && !missed) ? ' is-stale' : ''); dot.className = 'av-dot' + (q && !stale ? ' is-live' : stale && !(ML && ML.k === 'closed' && !missed) ? ' is-stale' : ''); dot.title = status;
    }
    // the S&P 500's candles of the same size, for the strength line (kept 5 minutes per size; not for the index itself and its fund)
    const benchKept = new Map();
    function benchSoon() {
      if (inst.id === 27 || inst.id === 3000 || !window.SRLive) return;
      const k = frame.k === '1M' ? 'OneMonth' : frame.iv, c = benchKept.get(k), mo = !!frame.month;
      if (c && c.bars) ch.setBench(c.bars);
      if (c && Date.now() - c.at < 300000) return;
      if (c && c.busy) return; benchKept.set(k, { busy: true, at: 0, bars: c && c.bars });
      // daily: SPY's history the app already holds (no request); other sizes: the index (it trades nearly round the clock), else SPY,
      // asked as what the screen waits for
      const spy = S().SPY;
      if (k === 'OneDay' && SRApp.state.source === 'etoro' && spy && spy.status === 'ok' && spy.data && spy.data.length > 50) { const b = spy.data.map((r) => ({ time: Date.parse(r.date + 'T00:00:00Z') / 1000, open: r.open, high: r.high, low: r.low, close: r.close })); benchKept.set(k, { at: Date.now(), bars: b }); ch.setBench(b); return; }
      const [b1, b2] = /Week|Month/.test(k) ? [3000, 27] : [27, 3000], n = frame.n;
      const read = (id) => candles(id, mo ? 'OneWeek' : k, n, 2).then((rows) => {
        const b = toBars(mo && window.SRDeep ? window.SRDeep.months(rows, null) : rows);
        if (!b.length) throw new Error('No benchmark candles');
        return b;
      });
      read(b1).catch(() => read(b2)).then((b) => { if (dead) return; benchKept.set(k, { at: Date.now(), bars: b }); if ((frame.k === '1M' ? 'OneMonth' : frame.iv) === k) ch.setBench(b); })
        .catch(() => benchKept.set(k, { at: Date.now() - 240000, bars: c && c.bars }));   // asked again a minute later
    }
    // the demo account's trade on this asset, read from the account every 10 s (entry, stop, target, eToro's result)
    function posSoon() {
      try {
        const D = window.SRScreen && window.SRScreen.demo ? window.SRScreen.demo().p : null, L = (D && D.positions || []).filter((x) => +x.instrumentID === +inst.id);
        if (!L.length) { ch.setPosition(null); return; }
        const u = L.reduce((a, x) => a + (+x.units || 0), 0), e = L.reduce((a, x) => a + (+x.units || 0) * (+x.openRate || 0), 0) / (u || 1), x0 = L[0];
        ch.setPosition({ side: x0.isBuy ? 1 : -1, entry: e, stop: +x0.stopLossRate || null, target: +x0.takeProfitRate || null, pl: L.reduce((a, x) => a + (+(x.unrealizedPnL && x.unrealizedPnL.pnL) || 0), 0), n: L.length });
      } catch (err) { /* no account read yet */ }
    }
    function toBars(rows) {
      const byT = new Map(), ok = (x) => typeof x === 'number' && isFinite(x) && x > 0;
      for (const r of rows) { const time = Math.floor(r.t / 1000); if (isFinite(time) && ok(r.open) && ok(r.high) && ok(r.low) && ok(r.close)) byT.set(time, Object.assign({ time, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume || 0 }, r.src === 'y' ? { src: 'y' } : {})); }
      return [...byT.values()].sort((a, b) => a.time - b.time);   // a candle with a missing value, a repeated time or a wrong order would leave the chart empty
    }
    // the fair value: the study made by hand when the asset has one; else, for a share with earnings, the model value from
    // eToro's figures (about.js, valuation), which arrives a moment after the page
    let modelFair = null;
    // a study whose value follows a market (Strategy's net asset value follows bitcoin: Matteo, 22 Nov 2026, "for some assets they
    // look really strange": the study of 9 Nov still said 118 with bitcoin a fifth lower) is moved with that market's live price
    const study = window.SR_FAIR && window.SR_FAIR[inst.symbol], studyLive = study && study.live && study.live.ref > 0 ? study.live : null;
    if (studyLive) want('fairref-' + inst.id, [studyLive.ref]);
    const fairOf = () => {
      if (!study) return modelFair || null; if (!studyLive) return study;
      const q = quotes.get(studyLive.ref), p = q && q.price > 0 ? q.price : null; if (!p) return study;
      const base = Math.max(study.base + studyLive.per * (p - studyLive.at), 0.05 * study.base);
      return { ...study, base, bear: base * studyLive.bear, bull: base * studyLive.bull, as_of: `${study.as_of}, moved with ${studyLive.name} to ${fmtP(p)}`,
        method: `${study.method}. Moved with ${studyLive.name}: ${fmtP(p)} now against ${fmtP(studyLive.at)} when the study was made (${study.as_of}), ${studyLive.per * 10000 >= 1 ? '$' + Math.round(studyLive.per * 10000) : studyLive.per * 10000} a share for every $10,000` };
    };
    let fairKey = '';
    // support / resistance from the last year's turning points (daily highs and lows that are the extreme of +/-5 days),
    // grouped within 2%; plus the app's own action levels for this fund (swing buy/sell, the semis trend line)
    // technical analysis of this asset, now: levels, signals, and the same history test run on its own candles
    let taKey = '', taVal = null, taBt = null; const taOpen = {};
    let TR = [], scoreNow = null;   // the entries drawn on the chart; the model's score of the last candle when no buy is open
    const horizon = () => (frame.sec >= 604800 ? 'Long-term trade (weekly candles)' : frame.sec >= 86400 ? 'Swing trade (daily candles)' : `Day trade (${frame.k} candles)`);
    const dayOf = (i) => new Date(bars[i].time * 1000).toISOString().slice(0, frame.sec >= 86400 ? 10 : 16).replace('T', ' ');
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const shortDay = (i) => { const d = new Date(bars[i].time * 1000), y = d.getUTCFullYear() !== new Date().getUTCFullYear() ? ' ' + String(d.getUTCFullYear()).slice(2) : ''; return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}${y}` + (frame.sec >= 86400 ? '' : ' ' + d.toISOString().slice(11, 16)); };   // 5 Nov, 5 Nov 24, 5 Nov 15:30
    const shortName = (id) => (window.SRScreen && window.SRScreen.SHORT && window.SRScreen.SHORT[id]) || window.SRTA.NAME[id];
    function tradeMark(tr) {
      const b = bars[tr.t], move = tr.ex != null ? tr.ex / tr.en - 1 : null, mv = move == null ? '' : tr.side > 0 ? fmtPct(move) : (move < 0 ? 'fell ' : 'rose ') + (Math.abs(move) * 100).toFixed(1) + '%';
      const tag = `${tr.side > 0 ? 'BUY' : 'SELL'} · ${shortName(tr.ids[0])}${tr.res === 'open' ? '' : (tr.res === 'win' ? ' ✓ ' : ' ✕ ') + mv}`;
      const full = `${tr.side > 0 ? 'Buy' : 'Sell'} signal of ${dayOf(tr.t)}: ${tr.name}. ` + (tr.i == null ? 'Entry at the next open' : `In at ${fmtP(tr.en)} at the next open; ` + (tr.j == null ? `still open, target ${fmtP(tr.target)}, stop ${fmtP(tr.stop)}` : `out at ${fmtP(tr.ex)} on ${dayOf(tr.j)} (${tr.how}): ${mv}, ${tr.res === 'win' ? 'it worked' : 'it failed'}`));
      return { side: tr.side, st: tr.res, tested: !!(((window.SR_TASTATS || {}).model || {})[frame.k] || {}).ok, tag, full, tr, a: { t: b.time, lo: b.low, hi: b.high }, e: tr.i != null ? { t: bars[tr.i].time, p: tr.en } : null, x: tr.j != null ? { t: bars[tr.j].time, p: tr.ex } : null };
    }
    // One signal, the same way everywhere: BUY or SELL, the price to act at, the stop, the target, and how it ended.
    // The three prices are the first thing read; the reason and the odds are one small line under them.
    function tradeCard(tr, o) {
      o = o || {}; const buy = tr.side > 0, pend = tr.i == null, en = pend ? tr.estEn : tr.en, stop = pend ? tr.estStop : tr.stop, target = pend ? tr.estTarget : tr.target, ap = pend ? '≈ ' : '';
      const q = live(), px = q ? q.price : null, pc = (x) => (x >= 0 ? '+' : '−') + (Math.abs(x) * 100).toFixed(1) + '%';
      const c = el('div', 'tc ' + (buy ? 'is-buy' : 'is-sell') + ' is-' + (pend ? 'pending' : tr.res));
      const top = c.appendChild(el('div', 'tc-top'));
      top.appendChild(el('span', 'tc-side', buy ? 'BUY' : 'SELL'));
      top.appendChild(el('span', 'tc-what', tr.ids[0] === 'model' ? `${tr.strong ? 'Strong signal' : 'Signal'} of ${shortDay(tr.t)}` : `${shortName(tr.ids[0])} · ${shortDay(tr.t)}`));
      const move = tr.ex != null ? tr.side * (tr.ex / tr.en - 1) : px && en && !pend ? tr.side * (px / en - 1) : null;
      top.appendChild(el('span', 'tc-res', pend ? 'AT THE NEXT OPEN' : tr.res === 'open' ? 'OPEN' + (move != null ? ' ' + pc(move) : '') : (tr.res === 'win' ? 'WORKED ' : 'FAILED ') + pc(move)));
      const g = c.appendChild(el('div', 'tc-grid')), cell = (lab, v, sub) => { const d = g.appendChild(el('div', 'tc-cell')); d.appendChild(el('small', '', lab)); d.appendChild(el('b', '', v)); if (sub) d.appendChild(el('i', '', sub)); return d; };
      if (en != null) {
        cell(buy ? 'Buy at' : 'Sell at', ap + fmtP(en), pend ? 'next open' : shortDay(tr.i));
        cell('Stop', ap + fmtP(stop), pc(stop / en - 1)).classList.add('tc-stop');
        cell('Target', ap + fmtP(target), pc(target / en - 1)).classList.add('tc-target');
        if (tr.j != null) cell('Out at', fmtP(tr.ex), `${shortDay(tr.j)} · ${tr.how}`);
      }
      if (o.foot) c.appendChild(el('div', 'tc-foot', o.foot));
      c.appendChild(el('div', 'tc-line', `${buy ? 'BUY' : 'SELL'} ${shortDay(tr.t)}` + (en != null ? ` · ${buy ? 'in' : 'at'} ${ap}${fmtP(en)} · stop ${fmtP(stop)} · target ${fmtP(target)}` : '') + (pend ? '' : tr.res === 'open' ? ' · open' : tr.res === 'win' ? ' · worked ' + pc(move) : ' · failed ' + pc(move))));   // the one-line form of the full view
      return c;
    }
    // Signal summary, or the score and threshold when there is no signal.
    function paintMini() {
      const buy = verdictEl.classList.contains('is-buy'), ln = verdictEl.querySelector('.tc-line'), none = verdictEl.querySelector('.tc-none'), foot = verdictEl.querySelector('.tc-foot');
      let txt = buy && ln ? ln.textContent : none ? none.textContent.replace(/\.$/, '') : '';
      const m = !buy && foot ? /Score (\d+); a buy starts at (\d+)/.exec(foot.textContent) : null; if (m) txt += ` · score ${m[1]} / buy at ${m[2]}`;
      // build 183: a chip on the chart: the side and the day, and how often such signals worked; or "No signal" and the score.
      // The whole line is its label (and on a long press)
      let chip = '';
      if (buy && ln) { const d = /^(BUY|SELL) (\d{1,2} \w{3})/.exec(ln.textContent), w = /Worked (\d+(?:\.\d+)?)%/.exec(verdictEl.textContent), lv = /, (\d+)% live/.exec(verdictEl.textContent); chip = (d ? d[1] + ' ' + d[2] : 'BUY') + (w ? ` · ${Math.round(+w[1])}%` : '') + (lv ? ` · live ${lv[1]}%` : ''); }
      else if (txt) chip = 'No signal' + (m ? ` · ${m[1]}/${m[2]}` : '');
      miniEl.replaceChildren(el('b', '', frame.k), el('span', 'av-mini-text', chip));
      miniEl.title = txt; miniEl.setAttribute('aria-label', txt + '. View signal details'); miniEl.className = 'av-mini' + (buy ? ' is-buy' : ' is-none');
      const was = miniEl.hidden; miniEl.hidden = !txt; if (was !== miniEl.hidden && chFit) chFit();
    }
    // the model's live record (screen.js live: scan.json): the strong signals' own once 100 have ended, else all buy signals; none under 100
    const liveOf = (strong) => { const L = window.SRScreen && window.SRScreen.live ? window.SRScreen.live() : null; if (!L || !L.buy || !L.any || !(L.any.n >= 1000)) return null;
      const T = strong && L.strong && L.strong.n >= 100 ? L.strong : L.buy; if (!(T.n >= 100)) return null;
      return { win: T.w / T.n, n: T.n, base: L.any.w / L.any.n, strong: T === L.strong, day: new Date(L.from + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) }; };
    function drawVerdict() { try { drawVerdict0(); } finally { paintMini(); } }
    function drawVerdict0() {
      const ST = window.SR_TASTATS || {}, n = bars.length, H = horizon(), f1 = (x) => (x * 100).toFixed(1) + '%';
      verdictEl.replaceChildren(); verdictEl.className = 'av-verdict';
      if (n < 80) { verdictEl.appendChild(el('div', 'tc-none', `${H}: not enough candles yet on this timeframe.`)); return; }
      const last = TR.filter((x) => x.res === 'open').pop();
      // the odds in a few words, from the model's record on candles of this size (cases it never saw)
      const M = (ST.model || {})[frame.k], unit = frame.k === '1D' ? 'day' : 'candle', big = (x) => x.toLocaleString('en-US');
      // build 185 (Matteo, 14 Dec 2026: "yes, go for it", to the live record beside each signal): on daily candles, the model's
      // record since it was made (scan.json live, graded each night with the test's own rule) follows the history figure, always
      // with its own "any day" beside it: in a falling month every buy fails more often, and the gap is what tells
      const odds = (tr) => { if (!M) return `Not tested on ${frame.k} candles`; if (!M.ok) return `Not reliable on ${frame.k} candles: its edge was not steady in the test`; const b = tr.strong && M.strong ? M.strong : M.buy, L = frame.k === '1D' ? liveOf(tr.strong) : null, p0 = (x) => Math.round(x * 100) + '%';
        return L ? `Worked ${p0(b.win)} in history, ${p0(L.win)} live (any ${unit}: ${p0(b.base)}, ${p0(L.base)})` : `Worked ${f1(b.win)} of ${big(b.n)} unseen cases (any ${unit} ${f1(b.base)})`; };
      const liveNote = (tr) => { const L = frame.k === '1D' && M && M.ok ? liveOf(tr.strong) : null, b = M ? (tr.strong && M.strong ? M.strong : M.buy) : null; return L && b ? ` History: ${big(b.n)} cases it never saw, 1999 to 2026. Live: ${big(L.n)} ${L.strong ? 'strong ' : ''}signals of the nightly scan since ${L.day}, each counted once it ends.` : ''; };
      const words = (tr) => { const z = tr.state; if (!z) return ''; const av = frame.k === '1D' ? 'day' : 'candle', w = [`RSI ${Math.round(z.rsi)}`]; w.push(`${Math.abs(z.dma50).toFixed(1)} ATR ${z.dma50 < 0 ? 'under' : 'over'} its 50-${av} average`); w.push(z.dma200 >= 0 ? `above its ${z.sl200 > 0 ? 'rising' : 'falling'} 200-${av} average` : `below its ${z.sl200 > 0 ? 'rising' : 'falling'} 200-${av} average`); return w.join(', '); };
      const done = TR.filter((x) => x.res !== 'open'), w = done.filter((x) => x.res === 'win').length;
      const rec = done.length ? `on this chart ${w} of ${done.length} worked` : 'no earlier signal on this chart';
      verdictEl.appendChild(el('div', 'tc-h', H));
      if (last) { verdictEl.classList.add('is-buy'); verdictEl.appendChild(tradeCard(last, { foot: `${odds(last)} · ${rec}.${liveNote(last)} ${words(last) ? 'At the signal: ' + words(last) + '.' : ''}`.trim() })); }
      else {
        verdictEl.appendChild(el('div', 'tc-none', bars.length < 262 ? 'No signal: a year of candles is needed.' : 'No buy signal now.'));
        const mdl = window.SRTA && window.SRTA.model && window.SRTA.model();
        verdictEl.appendChild(el('div', 'tc-foot', (scoreNow != null && isFinite(scoreNow) && mdl ? `Score ${Math.round(scoreNow * 100)} · a buy starts at ${Math.round(mdl.buy * 100)} · ` : '') + rec[0].toUpperCase() + rec.slice(1) + '.'));
      }
    }
    let geo = null; // trendlines, gaps and wedge on the timeframe shown
    let shapes = [];   // the wedge or triangle and the flag or pennant the finder names on the chart shown (shapeOf)
    // what a drawn line is, in words: its side when it was drawn, its touches, and what became of it (day: the date of a candle)
    const lineText = (x, day) => {
      const dir = x.m > 0 ? 'rising' : 'falling', ag = x.agree && x.agree.length ? '; today it meets ' + x.agree.join(', ') : '', now = x.kind === 'sup' ? 'support' : 'resistance';
      if (x.edge) return `${x.edge.toLowerCase()} edge: ${dir} ${now} line, ${x.touches} touches${ag}`;
      const was = x.was === 'sup' ? 'support' : 'resistance', t = `${x.touches} touches`;
      // a line that changed roles (ta.js, build 170): a ceiling until the price broke through, a floor since (or the reverse)
      const turned = x.flip != null ? `${x.was === 'sup' ? 'a ceiling' : 'a floor'} until ${day ? day(x.flip) : 'the price broke through'}, ${x.was === 'sup' ? 'a floor' : 'a ceiling'} since` : '';
      if (turned && x.brk < 0) return `${dir} line that changed roles: ${turned}, ${t}${ag}`;
      if (turned) return `${dir} line that changed roles (${turned}, ${t}), broken${day ? ' on ' + day(x.brk) : ''}${x.cross > 1 ? ', crossed back since' : ''}: now ${now}${x.retest ? `, met again ${x.retest === 1 ? 'once' : x.retest + ' times'} since` : ''}${ag}`;
      if (x.brk >= 0) return `${dir} ${was} line (${t}) broken${day ? ' on ' + day(x.brk) : ''}${x.cross > 1 ? ', crossed back since' : ''}: now ${now}${x.retest ? `, met again ${x.retest === 1 ? 'once' : x.retest + ' times'} since` : ''}${ag}`;
      return `${dir} ${was} line, ${t}${ag}`;
    };
    const taBars = () => daily.map((r) => ({ date: r.date, open: r.open, high: r.high, low: r.low, close: r.close }));
    function taNow() {
      if (!window.SRTA || daily.length < 80) return null;   // from about four months of daily candles
      const key = inst.id + '|' + daily.length + '|' + daily[daily.length - 1].date;
      if (key !== taKey) { const b = taBars(); taKey = key; taVal = window.SRTA.analyze(b); taBt = window.SRTA.backtest(b); }
      return taVal;
    }
    // ---- shapes: a wedge or a triangle (ta.js shape) and a flag or a pennant (ta.js flag), with their record (tools/shapes) ----
    const shDay = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const shMonth = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    function shapeOf(sh, isFlag, tm) {
      const tAt = (x) => (ch.timeAt ? ch.timeAt(x) : tm(Math.round(x))), val = (L, x) => L.p1 + L.m * (x - L.i), S = { sh, isFlag, frame: frame.k, px: bars.length ? bars[bars.length - 1].close : null };
      if (isFlag) {
        const t = sh.t, h = sh.h;
        S.pts = [{ t: tAt(h), p: val(sh.up, h) }, { t: tAt(t), p: sh.upNow }, { t: tAt(t), p: sh.loNow }, { t: tAt(h), p: val(sh.lo, h) }];
        S.start = tAt(sh.a); S.top = tAt(h);
        S.auto = { type: 'shape', name: sh.kind, side: sh.side, pts: S.pts, tag: `${sh.kind} · textbook target ${fmtP(sh.target)}`, full: sh.kind, ref: S };
      } else {
        S.apexT = tAt(sh.apex); S.start = tAt(sh.s);
        S.pts = [{ t: S.start, p: val(sh.up, sh.s) }, { t: S.apexT, p: sh.apexPrice }, { t: S.start, p: val(sh.lo, sh.s) }];
        S.auto = { type: 'shape', name: sh.kind, side: 0, pts: S.pts, apex: S.pts[1], tag: `${sh.kind} · lines meet ~${shMonth(S.apexT)}`, full: sh.kind, ref: S };
      }
      return S;
    }
    // the record of such shapes before: tools/shapes/study.js on the research histories (daily and weekly candles), shapedata.js
    function shapeRecord(S) {
      const R = window.SR_SHAPES, fk = S.frame === '1W' ? 'W' : S.frame === '1D' ? 'D' : null, kind = S.sh.kind;
      if (!R || !R.by) return null;
      if (!fk) return { none: `No record for ${S.frame} charts: the study used daily and weekly candles.` };
      const g = R.by[`${fk}|${kind}`]; if (!g || !g.n) return { none: `Not seen often enough on past ${fk === 'W' ? 'weekly' : 'daily'} charts to say what followed.` };
      return { g, fk, R };
    }
    function shapeCard(S) {
      const box = el('div', 'sh-card'), sh = S.sh, q = live(), px = (q && q.price) || S.px, wk = S.frame === '1W' ? 'a weekly close' : S.frame === '1D' ? 'a daily close' : 'a close', name = sh.kind.toLowerCase();
      box.appendChild(el('div', 'sh-h', `${sh.kind} on the ${S.frame} chart`));
      if (S.isFlag) {
        box.appendChild(el('div', 'sh-l', `A ${sh.side > 0 ? 'rise' : 'fall'} of ${Math.round(sh.poleSize * 100)}% in ${sh.poleLen} candles (to ${shDay(S.top)}), then a pause of ${sh.len} that took back ${Math.round(sh.back * 100)}% of it.`));
        box.appendChild(el('div', 'sh-l', `Breaks up on ${wk} above ${fmtP(sh.upNow)} (${fmtPct(sh.upNow / px - 1)}), down below ${fmtP(sh.loNow)} (${fmtPct(sh.loNow / px - 1)}). The textbook target, the ${sh.side > 0 ? 'rise' : 'fall'} again from the break: about ${fmtP(sh.target)}.`));
      } else {
        box.appendChild(el('div', 'sh-l', `Since ${shDay(S.start)}. The two lines meet about ${shDay(S.apexT)} near ${fmtP(sh.apexPrice)}; ${Math.round(sh.progress * 100)}% of the way there.`));
        box.appendChild(el('div', 'sh-l', `Breaks up on ${wk} above ${fmtP(sh.upNow)} (${fmtPct(sh.upNow / px - 1)}), down below ${fmtP(sh.loNow)} (${fmtPct(sh.loNow / px - 1)}).`));
      }
      const rec = shapeRecord(S);
      if (rec && rec.none) box.appendChild(el('div', 'sh-l sh-rec', rec.none));
      else if (rec) {
        const g = rec.g, per = rec.fk === 'W' ? 'weeks' : 'days', p0 = (x) => Math.round(x * 100) + '%', mv = (x) => (x == null ? '—' : (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1) + '%');
        const lead = S.isFlag ? `went on ${sh.side > 0 ? 'up' : 'down'} (the way of the pole) ${p0(g.cont)}, turned ${p0(g.rev)}` : `broke up ${p0(g.up)}, down ${p0(g.down)}`;
        const base = S.isFlag ? `${p0(g.baseCont)} the way of the pole` : `${p0(g.baseUp)} up`;
        box.appendChild(el('div', 'sh-l sh-rec', `Before: ${g.n.toLocaleString('en-US')} ${name}s on past ${rec.fk === 'W' ? 'weekly' : 'daily'} charts of ${g.assets || rec.R.files} assets ${lead}${g.faded ? `, faded ${p0(g.faded)}` : ''}. The same lines placed on random ${per}: ${base}.`));
        box.appendChild(el('div', 'sh-l sh-verdict' + (g.edge ? ' is-edge' : ''), g.edge ? g.edgeText : g.note || 'No better than chance: the shape alone did not tell the way out.'));
        if (g.wait != null) box.appendChild(el('div', 'sh-l sh-muted', `A break came after ${g.wait} ${g.wait === 1 ? per.slice(0, -1) : per} (median). ${rec.R.H[rec.fk]} ${per} after a break ${S.isFlag ? (sh.side > 0 ? 'up' : 'down') : 'up'}, the price: ${mv(S.isFlag ? g.moveCont : g.moveUp)} (median; random copies ${mv(S.isFlag ? g.baseMoveCont : g.baseMoveUp)}).`));
      }
      box.appendChild(el('div', 'sh-l sh-muted', 'A shape, not a forecast. Research prices (Yahoo, with dividends) for the record; the chart is eToro\'s.'));
      return box;
    }
    function drawTA() {
      setTimeout(drawJump, 50);
      taBox.replaceChildren();   // folds keep their state when the analysis is drawn again (taOpen)
      const A = taNow(); if (!A) { if (daily.length) taBox.appendChild(el('p', 'av-note', 'Technical analysis needs about four months of daily history (80 days).')); return; }
      const G = (window.SR_TASTATS || {}).by || {}, B = taBt, q = live(), px = q ? q.price : A.price, pc = (x) => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1) + '%', p0 = (x) => Math.round(x * 100) + '%';
      taBox.appendChild(el('div', 'ta-h', 'Technical analysis' + (frame.k === '1D' ? '' : ' · daily candles')));
      if (deepNote && (frame.k === '1W' || frame.month)) taBox.appendChild(el('div', 'ta-line ta-muted ta-src ta-note', deepNote));
      if (liqMap) taBox.appendChild(el('div', 'ta-line ta-muted ta-liq ta-note', liqSay(liqMap, bars.length ? bars[bars.length - 1].close : liqMap.px)));
      taBox.appendChild(el('div', 'ta-line', `${A.above200 == null ? 'No MA 200 yet' : (A.above200 ? 'Above' : 'Below') + ' MA 200'}, ${A.above50 ? 'above' : 'below'} MA 50 · RSI ${Math.round(A.rsi)} · 5d ${pc(A.chg5)} · 20d ${pc(A.chg20)}`));
      if (A.young) taBox.appendChild(el('div', 'ta-line ta-muted ta-note', `Young asset: ${A.days} days of history. Levels and signals are read from what exists; its own history test needs about 16 months.`));
      for (const S of shapes) {   // folded, as everything here: tap to see what the shape is and what such shapes did before
        const d = taBox.appendChild(el('details', 'ta-rest ta-shape')), k = 'sh' + (S.isFlag ? 'f' : 'w'); d.open = !!taOpen[k]; d.addEventListener('toggle', () => { taOpen[k] = d.open; });
        d.appendChild(el('summary', '', `${S.sh.kind} on the ${S.frame} chart`)); d.appendChild(shapeCard(S));
      }
      if (geo && (geo.lines.length || geo.gaps.length)) {
        // folded: the nearest levels below say the same in short; the list is there for who wants every line (audit, 24 Nov 2026)
        const tl = taBox.appendChild(el('details', 'ta-tl ta-rest')); tl.open = !!taOpen.tl; tl.addEventListener('toggle', () => { taOpen.tl = tl.open; });
        tl.appendChild(el('summary', '', `Trendlines and gaps on the ${frame.k} chart (${geo.lines.length + geo.gaps.length})`));
        if (geo.pattern && !shapes.some((S) => !S.isFlag)) tl.appendChild(el('div', 'ta-line', `${geo.pattern}: the two edges converge; a break out of it is one of the tested signals.`));   // the shape's own card says it otherwise
        for (const x of geo.lines) { const r = tl.appendChild(el('div', 'ta-tlr ' + (x.kind === 'sup' ? 'is-sup' : 'is-res') + (x.agree && x.agree.length ? ' is-agree' : ''))); r.appendChild(el('span', 'ta-tlp', fmtP(x.now))); r.appendChild(el('span', 'ta-tld', fmtPct(x.now / px - 1))); r.appendChild(el('span', 'ta-tlt', x.text || lineText(x))); }
        for (const g of geo.gaps) { const mid = (g.top + g.bottom) / 2, r = tl.appendChild(el('div', 'ta-tlr ' + (mid < px ? 'is-sup' : 'is-res'))); r.appendChild(el('span', 'ta-tlp', fmtP(mid))); r.appendChild(el('span', 'ta-tld', fmtPct(mid / px - 1))); r.appendChild(el('span', 'ta-tlt', `open gap ${g.dir}, ${fmtP(g.bottom)} to ${fmtP(g.top)}`)); }
      }
      if (geo && geo.lines.some((x) => x.agree && x.agree.length)) taBox.appendChild(el('div', 'ta-line ta-muted ta-note', 'Bold = the line meets another level today. Tested on 79 assets: a touch of a rising line worked 52% of the time with such an agreement and 53% without (any day 54%), so agreement is shown but does not raise the ranking.'));
      // the chart patterns seen in the last 5 days are context, not signals: folded away, each with its record on 79 assets
      if (A.signals.length) {
        const d = taBox.appendChild(el('details', 'ta-rest')); d.appendChild(el('summary', '', `${A.signals.length} chart pattern${A.signals.length > 1 ? 's' : ''} seen in the last 5 days (context, not signals)`));
        for (const x of A.signals) {
          const r = d.appendChild(el('div', 'ta-sig ' + (x.side > 0 ? 'is-buy' : 'is-sell'))), g = G[x.id];
          r.appendChild(el('b', '', (x.side > 0 ? 'Bullish: ' : 'Bearish: ') + x.name)); r.appendChild(el('span', 'ta-when', x.ago === 0 ? 'today' : x.ago === 1 ? 'yesterday' : x.ago + ' days ago'));
          if (g) r.appendChild(el('div', 'ta-rec', `On 79 assets: ${p0(g.win)} of ${g.n.toLocaleString('en-US')}; any day ${p0(g.base)}.`));
        }
      }
      const lv = taBox.appendChild(el('div', 'ta-lv'));
      const dmax = Math.max(0.001, ...[...A.above.slice(0, 3), ...A.below.slice(0, 3)].map((z) => Math.abs(z.p / px - 1)));   // build 183: the ladder's bars
      const row = (z) => { const r = lv.appendChild(el('div', 'ta-lvr ' + (z.side === 'res' ? 'is-res' : 'is-sup'))); r.appendChild(el('span', 'ta-d', pc(z.p / px - 1))); r.appendChild(el('b', '', fmtP(z.p))); r.appendChild(el('span', 'ta-k', z.kinds.map(kindShort).join(' + '))); if (z.n >= 3) r.appendChild(el('span', 'ta-n', z.n + ' agree')); const bar = r.appendChild(el('i', 'ta-bar')); bar.style.width = (100 * Math.abs(z.p / px - 1) / dmax).toFixed(1) + '%'; };
      for (const z of A.above.slice(0, 3).reverse()) row(z);
      const now = lv.appendChild(el('div', 'ta-lvr is-now')); now.appendChild(el('span', 'ta-d', 'now')); now.appendChild(el('b', '', fmtP(px)));
      for (const z of A.below.slice(0, 3)) row(z);
      if (A.sup && A.res) {
        const stop = A.sup.p - 0.5 * A.atr, risk = px - stop, rew = A.res.p - px;
        if (risk > 0 && rew > 0) {
          const tp = taBox.appendChild(el('div', 'ta-plan'));
          tp.appendChild(el('div', 'ta-ph', 'If you buy here'));
          tp.appendChild(el('div', 'ta-line', `Stop ${fmtP(stop)} (${pc(stop / px - 1)}) · target ${fmtP(A.res.p)} (${pc(A.res.p / px - 1)}) · reward to risk ${(rew / risk).toFixed(1)}`));
          tp.lastChild.title = 'The stop is just under the nearest support; the target is the nearest resistance.';
          const f = tp.appendChild(el('label', 'ta-size')); f.appendChild(el('span', '', 'I accept to lose €'));
          const inp = f.appendChild(el('input')); inp.type = 'number'; inp.min = '5'; inp.step = '5'; inp.inputMode = 'decimal'; inp.value = lsGet('sr.risk', '30');
          const outp = tp.appendChild(el('div', 'ta-line ta-sz'));
          const calc = () => { const r = Math.max(0, parseFloat(inp.value) || 0), size = r / (risk / px); if (r) lsSet('sr.risk', String(r)); outp.textContent = r ? `Buy ≈ €${Math.round(size / 10) * 10} · stop: −€${Math.round(r)} · target: +€${Math.round(size * rew / px)} · fees apart` : ''; outp.title = 'Fees not included (Revolut: €1 minimum per order).'; };
          inp.addEventListener('input', calc); calc();
        }
      }
      if (B) {
        const best = Object.entries(B.by).filter(([id, x]) => x.n >= 8 && G[id]).sort((u, v) => v[1].edge - u[1].edge);
        const t = taBox.appendChild(el('details', 'ta-bt')); t.appendChild(el('summary', '', `History test on this asset (${B.from.slice(0, 4)}–${B.to.slice(0, 4)}, ${B.days} days)`));
        t.appendChild(el('p', 'av-note', `The asset's own past, not a forecast: across 566 asset-and-pattern pairs, the record before 2015 said nothing about the record after. Success = up 2 average daily ranges before down 2, within 20 days, entering at the next open (the reverse for sell signals). Buying on any day here: ${p0(B.anyBuy)}. First half / second half is the walk-forward check: a signal counts only if it helped in both.`));
        for (const [id, x] of best) { const r = t.appendChild(el('div', 'ta-btr')); r.appendChild(el('span', 'ta-k', window.SRTA.NAME[id])); r.appendChild(el('b', '', `${p0(x.win)} of ${x.n}`)); r.appendChild(el('span', 'ta-d ' + (x.edge > 0.03 && x.e1 > 0 && x.e2 > 0 ? 'up' : ''), `${pc(x.edge)} · halves ${x.e1 == null ? '–' : pc(x.e1)} / ${x.e2 == null ? '–' : pc(x.e2)}`)); }
        if (!best.length) t.appendChild(el('p', 'av-note', 'Too few cases on this asset to judge any signal.'));
      }
    }
    function srLevels() {
      const rows = daily.slice(-260), n = rows.length, out = [];
      if (n < 30) return out;
      const q = live(), px = q ? q.price : rows[n - 1].close;
      const A = taNow();
      if (A) {
        // short labels, the two nearest zones each side; on the chart the names shortened (build 181: "50-day average" is "MA 50",
        // "Fibonacci 38.2%" is "Fib 38.2%"); a tap on the line still gives the full words
        const nk = box.clientWidth < 560 ? 1 : 2, lab = (z) => z.kinds.slice(0, nk).map(kindShort).join(' + ') + (z.kinds.length > nk ? ' +' + (z.kinds.length - nk) : '');
        for (const z of A.above.slice(0, 2)) out.push({ p: z.p, kind: 'res', label: lab(z), full: z.kinds.join(' + ') });
        for (const z of A.below.slice(0, 2)) out.push({ p: z.p, kind: 'sup', label: lab(z), full: z.kinds.join(' + ') });
      }
      const sw = SRApp.swing ? SRApp.swing().find((x) => x.us === inst.symbol) : null;
      if (sw && sw.inTrade && sw.sellAbove) out.push({ p: sw.sellAbove, kind: 'act', label: 'Swing: sell on a close above' });
      else if (sw && sw.bear && sw.buyBelow && sw.buyBelow > px * 0.92) out.push({ p: sw.buyBelow, kind: 'act', label: 'Swing: buy on a close below' });
      const g = inst.symbol === 'SMH' && window.SRGuide && window.SRGuide.signal ? window.SRGuide.signal() : null;
      if (g && !g.error) out.push(g.inn ? { p: g.exitAt, kind: 'act', label: 'Plan: semis OUT below (Friday close)' } : { p: g.backAt, kind: 'act', label: 'Plan: semis back IN above (Friday close)' });
      return out;
    }
    // the candles asked for by set(): put back after each drawing until the chart is complete, or he touches it
    let goBars = null; function toBarsAsked() { if (!goBars || !bars.length) return; if (!goBars.till) goBars.till = Date.now() + 15e3;   /* build 225: counted from the first candles, not from the tap: when they came late the view asked for was lost */ if (Date.now() > goBars.till) { goBars = null; return; } try { const n = bars.length; ch.span({ from: n + goBars.r - goBars.w, to: n + goBars.r }); } catch (e) { goBars = null; } }
    function paint(fit) {
      if (dead) return; if (goBars) setTimeout(toBarsAsked, 0); else if (per) setTimeout(toPeriod, 0);
      for (const b of frames.children) b.setAttribute('aria-selected', String(b.textContent === frame.k));
      syncFrameBtn();
      ch.setBars(bars, frame, fit); if (per && !goBars) toPeriod(); if (ch.setSource) { const e = bars.findIndex((b) => b.src !== 'y'); ch.setSource(e > 0 ? bars[e].time : null); } ch.setZones(L); ch.setFair(fairOf()); if (ch.setRoom) ch.setRoom(window.SRRoom ? window.SRRoom.band(inst.id) : null); ch.setLevels(srLevels()); benchSoon();
      const frameChanged = frame !== compareFrame;
      compareFrame = frame; compareKey = '';
      if (compareAsset) { if (frameChanged) loadComparison(); else renderComparison(); }
      geo = null; shapes = [];
      try {
      if (window.SRTA && window.SRTA.geometry && ch.setAuto) {
        const tm = (i) => bars[Math.max(0, Math.min(bars.length - 1, i))].time, A2 = [];
        if (bars.length >= 60) {
          const src = bars.map((x) => ({ open: x.open, high: x.high, low: x.low, close: x.close })), day = (i) => new Date(tm(i) * 1000).toISOString().slice(0, frame.sec >= 86400 ? 10 : 16).replace('T', ' ');
          geo = window.SRTA.geometry(src);
          const strict = geo.pattern ? geo.lines.map((x) => Object.assign({ edge: geo.pattern }, x)) : [];   // the two edges of a wedge or triangle stay drawn
          const An = taNow(), strong = /^(50|200)-day average|^Fibonacci|^gap|^1-year|^pivots ×([3-9]|\d\d)/, lv = An ? An.levels.map((z) => ({ p: z.p, label: z.kinds.filter((k) => strong.test(k)).join(' + ') })).filter((z) => z.label) : [];   // only the levels that count: the two averages, Fibonacci, gaps, 3+ pivots, the year's extremes
          // The trendlines of every size, found once (ta.js, trendpool); the chart asks which of them to draw for what is on screen,
          // so the major lines show zoomed out and the shorter ones appear as you zoom in (trendview). The edges of a wedge or
          // triangle stay drawn at any zoom and count in the total.
          const pool = window.SRTA.trendpool ? window.SRTA.trendpool(src, lv) : [], notEdge = (x) => !strict.some((q) => Math.abs(q.now / x.now - 1) < 0.03 && Math.abs(q.m - x.m) / x.now < 0.0005);
          const draw = (Ln) => ({ type: 'line', kind: Ln.kind, broken: Ln.brk >= 0, major: !!Ln.major, span: Ln.span, agree: (Ln.agree || []).length, now: Ln.now, tag: `${Ln.kind === 'sup' ? 'support' : 'resistance'} ${fmtP(Ln.now)}`, full: lineText(Ln, day) + `, drawn from ${day(Ln.i)} on the ${frame.k} chart`, a: { t: tm(Ln.i), p: Ln.p1 }, b: { t: tm(Ln.j), p: Ln.p2 }, pts: Ln.pts.map(([i, q]) => ({ t: tm(i), p: q })) });
          const pick = (from, to, max, full) => window.SRTA.trendview(pool, src, from, to, Math.max(1, max - strict.length), full).filter(notEdge);
          if (ch.setTrend) ch.setTrend((from, to, max, full) => pick(from, to, max, full).map(draw));
          const seen = per ? Math.max(40, periodBars(bars, per, Date.now())) : frame.show || 160, first = pick(Math.max(0, src.length - seen), src.length - 1, 4);   // listed under the chart: the lines of the chart's first view
          const yEnd = bars.findIndex((b) => b.src !== 'y');
          for (const Ln of first) Ln.text = lineText(Ln, day) + (yEnd > 0 && Ln.i < yEnd ? '; it starts in Yahoo\'s years' : '');
          if (first.length || strict.length) geo.lines = strict.concat(first);
          if (window.SRTA.openGaps) geo.gaps = window.SRTA.openGaps(src, 5);
          // a wedge or triangle (two of the first view's lines closing in) and a flag or pennant (a sharp move, then a pause):
          // shaded and named on the chart, a card on a tap and under the chart, with what such shapes were followed by before
          shapes = [];
          try { const sh = window.SRTA.shape ? window.SRTA.shape(first, src) : null; if (sh && sh.s >= src.length - seen) shapes.push(shapeOf(sh, false, tm)); } catch (e) { /* no shape */ }   // one that starts on the first view (the record counts the same)
          try { const fl = window.SRTA.flag ? window.SRTA.flag(src) : null; if (fl) shapes.push(shapeOf(fl, true, tm)); } catch (e) { /* no flag */ }
          for (const S of shapes) A2.push(S.auto);
          for (const Ln of strict) A2.push(draw(Ln));
          for (const g of geo.gaps) A2.push({ type: 'box', kind: g.bottom >= src[src.length - 1].close ? 'res' : 'sup', full: `gap ${g.dir} of ${day(g.i)}, not filled yet: ${fmtP(g.bottom)} to ${fmtP(g.top)}`, a: { t: tm(g.i), p: g.top }, b: { t: tm(g.i), p: g.bottom } });
        }
        ch.setAuto(A2); if (bars.length < 60 && ch.setTrend) ch.setTrend(null);
      }
      // entries on the timeframe shown: day trades on intraday candles, swing trades on daily ones, long-term trades on weekly ones
      TR = [];
      if (window.SRTA && window.SRTA.trades && ch.setTrades) {
        // the buy model's entries on these candles (one open at a time), each with its exit: the sell side of a buy is its stop, its target or its time limit
        if (window.SRTA.mtrades && bars.length >= 262) TR = window.SRTA.mtrades(bars.map((x, i) => ({ date: dayOf(i), open: x.open, high: x.high, low: x.low, close: x.close })));
        scoreNow = window.SRTA.mscore && bars.length >= 262 && !TR.some((x) => x.res === 'open') ? (() => { const p = window.SRTA.mscore(bars.map((x) => ({ open: x.open, high: x.high, low: x.low, close: x.close }))); return p[p.length - 1]; })() : null;
        ch.setTrades(TR.map(tradeMark));
      }
      drawVerdict();
      drawTA();
      } catch (e) { if (window.console) console.error(e); taBox.replaceChildren(el('p', 'av-note', 'The technical analysis could not be computed for this asset (' + String((e && e.message) || e).slice(0, 80) + '). The chart itself is complete.')); }
    }
    // the live price moves the newest candle, or opens the next one
    function liveCandle() {
      const q = live();
      if (!q || !bars.length) return;
      const lastBar = bars[bars.length - 1], now = Math.floor(Date.now() / 1000);
      let bucket = Math.floor(now / frame.sec) * frame.sec;
      if (frame.sec === 604800) bucket = now >= lastBar.time + 604800 ? lastBar.time + 604800 : lastBar.time;
      if (frame.month) { const d = new Date(now * 1000); bucket = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; }   // a month: from its first day   // a week: eToro's weeks start on Sunday evening (UTC); a new one once seven days have passed
      if (frame.sec === 86400 && new Date(lastBar.time * 1000).toISOString().slice(0, 10) === new Date(q.at).toISOString().slice(0, 10)) bucket = lastBar.time;
      if (bucket <= lastBar.time) ch.update({ time: lastBar.time, open: lastBar.open, high: Math.max(lastBar.high, q.price), low: Math.min(lastBar.low, q.price), close: q.price, volume: lastBar.volume }, false);
      else if (q.at >= bucket * 1000) ch.update({ time: bucket, open: q.price, high: q.price, low: q.price, close: q.price, volume: 0 }, true);
    }
    function facts() {
      const q = live(), price = q ? q.price : null;
      sPrev.textContent = fmtP(prev);
      const today = daily.length && daily[daily.length - 1].date >= todayET() ? daily[daily.length - 1] : null;
      const lastDay = daily.length ? daily[daily.length - 1] : null;   // before the open or at the weekend: the last session's range, named as such
      sDay.textContent = today ? `${fmtP(Math.min(today.low, price || today.low))} – ${fmtP(Math.max(today.high, price || today.high))}` : lastDay ? `${fmtP(lastDay.low)} – ${fmtP(lastDay.high)}` : '—';
      if (sDay.previousElementSibling) sDay.previousElementSibling.textContent = today || !lastDay ? 'Today' : 'Last session';
      const yr = daily.filter((r) => r.t >= Date.now() - 365 * 864e5);
      sYear.textContent = yr.length ? `${fmtP(d3.min(yr, (r) => r.low))} – ${fmtP(d3.max(yr, (r) => r.high))}` : '—';
      const y1 = yr.length ? yr[0].close : null, now = price || (daily.length ? daily[daily.length - 1].close : null);
      const c = y1 && now ? now / y1 - 1 : null;
      s1y.textContent = fmtPct(c); s1y.className = cls(c);
      const wr = weeklyRsi(daily);
      const hotOk = /^XL[A-Z]{1,2}$/.test(String(inst.symbol || '')); // tested on the sector funds only
      sRsi.textContent = wr == null ? '—' : Math.round(wr) + (wr > 70 ? (hotOk ? ' · overheated: don\'t add' : ' · high') : '');
      sRsi.className = wr > 70 && hotOk ? 'sr-hot' : '';
      sAcc.textContent = L ? `${fmtP(L.acc[0])} – ${fmtP(L.acc[1])}` : 'Not enough history';
      sFair.textContent = L ? `${fmtP(L.fair[0])} – ${fmtP(L.fair[1])}` : '—';
      sTp.textContent = L ? `${fmtP(L.tp[0])} – ${fmtP(L.tp[1])}` : '—';
      const fv = fairOf(); { const k = fv ? [fv.bear, fv.base, fv.bull].map((x) => x.toFixed(3)).join('|') : ''; if (k !== fairKey) { fairKey = k; try { ch.setFair(fv); } catch (e) { /* drawn at the next look */ } } }
      sFvK.textContent = fv && fv.model ? 'Model value: bear · base · bull' : 'Fair value: bear · base · bull';
      sFv.textContent = fv ? `${fmtP(fv.bear)} · ${fmtP(fv.base)} · ${fmtP(fv.bull)}` : 'Not valued yet';
      sFv.parentElement.title = fv && fv.method ? fv.method : '';
      const vs = fv && now ? now / fv.base - 1 : null;
      sVs.textContent = vs == null ? '—' : `${Math.abs(vs) < 0.005 ? 'at' : d3.format('.0%')(Math.abs(vs)) + (vs > 0 ? ' above' : ' below')} · ${fv.confidence || 'low'} confidence`;
      paintGauge(fv, now); sVs.parentElement.hidden = sFv.parentElement.hidden = !fv || !gauge.hidden || !!gauge.querySelector('.fv-g-none');   // the picture says it; the two lines only when it cannot be drawn
      fvText.textContent = fv ? `${fv.model ? 'Model value' : 'Fair value'} for ${inst.symbol} (${fv.as_of || 'November 2026'}, ${fv.confidence || 'low'} confidence): ${fv.method}.` : fairWhy;
    }
    // eToro lists some European lines (e.g. SEC0.DE) without serving any prices: say so, and offer the US twin
    function twinOf() {
      const base = String(inst.symbol || '').split('.')[0].toUpperCase();
      const H = (S().holdings && S().holdings.data) || [];
      const h = H.find((x) => x.ticker === base && x.tracks && x.tracks !== base);
      const r = (window.SR_REVOLUT || []).find((x) => x.revolut_ticker === base);
      const us = (h && h.tracks) || (r && r.us) || null;
      const id = us ? SRApp.idOf(us) : null;
      return id && id !== inst.id ? { id, symbol: us, yours: !!h } : null;
    }
    let nodata = false;
    function noData() {
      last.textContent = '—'; chg.textContent = '';
      nodata = true; sub.textContent = 'eToro lists this line but sends no prices for it.'; mwStop();
      const t = twinOf();
      if (t && !wrap.querySelector('.av-twin')) {
        const b = el('button', 'btn primary av-twin', `Show ${t.symbol} instead (same holdings, live prices)`); b.type = 'button';
        const go = () => { if (window.SRLive && window.SRLive.openAsset) window.SRLive.openAsset({ id: t.id, symbol: t.symbol, name: `${t.yours ? 'Your ' : ''}${inst.symbol}, shown through its twin ${t.symbol} (eToro sends no prices for ${inst.symbol})`, exchange: '' }); };
        b.addEventListener('click', go);
        sub.after(b);
        // a page opened on its own (not the Mac's panel beside the list) goes straight to the twin: the same holdings, with live prices,
        // rather than an empty chart. The twin's page replaces this one, so Back does not come back here.
        if (!(opts && opts.embed) && !inst.noTwinJump) setTimeout(() => { if (!dead) go(); }, 250);
      }
    }
    let retried = 0, retryBtn = null, loadSeq = 0, lastLoad = null, drawErr = '';
    function failed(msg, again) {
      sub.textContent = msg; sub.className = 'av-sub'; mwStop();
      if (!retryBtn) { retryBtn = el('button', 'btn av-retry', 'Try again'); retryBtn.type = 'button'; retryBtn.addEventListener('click', () => { retried = 0; load(true); }); sub.insertAdjacentElement('afterend', retryBtn); }
      retryBtn.hidden = false;
      if (again && retried < 2) { retried++; setTimeout(() => { if (!dead && retryBtn && !retryBtn.hidden) load(true); }, 4000 * retried); }   // two more tries on its own
    }
    // the weekly and monthly charts reach back to the asset's start (deep.js: eToro's full weekly history, then Yahoo's years
    // before eToro's first candle, faded): from what the phone keeps at once, read again in the background once a week
    let deepNote = '';
    async function deepen(rows, d, cachedOnly) {
      const f = frame; if (!window.SRDeep || !(f.k === '1W' || f.month) || !rows.length) return f.month && window.SRDeep ? window.SRDeep.months(rows, d) : rows;
      let ext = null;
      try { ext = await Promise.race([window.SRDeep.extend(inst, rows, { store: DB, cachedOnly, prio: OPEN }), new Promise((res) => setTimeout(() => res(null), cachedOnly ? 3000 : 12000))]); } catch (e) { ext = null; }
      if (!ext) ext = await window.SRDeep.extend(inst, rows, { store: DB, cachedOnly: true }).catch(() => ({ rows }));
      deepNote = ext.note || '';
      return f.month ? window.SRDeep.months(ext.rows, d) : ext.rows;
    }
    // eToro's full history and Yahoo's years read in the background: the chart is drawn again with them, where it is
    function deepLater(rows, d, mine) {
      const f = frame; if (!window.SRDeep || !(f.k === '1W' || f.month)) return;
      window.SRDeep.extend(inst, rows, { store: DB, prio: OPEN }).then((ext) => {   // one read a week per asset, for the chart on screen
        if (dead || mine !== loadSeq || frame !== f || !ext) return;
        const nb = toBars(f.month ? window.SRDeep.months(ext.rows, d) : ext.rows); deepNote = ext.note || '';
        if (nb.length === bars.length && (!nb.length || (nb[0].time === bars[0].time && !nb[0].src === !bars[0].src))) { drawTA(); return; }   // nothing older came
        bars = nb; try { paint(false); liveCandle(); } catch (e) { if (window.console) console.error(e); }
      }).catch(() => {});
    }
    async function load(fit) {
      if (!hasKeys()) { header(); return; }
      box.classList.add('is-loading'); if (retryBtn) retryBtn.hidden = true; lastLoad = null;
      { const cm = box.querySelector('.ch-main'); if (cm && !bars.length) { cm.classList.add('is-loading'); meanwhile(cm); } }   // nothing drawn yet: the line the phone already has, meanwhile
      // while waiting: say so when eToro's limit of 120 reads a minute is the reason
      const waiting = setInterval(() => { const st = SRApp.etoroState ? SRApp.etoroState() : null; if (st && st.wait > 0 && !dead) sub.textContent = `eToro allows 120 requests a minute and the limit is reached: the chart loads in about ${st.wait} s.`; }, 500);
      let d, pc, rows, shown = false; const mine = ++loadSeq, t0 = Date.now();
      const mwDone = () => { const cm = box.querySelector('.ch-main'); if (cm) { cm.classList.remove('is-loading'); mwOff(cm); } };
      const show = (dd, rr, fit2) => { if (dead || mine !== loadSeq || !rr.length) return; mwDone(); daily = dd; prev = prevFromRows(dd) || prev; L = zoneLevels(zonesFrom(inst.id, dd)); bars = toBars(rr); try { paint(fit2); } catch (e) { drawErr = String((e && e.message) || e).slice(0, 80); if (window.console) console.error(e); } try { liveCandle(); header(); facts(); } catch (e) { if (window.console) console.error(e); } };
      try {
        // 1. what the device already has: the chart appears at once
        let kd = await kept(inst.id, 'OneDay'); if ((!kd || kd.rows.length < 300) && await fromPack(inst.id)) kd = await kept(inst.id, 'OneDay');   // nothing on the device: the published history, if this asset is scanned
        const kf = frame.iv === 'OneDay' ? kd : await kept(inst.id, frame.iv);
        if (kd && kd.rows.length >= 80 && kf && kf.rows.length >= 60) { show(kd.rows.slice(-1000), await deepen(kf.rows.slice(-frame.n), kd.rows, true), fit); shown = true; box.classList.remove('is-loading'); lastLoad = { quick: true, ms: Date.now() - t0 }; if (window.SRSpeed) window.SRSpeed.mark('asset', lastLoad.ms, 1); }
        // 2. an asset never opened: 300 candles first, the rest of its history right after
        const first = !kd || (kd.rows.length < 1000 && !kd.all);
        d = await candles(inst.id, 'OneDay', first ? 300 : 1000, OPEN);
        if (first && !shown && d.length) {
          const r0 = frame.iv === 'OneDay' ? d : await deepen(await candles(inst.id, frame.iv, frame.n, OPEN).catch(() => []), d, true);
          show(d, r0.length ? r0 : d, fit); shown = true; box.classList.remove('is-loading'); lastLoad = { quick: false, ms: Date.now() - t0 }; if (window.SRSpeed) window.SRSpeed.mark('asset', lastLoad.ms, 0);
        }
        if (first && d.length >= 300) d = await candles(inst.id, 'OneDay', 1000, OPEN);   // the longer history: long-term lines and the asset's own test
        pc = await prevClose(inst.id, OPEN);
        rows = frame.iv === 'OneDay' ? d : await candles(inst.id, frame.iv, frame.n, OPEN).catch((e) => { if (d.length) return []; throw e; });   // the timeframe failed: fall back on daily candles
        if (frame.iv !== 'OneDay' && rows.length) { const r0 = rows; rows = await deepen(r0, d, true); deepLater(r0, d, mine); }   // what the phone keeps now, the reads after
      } catch (e) {
        clearInterval(waiting); box.classList.remove('is-loading');
        if (dead || mine !== loadSeq) return;
        if (shown) { sub.textContent = `Shown from this device; eToro did not answer (${e.status || 'no connection'}).`; return; }   // the kept chart stays
        failed(e.status === 429 ? 'eToro allows 120 requests a minute and the limit is still reached. Trying again shortly.' : e.status === 401 || e.status === 403 ? `eToro refused the keys (${e.status}). Check them in Settings.` : `eToro did not answer (${e.status || 'no connection'}).`, !(e.status === 401 || e.status === 403));
        return;
      }
      if (mine !== loadSeq) { clearInterval(waiting); return; }
      fit = fit && !shown;   // the update must not move a chart the user is already looking at
      clearInterval(waiting); box.classList.remove('is-loading');
      if (dead) return;
      if (!d.length && !rows.length) { noData(); return; }
      if (!rows.length && d.length) { rows = d; frame = FRAMES.find((f) => f.k === '1D'); sub.textContent = 'No intraday prices for this listing: showing daily candles.'; }
      daily = d; prev = pc; L = zoneLevels(zonesFrom(inst.id, d));
      bars = toBars(rows);
      if (!lastLoad) lastLoad = { quick: false, ms: Date.now() - t0 };
      drawErr = ''; mwDone();
      try { paint(fit); } catch (e) { drawErr = String((e && e.message) || e).slice(0, 80); if (window.console) console.error(e); }
      if (drawErr) failed('The chart could not be drawn (' + drawErr + '). Tell me this message.', false);
      try { liveCandle(); header(); facts(); } catch (e) { if (window.console) console.error(e); }
      if (per && bars.length < 30 && (frame.month || frame.k === '1W')) { const f = byKey(frame.month ? '1W' : '1D'); if (f !== frame) useFrame(f); }   // a young asset: a handful of months or weeks says nothing, one size smaller
    }
    const capeSync = () => { if (!window.SRCape || dead) return; capeQ.sync(); capeC.sync(); if (capeV) capeV.sync(); capeTool.setAttribute('aria-pressed', String(window.SRCape.on())); ch.setCape(window.SRCape.line(inst.id)); };
    const capeOff = window.SRCape ? window.SRCape.onChange(() => { capeSync(); if (mode === 'quick') qDraw(); }) : null; if (window.SRCape) { want(who + '-cape', [window.SRCape.SPX]); capeSync(); if (window.SROwn) window.SROwn.load(inst.id, () => { if (dead) return; capeSync(); if (mode === 'quick') qDraw(); }); }
    const tick = () => { if (dead) return; if (capeQ) { capeQ.sync(); capeC.sync(); if (capeV) capeV.sync(); } liveCandle(); renderComparison(); header(); facts(); if (mode === 'quick' && qHover == null && Date.now() - qAt > 2000) qDraw(); };
    ticks.add(tick);
    want(who, [inst.id]);
    setMode(mode); if (mode === 'detail' && cperOf() !== 'size') { per = QR.find((r) => r.k === cperOf()) || null; if (per) { frame = frameFor(per); drawBell(); syncFrameBtn(); } } pSync();
    load(true);
    // build 205: what the page shows (part, simple line or candles, period, candle size, the candles on screen counted from the last one), and the way back to it
    const lr = () => { try { return ch.lw().chart.timeScale(); } catch (e) { return null; } };
    function state() { const v = mode === 'detail' && lr() ? lr().getVisibleLogicalRange() : null; return { part: avPartNow, mode, range: qr.k, frame: frame.k, per: mode === 'detail' && per ? per.k : null, bars: v && bars.length ? [+(v.to - v.from).toFixed(1), +(v.to - bars.length).toFixed(1)] : null, full: !!(ch.isFull && ch.isFull()) }; }
    function set(o) {
      if (o.part) { avPartNow = o.part; drawJump(); }
      if (o.range && QR.some((r) => r.k === o.range) && o.range !== qr.k) { const b = [...qBtns.children].find((x) => x.textContent === o.range); if (b) b.click(); }
      if (o.per) usePeriod(o.per, false); else if (o.frame && o.mode !== 'quick' && (per || o.frame !== frame.k)) { const b = [...frames.children].find((x) => x.textContent === o.frame); if (b) b.click(); }
      if (o.mode && o.mode !== mode) { if (o.mode === 'quick') toLine(); else setMode(o.mode); }
      if (o.bars && !o.per) { goBars = { w: o.bars[0], r: o.bars[1], till: 0 }; box.addEventListener('pointerdown', () => { goBars = null; }, { once: true, capture: true }); toBarsAsked(); }
      if (o.full && !(ch.isFull && ch.isFull())) { const b = box.querySelector('.ch-btn[data-k="full"]'); if (b) setTimeout(() => { if (!dead) b.click(); }, 600); }
    }
    const api = { id: inst.id, sym: inst.symbol, name: inst.name || '', state, set, timing: () => lastLoad, back: () => { if (ch.back()) return true; if (comparePanel.hidden) return false; setCompareOpen(false); return true; }, destroy() { dead = true; top.remove(); if (capeOff) { capeOff(); want(who + '-cape', []); } if (obk) obk.destroy(); if (pageRO) pageRO.disconnect(); clearTimeout(compareTimer); ticks.delete(tick); want(who, []); want(compareWho, []); if (studyLive) want('fairref-' + inst.id, []); views.delete(api); ch.destroy(); } };
    views.add(api);
    return api;
  }

  // ---- search over every eToro asset ------------------------------------------------
  const FIELDS = 'instrumentId,displayname,internalSymbolFull,currentRate,dailyPriceChange,instrumentType,internalExchangeName,popularityUniques7Day';
  const variant = (s) => /\.(RTH|24-7)$/i.test(s);
  // eToro's three searches (by name, by symbol, the exact European listings), ahead of every other read of the screen (prio 2.45:
  // the asset page just left may still have candles queued at 2.4), each answer shown as it arrives rather than after the slowest
  async function search(q, onPart) {
    const base = `/api/v1/market-data/search?fields=${FIELDS}&pageSize=15&sort=-popularityUniques7Day&`;
    const Q = q.toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    const tries = [['items', base + 'displayname=' + encodeURIComponent(q)]];
    if (Q) {
      tries.push(['items', base + 'internalSymbolFull=' + encodeURIComponent(Q)]);
      // European listings (e.g. SEC0.DE, VUAA.L) are found by their exact symbol
      const syms = Q.includes('.') ? [Q] : [Q, Q + '.L', Q + '.DE', Q + '.MI', Q + '.PA', Q + '.AS'];
      tries.push(['results', '/api/v2/market-data/instruments?symbols=' + syms.join(',')]);
    }
    const out = new Map();
    const add = (o) => { if (o.id && (!out.has(o.id) || (out.get(o.id).weak && !o.weak))) out.set(o.id, o); };
    const take = (kind, j) => {
      if (kind === 'items') for (const it of (j && j.items) || []) {
        const prevC = it.currentRate > 0 && it.dailyPriceChange != null ? it.currentRate / (1 + it.dailyPriceChange / 100) : null;
        add({ id: it.instrumentId, symbol: it.internalSymbolFull, name: it.displayname, exchange: it.internalExchangeName, type: it.instrumentType, rate: it.currentRate, prev: prevC, pop: it.popularityUniques7Day || 0 });
      } else for (const it of (j && j.results) || []) add({ id: it.instrumentId, symbol: it.symbol, name: it.displayName, exchange: '', type: it.type, rate: null, prev: null, pop: 0, weak: true });
    };
    let answered = 0;
    await Promise.all(tries.map(([kind, path]) => getJSON(path, 2.45).then((j) => { answered++; take(kind, j); }, () => null).then(() => { if (onPart) onPart(rankFound(q, [...out.values()]), answered); })));
    if (!answered) throw new Error('eToro did not answer');
    return rankFound(q, [...out.values()]);
  }
  const rankFound = (q, items) => {
    const Q = q.toUpperCase().replace(/[^A-Z0-9.\-]/g, ''), U = q.toUpperCase().trim();
    const rank = (o) => { const S = String(o.symbol || '').toUpperCase(), N = String(o.name || '').toUpperCase(); return (S === Q ? 0 : S.split('.')[0] === Q ? 1 : S.startsWith(Q) ? 2 : N.startsWith(U) ? 3 : N.includes(' ' + U) ? 3.5 : 4) + (variant(S) ? 0.5 : 0); };
    return items.map((o) => [rank(o), o]).sort((a, b) => a[0] - b[0] || (b[1].pop || 0) - (a[1].pop || 0) || (b[1].cap || 0) - (a[1].cap || 0)).slice(0, 20).map(([, o]) => o);
  };
  // instant matches from what the phone already has: your recent assets and last night's scan of eToro's assets (symbol and name),
  // shown the moment you type, while eToro's own search answers (Matteo, 29 Nov 2026: "Sometimes the search is not fast, you
  // should check that": a typed NVDA kept the dimmed Recent list until eToro's slowest search came back)
  function localSearch(q) {
    const Q = q.toUpperCase().replace(/[^A-Z0-9.\-]/g, ''), U = q.toUpperCase().trim(); if (!U) return [];
    const out = new Map(), add = (o) => { if (o.id > 0 && !out.has(o.id)) out.set(o.id, o); };
    const hit = (S, N) => (Q && (S.startsWith(Q) || S.split('.')[0] === Q)) || N.startsWith(U) || N.includes(' ' + U);
    for (const r of lsGet('sr.recent', [])) if (hit(String(r.symbol || '').toUpperCase(), String(r.name || '').toUpperCase())) add({ ...r, prev: null, pop: 0, cap: 0 });
    const X = window.SRScreen && window.SRScreen.index ? window.SRScreen.index() : [];
    for (const r of X) if (hit(r.s.toUpperCase(), r.n.toUpperCase())) add({ id: r.id, symbol: r.s, name: r.n, exchange: '', type: r.cls, prev: null, pop: 0, cap: r.cap });
    return rankFound(q, [...out.values()]).slice(0, 8);
  }

  const sheet = () => $('search');
  let results = [], view = null, qTimer = null, seq = 0;
  function open() {
    direct = false; sheet().hidden = false; document.body.classList.add('sheet-open');
    showResults(); const q = $('search-q'); q.focus(); if (!q.value) listDefault();
  }
  function close() { closeDetail(); want('search', []); sheet().hidden = true; document.body.classList.remove('sheet-open'); }
  const headSync = () => sheet().classList.toggle('on-asset', !!view && !$('search-detail').hidden);   // build 210: the asset's name and price in the head, or the search box
  function showResults() { $('search-detail').hidden = true; $('search-results').hidden = false; headSync(); }
  function closeDetail() { peek = false; if (view) { view.destroy(); view = null; } showResults(); want('search', results.map((r) => r.id)); }
  // searching while an asset is open: the search is shown over it; the asset's page is kept, where it was scrolled to, and Back returns to it
  let peek = false, peekAt = 0; const body = () => sheet().querySelector('.search-body');
  function peekOn() { if (!view || $('search-detail').hidden) return; peekAt = body().scrollTop; $('search-detail').hidden = true; $('search-results').hidden = false; peek = true; headSync(); body().scrollTop = 0; }
  function peekOff() { if (!peek) return false; peek = false; $('search-results').hidden = true; $('search-detail').hidden = false; headSync(); body().scrollTop = peekAt; want('search', []); return true; }
  function findOver() { peekOn(); if (!peek) return; const q = $('search-q'); q.value = ''; onType(); q.focus(); }   // the icon beside the star: an empty box, what he opened last and his holdings under it
  let direct = false; // an asset opened from Today, Portfolio or Markets: Back closes the sheet
  function back() { if (peekOff()) { $('search-q').value = ''; $('search-q').blur(); return true; } for (const v of views) if (v.back()) return true; for (const f of backs) { try { if (f()) return true; } catch (e) { /* the next one */ } } if (sheet().hidden) return false; if (!$('search-detail').hidden) { if (direct) { direct = false; close(); } else { closeDetail(); if (!$('search-q').value.trim()) listDefault(); } } else close(); return true; }
  let partHis = null;   // build 206: the part he had chosen, kept while Jarvis shows another; the next asset he opens himself has his again
  function openAsset(inst, look) { if (look !== 'look' && window.SRRoom) window.SRRoom.off(); if (look !== 'look' && partHis != null) { avPartNow = partHis; partHis = null; } if (window.SRUse) { window.SRUse.hit('Asset page', 'screen', 'Asset page'); setTimeout(window.SRUse.scan, 5000); } direct = true; sheet().hidden = false; document.body.classList.add('sheet-open'); openDetail(inst); }   // the page opens at its top: the name, the price and the chart
  // build 205: what the search sheet shows (an asset's page, or the search itself), and an asset opened as it was
  function place() { if (!sheet() || sheet().hidden) return null; const D = $('search-detail'); return view && !D.hidden ? Object.assign(view.state(), { inst: shownInst, sy: Math.round(sheet().scrollTop), dy: Math.round(D.scrollTop), direct }) : { inst: null }; }
  function show(o) { if (o.look && partHis == null) partHis = avPartNow; openAsset(o.inst, o.look ? 'look' : ''); direct = o.direct !== false; view.set(o); }
  let shownInst = null;
  function openDetail(r) {
    peek = false; shownInst = { id: r.id, symbol: r.symbol, name: r.name || '', exchange: r.exchange || '', type: r.type };
    const recent = lsGet('sr.recent', []).filter((x) => x.id !== r.id);
    recent.unshift({ id: r.id, symbol: r.symbol, name: r.name, exchange: r.exchange, type: r.type });
    lsSet('sr.recent', recent.slice(0, 12));
    $('search-results').hidden = true; const d = $('search-detail'); d.hidden = false;
    if (view) view.destroy();
    view = assetView(d, r); headSync(); $('search-q').blur();
    try { sheet().scrollTop = 0; d.scrollTop = 0; body().scrollTop = 0; } catch (e) { /* not scrollable */ }
    want('search', []);
  }
  function row(r) {
    const b = el('button', 'sr-res'); b.type = 'button';
    const av = b.appendChild(el('span', 'sr-res-av', (r.symbol || '?').replace(/[^A-Z0-9]/gi, '').slice(0, 2)));
    av.setAttribute('aria-hidden', 'true');
    { const lg = window.SRLogo && window.SRLogo.logo(r.id, r.symbol, 36); if (lg) av.replaceWith(lg); }
    const mid = b.appendChild(el('span', 'sr-res-mid'));
    mid.appendChild(el('b', '', r.symbol));
    mid.appendChild(el('span', 'sr-res-name', [r.name, r.type].filter(Boolean).join(' · ')));
    const right = b.appendChild(el('span', 'sr-res-right'));
    right.appendChild(el('span', 'sr-res-price', '—'));
    right.appendChild(el('span', 'sr-res-chg', ''));
    b.addEventListener('click', () => openDetail(r));
    b._r = r;
    return b;
  }
  function paintQuotes() {
    for (const b of document.querySelectorAll('#search-results .sr-res')) {
      const r = b._r, q = quotes.get(r.id), price = q ? q.price : null;
      if (r.prev == null) { const p = prevSync(r.id); if (p) r.prev = p; }
      b.querySelector('.sr-res-price').textContent = price != null ? fmtP(price) : 'No live price';
      b.classList.toggle('is-stale', price == null && quotesSeen.has(r.id));
      const c = price != null && r.prev ? price / r.prev - 1 : null, ce = b.querySelector('.sr-res-chg'), M = marketOf(r.id);
      const shut = M.delisted ? 'delisted' : M.tradable === false ? 'not tradable' : M.open === false ? 'closed' : '';   // each result says when its market is shut
      ce.textContent = [c == null ? '' : fmtPct(c), shut].filter(Boolean).join(' · '); ce.className = 'sr-res-chg ' + cls(c) + (shut ? ' is-shut' : '');
    }
    marketAsk([...document.querySelectorAll('#search-results .sr-res')].map((b) => b._r && b._r.id));
  }
  const quotesSeen = new Set();
  ticks.add(() => { for (const id of allIds()) quotesSeen.add(id); if (!sheet() || sheet().hidden) return; paintQuotes(); });
  const prevAsk = new Map();   // id -> the day's change being read: each list repaint while you type does not ask again
  function list(title, items, note) {
    const box = $('search-results'); box.replaceChildren();
    if (title) box.appendChild(el('div', 'sr-res-h', title));
    if (!items.length && !note) { box.appendChild(el('div', 'sr-res-none', title ? '' : 'Nothing found on eToro.')); }
    for (const r of items) box.appendChild(row(r));
    if (note) box.appendChild(el('div', 'sr-res-none sr-res-wait', note));
    results = items;
    want('search', items.map((r) => r.id));
    for (const r of items) if (r.prev == null) {
      let p = prevAsk.get(r.id); if (!p) { p = prevClose(r.id, 1).catch(() => null); prevAsk.set(r.id, p); setTimeout(() => prevAsk.delete(r.id), 60000); }
      p.then((v) => { if (v) { r.prev = v; paintQuotes(); } });
    }
    paintQuotes();
  }
  function listDefault() {
    if (!hasKeys()) { const box = $('search-results'); box.replaceChildren(el('div', 'sr-res-none', 'Add your eToro keys in Settings to search and see live prices.')); return; }
    const mine = holdingsLive().map((h) => ({ id: h.id, symbol: h.symbol, name: h.name, exchange: '', type: h.proxy ? 'via ' + h.symbol : '', prev: null, pop: 0 }));
    const seen = new Set(mine.map((m) => m.id));
    const recent = lsGet('sr.recent', []).filter((r) => !seen.has(r.id)).map((r) => ({ ...r, prev: null }));
    const box = $('search-results'); box.replaceChildren();
    const all = [];
    if (recent.length) { box.appendChild(el('div', 'sr-res-h', 'Recent')); for (const r of recent) { box.appendChild(row(r)); all.push(r); } }
    if (mine.length) { box.appendChild(el('div', 'sr-res-h', 'Your holdings')); for (const r of mine) { box.appendChild(row(r)); all.push(r); } }
    results = all;
    want('search', all.map((r) => r.id));
    for (const r of all) prevClose(r.id, 1).then((p) => { r.prev = p; paintQuotes(); }).catch(() => {});
    paintQuotes();
  }
  const found = new Map();   // a query -> eToro's answer, kept 10 minutes: typing back and forth does not ask again
  function onType() {
    clearTimeout(qTimer);
    const q = $('search-q').value.trim(), box = $('search-results');
    if (!q) { ++seq; box.classList.remove('is-loading'); listDefault(); return; }
    peekOn();
    const my = ++seq, key = q.toUpperCase(), kept = found.get(key);
    box.classList.remove('is-loading');
    if (kept && Date.now() - kept.at < 600000) { list('', kept.items); return; }
    const local = localSearch(q);
    list('', local, 'Searching eToro…');   // at once: what the phone knows, then eToro's answers as they come
    qTimer = setTimeout(async () => {
      const t0 = Date.now(); let shown = false;
      const merged = (items) => rankFound(q, [...items, ...local.filter((o) => !items.some((x) => x.id === o.id))]);
      try {
        const r = await search(q, (items, n) => { if (my !== seq || !n) return; list('', merged(items), 'Searching eToro…'); if (!shown && window.SRSpeed) window.SRSpeed.mark('search', Date.now() - t0); shown = true; });
        const all = r.length ? merged(r) : local;
        if (r.length) { found.set(key, { at: Date.now(), items: all }); if (found.size > 60) found.delete(found.keys().next().value); }
        if (my === seq) list('', all);
      } catch (e) { if (my === seq) list('', local, local.length ? 'eToro did not answer: these are from the phone\'s own list.' : 'eToro did not answer.'); }
    }, 200);
  }

  // ---- your holdings, live -------------------------------------------------------------
  // European ETFs on Revolut with a live twin on eToro (the same fund on the London exchange)
  // build 184: Invesco Physical Gold (8PSG) is on eToro itself (8PSG.DE, Xetra, in euros): priced as it is, not through GLD
  const TWINS = { VUAA: [1040155, 'VUAA.L'], IS0E: [3228, 'SPGP.L'], QUTM: [1047540, 'QNTM.L'], '8PSG': [3393, '8PSG.DE'] };
  // eToro's own ids of assets you may hold that are not in the ranking: shares, and the coins Revolut X can list (TON, PEPE and SHIB are not on eToro)
  const LIVE_IDS = { NVDA: 1137, BTC: 100000, ETH: 100001, BCH: 100002, XRP: 100003, LTC: 100005, ETC: 100007, WIF: 100014, ADA: 100017, XLM: 100020, TRX: 100026,
    XTZ: 100032, DOT: 100037, LINK: 100040, UNI: 100041, DOGE: 100043, AAVE: 100044, FIL: 100045, ALGO: 100046, ATOM: 100047, MANA: 100048, POL: 100056,
    HBAR: 100061, SOL: 100063, CRV: 100068, FET: 100079, SAND: 100084, AVAX: 100085, APT: 100315, ONDO: 100323, SEI: 100326, INJ: 100330, ARB: 100333,
    RENDER: 100334, OP: 100335, NEAR: 100337, TIA: 100338, SUI: 100340, ICP: 100417, TAO: 100418, HYPE: 100446, KAS: 100459, JUP: 100462,
    SLV: 4430, ORCL: 1135, '8PSG.DE': 3393, GOLD: 18 };
  // build 184 (Matteo, 10 Dec 2026: "when you update my investments, the value never keeps up"): only the 34 symbols of the app's own list
  // and the coins above had a live price, so a holding that follows anything else (PPFD = SLV, a new Oracle) stayed at the euro amount typed
  // in for ever. Now any symbol of the nightly scan's catalogue (about 7,700 of eToro's assets) has its eToro id too.
  let catIds = null, catMade = null;
  const catalogueMade = () => (window.SRScreen && window.SRScreen.scanMade ? window.SRScreen.scanMade() : null);   // changes only when a new catalogue comes
  const catalogueId = (sym) => {
    const made = catalogueMade();
    if (made && made !== catMade) { try { catIds = new Map(window.SRScreen.all().filter((r) => r.id).map((r) => [String(r.sym || '').toUpperCase(), +r.id])); catMade = made; } catch (e) { catIds = null; } }
    return (catIds && catIds.get(String(sym || '').toUpperCase())) || null;
  };
  const idOfAny = (sym) => SRApp.idOf(sym) || LIVE_IDS[sym] || catalogueId(sym) || null;
  const COINS = new Set([...Object.keys(LIVE_IDS).filter((k) => LIVE_IDS[k] >= 100000), 'TON', 'PEPE', 'SHIB', 'BONK', 'EOS', 'IOTA', 'USDC', 'USDT']);
  const isCoin = (h) => !!h && h.ticker === h.tracks && COINS.has(h.ticker);
  // a fund that repeats a multiple of each DAY's move of what it follows (build 213: PCFP, three times gold's): the multiple, or null
  const timesOf = (h) => { if (h.times > 0) return h.times; const H = (S().holdings && S().holdings.data) || [], o = H.find((x) => x.ticker === h.ticker); return (o && o.times) || null; };
  // what such a fund has made since its amount was typed: each day's move times x, one day on top of the other, as the fund itself does (its
  // yearly fee, about 1%, not taken off). p0: the price then; rows: the daily closes; d0 and today: the days (UTC) of the two prices.
  function daily(x, p0, d0, rows, today, now) {
    let f = 1, p = p0; const go = (c) => { f *= Math.max(0, 1 + x * (c / p - 1)); p = c; };
    for (const r of rows || []) if (r.close > 0 && r.date >= d0 && r.date < today) go(r.close);
    go(now); return f;
  }
  const utcDay = (t) => new Date(t).toISOString().slice(0, 10), closesOf = new Map();   // id -> { day, rows }: the closes of what such a fund follows
  function readCloses(id) {
    const c = closesOf.get(id), day = utcDay(Date.now()); if (c && (c.day === day || c.busy)) return;
    closesOf.set(id, { day: c ? c.day : '', rows: c ? c.rows : null, busy: true });
    candles(id, 'OneDay', 250, 1).then((rows) => { closesOf.set(id, { day, rows }); computeLive(); SRApp.renderDraw('folio'); SRApp.renderDraw('foliototal'); }).catch(() => { setTimeout(() => closesOf.set(id, { day: '', rows: c ? c.rows : null }), 60000); });
  }
  function liveOf(h) {
    const l = liveOf1(h); if (l) l.times = l.proxy ? timesOf(h) : null; return l;   // its own price already has the multiple in it
  }
  function liveOf1(h) {
    const t = TWINS[h.ticker];
    if (t) return { id: t[0], symbol: t[1], proxy: false };
    const own = idOfAny(h.ticker);
    if (own && h.tracks === h.ticker) return { id: own, symbol: h.ticker, proxy: false };
    const tr = idOfAny(h.tracks);
    return tr ? { id: tr, symbol: h.tracks, proxy: true } : null;
  }
  // your own trades on Revolut (Invest and Revolut X, kept in your synced settings): those of an asset, or of the Revolut fund or coin it
  // stands for (SEC0 on the SMH chart, ASOL on SOL's). At your own price when the chart is that very asset (a euro price turned into
  // dollars with that day's EUR/USD close), else at the candle's edge.
  function myTrades(inst) {
    const T = (SRApp.config().trades) || [], sym = String(inst.symbol || '').toUpperCase();
    if (!T.length || !sym) return [];
    const H = (S().holdings && S().holdings.data) || [], R = window.SR_REVOLUT || [];
    const D = window.SR_HOLDINGS || [];   // the default list too, for a fund sold since (its trades still show)
    const chartOf = (x) => { if (TWINS[x]) return TWINS[x][1]; const h = H.find((y) => y.ticker === x) || D.find((y) => y.ticker === x); const l = h ? liveOf(h) : null; if (l) return l.symbol; const rv = R.find((y) => y.revolut_ticker === x); return rv ? rv.us : x; };
    const fx = S().EURUSD && S().EURUSD.status === 'ok' ? S().EURUSD.data : [];
    const usdPerEur = (day) => { let v = null; for (const r of fx) { if (r.date > day) break; v = r.close; } return v; };
    const num = (x) => (x >= 100 ? x.toFixed(2) : x >= 1 ? x.toFixed(3).replace(/0$/, '') : String(+x.toPrecision(4)));
    const out = [];
    for (const t of T) {
      if (t.side !== 'B' && t.side !== 'S') continue;   // a dividend is not a trade
      const s = String(t.s || '').toUpperCase(); if (s !== sym && String(chartOf(s)).toUpperCase() !== sym) continue;
      const time = Math.floor(Date.parse(t.d) / 1000); if (!isFinite(time)) continue;
      let p = null;
      if (s === sym) { if (t.c === 'USD') p = t.p; else if (t.c === 'EUR') { const k = usdPerEur(String(t.d).slice(0, 10)); if (k > 0) p = t.p * k; } }
      const cur = t.c === 'EUR' ? '€' : '$', where = t.src === 'revx' ? 'Revolut X' : t.cfd ? 'Revolut CFD' : 'Revolut';
      out.push({ t: time, side: t.side === 'S' ? 'S' : 'B', p, onChart: p > 0, label: `${t.side === 'S' ? 'Sold' : 'Bought'} ${num(+t.q)} ${s} at ${num(+t.p)} ${cur} · ${where} · ${String(t.d).slice(0, 10)}`, short: `${t.side === 'S' ? 'S' : 'B'} ${num(+t.p)}${cur}` });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function holdingsLive() {
    const H = (S().holdings && S().holdings.data) || [];
    return H.filter((h) => !h.pending && h.ticker !== 'CASH').map((h) => { const l = liveOf(h); return l ? { ...h, ...l, name: h.name || h.ticker } : null; }).filter(Boolean);   // cash and an unfilled order have no price
  }
  // amounts are anchored to the live price each holding had when its amount was typed in (or first seen live)
  function base() {
    const cfg = SRApp.config(), fx = quotes.get(FX);
    let b = cfg.holdingsBase && cfg.holdingsBase.text === cfg.holdings ? cfg.holdingsBase : { text: cfg.holdings, rows: {} };
    let changed = b !== cfg.holdingsBase;
    if (fx) for (const h of holdingsLive()) {
      const q = quotes.get(h.id), r = b.rows[h.ticker];
      if (h.amount > 0 && q && q.conv > 0 && (!r || r.id !== h.id)) { b.rows[h.ticker] = { id: h.id, usd: q.usd, fx: fx.price, at: Date.now() }; changed = true; }
    }
    if (changed && Object.keys(b.rows).length) { SRApp.saveConfig(Object.assign(cfg, { holdingsBase: b })); if (window.SRSync) window.SRSync.pushSoon(); }
    return b;
  }
  const fxPrev = () => { const d = S().EURUSD; return d && d.status === 'ok' ? prevFromRows(d.data) : null; };
  let totals = null;
  function computeLive() {
    totals = null;
    const fx = quotes.get(FX), b = base(), fp = fxPrev(), out = {};
    let total = 0, prevTotal = 0, lt = 0, n = 0;
    // your Revolut X coins at Revolut X's own euro prices (when this device reads Revolut X), so the app shows what Revolut X shows
    const rx = window.SRRevx && window.SRRevx.values ? window.SRRevx.values() : null, byRevx = new Set();
    if (rx) for (const h of (S().holdings && S().holdings.data) || []) {
      const v = h.ticker === h.tracks ? rx[h.ticker] : null; if (!v) continue;
      out[h.ticker] = { chg: v.chg, value: v.value, chgEur: v.chg != null ? v.value - v.value / (1 + v.chg) : null, proxy: false, symbol: h.ticker, at: v.at, src: 'revx' };
      total += v.value; n++; prevTotal += v.value / (1 + (v.chg || 0)); if (h.long_term) lt += v.value; byRevx.add(h.ticker);
    }
    for (const h of holdingsLive()) {
      if (byRevx.has(h.ticker)) continue;
      const q = quotes.get(h.id); if (!q || !fx || !(q.conv > 0)) continue;
      const pc = prevSync(h.id), eurNow = q.usd / fx.price, eurPrev = pc && fp ? (pc * q.conv) / fp : null, x = h.times;
      const r = b && b.rows[h.ticker]; if (x && r) readCloses(h.id);
      // three times gold's day, then turned into euros: the multiple is of the price in its own money, never of the dollar's move
      const chg = !eurPrev ? null : x ? Math.max(0, 1 + x * (q.usd / (pc * q.conv) - 1)) * (fp / fx.price) - 1 : eurNow / eurPrev - 1;
      const since = !r ? null : x ? daily(x, r.usd / q.conv, utcDay(r.at), (closesOf.get(h.id) || {}).rows, utcDay(Date.now()), q.usd / q.conv) * (r.fx / fx.price) : eurNow / (r.usd / r.fx);
      const value = h.amount > 0 && r ? h.amount * since : null;
      out[h.ticker] = { chg, value, chgEur: value != null && chg != null && chg > -1 ? value - value / (1 + chg) : null, proxy: h.proxy, symbol: h.symbol, times: x || null, at: q.at };
      if (value != null) { total += value; n++; prevTotal += value / (1 + (chg || 0)); if (h.long_term) lt += value; }
    }
    // holdings without a live price count at the amount typed in, so the total stays complete
    // (an order not filled yet does not count: its money is still in the cash)
    for (const h of (S().holdings && S().holdings.data) || []) if (h.amount > 0 && !h.pending && !(out[h.ticker] && out[h.ticker].value != null)) { total += h.amount; prevTotal += h.amount; if (h.long_term) lt += h.amount; }
    if (n) totals = { total, today: total - prevTotal, todayPct: prevTotal ? total / prevTotal - 1 : null, lt, at: fx ? fx.at : Date.now() };
    for (const k of Object.keys(out)) if (out[k].value != null && totals) out[k].share = out[k].value / totals.total;
    SR.liveRows = out;
  }
  SR.liveFolio = (h) => (SR.liveRows && SR.liveRows[h.ticker]) || null;
  // new prices from elsewhere (Revolut X's): the portfolio values and screens at once, not at the next eToro tick
  SR.liveNow = () => { computeLive(); SRApp.renderDraw('folio'); SRApp.renderDraw('foliototal'); if (document.querySelector('#pfolio') && !document.querySelector('#pfolio').closest('[hidden]')) SRApp.renderDraw('pfolio'); };
  SR.zoneFolio = (h) => {
    const l = liveOf(h); if (!l) return null;
    const q = quotes.get(l.id), rows = storedRows(l.id);
    const price = q ? q.price : rows ? rows[rows.length - 1].close : null;
    return zoneOf(price, zoneLevels(zonesSync(l.id)));
  };
  SR.liveTotals = () => totals;
  SR.fmtPctLive = fmtPct; SR.fmtEurLive = fmtEur;
  let catSeen = null;   // build 184: once the catalogue has come, holdings that only it knows get their prices asked for
  slowTicks.add(() => { const made = catalogueMade(); if (made && made !== catSeen) { catSeen = made; watchHoldings(); } computeLive(); SRApp.renderDraw('folio'); SRApp.renderDraw('foliototal'); });
  let warmed = false;
  function watchHoldings() {
    const H = holdingsLive();
    want('holdings', H.map((h) => h.id));
    for (const h of H) if (!storedRows(h.id)) prevClose(h.id, 1).catch(() => {});
    if (!warmed && H.length) { warmed = true; setTimeout(() => { const ids = new Set(H.map((h) => h.id)); try { for (const r of (window.SRScreen ? window.SRScreen.top(4) : [])) if (r.id) ids.add(r.id); } catch (e) { /* holdings only */ } warm([...ids].filter(Boolean)); }, 7000); }
    (async () => { for (const h of H) if (!zonesSync(h.id)) { try { await zones(h.id); } catch (e) { /* next time */ } } SRApp.renderDraw('folio'); })();
  }
  SRApp.onChange(watchHoldings);

  // ---- the Price view of the Chart tab: the symbol the rest of the app points at ---------
  let chartView = null;
  dash.draw('quote', (box) => {
    const sym = dash.params().sym || 'SPY', id = SRApp.idOf(sym);
    if (!id) { box.textContent = '—'; return; }
    if (chartView && chartView.id === id && box.contains(chartView.node)) return;
    if (chartView) chartView.destroy();
    const M = dash.data('metrics'), m = M.status === 'ok' ? M.data.find((r) => r.symbol === sym) : null;
    const pick = el('select', 'av-pick'); pick.setAttribute('aria-label', 'Fund or stock');
    const names = M.status === 'ok' ? M.data.map((r) => [r.symbol, r.name]) : SRApp.DATASETS.filter((d) => d[0] !== 'EURUSD').map((d) => [d[0], '']);
    for (const [s, n] of names) { const o = pick.appendChild(el('option', '', n ? `${s} · ${n}` : s)); o.value = s; if (s === sym) o.selected = true; }
    pick.addEventListener('change', () => dash.setParams({ sym: pick.value }));
    chartView = assetView(box, { id, symbol: sym, name: m ? m.name : '', exchange: '' }, { picker: pick });
    chartView.node = box.firstChild;
  });

  // ---- wiring ---------------------------------------------------------------------------
  function init() {
    const btn = $('btn-search');
    if (btn) btn.addEventListener('click', open);
    const q = $('search-q');
    if (q) { q.addEventListener('input', onType); }
    const bk = $('search-back');
    if (bk) bk.addEventListener('click', back);
    watchHoldings();
  }
  const onTick = (fn) => { ticks.add(fn); return () => ticks.delete(fn); };
  const backs = new Set(), onBack = (fn) => { backs.add(fn); return () => backs.delete(fn); };   // other charts' full view and drawing mode (the account's value)   // a screen that follows the streamed prices itself (the account's value)
  // The pages most likely to be opened next (the account's positions, today's scouted ideas) get their candles ahead, one asset at a time
  // and only when eToro's queue is quiet (the lowest priority): their charts then open at once from the device, and later visits only
  // ask for the newest candles. Skipped when the phone asks to save data.
  let preloaded = 0;
  async function preload(ids) {
    if (Date.now() - preloaded < 30 * 60e3 || (navigator.connection && navigator.connection.saveData) || !hasKeys()) return;
    preloaded = Date.now();
    const cp = lsGet('sr.avMode', 'quick') === 'detail' ? lsGet('sr.cper', null) : null, fr = FRAMES.find((f) => f.k === (cp && cp !== 'size' ? candleOf(cp, false, new Date()) : lsGet('sr.frame', '1D'))) || FRAMES.find((f) => f.k === '1D');
    for (const id of [...new Set(ids)].filter((x) => x > 0).slice(0, 24)) {
      try {
        const kd = await kept(id, 'OneDay'); if (!kd || (kd.rows.length < 1000 && !kd.all) || Date.now() - kd.at > 6 * 36e5) await candles(id, 'OneDay', 1000, 0);
        if (fr.iv !== 'OneDay') { const kf = await kept(id, fr.iv); if (!kf || kf.rows.length < 200 || Date.now() - kf.at > 36e5) await candles(id, fr.iv, fr.n, 0); }
        stats.preloaded = (stats.preloaded || 0) + 1;
      } catch (e) { /* asked again at the next round */ }
    }
  }
  // ---- the running result of an open demo position from the live price, worked out as eToro's website does (checked against it to the
  //      cent on 15 Nov 2026): a buy valued at the bid and turned into dollars at the live bid conversion rate, a short at the ask and the
  //      ask conversion rate. eToro's API figure differs only by using an older conversion rate. Without a live bid and ask, or when the
  //      account's reading is newer than the price, eToro's own figure ----
  function positionPL(o) {
    const u = (o && o.unrealizedPnL) || {}, api = { pl: +u.pnL || 0, rate: +u.closeRate > 0 ? +u.closeRate : null, live: false }, q = o ? quotes.get(o.instrumentID) : null, open = +(o && o.openRate);
    if (!q || !(q.bid > 0) || !(q.ask > 0) || !(open > 0)) return api;
    const live = o.isBuy ? q.conv : q.convAsk || q.conv, conv = live > 0 ? live : +u.closeConversionRate > 0 ? +u.closeConversionRate : 1, oc = +o.openConversionRate > 0 ? +o.openConversionRate : conv;
    const units = +o.units > 0 ? +o.units : +o.amount > 0 ? +o.amount * (+o.leverage || 1) / (open * oc) : 0; if (!(units > 0)) return api;   // eToro always gives the units; the money ÷ the opening price otherwise
    const rate = o.isBuy ? q.bid : q.ask, old = q.got > 0 && Date.now() - q.got > 300000;
    // the price's own time is not used: with the market shut (a weekend, a holiday) eToro's price is Friday's and still the right one.
    // Not used: a price this device last received more than 5 minutes ago that differs from eToro's, or a jump of more than 10% (a wrong price, not a move)
    if ((old && api.rate && rate !== api.rate) || (api.rate && Math.abs(rate / api.rate - 1) > 0.1)) return api;
    const pl = o.isBuy ? units * (rate * conv - open * oc) : units * (open - rate) * conv;
    return { pl: Math.round(pl * 100) / 100, rate, live: true };
  }
  // the part an asset page opens on (Markets' order-book ranking opens a coin on its Book)
  const wantPart = (p) => { if (typeof p === 'string' && p) avPartNow = p; };
  window.SRLive = { _per: { candleOf, periodBars }, _daily: daily, _store: { keep, cache, stats2, jumpsOf }, _macro: { MACRO, macroWords }, wantPart,  close, preload, positionPL, liveIdOf: idOfAny, isCoin, marketOpen: (id) => marketOf(id).open, market: marketOf, marketAsk, dayChange, _mk: MK, marketLine, agoText, onMarket: (f) => marketSeen.add(f), onTick, onBack, streamState: () => ({ ok: STREAM.ok, state: STREAM.state, lastTick: STREAM.lastTick, subs: STREAM.subs.size }), tickNow: () => runTicks(false), streaming, candleStats: () => Object.assign({}, stats), views: () => [...views], open, back, isOpen: () => !!sheet() && !sheet().hidden, quotes, search, near: localSearch, assetView, poll, candles, kept, want, openAsset, place, show, liveOf };
  init();
})();
