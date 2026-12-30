// Jarvis's door: look only (build 206; Matteo, 28 Dec 2026: "Is also Jarvis able to show me something inside the app, in case I need to explore something
// specific?"). A command opens a page, an asset or a sheet, and that is all it can do: nothing here places an order, changes a setting or a key, types or
// shares. What both sides hold to: sync repository, show/AGREEMENT.md. It comes in two ways:
//  - the Mac program: gainview://show?c=<the command, URL-encoded JSON> (window.appShow), answered in the program's defaults (`shown_last`);
//  - the file show/<phone|mac>.json in Matteo's private repository, read with his own GitHub key while the app is on screen (never by the iPhone, no key);
//    the answer goes to show/<phone|mac>-shown.json. An answer holds names (page, asset, part), never an amount.
// A web page could call the link too, so a command is only a wish to look: every word of it must be one this file knows, `say` is shown as plain text after
// "Jarvis:", 80 characters at most. A command older than two minutes, or already done, is ignored (`sr.doneShow`, NEW KEY).
// The words below are the catalogue Jarvis reads: tools/catalogue.js writes show/catalogue.json from them at every build, and ui_test opens every example.
(function () {
  'use strict';
  const PLACES = {   // the names app.js knows (DEST)
    today: ['Today', 'today, home, first page', 'oggi, pagina iniziale'], holdings: ['Your holdings', 'portfolio, holdings, my shares, my money', 'portafoglio, le mie azioni, posizioni'],
    taxes: ['Taxes', 'taxes, what I owe', 'tasse, quanto devo'], screener: ['Markets, the list', 'markets, screener, buy signals, all assets', 'mercati, lista, segnali di acquisto'],
    rankings: ['Rankings', 'rankings, best ranked, top companies', 'classifiche, i migliori'], sectors: ['Sectors', 'sectors, rotation', 'settori, rotazione'], labs: ['Paper portfolios', 'labs, paper portfolios, strategies under test', 'laboratorio, portafogli di prova'],
    demo: ['The demo account', 'demo account, demo trades', 'conto demo, operazioni demo'], progress: ['Progress of the demo', 'progress, how the demo is doing', 'progressi del demo'], log: ['Reviews', 'log, reviews, what was changed', 'diario, revisioni'],
  };
  const PARTS = {   // of an asset's page (live.js)
    signal: ['Signal', 'signal, buy or sell signal', 'segnale', 'Signal'], book: ['Order book (coins)', 'order book, depth', 'book, ordini', 'Book'], value: ['Fair value, P/E', 'fair value, is it cheap, P/E', 'valore, è cara, P/E', 'Value'],
    about: ['About the company', 'about, company, sector, dividends, targets', 'azienda, settore, dividendi', 'About'], analysis: ['Chart analysis', 'analysis, patterns, supports', 'analisi, figure, supporti', 'Analysis'], figures: ['Figures', 'figures, statistics', 'dati, statistiche', 'Figures'],
  };
  const PERIODS = { '1D': ['today', 'oggi'], '1W': ['one week', 'una settimana'], '1M': ['one month', 'un mese'], '3M': ['three months', 'tre mesi'], '6M': ['six months', 'sei mesi'], YTD: ['this year', 'da inizio anno'], '1Y': ['one year', 'un anno'], '3Y': ['three years', 'tre anni'], '5Y': ['five years', 'cinque anni'], Max: ['all its history', 'tutta la storia'] };
  const CANDLES = { '5m': ['5-minute candles', 'candele da 5 minuti'], '15m': ['15-minute candles', 'candele da 15 minuti'], '30m': ['30-minute candles', 'candele da 30 minuti'], '1H': ['hourly candles', 'candele orarie'], '4H': ['4-hour candles', 'candele da 4 ore'], '1D': ['daily candles', 'candele giornaliere'], '1W': ['weekly candles', 'candele settimanali'], '1M': ['monthly candles', 'candele mensili'] };
  const SHEETS = {   // name: [plain name, English words, Italian words, what else it takes]
    gareth: ['Gareth and his team', 'Gareth, Verified Investing, his ideas, what he said today', 'Gareth, le sue idee, cosa ha detto oggi', 'part: ideas, markets, learn or videos; asset: the idea or the market to open'], holding: ['One of your holdings', 'my position in, how much I have of', 'la mia posizione in, quanto ho di', 'asset: the ticker you hold'],
    card: ['An asset in short', 'quick look at an asset', 'uno sguardo veloce', 'asset'], shiller: ['Shiller P/E', 'Shiller P/E, is the market expensive', 'Shiller, il mercato è caro', 'asset (none: the US market)'], assistant: ['The app’s assistant', 'assistant, is the app working', 'assistente, l’app funziona', ''],
    room: ['How often normal moves alone hit a stop', 'is the stop too tight, how much does it usually move in two weeks', 'lo stop è troppo stretto, quanto si muove di solito in due settimane', 'asset (an idea with a stop, a holding, or any asset)'], stops: ['How often is a stop hit by chance: holdings, all sectors, one sector or a kind of asset', 'how often is a stop hit, by sector', 'quante volte si tocca uno stop, per settore', 'part: yours, sectors, or one of technology, finance, energy, health, industry, consumer, staples, utilities, materials, real estate, communication, funds, crypto, commodities, indices, currencies'],
    map3d: ['The 3D map of stops: of a sector, a kind of asset, or one asset', '3D map, volatility map, 3D map of technology, 3D map of Nvidia', 'mappa 3D, mappa della volatilità, mappa 3D della tecnologia', 'part: the same as for stops; or asset: any asset, for its own map'],
    bets: ['Same bets', 'same bets, am I diversified', 'scommesse uguali, sono diversificato', ''], fall: ['If it falls', 'how much could I lose, worst fall', 'quanto potrei perdere', ''], sold: ['After you sold', 'what my sales did next', 'dopo che ho venduto', ''],
  };
  const GPART = { ideas: 'ideas', markets: 'market', learn: 'learn', videos: 'videos' };
  const RPART = { yours: 'yours', holdings: 'yours', sectors: 'sectors', technology: 's:Information Technology', finance: 's:Financials', energy: 's:Energy', health: 's:Healthcare', industry: 's:Industrials', consumer: 's:Consumer Discretionary', staples: 's:Consumer Staples', utilities: 's:Utilities', materials: 's:Materials', 'real estate': 's:Real Estate', communication: 's:Communication Services', funds: 'ETF', crypto: 'Crypto', commodities: 'Commodity', indices: 'Indices', currencies: 'Forex' }, isMap = (k) => k === 'stops' || k === 'map3d';
  const text = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

  // a command as this file understands it, or why not. Nothing is opened here
  function read(c, now) {
    if (typeof c === 'string') { if (c.length > 2000) return { no: 'too long' }; try { c = JSON.parse(c); } catch (e) { return { no: 'not readable' }; } }
    if (!c || typeof c !== 'object' || Array.isArray(c)) return { no: 'not a command' };
    const id = text(c.id, 60), at = typeof c.at === 'number' ? (c.at < 1e12 ? c.at * 1000 : c.at) : Date.parse(c.at || ''), o = { id, at, say: text(c.say, 80), place: text(c.place, 20).toLowerCase(), asset: text(c.asset, 24).toUpperCase(), part: text(c.part, 20).toLowerCase(), view: text(c.view, 24) };
    if (!id) return { no: 'no id' }; if (!(at > 0)) return { ...o, no: 'no time' }; if (now - at > 12e4) return { ...o, no: 'older than two minutes', old: true }; if (at - now > 6e4) return { ...o, no: 'from the future: check the clock' };
    const v = o.view, k = v.toLowerCase(); o.sheet = SHEETS[k] ? k : ''; o.where = k === 'where'; const m = /^candles[- :]?(.*)$/i.exec(v), pick = (T, x) => Object.keys(T).find((q) => q === x) || Object.keys(T).find((q) => q.toLowerCase() === x.toLowerCase());
    if (m) { o.candles = m[1] ? pick(CANDLES, m[1]) : '1D'; if (!o.candles) return { ...o, no: `no candles of ${text(m[1], 10)}` }; } else if (v && !o.sheet && !o.where) { o.period = pick(PERIODS, v); if (!o.period) return { ...o, no: `“${text(v, 24)}” is not a view of the app` }; }
    if (o.place && !PLACES[o.place]) return { ...o, no: `“${o.place}” is not a page of the app` };
    if (o.part && !(o.sheet === 'gareth' ? GPART[o.part] : isMap(o.sheet) ? RPART[o.part] : PARTS[o.part])) return { ...o, no: `“${o.part}” is not a part of it` };
    if ((o.period || o.candles || (o.part && o.sheet !== 'gareth' && !isMap(o.sheet))) && !o.asset) return { ...o, no: 'which asset?' }; if (['holding', 'card', 'room'].includes(o.sheet) && !o.asset) return { ...o, no: 'which asset?' };
    if (!o.place && !o.asset && !o.sheet && !o.where) return { ...o, no: 'nothing to show' };
    return o;
  }
  function catalogue(build) {
    const row = (kind, T, ex) => Object.entries(T).map(([k, v]) => ({ [kind]: k, name: v[0], en: v[1], it: v[2], ...(kind === 'view' && v[3] ? { takes: v[3] } : {}), example: ex(k) }));
    return { build, how: 'Send {"id","at","place","asset","part","view","say"}: see AGREEMENT.md. Every example here is opened by the tests of each build.',
      places: row('place', PLACES, (k) => ({ place: k })), assetParts: row('part', PARTS, (k) => ({ asset: k === 'book' ? 'BTC' : 'NVDA', part: k })),
      periods: Object.entries(PERIODS).map(([k, v]) => ({ view: k, name: 'The price as a line, ' + v[0], en: v[0], it: v[1], example: { asset: 'NVDA', view: k } })), candles: Object.entries(CANDLES).map(([k, v]) => ({ view: 'candles-' + k, name: v[0], en: v[0], it: v[1], example: { asset: 'NVDA', view: 'candles-' + k } })),
      sheets: row('view', SHEETS, (k) => (k === 'gareth' ? { view: 'gareth', part: 'ideas', asset: 'SNDK' } : k === 'holding' ? { view: 'holding', asset: 'MSTR' } : k === 'card' || k === 'shiller' || k === 'room' ? { view: k, asset: 'NVDA' } : isMap(k) ? { view: k, part: 'energy' } : { view: k })),
      ask: { view: 'where', name: 'Only answers with what is on screen, opens nothing', example: { view: 'where' } }, assets: 'Any symbol eToro has: NVDA, ISP.MI, BTC, GOLD, SPY.' };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { read, catalogue }; return; }

  // ---- opening it ----
  const DONE = 'sr.doneShow', N = () => window.Native, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, wait = (ms) => new Promise((q) => setTimeout(q, ms));
  const done = () => { try { return JSON.parse(localStorage.getItem(DONE)) || []; } catch (e) { return []; } }, mark = (id) => { try { localStorage.setItem(DONE, JSON.stringify([id, ...done().filter((x) => x !== id)].slice(0, 40))); } catch (e) { /* this time only */ } };
  const kind = () => { try { return { android: 'phone', mac: 'mac' }[JSON.parse(N().appInfo() || '{}').platform] || ''; } catch (e) { return ''; } };
  async function assetOf(sym) {
    const U = sym.replace(/\.US$/, ''), I = window.SRScreen && window.SRScreen.index ? window.SRScreen.index() : [], h = I.find((r) => r.s.toUpperCase() === U) || I.find((r) => r.s.toUpperCase().split('.')[0] === U); if (h) return { id: h.id, symbol: h.s, name: h.n, exchange: '', type: h.cls };
    const id = SRApp.idOf(U); if (id) return { id, symbol: U, name: '', exchange: '' };
    const L = await window.SRLive.search(U).catch(() => []), x = L.find((r) => String(r.symbol).toUpperCase() === U) || L.find((r) => String(r.symbol).toUpperCase().split('.')[0] === U); return x ? { id: x.id, symbol: x.symbol, name: x.name, exchange: x.exchange || '', type: x.type } : null;
  }
  function clear() { for (let i = 0; i < 6 && document.querySelector('.g-sheet-back, #sc-sheet, #settings:not([hidden])'); i++) window.appBack(); if (window.SRLive.isOpen()) window.SRLive.close(); }
  // Jarvis's look changes nothing he chose: line or candles, the period, the candle's size and the part of the page are his again on the next asset he opens
  const HIS = ['sr.avMode', 'sr.qrange', 'sr.frame', 'sr.cper'];
  function look1(o) { const L = window.localStorage, was = HIS.map((k) => L.getItem(k)); window.SRLive.show({ ...o, look: true }); HIS.forEach((k, i) => { try { if (was[i] == null) L.removeItem(k); else L.setItem(k, was[i]); } catch (e) { /* kept as shown */ } }); }
  let bar = null, barT = 0;
  function say(t) { clearTimeout(barT); if (bar) bar.remove(); bar = null; if (!t) return; bar = el('button', 'jv-bar'); bar.type = 'button'; bar.setAttribute('role', 'status'); bar.append(el('b', '', 'Jarvis:'), document.createTextNode(' ' + t)); bar.addEventListener('click', () => say('')); document.body.appendChild(bar); barT = setTimeout(() => say(''), 9000); }
  const SAID = { 'vi-sheet': 'gareth', 'cp-sheet': 'shiller', 'as-sheet': 'assistant', 'bt-sheet': 'bets', 'map-sheet': 'stops', asset: 'card' };   // the sheets of place.js by the names of the catalogue
  const names = () => { const w = window.SRPlace.where(), a = (w.asset && w.asset.inst) || (w.side && w.side.inst), s = w.asset || w.side; return { place: w.place, ...(a ? { asset: a.symbol, part: String(s.part || '').toLowerCase(), view: s.mode === 'detail' ? 'candles-' + s.frame : s.range } : {}), ...(w.sheet ? { sheet: (w.sheet.k === 'map-sheet' && w.sheet.s && w.sheet.s.view === '3d') || (w.sheet.k === 'room-sheet' && w.sheet.s && w.sheet.s.cube) ? 'map3d' : SAID[w.sheet.k] || w.sheet.k.replace(/-sheet$/, ''), ...(w.sheet.k === 'map-sheet' && w.sheet.s && w.sheet.s.g ? { part: Object.keys(RPART).find((k) => RPART[k] === w.sheet.s.g) } : {}), ...(w.sheet.s && w.sheet.s.t ? { open: w.sheet.s.t } : w.sheet.s && w.sheet.s.symbol ? { open: w.sheet.s.symbol } : w.sheet.k === 'asset' ? { open: ((window.SRScreen.all().find((x) => +x.id === +w.sheet.s.id) || {}).sym) || '' } : {}), ...(w.sheet.s && w.sheet.s.seg ? { sheetPart: w.sheet.s.seg } : {}), ...(w.sheet.s && w.sheet.s.open ? { open: w.sheet.s.open } : w.sheet.k === 'room-sheet' && w.sheet.s ? { open: w.sheet.s.sym } : {}) } : {}) }; };
  async function run(c) {
    const o = read(c, Date.now()); if (!o.id || done().includes(o.id)) return null; if (o.old) return null; const ans = (ok, why) => ({ id: o.id, ok, ...(why ? { why } : {}), at: Date.now(), on: names() });
    mark(o.id); if (o.no) return ans(false, o.no); if (o.where) return ans(true);
    while (/^(typing|drawing)$/.test(window.SRPlace.busy(0))) { if (Date.now() - o.at > 12e4) return ans(false, 'he was filling a field or drawing'); await wait(700); }   // never over something half done
    let inst = null; if (o.asset && !['gareth', 'holding'].includes(o.sheet)) { inst = await assetOf(o.asset); if (!inst && o.sheet !== 'room' && o.sheet !== 'map3d') return ans(false, `“${o.asset}” was not found on eToro`); }
    const V = window.SRVi; if (o.sheet === 'gareth') { await V.load(); if (!V.data()) return ans(false, 'no summary of Gareth on this device: it needs the GitHub key'); } else if (o.sheet === 'room' || isMap(o.sheet)) await V.load();
    clear(); if (o.place) window.appGo(o.place); let ok = true, why = '';
    if (o.sheet === 'gareth') { V.open(null, GPART[o.part] || 'ideas'); if (o.asset && !V.point(o.asset)) { ok = false; why = `nothing on ${o.asset} in that part today`; } }
    else if (o.sheet === 'holding') { if (!o.place) window.appGo('holdings'); if (!window.SRGuide.openSheetOf(o.asset)) { ok = false; why = `${o.asset} is not among the holdings`; } }
    else if (o.sheet === 'card') { const r = window.SRScreen.all().find((x) => +x.id === +inst.id); if (r) window.SRScreen.sheet(r); else look1({ inst }); }
    else if (o.sheet === 'shiller') window.SRCape.open(inst); else if (o.sheet === 'assistant') window.SRAssist.open(); else if (isMap(o.sheet) && !(o.sheet === 'map3d' && o.asset)) window.SRRoomMap.map(null, RPART[o.part], o.sheet === 'map3d' ? '3d' : o.part ? 'list' : ''); else if (o.sheet === 'room' || o.sheet === 'map3d') { if (!window.SRRoom.openFor(o.asset, inst, { cube: o.sheet === 'map3d' })) { ok = false; why = `“${o.asset}” was not found`; } else { for (let i = 0; i < 40 && !document.querySelector('.room-sheet'); i++) await wait(250); if (!document.querySelector('.room-sheet')) { ok = false; why = 'its daily history could not be read: try again in a minute'; } } } else if (o.sheet === 'bets') window.SRBets.open(window.SRGuide.holdings()); else if (o.sheet === 'fall') window.SRChecks.openFall(window.SRGuide.holdings()); else if (o.sheet === 'sold') window.SRChecks.openSold();
    else if (inst) look1({ inst, part: o.part ? PARTS[o.part][3] : undefined, mode: o.candles ? 'detail' : o.period ? 'quick' : undefined, range: o.period, frame: o.candles });
    say(o.say); await wait(600); if (['bets', 'fall', 'sold'].includes(o.sheet) && !document.querySelector('.g-sheet-back')) { ok = false; why = 'its figures are not ready yet: try again in a minute'; }
    return ans(ok, why);
  }
  // one at a time, in the order they came
  let chain = Promise.resolve(); const push = (c, reply) => { chain = chain.then(() => run(c)).then((a) => { if (a && reply) return reply(a); return null; }).catch(() => null); return chain; };
  window.appShow = (c) => { push(c, (a) => { if (N() && N().shown) N().shown(JSON.stringify(a)); else if (key() && window.SRSync && window.SRSync.putFile) window.SRSync.putFile(`show/${kind()}-shown.json`, a, 'Shown on the ' + kind() + ' [skip ci]').catch(() => null); }); };   // the phone (1.0.78) has no such place: its answer goes where the file's answers go

  // ---- the file, on the phone and the Mac: asked with "only if it changed since": an unchanged file costs nothing of GitHub's allowance ----
  const API = 'https://api.github.com/repos/mdt996/sector-rotation-sync/contents/show/', key = () => String(SRApp.config().syncToken || '').replace(/\s+/g, ''); let since = '', asked = 0, busy = false, off = 0;
  async function look(force) {
    const k = kind(), t = key(); if (!k || !t || busy || document.hidden || !SRApp.request || Date.now() < off) return; const calm = window.SRPlace.busy(6e5) === ''; if (!force && Date.now() - asked < (k === 'mac' ? 15e3 : calm ? 20e3 : 5e3)) return;
    busy = true; asked = Date.now(); const stamp = new Date(Date.now() - 5000).toUTCString();
    try {
      const r = await SRApp.request('GET', API + k + '.json', { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28', ...(since ? { 'If-Modified-Since': since } : {}) });
      if (r.status === 200) { since = stamp; push(r.body, (a) => (window.SRSync.putFile ? window.SRSync.putFile(`show/${k}-shown.json`, a, 'Shown on the ' + k + ' [skip ci]').catch(() => null) : null)); }
      else if (r.status === 304 || r.status === 404) since = since || ''; else off = Date.now() + 6e4;   // no line, or a refusal: again in a minute
    } catch (e) { off = Date.now() + 6e4; } busy = false;
  }
  setInterval(look, 1000);
  window.SRDoor = { run, read, catalogue, names, say, _look: look, _kind: kind };
})();
