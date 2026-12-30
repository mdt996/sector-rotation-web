// A small stand-in for the Claude dashboard runtime, so the dashboard's own scripts
// (calc.js, ui.js, draw-*.js) run unchanged inside the Android app.
// Data comes from eToro's public API with the user's keys, or Yahoo Finance as a no-key fallback.
(function () {
  'use strict';
  const DATASETS = [
    ['SPY', 3000], ['QQQ', 3006], ['IWM', 3005], ['XLK', 3021], ['XLF', 3004], ['XLE', 3008], ['XLV', 3017],
    ['XLI', 3019], ['XLY', 3024], ['XLP', 3022], ['XLU', 3013], ['XLB', 4438], ['XLRE', 4442], ['XLC', 4427],
    ['SMH', 6357], ['IGV', 10879], ['XBI', 4431], ['KRE', 4443], ['ITA', 6961], ['GDX', 3002], ['SIL', 14481],
    ['COPX', 10805], ['URA', 8748], ['GLD', 3025], ['TLT', 3020], ['IBIT', 1367],
    ['AG', 6584], ['MSTR', 6473], ['SPCX', 15618], ['MRVL', 4358], ['AAOI', 9462], ['CCJ', 6634], ['NXE', 14428], ['EURUSD', 1],
  ];
  const YAHOO = { EURUSD: 'EURUSD=X' }; // Yahoo's symbol where it differs
  const STALE_MS = 55 * 60 * 1000;
  const DEFAULT_PARAMS = { range: '3M', view: 'Sector', tgrp: 'all', sort: 'r1m', dir: 'desc', tf: 'D' };
  const DEFAULT_CONFIG = { source: 'etoro', apiKey: '', userKey: '', alerts: [], notifyAlerts: true, notify: true, notifyGo: true, notifyPhase: true, notifyWatch: true, notifyRegime: true, notifyHoldings: true, watch: 'SMH, GDX, SIL, IBIT, QQQ', holdings: '' };

  const loaders = {}, calcs = {}, draws = {}, onDataFns = [], listeners = [];
  const store = {};
  const state = { loading: false, error: null, at: null, source: null, failed: [] };
  const hasNative = () => typeof window.Native !== 'undefined' && window.Native !== null;
  const headless = () => hasNative() && typeof Native.isHeadless === 'function' && Native.isHeadless();

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  let params = Object.assign({}, DEFAULT_PARAMS, ls.get('sr.params', {}));

  // ---- settings ---------------------------------------------------------------
  function config() {
    let c = {};
    try { c = JSON.parse((hasNative() ? Native.getConfig() : localStorage.getItem('sr.config')) || '{}') || {}; } catch (e) { c = {}; }
    return Object.assign({}, DEFAULT_CONFIG, c);
  }
  function saveConfig(c) {
    const s = JSON.stringify(Object.assign({}, DEFAULT_CONFIG, c));
    if (hasNative()) Native.setConfig(s); else localStorage.setItem('sr.config', s);
  }

  // ---- network (native when inside the app, so no CORS) --------------------------
  const pending = {};
  let seq = 0;
  window.__nativeCallback = function (id, status, body) {
    const p = pending[id];
    if (p) { delete pending[id]; p({ status, body }); }
  };
  function httpGet(url, headers) {
    if (hasNative() && typeof Native.httpGet === 'function') {
      return new Promise((resolve) => {
        const id = 'r' + (++seq);
        const timer = setTimeout(() => { if (pending[id]) { delete pending[id]; resolve({ status: 0, body: 'timed out' }); } }, 45000);
        pending[id] = (r) => { clearTimeout(timer); resolve(r); };
        Native.httpGet(id, url, JSON.stringify(headers || {}));
      });
    }
    return fetch(url, { headers }).then(async (r) => ({ status: r.status, body: await r.text() }), (e) => ({ status: 0, body: String(e) }));
  }
  // GET and PUT through the app, for the settings sync (older apps don't have it: status -1)
  function request(method, url, headers, body) {
    if (!(hasNative() && typeof Native.httpRequest === 'function')) return Promise.resolve({ status: -1, body: 'this version of the app cannot sync yet' });
    return new Promise((resolve) => {
      const id = 'r' + (++seq);
      const timer = setTimeout(() => { if (pending[id]) { delete pending[id]; resolve({ status: 0, body: 'timed out' }); } }, 45000);
      pending[id] = (r) => { clearTimeout(timer); resolve(r); };
      Native.httpRequest(id, method, url, JSON.stringify(headers || {}), body == null ? null : String(body));
    });
  }
  function uuid() {
    const b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.floor(Math.random() * 256)));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  // eToro's short reason for a refusal, from a JSON error body or plain text
  function reasonOf(body) {
    const b = String(body || '');
    try {
      const j = JSON.parse(b), e = j && (j.error || j.errors);
      const m = (j && (j.message || j.Message || j.error_description || j.detail || j.title || j.errorMessage)) || (e && (e.message || e.code || (typeof e === 'string' ? e : JSON.stringify(e))));
      if (m) return String(m).slice(0, 200);
    } catch (x) { /* not JSON */ }
    return b.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  }
  function httpError(source, sym, r) {
    const e = new Error(`${source} ${sym}: ${r.status || 'no connection'}${r.body ? ' ' + String(r.body).slice(0, 160) : ''}`);
    e.status = r.status;
    e.reason = reasonOf(r.body);
    return e;
  }
  // keys never contain spaces: drop any that came along when copying (line breaks, zero-width spaces)
  const cleanKey = (k) => String(k || '').replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '');
  const etoroHeaders = (apiKey, userKey) => ({ 'x-api-key': cleanKey(apiKey), 'x-user-key': cleanKey(userKey), 'x-request-id': uuid(), Accept: 'application/json' });
  async function testKeys(apiKey, userKey) {
    const r = await httpGet('https://public-api.etoro.com/api/v1/market-data/instruments/3000/history/candles/desc/OneDay/2', etoroHeaders(apiKey, userKey));
    return { ok: r.status === 200, status: r.status, reason: r.status === 200 ? '' : reasonOf(r.body) };
  }
  // A refresh asks eToro only for the days since the history kept on the device (5 candles or a few more: a few kB each) and puts them
  // on its end; the whole history (400 days; 1,000 for SMH: enough weeks for the plan's trend rule, and since build 154 for SPY and
  // the euro-dollar rate: the taxes turn each dollar trade into euros at its own day's rate, and "was it worth it?" needs the S&P 500
  // fund's price on the day of each buy) is asked again once a week, or when nothing usable is kept. Before this, every refresh
  // downloaded about 2 MB.
  const LONG = new Set(['SMH', 'SPY', 'EURUSD']);
  // build 225: a split that eToro worked in twice or not at all (splits.js)
  const mendDays = (iid, rows) => { if (!window.SRSplits || !rows.length || !SRSplits.of(iid).length) return rows; const m = SRSplits.mend(rows.map((r) => ({ ...r, t: Date.parse(r.date + 'T00:00:00Z') })), SRSplits.of(iid), 86400); return m.n || m.cut ? m.rows.map(({ t, ...r }) => r) : rows; };
  async function fetchEtoro(sym, iid, cfg, kept, full) {
    const n = LONG.has(sym) ? 1000 : 400, last = kept && kept.length ? kept[kept.length - 1] : null;
    const age = last ? (Date.now() - Date.parse(last.date + 'T00:00:00Z')) / 864e5 : Infinity;
    const delta = !!(kept && kept.length >= 260 && age < 30 && full && Date.now() - (full[sym] || 0) < 7 * 864e5);
    const url = `https://public-api.etoro.com/api/v1/market-data/instruments/${iid}/history/candles/desc/OneDay/${delta ? Math.min(n, Math.ceil(age) + 5) : n}`;
    const r = await etoroSend(url, etoroHeaders(cfg.apiKey, cfg.userKey), 1.5);   // paced: behind what the screen waits for, ahead of the once-a-day extras
    if (r.status !== 200) throw httpError('eToro', sym, r);
    const L = loaders[sym], rows = L ? L.fn({ answer: r.body }) : [];
    if (!delta) { if (full && rows.length) full[sym] = Date.now(); return mendDays(iid, rows); }
    if (!rows.length) return kept;
    const first = rows[0].date; return mendDays(iid, kept.filter((x) => x.date < first).concat(rows).slice(-n));
  }
  function parseYahoo(body, sym) {
    const j = typeof body === 'string' ? JSON.parse(body) : body;
    const res = j && j.chart && j.chart.result && j.chart.result[0];
    if (!res || !res.timestamp) throw new Error('Yahoo ' + sym + ': no data' + (j && j.chart && j.chart.error ? ' (' + (j.chart.error.description || j.chart.error.code) + ')' : ''));
    const q = res.indicators.quote[0], off = (res.meta && res.meta.gmtoffset) || 0, r4 = (v) => Math.round(v * 1e4) / 1e4;
    const byDate = new Map();
    res.timestamp.forEach((ts, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (o == null || h == null || l == null || c == null) return;
      const date = new Date((ts + off) * 1000).toISOString().slice(0, 10);
      byDate.set(date, { date, open: r4(o), high: r4(h), low: r4(l), close: r4(c), volume: q.volume[i] || 0 });
    });
    return Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-400);
  }
  async function fetchYahoo(sym) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(YAHOO[sym] || sym)}?range=2y&interval=1d&includePrePost=false`;
    const r = await httpGet(url, { 'User-Agent': 'Mozilla/5.0 (Linux; Android 16; SM-S948B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36', Accept: 'application/json' });
    if (r.status !== 200) throw httpError('Yahoo', sym, r);
    return parseYahoo(r.body, sym);
  }
  async function pool(items, n, fn) {
    let i = 0;
    const worker = async () => { while (i < items.length) { const it = items[i++]; await fn(it); } };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  }

  // ---- cache (shared by the app and the hourly background check) ------------------
  const pack = (rows) => rows.map((r) => [r.date, r.open, r.high, r.low, r.close, r.volume]);
  const unpack = (rows) => rows.map((a) => ({ date: a[0], open: a[1], high: a[2], low: a[3], close: a[4], volume: a[5] }));
  function loadCache() { return ls.get('sr.cache', null); }
  function saveCache(source, rows) {
    const packed = {};
    for (const [s] of DATASETS) packed[s] = pack(rows[s] || []);
    ls.set('sr.cache', { at: Date.now(), source, rows: packed });
  }

  // ---- holdings: one per line: "TICKER", "TICKER = US symbol it follows", "long" for a long-term hold,
  //      "rough" when the US symbol only roughly follows it, and optionally the euro amount held:
  //      "SEC0 = SMH 500", "MSTR 250,50 long", "QUTM = QQQ rough 100"
  //      "CASH 611.89" for the cash on the account; "pending" for an order not filled yet ("ANT 397.35 pending"): shown, but
  //      not counted, as its money is still in the cash
  //      A line such as "Investments:" or "Revolut X:" names the account of the lines below it (Portfolio groups them)
  //      "3x" (or "x3"): a fund that repeats three times each DAY's move of what it follows ("PCFP = GOLD 3x 100 paid 98") ----
  const LEVERED = { PCFP: { tracks: 'GOLD', times: 3, name: 'WisdomTree Gold 3x Daily Leveraged' } };   // known by their ticker alone (build 213)
  function parseHoldings(text) {
    const defaults = window.SR_HOLDINGS || [];
    if (!text || !String(text).trim()) return defaults.slice();
    const out = [];
    let account = '';
    // a comma between two digits is a decimal comma (250,50); any other comma, a semicolon or a new line separates holdings
    // (written without a look-behind: Safari before iOS 16.4 cannot read one, and an iPhone on it would not start the app at all)
    for (const raw of String(text).replace(/(\d),(?=\d)/g, '$1\u0001').split(/\r?\n|;|,/).map((x) => x.replace(/\u0001/g, ','))) {
      let line = raw.trim();
      if (!line) continue;
      const head = /^([A-Za-z][^=:\d]{0,39}):$/.exec(line);
      if (head) { account = head[1].trim(); continue; }
      const long = /\blong(-term)?\b/i.test(line), rough = /\brough\b/i.test(line), pending = /\bpending\b/i.test(line);
      line = line.replace(/\blong(-term)?\b|\brough\b|\bpending\b/ig, ' ');
      // what was paid for it, for the tax a sale would cost: "paid 1800" (or "cost 1800")
      let paid = null;
      line = line.replace(/\b(?:paid|cost)\s*(?:€\s?)?(\d+(?:[.,]\d+)?)(?:\s?€|\s?eur(?:os?)?)?/i, (m, num) => { paid = parseFloat(num.replace(',', '.')); return ' '; });
      let times = null;
      line = line.replace(/\s(?:x\s?(\d(?:[.,]\d)?)|(\d(?:[.,]\d)?)\s?x)(?=\s|$)/i, (m, a, b) => { times = parseFloat(String(a || b).replace(',', '.')); return ' '; });
      // the amount: a number on its own, with or without a euro sign (tickers such as SEC0 are not numbers)
      let amount = null;
      line = line.replace(/(^|\s)(?:€\s?)?(\d+(?:[.,]\d+)?)(?:\s?€|\s?eur(?:os?)?)?(?=\s|$)/i, (m, pre, num) => { amount = parseFloat(num.replace(',', '.')); return pre + ' '; });
      const parts = line.split('=').map((x) => x.trim().toUpperCase()).filter(Boolean);
      const ticker = (parts[0] || '').split(/\s+/)[0];
      if (!ticker) continue;
      const rev = (window.SR_REVOLUT || []).find((r) => r.revolut_ticker === ticker);
      const lev = LEVERED[ticker], tracks = parts[1] ? parts[1].split(/\s+/)[0] : rev ? rev.us : lev ? lev.tracks : ticker;
      if (times == null && lev && lev.tracks === tracks) times = lev.times;
      const d = defaults.find((h) => h.ticker === ticker), known = d && d.tracks === tracks;
      const revName = d ? '' : rev ? rev.ucits_name : lev ? lev.name : '';
      out.push({
        ticker, name: d ? d.name : revName, tracks,
        match: rough ? 'rough' : known ? d.match : tracks === ticker ? 'same' : 'close',
        long_term: long, note: known ? d.note : '', amount: amount > 0 ? amount : null, paid: paid > 0 ? paid : null,
        account, pending, times: times > 0 && times !== 1 ? times : null,
      });
    }
    return out;
  }
  function setHoldings() { store.holdings = { status: 'ok', data: parseHoldings(config().holdings) }; }
  // the fixed 15-year study shipped with the app (the dashboard reads the same three files)
  function setStudy() {
    const S = window.SR_STUDY || {};
    for (const k of ['curve', 'rules', 'splits']) store['study_' + k] = { status: 'ok', data: S[k] || [] };
  }

  // ---- calculations ---------------------------------------------------------------
  function recompute() {
    for (const id of Object.keys(calcs)) delete store[id];
    let progress = true;
    while (progress) {
      progress = false;
      for (const [id, c] of Object.entries(calcs)) {
        if (store[id]) continue;
        const ins = c.inputs.map((i) => store[i]);
        if (ins.some((s) => !s)) continue;
        progress = true;
        if (ins.some((s) => s.status !== 'ok')) { store[id] = { status: 'error', data: [], message: 'An input did not load' }; continue; }
        try { store[id] = { status: 'ok', data: c.fn.apply(null, ins.map((s) => s.data)) }; }
        catch (e) { store[id] = { status: 'error', data: [], message: String((e && e.message) || e) }; if (window.console) console.error('calc ' + id, e); }
      }
    }
  }
  // Today's daily candle is still forming until the US close (pre-market included): drop it for close-based signals.
  function closedOnly(rows) {
    const now = new Date();
    const et = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
    const g = (t) => (et.find((p) => p.type === t) || {}).value;
    const today = `${g('year')}-${g('month')}-${g('day')}`, minutes = Number(g('hour')) * 60 + Number(g('minute'));
    const open = minutes < 16 * 60 + 15 && !['Sat', 'Sun'].includes(g('weekday'));
    return rows.map((list) => (open && list.length && list[list.length - 1].date === today ? list.slice(0, -1) : list));
  }
  function setDatasets(rowsBySym, meta, opts) {
    const close = opts && opts.closedOnly;
    const syms = DATASETS.map((d) => d[0]);
    const lists = syms.map((s) => rowsBySym[s] || []);
    const used = close ? closedOnly(lists) : lists;
    syms.forEach((s, i) => { store[s] = { status: 'ok', data: used[i] }; });
    if (!store.revolut) store.revolut = { status: 'ok', data: window.SR_REVOLUT || [] };
    if (!store.study_rules) setStudy();
    setHoldings();
    state.at = meta.at; state.source = meta.source;
    recompute();
  }

  // ---- refresh ----------------------------------------------------------------------
  let inflight = null;
  async function refresh(opts) {
    opts = opts || {};
    if (inflight) return inflight;
    inflight = (async () => {
      const cfg = config();
      const src = cfg.source === 'yahoo' ? 'yahoo' : 'etoro';
      if (src === 'etoro' && !(cfg.apiKey && cfg.userKey)) {
        state.error = { kind: 'keys', message: 'Add your eToro API keys in Settings, or switch to the no-key data source.' };
        emit();
        return false;
      }
      state.loading = true; state.error = null; emit(); const tRefresh = Date.now();
      const got = {}, errors = [], before = loadCache(), full = ls.get('sr.fullAt', {}) || {};
      const keptOf = (s) => { try { return before && before.source === 'etoro' && before.rows && before.rows[s] ? unpack(before.rows[s]) : null; } catch (e) { return null; } };
      await pool(DATASETS, 4, async ([sym, iid]) => {
        try {
          const rows = src === 'yahoo' ? await fetchYahoo(sym) : await fetchEtoro(sym, iid, cfg, keptOf(sym), full);
          if (!rows.length) throw new Error(sym + ': no candles');
          got[sym] = rows;
        } catch (e) { errors.push({ sym, status: e.status || 0, reason: e.reason || '', message: String(e.message || e) }); }
      });
      state.loading = false; if (src === 'etoro') ls.set('sr.fullAt', full); if (window.SRSpeed) window.SRSpeed.mark('refresh', Date.now() - tRefresh);
      if (!Object.keys(got).length) {
        const auth = errors.find((e) => e.status === 401 || e.status === 403);
        state.error = { kind: auth ? 'keys' : 'network', message: auth ? `eToro refused the API keys (${auth.status}${auth.reason ? ': ' + auth.reason : ''}). Check them in Settings, or use Test keys there.` : 'Could not reach ' + (src === 'yahoo' ? 'Yahoo Finance' : 'eToro') + ': ' + ((errors[0] && errors[0].message) || 'no connection') };
        emit();
        return false;
      }
      const cache = loadCache(), rows = {};
      for (const [s] of DATASETS) rows[s] = got[s] || (cache && cache.source === src && cache.rows && cache.rows[s] ? unpack(cache.rows[s]) : []);
      saveCache(src, rows);
      state.failed = errors.map((e) => e.sym);
      // an asset eToro has never sent history for (three refreshes in a row, nothing kept) stops being a daily warning: it is shown on the holding itself
      const nd = ls.get('sr.nodata', {}) || {};
      for (const k of Object.keys(got)) delete nd[k];
      for (const e of errors) if (!(rows[e.sym] && rows[e.sym].length)) nd[e.sym] = (nd[e.sym] || 0) + 1;
      ls.set('sr.nodata', nd);
      const warn = state.failed.filter((x) => (rows[x] && rows[x].length) || (nd[x] || 0) < 3);
      if (warn.length) state.error = { kind: 'partial', n: warn.length, names: warn, message: `${warn.length} of ${DATASETS.length} assets didn't update (${warn.join(', ')}); showing the last data for them.` };
      setDatasets(rows, { at: Date.now(), source: src }, { closedOnly: !!opts.closedOnly });
      emit();
      return true;
    })();
    try { return await inflight; } finally { inflight = null; }
  }
  function boot() {
    store.revolut = { status: 'ok', data: window.SR_REVOLUT || [] };
    setStudy();
    setHoldings();
    const cache = loadCache();
    if (cache && cache.rows) {
      const rows = {};
      for (const [s] of DATASETS) rows[s] = unpack(cache.rows[s] || []);
      setDatasets(rows, { at: cache.at, source: cache.source });
    }
    emit();
    return cache;
  }
  function isStale() { const c = loadCache(); return !c || Date.now() - c.at > STALE_MS || c.source !== (config().source === 'yahoo' ? 'yahoo' : 'etoro'); }

  // ---- what the background check compares ---------------------------------------------
  // ---- swing trades in bear markets (tested 2000-2026 on daily data): buy after a very sharp drop (RSI-2 below 5 at
  // the close) while the fund is below its 200-day average; sell at the first close above the 5-day average, or after
  // 10 trading days. Only on the funds where this held up in both halves of the test (broad, tech-heavy markets).
  const SWING = [['SMH', 'SEC0', 'Semiconductors'], ['QQQ', 'SXRV', 'Nasdaq-100'], ['XLK', 'ZPDT', 'Technology'], ['XLY', 'ZPDD', 'Consumer discretionary'],
    ['XLF', 'ZPDF', 'Financials'], ['SPY', 'VUAA', 'S&P 500'], ['XLP', 'ZPDS', 'Consumer staples']];
  function swingOf(rows) {
    if (!rows || rows.length < 230) return null;
    const c = rows.map((r) => r.close), n = c.length;
    let up = 0, dn = 0, inn = false, entry = null, days = 0, last = null;
    const sma = (k, i) => { let x = 0; for (let j = i - k + 1; j <= i; j++) x += c[j]; return x / k; };
    for (let i = 1; i < n; i++) {
      const d = c[i] - c[i - 1];
      up = i === 1 ? Math.max(d, 0) : 0.5 * up + 0.5 * Math.max(d, 0); dn = i === 1 ? Math.max(-d, 0) : 0.5 * dn + 0.5 * Math.max(-d, 0);
      if (i < 200) continue;
      const rsi2 = dn === 0 ? 100 : 100 - 100 / (1 + up / dn), bear = c[i] < sma(200, i);
      let ev = null;
      if (inn) { days++; if (!bear || c[i] > sma(5, i) || days >= 10) { inn = false; ev = { type: 'sell', date: rows[i].date, price: c[i], gain: c[i] / entry.price - 1 }; } }
      else if (bear && rsi2 < 5) { inn = true; days = 0; entry = { date: rows[i].date, price: c[i] }; ev = { type: 'buy', date: rows[i].date, price: c[i], rsi2 }; }
      if (i === n - 1) last = { rsi2, bear, ev };
    }
    const L = n - 1, sma4 = (c[L] + c[L - 1] + c[L - 2] + c[L - 3]) / 4;
    return {
      date: rows[L].date, close: c[L], rsi2: last.rsi2, bear: last.bear, sma200: sma(200, L), inTrade: inn, entry: inn ? entry : null, days: inn ? days : 0,
      signal: last.ev, // an entry or exit decided at the latest close: act at the next open
      buyBelow: !inn && last.bear ? Math.min(c[L], c[L] + dn - 19 * up) : null, // a close below this gives RSI-2 < 5
      sellAbove: inn ? sma4 : null, // a close above this is above the 5-day average
    };
  }
  // the plan's semis trend on Friday closes: OUT when a weekly close is >15% below the 52-week high; back IN when it is again within 15% of that high and above the 30-week average
  function trendOf(rows) {
    if (!rows || rows.length < 300) return null;
    const wk = [], key = (d) => { const t = Date.parse(d + 'T00:00:00Z'); return t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5; };
    for (const r of rows) { const k = key(r.date); if (wk.length && wk[wk.length - 1].k === k) wk[wk.length - 1] = { k, date: r.date, close: r.close }; else wk.push({ k, date: r.date, close: r.close }); }
    const last = rows[rows.length - 1], lastDow = new Date(Date.parse(last.date + 'T00:00:00Z')).getUTCDay();
    if (lastDow !== 5 && wk.length) wk.pop(); // the current week is not finished
    if (wk.length < 60) return null;
    let inn = true, since = wk[51].date;
    for (let i = 51; i < wk.length; i++) {
      let hi = 0, sm = 0; for (let j = i - 51; j <= i; j++) hi = Math.max(hi, wk[j].close); for (let j = i - 29; j <= i; j++) sm += wk[j].close; sm /= 30;
      const c = wk[i].close;
      const next = c >= 0.85 * hi && (inn || c > sm);
      if (next !== inn) { inn = next; since = wk[i].date; }
    }
    return { inn, since, date: wk[wk.length - 1].date, close: wk[wk.length - 1].close };
  }
  function swing() {
    return SWING.map(([us, t, name]) => { const d = store[us]; const s = d && d.status === 'ok' ? swingOf(d.data) : null; return s ? { us, t, name, ...s } : null; }).filter(Boolean);
  }
  // fresh buy signals that passed the history test, on what you hold (ta.js is loaded in the app and in the background check)
  function taSignals() {
    const TA = window.SRTA, st = ((window.SR_TASTATS || {}).model || {})['1D'];
    if (!TA || !TA.mtrades || !st) return [];
    const out = [], seen = new Set();
    for (const h of (store.holdings && store.holdings.data) || []) {
      const d = store[h.tracks]; if (!d || d.status !== 'ok' || seen.has(h.tracks) || !d.data || d.data.length < 262) continue;
      seen.add(h.tracks);
      for (const x of TA.mtrades(d.data)) if (x.t === d.data.length - 1) out.push({ sym: h.tracks, t: h.ticker, id: 'model', date: x.date, win: (x.strong && st.strong ? st.strong : st.buy).win, base: st.buy.base, name: x.strong ? 'strong buy signal' : 'buy signal' });
    }
    return out;
  }
  // ---- signal alerts on chosen assets ----------------------------------------------------------
  // cfg.alerts = [{ id, sym, name, f: ['1D', '4H'] }]: the assets and candle sizes the user asked to be told about.
  // The hourly background check reads their closed candles, replays the app's own entries (ta.js trades) and reports a
  // signal the first time its candle is seen. "seen" (kept with the last summary) is the last candle examined per alert.
  const ALERT_IV = { '30m': ['ThirtyMinutes', 1800], '1H': ['OneHour', 3600], '4H': ['FourHours', 14400], '1D': ['OneDay', 86400], '1W': ['OneWeek', 604800] };
  const px = (x) => (x >= 1000 ? x.toFixed(0) : x >= 10 ? x.toFixed(2) : String(+x.toPrecision(4)));
  function alertText(x) {
    const pc = (v) => (v >= 0 ? '+' : '−') + (Math.abs(v) * 100).toFixed(1) + '%';
    if (x.kind === 'exit') return `EXIT ${x.sym} · ${x.f}: ${x.how === 'target' ? 'target reached' : x.how === 'stop' ? 'stop hit' : '20 candles passed'} at ${px(x.ex)} (${pc(x.ex / x.en - 1)} from the buy at ${px(x.en)}).`;
    return `BUY ${x.sym} · ${x.f}${x.strong ? ' · strong signal' : ''}. Buy at the next open (about ${px(x.en)}) · stop ${px(x.stop)} · target ${px(x.target)}.` + (x.win != null ? ` Signals like this worked ${Math.round(x.win * 100)}% in the test; any ${x.f === '1D' ? 'day' : 'candle'} ${Math.round(x.base * 100)}%.` : x.weak ? ` Not reliable on ${x.f} candles in the test.` : '');
  }
  async function alertCheck(seen, now) {
    const cfg = config(), TA = window.SRTA, MS = (window.SR_TASTATS || {}).model || {}, out = { seen: {}, events: [] };
    if (!TA || !TA.mtrades || !Array.isArray(cfg.alerts) || !(cfg.apiKey && cfg.userKey)) return out;
    now = now || Date.now(); seen = seen || {};
    for (const a of cfg.alerts.slice(0, 20)) for (const f of (Array.isArray(a.f) && a.f.length ? a.f : ['1D']).slice(0, 5)) {
      const iv = ALERT_IV[f], key = a.id + '|' + f; if (!iv || !a.id) continue;
      if (seen[key] != null) out.seen[key] = seen[key];   // kept if this read fails
      try {
        const r = await etoroSend(`https://public-api.etoro.com/api/v1/market-data/instruments/${a.id}/history/candles/desc/${iv[0]}/600`, etoroHeaders(cfg.apiKey, cfg.userKey), 1);
        if (r.status !== 200) continue;
        let rows = ((((JSON.parse(r.body).candles || [{}])[0] || {}).candles) || []).map((c) => ({ t: Date.parse(c.fromDate), date: String(c.fromDate).slice(0, 10), open: c.open, high: c.high, low: c.low, close: c.close }))
          .filter((c) => c.t > 0 && c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0).sort((x, y) => x.t - y.t);
        if (window.SRSplits) rows = SRSplits.mend(rows, SRSplits.of(a.id), iv[1]).rows.slice();
        while (rows.length && rows[rows.length - 1].t + iv[1] * 1000 > now) rows.pop();   // the candle still forming is not read
        if (rows.length < 262) continue;   // the model needs a year of candles of this size
        const n = rows.length, lastT = rows[n - 1].t, since = seen[key] != null ? seen[key] : rows[n - 2].t;   // a new alert starts with the last closed candle only
        out.seen[key] = lastT;
        const st = MS[f], sym = a.sym || String(a.id);
        for (const x of TA.mtrades(rows)) {
          const band = st && st.ok ? (x.strong && st.strong ? st.strong : st.buy) : null;
          if (rows[x.t].t > since && x.t >= n - 3 && x.estEn != null) out.events.push({ kind: 'buy', id: a.id, sym, f, side: 1, strong: !!x.strong, at: rows[x.t].t, en: x.i != null ? x.en : x.estEn, stop: x.i != null ? x.stop : x.estStop, target: x.i != null ? x.target : x.estTarget, win: band ? band.win : null, base: band ? band.base : null, weak: !!(st && !st.ok) });
          if (x.j != null && rows[x.j].t > since && x.j >= n - 3) out.events.push({ kind: 'exit', id: a.id, sym, f, at: rows[x.j].t, how: x.how, en: x.en, ex: x.ex });   // the sell side of a buy: its target, its stop or its time limit
        }
      } catch (e) { /* the next check reads it again */ }
    }
    return out;
  }
  // an alert is one asset on one candle size: switched on or off from the asset's page
  function hasAlert(id, f) { return (config().alerts || []).some((a) => a.id === id && (a.f || ['1D']).includes(f)); }
  function toggleAlert(inst, f) {
    const cfg = config(), L = Array.isArray(cfg.alerts) ? cfg.alerts.map((a) => ({ ...a, f: (a.f || ['1D']).slice() })) : [], a = L.find((x) => x.id === inst.id);
    let on;
    if (a && a.f.includes(f)) { a.f = a.f.filter((x) => x !== f); on = false; } else if (a) { a.f.push(f); on = true; } else { L.push({ id: inst.id, sym: inst.symbol, name: inst.name || '', f: [f] }); on = true; }
    saveConfig({ ...cfg, alerts: L.filter((x) => x.f.length) });
    return on;
  }
  function summarize() {
    const M = (store.metrics && store.metrics.data) || [], RU = (store.rule && store.rule.data) || [];
    const etfs = {};
    for (const m of M) etfs[m.symbol] = { name: m.name, group: m.group, phase: m.phase, close: m.close, exit: m.exit, entry: m.entry, exit_hit: !!m.exit_hit, entry_hit: !!m.entry_hit };
    const spy = M.find((m) => m.symbol === 'SPY') || {};
    const G = (store.regime && store.regime.data && store.regime.data[0]) || null, P = (store.portfolio && store.portfolio.data) || [];
    return {
      asof: spy.date || null, at: Date.now(), rule: { friday: (RU.find((r) => r.last_friday) || {}).last_friday || null, picks: RU.filter((r) => r.pick).map((r) => r.symbol).sort() }, etfs,
      regime: G ? { label: G.label, stance: G.stance } : null,
      holdings: P.map((h) => ({ ticker: h.ticker, tracks: h.tracks, verdict: h.verdict, into: h.into || null })),
      trend: store.SMH && store.SMH.status === 'ok' ? trendOf(store.SMH.data) : null,
      ta: taSignals(),
      swing: swing().map((x) => ({ us: x.us, t: x.t, date: x.date, inTrade: x.inTrade, sig: x.signal ? x.signal.type : null, price: x.close, rsi2: x.rsi2, gain: x.signal && x.signal.gain })),
    };
  }
  const TRANSITIONS = {
    'Leading>Weakening': 'losing momentum', 'Weakening>Lagging': 'rolled over', 'Lagging>Improving': 'turning up', 'Improving>Leading': 'now leading',
    'Weakening>Leading': 're-accelerating', 'Improving>Lagging': 'turn failed', 'Leading>Lagging': 'broke down', 'Lagging>Leading': 'snapped back',
  };
  function diff(prev, cur, cfg) {
    const ev = [], f2 = (v) => (v == null ? '—' : Number(v).toFixed(2));
    if (!prev || !prev.etfs) return ev;
    // a new Friday whose picks differ from the previous Friday's: time to move a quarter of the rotating money
    if (cfg.notifyGo !== false && cur.rule && prev.rule && cur.rule.friday && prev.rule.friday && cur.rule.friday !== prev.rule.friday) {
      const was = prev.rule.picks || [], now = cur.rule.picks || [];
      const ins = now.filter((s) => !was.includes(s)), outs = was.filter((s) => !now.includes(s));
      if (ins.length || outs.length) ev.push(`Rotation rule, Friday ${cur.rule.friday}: ${outs.length ? 'overheated, move to cash: ' + outs.join(', ') : ''}${outs.length && ins.length ? '; ' : ''}${ins.length ? 'cooled down, buy back: ' + ins.join(', ') : ''}.`);
    }
    if (cfg.notifyPhase !== false) {
      for (const [s, e] of Object.entries(cur.etfs)) {
        const p = prev.etfs[s];
        if (!p || !p.phase || !e.phase || p.phase === e.phase || e.group === 'Market') continue;
        const tag = TRANSITIONS[p.phase + '>' + e.phase];
        if (tag) ev.push(`${s} ${e.name}: ${p.phase} → ${e.phase} (${tag})`);
      }
    }
    if (cfg.notifyRegime !== false && cur.regime && prev.regime && cur.regime.label !== prev.regime.label) {
      ev.push(`Market regime: ${prev.regime.label} → ${cur.regime.label}. ${cur.regime.stance}`);
    }
    if (cfg.notifyGo !== false && cur.trend && prev.trend && cur.trend.inn !== prev.trend.inn && cur.trend.date !== prev.trend.date) {
      ev.push(cur.trend.inn ? `Semis back IN trend (SMH closed the week at ${f2(cur.trend.close)}): buy SEC0 with the cash waiting for semis.` : `Semis OUT of trend (SMH closed the week 15% below its high): sell SEC0, keep that money in cash for swing trades.`);
    }
    if (cfg.notifySwing !== false && cur.ta) {
      const old = new Set((prev.ta || []).map((x) => x.sym + x.id + x.date));
      for (const x of cur.ta) if (!old.has(x.sym + x.id + x.date)) ev.push(`Buy signal on ${x.t}${x.t !== x.sym ? ' (' + x.sym + ')' : ''}: ${x.name}. Signals like this worked ${Math.round(x.win * 100)}% in the test; buying on any day, ${Math.round((x.base || 0.54) * 100)}%.`);
    }
    if (cfg.notifySwing !== false && cur.swing) {
      const held = new Set((cur.holdings || []).flatMap((h) => [h.ticker, h.tracks]));
      for (const x of cur.swing) {
        const p = (prev.swing || []).find((y) => y.us === x.us);
        if (!x.sig || (p && p.date === x.date)) continue; // only a signal from a new close
        if (x.sig === 'sell' && !held.has(x.t) && !held.has(x.us)) continue; // a sell only matters if you hold it
        if (x.sig === 'buy') ev.push(`Swing BUY ${x.t}: ${x.us} dropped sharply (RSI-2 ${Math.round(x.rsi2)}). Buy at the open; sell at the first close above its 5-day average.`);
        else ev.push(`Swing SELL ${x.t}: ${x.us} closed above its 5-day average${x.gain != null ? ` (trade ${(x.gain >= 0 ? '+' : '') + (x.gain * 100).toFixed(1)}%)` : ''}. Sell at the open.`);
      }
    }
    if (cfg.notifyHoldings !== false && cur.holdings && prev.holdings) {
      for (const h of cur.holdings) {
        const p = prev.holdings.find((x) => x.ticker === h.ticker);
        if (!p || !p.verdict || !h.verdict || p.verdict === h.verdict || h.verdict === 'No data' || p.verdict === 'No data') continue;
        ev.push(`Your ${h.ticker}: ${p.verdict} → ${h.verdict}${h.into ? ` (rotate into ${h.into})` : ''}`);
      }
    }
    if (cfg.notifyAlerts !== false && Array.isArray(cur.al)) for (const x of cur.al) ev.push(alertText(x));   // already limited to candles not seen before
    if (cfg.notifyWatch !== false) {
      const watch = String(cfg.watch || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
      for (const s of watch) {
        const e = cur.etfs[s], p = prev.etfs[s];
        if (!e || !p) continue;
        if (e.exit_hit && !p.exit_hit) ev.push(`${s} ${e.name}: closed below its exit ${f2(e.exit)}`);
        if (e.entry_hit && !p.entry_hit) ev.push(`${s} ${e.name}: closed above its entry ${f2(e.entry)}`);
      }
    }
    return ev;
  }

  // ---- drawing --------------------------------------------------------------------------
  function safe(fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }
  let queued = false;
  function render() {
    if (headless() || typeof document === 'undefined') return;
    if (queued) return;
    queued = true;
    const run = () => { queued = false; renderNow(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
  }
  let startMarked = false;
  function renderNow() {
    onDataFns.forEach((fn) => safe(fn));
    for (const [name, fn] of Object.entries(draws)) {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { if (!el.closest('[hidden]')) safe(() => fn(el)); });
    }
    if (!startMarked && DATASETS.some(([s]) => store[s] && store[s].status === 'ok') && window.SRSpeed && window.performance) { startMarked = true; window.SRSpeed.mark('start', performance.now()); }   // from the app's opening to its first screen with data
  }
  function emit() { listeners.forEach((fn) => safe(() => fn(state))); render(); }

  window.dash = {
    loader: (id, o) => { loaders[id] = o; },
    calc: (id, o) => { calcs[id] = o; },
    draw: (name, fn) => { draws[name] = fn; },
    onData: (fn) => { onDataFns.push(fn); },
    data: (id) => store[id] || { status: state.error && state.error.kind === 'keys' ? 'connect' : state.error ? 'error' : 'loading', data: [], message: state.error ? state.error.message : '' },
    params: () => Object.assign({}, params),
    setParams: (p) => {
      for (const [k, v] of Object.entries(p || {})) { if (v == null) delete params[k]; else params[k] = v; }
      ls.set('sr.params', params);
      render();
    },
    resetParams: () => { params = Object.assign({}, DEFAULT_PARAMS); ls.set('sr.params', params); render(); },
    colors: ['var(--sr-c1)', 'var(--sr-c2)', 'var(--sr-c3)', 'var(--sr-c4)', 'var(--sr-c5)', 'var(--sr-c6)', 'var(--sr-c7)', 'var(--sr-c8)'],
    setLink: () => {},
    refresh: () => refresh(),
  };
  // eToro allows 120 market-data reads a minute per user key (measured: its answers say "120;w=60"), all devices together (phone, Mac, background check). Every eToro read goes
  // through one queue: at most 4 at a time. A read is sent only while this device has sent fewer than its ceiling in the last
  // minute: 48 for the world board and the preloading (prio 0), 60 for the once-a-day extras (prio 1), 92 for the fund history
  // the app is built on (prio 1.5), 57 for what the screen is waiting for (prio 2: quotes, the asset opened, search). So the
  // fund history always completes and the screen keeps room. A 429 answer pauses the queue (4, 8, 16, 32 s) and the same
  // request is sent again: a chart waits instead of failing.
  const EQ = { q: [], run: 0, sent: [], pauseUntil: 0, strikes: 0, strikeAt: 0, timer: null, log: [] };
  // Build 174 (Matteo, 29 Nov 2026: "Sometimes the search is not fast"): the search's reads are prio 2.45, ahead of the chart of the asset
  // just left (2.4), with the same four reads a minute kept for them.
  // Build 151 (Matteo, 26 Nov 2026: "sometimes it takes too long to load"): the chart of the asset the user has just opened is
  // prio 2.4. It goes before every other read of the screen (only the account's own reading, 2.5, is ahead), and four reads a
  // minute are kept for it alone (116), so a busy first minute after launch does not make the chart wait for the window to turn.
  const CAP_SCREEN = 112, CAP_OPEN = 116;
  function etoroSend(url, headers, prio) {
    return new Promise((resolve) => { EQ.q.push({ url, headers, prio: prio == null ? 2 : prio, tries: 0, resolve, queuedAt: Date.now() }); pump(); });
  }
  function pump() {
    clearTimeout(EQ.timer); EQ.timer = null;
    while (EQ.q.length && EQ.run < 4) {
      const now = Date.now(); EQ.sent = EQ.sent.filter((t) => now - t < 60000);
      let k = 0; for (let i = 1; i < EQ.q.length; i++) if (EQ.q[i].prio > EQ.q[k].prio) k = i;   // what the screen waits for first, then in order of arrival
      const cap = EQ.q[k].prio >= 2.4 && EQ.q[k].prio < 2.5 ? CAP_OPEN : EQ.q[k].prio >= 2 ? CAP_SCREEN : EQ.q[k].prio >= 1.5 ? 92 : EQ.q[k].prio >= 1 ? 60 : 48, wait = Math.max(EQ.pauseUntil - now, EQ.sent.length >= cap ? 60000 - (now - EQ.sent[EQ.sent.length - cap]) + 30 : 0);
      if (wait > 0) { EQ.timer = setTimeout(pump, Math.min(wait, 4000)); return; }
      const job = EQ.q.splice(k, 1)[0]; job.sentAt = now;
      EQ.run++; EQ.sent.push(now);
      httpGet(job.url, job.headers).then((r) => {
        EQ.run--;
        const t = Date.now();
        if (r.status === 429 && job.tries < (job.prio >= 1 ? 5 : 2)) {
          job.tries++;
          if (job.sentAt >= EQ.strikeAt) { EQ.strikes = Math.min(EQ.strikes + 1, 4); EQ.strikeAt = t; EQ.pauseUntil = t + 4000 * Math.pow(2, EQ.strikes - 1); }   // one strike per burst, not per request
          EQ.q.push(job);
        } else if ((r.status === 0 || r.status >= 500) && job.prio >= 2 && job.prio < 2.5 && job.tries < 2) { job.tries++; setTimeout(() => { EQ.q.push(job); pump(); }, 1200 * job.tries); }   // a lost connection or a server error: two more tries (not for the account's reading, prio 2.5: it is read again 5 s later anyway)
        else { if (r.status === 200) EQ.strikes = 0; EQ.log.push({ at: t, ms: t - job.sentAt, wait: job.sentAt - job.queuedAt, status: r.status, prio: job.prio }); if (EQ.log.length > 400) EQ.log.splice(0, 100); job.resolve(r); }   // for Settings > Speed on this phone
        pump();
      });
    }
  }
  // a queued background read the screen now waits for: it moves up to the screen's priority. (Until build 150 this compared the END of
  // the address with a path that stops before the candle count, so it never matched: an asset being preloaded when the user opened
  // it stayed at the back of the queue.)
  const etoroBoost = (path, to) => { const p = to || 2; for (const j of EQ.q) if (j.url.includes(path) && j.prio < p) j.prio = p; pump(); };
  // for the screens: how long the queue is paused by eToro's limit (seconds) and how many reads are waiting
  const etoroState = () => { const now = Date.now(), sent = EQ.sent.filter((t) => now - t < 60000), capWait = sent.length >= CAP_SCREEN ? 60000 - (now - sent[sent.length - CAP_SCREEN]) : 0; return { wait: Math.max(0, Math.ceil(Math.max(EQ.pauseUntil - now, capWait) / 1000)), queued: EQ.q.length, lastMinute: sent.length }; };
  // eToro reads for the live layer (prices, search, intraday candles) with the keys saved in Settings
  async function etoroGet(path, prio) {
    const cfg = config();
    if (!(cfg.apiKey && cfg.userKey)) return { status: 0, body: '', reason: 'no keys' };
    return etoroSend('https://public-api.etoro.com' + path, etoroHeaders(cfg.apiKey, cfg.userKey), prio);
  }
  // a redraw (live prices every few seconds) keeps the page where you are: the section keeps its height while it is rebuilt, and
  // the page's scroll position is put back if the rebuild moved it
  function renderDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    const se = document.scrollingElement || document.documentElement, y = se ? se.scrollTop : 0;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      const h = y > 0 ? el.offsetHeight : 0; if (h) el.style.minHeight = h + 'px';
      safe(() => fn(el));
      if (h) el.style.minHeight = '';
    });
    if (se && y > 0 && Math.abs(se.scrollTop - y) > 1) se.scrollTop = y;
    // ...and once more on the next frames, for web views that move it a moment later (unless you scrolled meanwhile)
    if (se && y > 0 && typeof requestAnimationFrame === 'function') { const u0 = userMoved; const back = () => { if (userMoved === u0 && Math.abs(se.scrollTop - y) > 1) se.scrollTop = y; }; requestAnimationFrame(() => { back(); setTimeout(back, 120); }); }
  }
  let userMoved = 0;   // the last time you touched, scrolled or typed: a scroll after that is yours, not a redraw's
  if (typeof window.addEventListener === 'function') ['touchstart', 'touchmove', 'wheel', 'keydown', 'pointerdown'].forEach((t) => window.addEventListener(t, () => { userMoved = Date.now(); }, { passive: true, capture: true }));
  function applyConfig() { setHoldings(); recompute(); emit(); } // after settings arrive from another device
  const idOf = (sym) => (DATASETS.find((d) => d[0] === sym) || [])[1] || null;
  // Draws replace some sections every few seconds; keep disclosure state by section.
  const openSections = new Map();
  function disclosure(box, id, label, description) {
    const d = document.createElement('details'), h = document.createElement('summary');
    d.className = 'sr-disclosure'; d.dataset.section = id;
    h.appendChild(document.createTextNode(label));
    if (description) { const note = document.createElement('small'); note.textContent = description; h.appendChild(note); }
    d.appendChild(h); d.open = openSections.get(id) === true;
    h.addEventListener('click', (event) => {
      event.preventDefault();
      d.open = !d.open;
      openSections.set(id, d.open);
    });
    return box.appendChild(d);
  }

  window.SRApp = { webGet: (url, headers) => httpGet(url, headers), etoroLog: () => EQ.log.slice(), DATASETS, state, config, disclosure, swing, swingOf, trendOf, saveConfig, refresh, boot, isStale, render, renderDraw, summarize, diff, alertCheck, alertText, hasAlert, toggleAlert, parseYahoo, parseHoldings, setHoldings, testKeys, reasonOf, cleanKey, etoroGet, etoroState, etoroBoost, idOf, request, applyConfig, onChange: (fn) => listeners.push(fn), _store: store };
})();
