// The watchdog behind the assistant (Matteo, 27 Dec 2026: "constantly check that the app is correctly performing, that is live and correct in
// live problems"). While the app is open it looks every 20 seconds at what the app depends on, repairs what a device can repair, and says plainly
// what it cannot. What stays broken goes, once in six hours at most, to health/<device>.json in the private sync repository, where Claude's
// daily review reads it: technical words only, never a key, a holding or an amount. It never touches orders, keys or settings.
(function () {
  'use strict';
  const MIN = 60e3, HOUR = 3600e3, KEY = 'sr.watch', EVERY = 20e3;
  let S = { log: [], sent: 0, sentKey: '' }; try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* starts empty */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; } };
  const ago = (ms) => { const m = Math.max(0, ms) / MIN; return m < 1 ? `${Math.max(1, Math.round(m * 60))} s` : m < 90 ? `${Math.round(m)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };
  const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

  // ---- the parts of the app that failed: every error the screens throw ----
  const errs = [];
  function failed(msg, src) { const m = cut(msg, 160); if (!m || /ResizeObserver loop|^Script error\.?$|Load failed|Failed to fetch|NetworkError|AbortError/i.test(m)) return; const l = errs[errs.length - 1]; if (l && l.msg === m && Date.now() - l.at < 5 * MIN) { l.n++; l.at = Date.now(); return; } errs.push({ at: Date.now(), msg: m, src: cut(src, 80), n: 1 }); if (errs.length > 30) errs.shift(); }
  if (window.addEventListener) {
    window.addEventListener('error', (e) => { if (e && e.message) failed(e.message, `${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`); });
    window.addEventListener('unhandledrejection', (e) => { const r = e && e.reason; failed((r && r.message) || r, r && r.stack ? String(r.stack).split('\n')[1] : ''); });
  }

  // ---- what is so now, as plain facts (each read alone: one that cannot be read is null) ----
  const audit = { at: 0, off: [], n: 0 };
  function facts() {
    const g = (f) => { try { const v = f(); return v === undefined ? null : v; } catch (e) { return null; } }, now = Date.now(), L = window.SRLive, X = window.SRScreen, F = { now };
    F.online = g(() => navigator.onLine) !== false;
    F.keys = g(() => { const c = SRApp.config(); return !!(c.apiKey && c.userKey); });
    const log = g(() => SRApp.etoroLog()) || [], m5 = log.filter((x) => now - x.at < 5 * MIN), last = log[log.length - 1];
    F.refused = m5.filter((x) => x.status === 401 || x.status === 403).length > 1 && !!last && (last.status === 401 || last.status === 403);
    F.stream = g(() => !!L.streamState().ok);
    const H = g(() => window.SRGuide.holdings()) || [], own = H.filter((h) => h.ticker !== 'CASH' && h.value > 0);
    const ids = own.map((h) => g(() => L.liveOf(h))).filter((x) => x && x.id), open = ids.filter((x) => g(() => L.marketOpen(x.id)) === true);
    F.open = open.length; F.priceAt = open.reduce((a, x) => Math.max(a, (g(() => L.quotes.get(x.id).got)) || 0), 0) || null;
    F.held = own.length; F.dead = own.filter((h) => !h.live).map((h) => h.ticker);
    F.gap = g(() => gaps(own, SRApp.config().trades || []));
    F.audit = { at: audit.at, off: audit.off.slice(), n: audit.n };
    F.scanAt = g(() => Date.parse(X.scanMade())) || null; F.vm = g(() => X.vmSilent()) || 0;
    F.sync = g(() => window.SRSync.info());
    F.build = g(() => JSON.parse(window.Native.updateInfo() || '{}').active) || null; F.ready = !!g(() => document.getElementById('update-bar'));
    F.errs = errs.filter((e) => now - e.at < 30 * MIN).map((e) => ({ at: e.at, msg: e.msg, src: e.src, n: e.n }));
    F.store = save();
    F.calEnd = g(() => { const E = window.SRChecks._ev.list; return E && E.length ? Math.max(...E.map((x) => x[0])) : null; });
    return F;
  }
  // shares and funds held with no purchase among the trades, and trades still open on what is no longer held: a trade is missing, or the list is old
  function gaps(own, T) {
    const q = new Map(); for (const t of T) if (t && t.src === 'invest' && !t.cfd && t.q > 0) q.set(t.s, (q.get(t.s) || 0) + (t.side === 'S' ? -t.q : t.q)); if (!q.size) return null;
    const coin = (h) => !!(window.SRLive && SRLive.isCoin && SRLive.isCoin(h) && h.tracks === h.ticker), names = new Set(own.filter((h) => !coin(h)).map((h) => h.ticker)), left = [...q].filter(([, n]) => n > 1e-4).map(([s]) => s);
    return { bought: [...names].filter((s) => !((q.get(s) || 0) > 1e-4)), sold: left.filter((s) => !names.has(s)) };
  }

  // ---- the judgement: facts in, one line per thing out (ok: true, false, or null: nothing to say here). No clock and no screen: see the test ----
  function judge(F) {
    const out = [], add = (id, name, ok, say, more) => out.push(Object.assign({ id, name, ok, say }, more || {})), when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    if (!F.online) add('net', 'Connection', false, 'No internet on this device.', { you: true, hard: true });
    if (!F.keys) add('keys', 'eToro', null, 'No eToro keys on this device.'); else if (F.refused) add('keys', 'eToro', false, 'eToro refuses the keys: check them in Settings.', { you: true, hard: true });
    if (F.keys && F.online && !F.refused) {
      const age = F.priceAt ? F.now - F.priceAt : null;
      if (!F.open) add('prices', 'Live prices', true, 'Markets closed: the last prices are shown.');
      else if (age == null || age > 100e3) add('prices', 'Live prices', false, age == null ? 'No price has arrived yet.' : `No new price for ${ago(age)}.`, { fix: 'prices', hard: true });
      else add('prices', 'Live prices', true, `Live: the last one ${ago(age)} ago${F.stream ? '' : ', read every few seconds'}.`);
      if (F.audit && F.audit.at) { const o = F.audit.off; if (o.length) add('right', 'Prices correct', false, `${o[0][0]} was ${o[0][1].toFixed(1)}% away from eToro's own price.`, { fix: 'prices', hard: true }); else add('right', 'Prices correct', true, `${F.audit.n} compared with eToro ${ago(F.now - F.audit.at)} ago: the same.`); }
    }
    if (F.gap && (F.gap.bought.length || F.gap.sold.length)) { const p = [F.gap.sold.length ? `sale of ${F.gap.sold.slice(0, 3).join(', ')}` : '', F.gap.bought.length ? `purchase of ${F.gap.bought.slice(0, 3).join(', ')}` : ''].filter(Boolean).join('; '); add('trades', 'Your trades', false, `Missing: ${p}.`, { you: true }); }
    else if (F.gap) add('trades', 'Your trades', true, 'They match what you hold.');
    if (F.held && F.dead.length) add('list', 'Your holdings', F.open && F.dead.length > F.held / 2 ? false : null, `No live price for ${cut(F.dead.slice(0, 3).join(', '), 30)}${F.dead.length > 3 ? ` and ${F.dead.length - 3} more` : ''}.`, F.dead.length > F.held / 2 ? { fix: 'prices' } : {});
    else if (F.held) add('list', 'Your holdings', true, `All ${F.held} have a live price.`);
    if (F.scanAt) { const age = F.now - F.scanAt; add('scan', 'Nightly scan', age < 54 * HOUR, age < 54 * HOUR ? `Of ${when(F.scanAt)}.` : `Old: of ${when(F.scanAt)}.`, { fix: 'scan' }); }
    if (F.sync && F.sync.on) {
      if (F.vm) add('vm', 'The VM', false, `Silent for ${ago(F.vm * MIN)}.`, { claude: true }); else add('vm', 'The VM', true, 'It writes on time.');
      const bad = F.sync.err || (F.sync.at && F.now - F.sync.at > 25 * MIN); add('sync', 'Sync', !bad, bad ? cut(F.sync.err || `Not done for ${ago(F.now - F.sync.at)}.`, 78) : F.sync.at ? `Done ${ago(F.now - F.sync.at)} ago.` : 'Starting.', { fix: 'sync' });
    } else if (F.sync) add('sync', 'Sync', null, 'Not set up on this device.');
    if (F.errs.length) { const e = F.errs[F.errs.length - 1]; add('errors', 'The screens', false, cut(`A part failed: ${e.msg}`, 78), { fix: 'redraw', hard: true, claude: true }); } else add('errors', 'The screens', true, 'No part has failed.');
    if (F.build) add('app', 'The app', true, F.ready ? `Build ${F.build}; a newer one is ready, tap Reload.` : `Build ${F.build}.`);
    if (!F.store) add('store', 'Memory', false, 'This device keeps nothing: its storage is full or blocked.', { you: true });
    if (F.calEnd && F.calEnd - F.now < 21 * 24 * HOUR) add('dates', 'Announcement dates', false, 'The calendar is running out.', { claude: true });
    return out;
  }
  const level = (R) => (R.some((r) => r.ok === false && r.hard) ? 'bad' : R.some((r) => r.ok === false) ? 'warn' : 'ok');

  // ---- the repairs a device can make ----
  const FIX = {
    prices: () => { SRLive.poll(true); if (audit.off.length) audit.at = 0; }, scan: () => window.SRScreen.loadWide(true), sync: () => window.SRSync.pull(),
    redraw: () => SRApp.render(),
  }, DID = { prices: 'asked eToro again for every price', scan: 'read the scan again', sync: 'synced again', redraw: 'drew the screens again' };
  // three prices of what you hold, as eToro gives them on a separate request, against those on the screen: every five minutes
  let auditing = false;
  async function compare() {
    if (auditing || Date.now() - audit.at < 5 * MIN) return; auditing = true;
    try {
      const L = window.SRLive, H = window.SRGuide.holdings().filter((h) => h.live && h.ticker !== 'CASH'), T = [];
      for (const h of H.sort((a, b) => b.value - a.value)) { const x = L.liveOf(h); if (x && x.id && L.marketOpen(x.id) === true && !T.some((t) => t[1] === +x.id)) T.push([h.ticker, +x.id]); if (T.length === 3) break; }
      if (!T.length) { audit.at = 0; return; }
      const r = await SRApp.etoroGet('/api/v1/market-data/instruments/rates?instrumentIds=' + T.map((t) => t[1]).join(','), 1); if (!r || r.status !== 200) return;
      const by = new Map((JSON.parse(r.body).rates || []).map((q) => [+q.instrumentID, q.bid > 0 && q.ask > 0 ? (q.bid + q.ask) / 2 : q.lastExecution])), off = []; let n = 0;
      for (const [s, id] of T) { const a = L.quotes.get(id), b = by.get(id); if (!a || !(a.price > 0) || !(b > 0)) continue; n++; const d = 100 * Math.abs(a.price / b - 1); if (d > 1) off.push([s, d]); }
      if (n) { audit.at = Date.now(); audit.off = off; audit.n = n; }
    } catch (e) { /* asked again at the next round */ } finally { auditing = false; }
  }

  // ---- the round ----
  const st = new Map(), subs = new Set(); let R = [], at = 0;   // st: what is broken: since when, how often seen, how many repairs, when the last one was
  const note = (id, what, say) => { S.log.push({ at: Date.now(), id, what, say: cut(say, 120) }); if (S.log.length > 40) S.log.splice(0, S.log.length - 40); };
  function round(F) {
    F = F || facts(); R = judge(F); at = F.now;
    for (const r of R) {
      const b = st.get(r.id);
      if (r.ok !== false) { if (b) { if (b.said) note(r.id, b.tries ? 'fixed' : 'over', b.tries ? `${r.name}: ${DID[r.fix || b.fix]}. It works again.` : `${r.name}: back to normal.`); st.delete(r.id); } continue; }
      const x = b || { since: F.now, seen: 0, tries: 0, tried: 0, said: false, fix: r.fix }; x.seen++; x.say = r.say; x.claude = !!r.claude || !!r.fix; x.you = !!r.you; st.set(r.id, x);
      if (x.seen === 2 && !x.said) { x.said = true; note(r.id, 'broke', `${r.name}: ${r.say}`); }   // seen twice in a row: not a hiccup
      if (r.fix && x.seen >= 2 && x.tries < 5 && F.now - x.tried > MIN * Math.pow(2, x.tries) / 2) { x.tries++; x.tried = F.now; try { const p = FIX[r.fix](); if (p && p.catch) p.catch(() => {}); } catch (e) { failed(e.message, 'repair ' + r.fix); } }
    }
    for (const id of [...st.keys()]) if (!R.some((r) => r.id === id)) st.delete(id);
    report(F); for (const f of [...subs]) { try { f(R); } catch (e) { subs.delete(f); } }
    return R;
  }
  // what stays broken after two repairs (or needs the code changed) goes to Claude's daily review
  let sending = false;
  async function report(F) {
    const P = [...st].filter(([, x]) => x.claude && !x.you && x.said && (x.tries >= 2 || !x.fix) && F.now - x.since > 10 * MIN || (x.said && x.fix === 'redraw')), key = P.map(([id, x]) => id + ':' + x.say.replace(/\d+/g, '#')).join('|');
    if (sending || !window.SRSync || !window.SRSync.canWrite || !window.SRSync.canWrite() || !F.online) return;
    if (key ? key === S.sentKey && F.now - S.sent < 24 * HOUR || F.now - S.sent < 6 * HOUR : !S.sentKey) return;   // nothing new, or already said that all is well
    if (!key && F.now - S.sent < 10 * MIN) return;
    sending = true; let dev = 'phone'; try { const p = JSON.parse(window.Native.appInfo() || '{}').platform; dev = p === 'mac' ? 'mac' : p === 'web' ? 'iphone' : 'phone'; } catch (e) { /* the phone */ }
    try { const r = await window.SRSync.putFile(`health/${dev}.json`, { v: 1, at: new Date(F.now).toISOString(), device: dev, build: F.build, ok: !key, problems: P.map(([id, x]) => ({ id, say: x.say, since: new Date(x.since).toISOString(), repairs: x.tries })), errors: errs.slice(-6).map((e) => ({ at: new Date(e.at).toISOString(), msg: e.msg, src: e.src, n: e.n })) }, 'Health of the ' + dev);
      if (r && r.ok) { S.sent = F.now; S.sentKey = key; save(); } } catch (e) { /* at the next round */ } finally { sending = false; }
  }
  const visible = () => typeof document !== 'undefined' && !document.hidden;
  function start() { setTimeout(() => { if (visible()) round(); }, 12e3); setInterval(() => { if (!visible()) return; compare(); round(); }, EVERY); }
  if (typeof document !== 'undefined' && document.addEventListener) start();
  window.SRWatch = { judge, level, gaps, facts, round, compare, now: () => ({ R, at, level: level(R) }), log: () => S.log.slice(), errors: () => errs.slice(), onChange: (f) => { subs.add(f); return () => subs.delete(f); }, _st: st, _S: () => S, _audit: audit, _failed: failed };
})();
