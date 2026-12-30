// App chrome: status line, error banner, refresh button and the settings sheet.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const native = () => (typeof window.Native !== 'undefined' ? window.Native : null);
  const N = native(); // the app's bridge (null in a plain browser), used by the update code below
  const fmtTime = (ms) => (ms ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
  const fmtDay = (d) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—');
  const sheet = $('settings');

  let showPartial = false;
  function status() {
    const st = SRApp.state;
    $('btn-refresh').classList.toggle('spin', !!st.loading);
    const S = dash.data('settings'), asof = S.status === 'ok' && S.data[0] ? S.data[0].asof : null;
    const s = $('app-status');
    if (st.loading) s.textContent = 'Refreshing…';
    else if (st.at) s.textContent = `${st.source === 'yahoo' ? 'Yahoo' : 'eToro'} · closes to ${fmtDay(asof)}`;
    else s.textContent = 'No data yet';
    s.title = st.at ? `Last refresh: ${fmtTime(st.at)}` : '';
    const b = $('app-banner');
    // a few assets that did not update is a note, not an alarm (the audit of 24 Nov 2026: a banner on every tab took a line of
    // every screen): the header says how many, a tap shows which
    const partial = !!(st.error && !st.loading && st.error.kind === 'partial');
    s.classList.toggle('is-warn', partial); s.onclick = partial ? () => { showPartial = !showPartial; status(); } : null; s.setAttribute('role', partial ? 'button' : 'status'); s.tabIndex = partial ? 0 : -1;
    // the date and the count only: the source name would push the note out of a phone's header
    // build 220 (30 Dec 2026, the session on the Mac took the date for the two that had not updated): the date is the S&P 500's last daily close, and one or
    // two that did not update are named; three or more, or no room for the names, are counted and named on a tap
    if (partial) { const E = st.error, L = E.names || [], n = E.n || L.length || parseInt(E.message, 10) || 1, day = asof ? fmtDay(asof) : '', short = asof ? new Date(asof + 'T00:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '', who = L.length && L.length < 3 ? `${L.join(', ')} not updated` : '';
      const T = [...(who ? [`Closes to ${day} · ${who}`, `Closes to ${short} · ${who}`, `${short} · ${who}`].filter(() => asof) : []), `${asof ? 'Closes to ' + day : 'Last data'} · ${n} not updated`]; for (const t of T) { s.textContent = t; if (s.scrollWidth <= s.clientWidth + 1) break; }
      s.setAttribute('aria-expanded', String(showPartial)); s.title = 'Tap to see which. ' + (s.title || ''); }
    if (st.error && !st.loading && (!partial || showPartial)) {
      b.hidden = false;
      $('app-banner-text').textContent = st.error.message + (partial && asof ? ` The date is the S&P 500’s last close: ${fmtDay(asof)}.` : '');
      $('app-banner-action').hidden = !(st.error.kind === 'keys' || st.error.kind === 'network');
      b.classList.toggle('is-info', st.error.kind === 'partial');
    } else b.hidden = true;
  }
  SRApp.onChange(status); window.appStatus = status;

  function selectedSource() {
    const r = document.querySelector('input[name="source"]:checked');
    return r ? r.value : 'etoro';
  }
  function toggleKeys() { $('keys').hidden = selectedSource() !== 'etoro'; }
  // eToro keys: count the characters and spot keys pasted the wrong way round (the User key is the long one)
  function keyHints() {
    const a = SRApp.cleanKey($('cfg-api').value), u = SRApp.cleanKey($('cfg-user').value);
    $('api-count').textContent = a ? `${a.length} characters` : '';
    $('user-count').textContent = u ? `${u.length} characters` : '';
    $('keys-swap').hidden = !(a && u && a.length > u.length);
  }
  function swapKeys() { const a = $('cfg-api').value; $('cfg-api').value = $('cfg-user').value; $('cfg-user').value = a; keyHints(); }
  function fill() {
    const c = SRApp.config();
    document.querySelectorAll('input[name="source"]').forEach((r) => { r.checked = r.value === c.source; });
    $('cfg-api').value = c.apiKey || '';
    $('cfg-user').value = c.userKey || '';
    $('cfg-notify').checked = c.notify !== false;
    $('cfg-go').checked = c.notifyGo !== false;
    $('cfg-phase').checked = c.notifyPhase !== false;
    $('cfg-watchon').checked = c.notifyWatch !== false;
    $('cfg-watch').value = c.watch || '';
    $('cfg-regime').checked = c.notifyRegime !== false;
    $('cfg-holdon').checked = c.notifyHoldings !== false;
    $('cfg-alerton').checked = c.notifyAlerts !== false;
    { const L = Array.isArray(c.alerts) ? c.alerts : [], box = $('cfg-alertlist'); box.replaceChildren();   // the alerts set on asset pages, each removable here
      if (!L.length) box.textContent = 'No alert set. Open an asset and tap "Alert me" above its chart.';
      for (const a of L) { const b = document.createElement('button'); b.type = 'button'; b.className = 'cfg-alert'; b.textContent = `${a.sym} · ${(a.f || ['1D']).join(', ')}  ✕`; b.title = 'Remove this alert';
        b.addEventListener('click', () => { const cur = SRApp.config(); SRApp.saveConfig({ ...cur, alerts: (cur.alerts || []).filter((x) => x.id !== a.id) }); b.remove(); if (window.SRSync && window.SRSync.pushSoon) window.SRSync.pushSoon(); }); box.appendChild(b); } }
    $('cfg-holdings').value = c.holdings || ''; filledHoldings = c.holdings || '';
    $('cfg-sync').value = c.syncToken || '';
    if (window.SRSync) window.SRSync.showStatus();
    $('cfg-holdings').placeholder = (window.SR_HOLDINGS || []).map((h) => h.ticker + (h.tracks !== h.ticker ? ' = ' + h.tracks : '') + (h.long_term ? ' long' : '')).join('\n');
    toggleKeys();
    keyHints();
    const N = native();
    $('notify-perm').hidden = !N || !N.notificationsAllowed || N.notificationsAllowed();
    $('notify-test').hidden = !N;
    let last = null;
    try { last = JSON.parse((N && N.lastBackgroundRun && N.lastBackgroundRun()) || 'null'); } catch (e) { last = null; }
    $('bg-status').textContent = last
      ? `Last background check: ${new Date(last.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}${last.ok ? '' : ' (failed: check the data source)'}`
      : 'The first background check runs within the hour after setup.';
    let info = {};
    try { info = JSON.parse((N && N.appInfo && N.appInfo()) || '{}'); } catch (e) { info = {}; }
    $('app-version').textContent = info.version ? 'Version ' + info.version : '';
    $('alerts-block').hidden = info.platform === 'mac' || info.platform === 'web'; // background alerts are the Android phone's
    showUpdateInfo();
  }
  // screens and logic update themselves from the public repository; this line says which copy is running
  function showUpdateInfo(msg) {
    let u = {};
    try { u = JSON.parse((N && N.updateInfo && N.updateInfo()) || '{}'); } catch (e) { u = {}; }
    const when = u.last && u.last.at ? new Date(u.last.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;
    const parts = [];
    if (u.active) parts.push(`Screens build ${u.active}${u.downloaded ? ' (updated automatically)' : ''}`);
    if (msg) parts.push(msg);
    else if (when) parts.push(`last checked ${when}: ${u.last.message}`);
    if (u.needs_app_update) parts.push('a newer app version is needed for the next update: download it from sector-rotation.mdt996.workers.dev/get and install it over this one');
    $('update-status').textContent = parts.join(' · ');
  }
  window.appUpdateResult = (build, message) => {
    showUpdateInfo(build > 0 ? `updated to build ${build}` : message);
    if (build > 0) offerReload(build);
  };
  // an iPhone or iPad: Safari zooms the whole page when a field with text under 16 px takes the focus, and does not zoom back
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) document.documentElement.classList.add('is-ios');
  // The bars at the bottom (a new build to reload, the Mac app updating itself, what changed) share one stack: each has its own
  // line. Until build 123 each was fixed at the same place, so a second one covered the first (Matteo, 22 Nov 2026, on the Mac:
  // "I can see the reload button, after an update, hidden on the right": the update's failure lay over the Reload bar).
  function barStack() {
    let st = document.getElementById('bar-stack');
    if (!st) { st = document.createElement('div'); st.id = 'bar-stack'; st.className = 'bar-stack'; document.body.appendChild(st); }
    return st;
  }
  // a new build arrived while the app is open: at once during start-up, otherwise when he pauses
  function offerReload(build) {
    if (!N || !N.reloadPage) return;
    // build 205: no button any more: the page changes over by itself at the first quiet moment, and comes back where it was (place.js)
    if (window.SRPlace) window.SRPlace.arrive('screens', build, performance.now() - shownAt < 8000); else N.reloadPage();
    showUpdateInfo(`build ${build} is here: it changes over when you pause`);
  }
  window.appUpdated = (build) => offerReload(build);
  // the Mac app updating itself: it builds the new version in the background, then opens it by itself when he pauses (build 205: no Restart button)
  let nativeFailed = 0;   // the version whose failed update was already said, once a session
  window.appNativeUpdate = (state, code, msg) => {
    if (state === 'building') { showUpdateInfo(`updating the app to 1.0.${code} in the background…`); return; }
    if (state === 'ready') { showUpdateInfo(`app 1.0.${code} is ready: it opens when you pause`); if (window.SRPlace && N && N.relaunchApp) window.SRPlace.arrive('program', code); return; }
    if (window.SRPlace) window.SRPlace.pause(6 * 36e5);   // a check asked for by the page would build it again every five minutes
    if (nativeFailed === code) { showUpdateInfo(nativeFailText(msg)); return; } nativeFailed = code;
    let bar = document.getElementById('native-bar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'native-bar'; bar.className = 'update-bar';
      bar.innerHTML = '<span></span>';
      barStack().appendChild(bar);
    }
    const t = bar.querySelector('span'); t.textContent = nativeFailText(msg); setTimeout(() => bar.remove(), 20000);
    showUpdateInfo(t.textContent);
  };
  // why the Mac app could not build its new version, in plain words; the screens themselves are up to date either way
  function nativeFailText(msg) {
    if (/command not found: gh|gh tool was not found/.test(msg || '')) return 'The Mac app could not update itself: it did not find GitHub\'s gh tool. The screens are up to date. To update the app once by hand: in your home folder, sr-mac, mac, double-click "Update Mac app".';
    return `The Mac app could not update itself${msg ? ` (${msg})` : ''}. The screens are up to date; it tries again later.`;
  }
  let shownAt = 0, lastCheck = 0; // when the page was last opened or brought back; when updates were last checked
  // after an update, say once what changed (each build of the screens ships its own notes)
  function whatsNew() {
    const n = window.SR_NOTES;
    if (!n || !n.build || !n.text) return;
    let seen = 0;
    try { seen = Number(localStorage.getItem('sr.notesSeen') || 0); localStorage.setItem('sr.notesSeen', String(n.build)); } catch (e) { return; }
    if (seen >= n.build) return;
    const bar = document.createElement('div'); bar.className = 'update-bar notes-bar';
    bar.innerHTML = '<span></span><button class="btn" type="button">OK</button>';
    bar.querySelector('span').textContent = `New: ${n.text}`;
    bar.querySelector('button').addEventListener('click', () => bar.remove());
    barStack().appendChild(bar); setTimeout(() => bar.remove(), 9000);   // build 205: a few seconds, then it goes by itself
  }
  let filledHoldings = null;   // the holdings as the sheet showed them when it opened
  function openSettings(focus) {
    fill(); sheet.hidden = false; document.body.classList.add('sheet-open');
    const body = sheet.querySelector('.settings-body');
    body.scrollTop = 0;
    if (focus === 'data') $('settings-data').open = true;
    if (focus === 'acct' && $('settings-acct')) { $('settings-acct').open = true; $('settings-acct').scrollIntoView({ block: 'start' }); if (window.SRAccount) window.SRAccount.draw(); }
    if (focus === 'holdings') {
      $('settings-holdings').open = true;
      const t = $('cfg-holdings'); t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'center' });
    }
  }
  window.appOpenSettings = openSettings;
  // language and appearance, first in Settings (i18n.js keeps both and reloads the page on a change)
  (function () {
    const body = sheet.querySelector('.settings-body'), I = window.SRI18n, Th = window.SRTheme; if (!body || !I || !Th) return;
    const box = document.createElement('div'); box.className = 'set-look';
    const pick = (label, id, opts, val, on) => { const l = document.createElement('label'), sel = document.createElement('select'); sel.id = id; l.textContent = label; for (const [v, t] of opts) sel.appendChild(new Option(t, v)); sel.value = val; sel.addEventListener('change', () => on(sel.value)); l.appendChild(sel); box.appendChild(l); };
    pick(I.t('language'), 'cfg-lang', I.list.map((x) => [x[0], x[1]]), I.lang(), (v) => I.set(v));
    pick(I.t('appearance'), 'cfg-theme', [['dark', I.t('dark')], ['light', I.t('light')]], Th.get(), (v) => Th.set(v));
    body.prepend(box);
  })();
  function closeSettings() { sheet.hidden = true; document.body.classList.remove('sheet-open'); }
  function save() {
    const c = Object.assign(SRApp.config(), {
      source: selectedSource(),
      apiKey: SRApp.cleanKey($('cfg-api').value),
      userKey: SRApp.cleanKey($('cfg-user').value),
      notify: $('cfg-notify').checked,
      notifyGo: $('cfg-go').checked,
      notifyPhase: $('cfg-phase').checked,
      notifyWatch: $('cfg-watchon').checked,
      watch: $('cfg-watch').value,
      notifyRegime: $('cfg-regime').checked,
      notifyHoldings: $('cfg-holdon').checked,
      notifyAlerts: $('cfg-alerton').checked,
      // holdings not touched in this sheet stay as they are now: another device (or Revolut X) may have updated them while it was open
      holdings: $('cfg-holdings').value.trim() === String(filledHoldings || '').trim() ? SRApp.config().holdings : $('cfg-holdings').value.trim(),
    });
    const prevToken = SRApp.config().syncToken || '';
    c.syncToken = $('cfg-sync').value.replace(/\s+/g, '');
    SRApp.saveConfig(c);
    closeSettings();
    SRApp.refresh();
    if (window.SRSync) window.SRSync.afterSave(prevToken);
  }

  // Escape (on the Mac) does what the phone's back button does: closes the topmost sheet, menu or view
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (window.appBack && window.appBack()) e.preventDefault();
  });
  $('btn-refresh').addEventListener('click', () => SRApp.refresh());
  $('btn-settings').addEventListener('click', openSettings);
  $('btn-close').addEventListener('click', closeSettings);
  $('btn-save').addEventListener('click', save);
  $('app-banner-action').addEventListener('click', () => openSettings('data'));
  document.querySelectorAll('input[name="source"]').forEach((r) => r.addEventListener('change', toggleKeys));
  $('show-user').addEventListener('change', (e) => { $('cfg-user').type = e.target.checked ? 'text' : 'password'; });
  $('cfg-api').addEventListener('input', keyHints);
  $('cfg-user').addEventListener('input', keyHints);
  $('btn-swapkeys').addEventListener('click', swapKeys);
  $('btn-testkeys').addEventListener('click', async () => {
    const out = $('keys-result');
    out.className = 'hint'; out.textContent = 'Asking eToro…';
    const api = $('cfg-api').value, user = $('cfg-user').value;
    const r = await SRApp.testKeys(api, user);
    if (!r.ok && r.status === 401 && SRApp.cleanKey(api) && SRApp.cleanKey(user)) {
      // refused: try them the other way round, the usual mistake
      const s = await SRApp.testKeys(user, api);
      if (s.ok) { swapKeys(); out.className = 'hint ok'; out.textContent = 'The two keys were in each other\'s place: they are swapped now and eToro accepts them. Tap Save and refresh.'; return; }
    }
    out.className = 'hint ' + (r.ok ? 'ok' : 'bad');
    out.textContent = r.ok ? 'eToro accepted these keys. Tap Save and refresh.' : r.status ? `eToro answered ${r.status}${r.reason ? ': ' + r.reason : ''}` : `No answer from eToro${r.reason ? ': ' + r.reason : ''}`;
  });
  $('notify-perm').addEventListener('click', () => { const N = native(); if (N && N.requestNotificationPermission) N.requestNotificationPermission(); setTimeout(fill, 1500); });
  $('notify-test').addEventListener('click', () => { const N = native(); if (N && N.testNotification) N.testNotification(); });

  let t = null;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => SRApp.render(), 150); });
  window.appResume = () => {
    shownAt = performance.now();
    // look for newer screens when coming back to the app, at most every 2 minutes
    if (N && N.checkUpdates && Date.now() - lastCheck > 2 * 60 * 1000) { lastCheck = Date.now(); if (window.SRPlace) window.SRPlace.checked(); N.checkUpdates(); }
    if (sheet.hidden && SRApp.isStale()) SRApp.refresh();
  };
  // ---- tabs and sub-tabs: each block of the dashboard page belongs to one of them; only what's open is drawn ----
  // the reorganisation of 24 Nov 2026: 16 parts became 11, each label short enough for a 360 px phone; a part may hold several
  // blocks, shown in the page's order; "+" folds a block under its own title (a long table that most visits do not need)
  const TABS = {
    today: [['', ['today']]],
    portfolio: [['Holdings', ['pfolio', '+portfolio']], ['Taxes', ['ptax', 'petax']], ['Plan', ['plan']]],   // Plan: only where one is chosen (planOn)
    markets: [['Screener', ['screener']], ['Rankings', ['ranks']], ['Sectors', ['rotboard', '+ranking']]],
    labs: [['Paper portfolios', ['tradelab']], ['Demo', ['trade', 'tradepos', 'tradehist']], ['Progress', ['tradeprog']], ['Log', ['tradelog', 'tradereview']]],
  };
  // The phone design (25 Nov 2026, "go for it, build"): four tabs. The eToro demo account, its progress and its log moved into
  // Labs, beside the paper portfolios. A part's label is shown in the chosen language (i18n.js) through LABEL.
  const LABEL = { Holdings: 'holdings', Plan: 'plan', Taxes: 'taxes', Screener: 'screener', Rankings: 'rankings', Sectors: 'sectors', 'Paper portfolios': 'paper', Demo: 'demo', Progress: 'progress', Log: 'log' };
  const T = (k) => (window.SRI18n ? window.SRI18n.t(k) : k);
  // Second reorganisation, the same day (Matteo: "a better design and organisation of the tabs, so that info are easier to reach"):
  // one tab for each thing he comes to look at. The plan sits with the money it steers (Portfolio); the eToro demo account and the
  // paper labs, two different things under "Trading", are a tab each (Labs was three levels down); Markets has a Rankings part.
  // Code goes to a place by its NAME (appGo), never by a part's number, so the parts can move again.
  const DEST = { today: ['today', 0], holdings: ['portfolio', 0], taxes: ['portfolio', 1], plan: ['portfolio', 2],
    screener: ['markets', 0], rankings: ['markets', 1], sectors: ['markets', 2], labs: ['labs', 0], demo: ['labs', 1], progress: ['labs', 2], log: ['labs', 3] };
  // build 206 (Matteo, 28 Dec 2026: "are plan and 26 years test tabs actually useful? ... maybe we can get rid of them, as I don't really use them"): the
  // 26-year test is gone, and Plan is shown only on a device where a plan is chosen (it steers the orders on Today, so it cannot vanish under one)
  const planOn = () => { try { return !!(SRApp.config().plan || {}).id; } catch (e) { return false; } }, off = (id, i) => id === 'portfolio' && i === 2 && !planOn();
  const NAV_V = 5;   // the parts' numbers changed with each reorganisation: a part kept from before is not reused
  const FOLDS = { portfolio: 'Every figure for each holding', ranking: 'All sector and theme funds, ranked over the last month' };
  const keyOf = (el) => el.id || (el.classList.contains('sr-grid') ? 'sr-grid' : '');
  const blocks = [...document.querySelectorAll('#dash-root .sr > *')];
  for (const b of blocks) {
    let where = ['none', 0]; // blocks of the old layout that no tab uses stay out of sight
    let fold = false;
    for (const [t, subs] of Object.entries(TABS)) subs.forEach(([, keys], i) => { const k = keyOf(b); if (keys.includes(k)) where = [t, i]; else if (keys.includes('+' + k)) { where = [t, i]; fold = true; } });
    b.setAttribute('data-tab', where[0]); b.setAttribute('data-sub', String(where[1]));
    if (fold && !b.querySelector(':scope > details.app-fold')) {
      const d = document.createElement('details'), sm = document.createElement('summary'); d.className = 'sr-disclosure app-fold'; d.dataset.section = 'fold-' + keyOf(b);
      sm.textContent = FOLDS[keyOf(b)] || ((b.querySelector('h2') || {}).textContent || 'More'); d.appendChild(sm);
      while (b.firstChild) d.appendChild(b.firstChild);
      b.appendChild(d); b.classList.add('app-folded');
    }
  }
  const method = document.getElementById('method');
  if (method) method.open = true; // the Method sub-tab shows the notes unfolded
  const subbar = document.createElement('nav');
  subbar.className = 'subtabs'; subbar.setAttribute('aria-label', 'Sub-sections');
  document.getElementById('dash-root').prepend(subbar);
  const tabBtns = [...document.querySelectorAll('#tabbar [data-tab]')];
  for (const b of tabBtns) { const sp = b.querySelector('span'); if (sp) sp.textContent = T(b.getAttribute('data-tab')); }
  let nav = { tab: null, sub: {}, v: NAV_V }, cameFrom = null;
  try { const was = JSON.parse(localStorage.getItem('sr.nav') || '{}') || {}; if (was.v !== NAV_V) was.sub = {}; nav = Object.assign(nav, was, { tab: null, v: NAV_V }); } catch (e) { /* defaults */ }
  let saved = null;
  try { saved = (JSON.parse(localStorage.getItem('sr.nav') || '{}') || {}).tab; } catch (e) { saved = null; }
  function showTab(id, sub, keepScroll) {
    if (!TABS[id]) id = 'today';
    const subs = TABS[id];
    let i = Math.min(Math.max(0, sub != null ? sub : nav.sub[id] || 0), subs.length - 1); if (off(id, i)) i = 0;
    if (id === nav.tab && i === (nav.sub[id] || 0) && subbar.dataset.tab === id) return;
    nav.tab = id; nav.sub[id] = i;
    for (const b of blocks) b.hidden = !(b.getAttribute('data-tab') === id && b.getAttribute('data-sub') === String(i));
    for (const b of tabBtns) b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === id));
    subbar.dataset.tab = id;
    subbar.replaceChildren(...(subs.length > 1 ? subs.map(([label], k) => {
      if (off(id, k)) return null;
      const b = document.createElement('button'); b.type = 'button'; b.textContent = LABEL[label] ? T(LABEL[label]) : label; b.dataset.part = label;
      b.setAttribute('aria-selected', String(k === i));
      b.addEventListener('click', () => { cameFrom = null; showTab(id, k); });
      return b;
    }).filter(Boolean) : []));
    subbar.hidden = subs.length < 2;
    try { localStorage.setItem('sr.nav', JSON.stringify(nav)); } catch (e) { /* not kept */ }
    if (window.SRUse) setTimeout(() => window.SRUse.place(window.appWhere()), 0);   // build 193: counted on this device only
    if (!keepScroll) window.scrollTo(0, 0);
    SRApp.render(); // drawings skip hidden blocks, so the newly shown ones are drawn now
  }
  for (const b of tabBtns) b.addEventListener('click', () => { cameFrom = null; const id = b.getAttribute('data-tab'), t0 = performance.now(); showTab(id); requestAnimationFrame(() => requestAnimationFrame(() => { if (window.SRSpeed) window.SRSpeed.mark('tab:' + id, performance.now() - t0); })); });   // the time until the tab is on screen
  // opening a chart (a row in Holdings, the ranking, the map…) switches to the Chart tab; Back returns
  window.appShowTab = (t, s) => { cameFrom = null; showTab(t, s); };
  window.appGo = (name) => { const d = DEST[name]; if (!d || off(d[0], d[1])) return false; cameFrom = null; showTab(d[0], d[1]); return true; };
  window.appWhere = () => { const e = Object.entries(DEST).find(([, d]) => d[0] === nav.tab && d[1] === (nav.sub[nav.tab] || 0)); return e ? e[0] : nav.tab; };
  if (window.SR) {
    SR.open = (sym) => {
      const id = SRApp.idOf(sym); if (!id || !window.SRLive || !window.SRLive.openAsset) return;
      const M = dash.data('metrics'), m = M.status === 'ok' ? M.data.find((r) => r.symbol === sym) : null;
      window.SRLive.openAsset({ id, symbol: sym, name: m ? m.name : '', exchange: '' });
    };
  }

  // ---- card notes: hidden behind a small ⓘ next to the title ----
  for (const note of document.querySelectorAll('#dash-root .sr-card-head .sr-note')) {
    const head = note.closest('.sr-card-head'), h = head && head.querySelector('h2, .sr-h2');
    if (!h) continue;
    note.hidden = true;
    const i = document.createElement('button'); i.type = 'button'; i.className = 'g-info'; i.textContent = 'i'; i.setAttribute('aria-label', 'What this shows');
    i.addEventListener('click', () => { note.hidden = !note.hidden; if (!note.hidden) SRApp.render(); });
    h.appendChild(i);
  }
  showTab(TABS[saved] ? saved : 'today');

  window.appBack = () => {
    const ss = document.querySelector('#sc-sheet .sc-sheet-x'); if (ss) { ss.click(); return true; }   // the asset sheet of Markets first
    const gs = [...document.querySelectorAll('.g-sheet-back .g-sheet-x')].pop(); if (gs) { gs.click(); return true; }   // an open sheet (a holding, the why) first
    if (!sheet.hidden) { closeSettings(); return true; }
    if (window.SRLive && window.SRLive.back()) return true;
    if (cameFrom) { const [t, i] = cameFrom; cameFrom = null; showTab(t, i); return true; }
    return false;
  };

  const cache = SRApp.boot();
  const cfg = SRApp.config();
  const needsKeys = cfg.source === 'etoro' && !(cfg.apiKey && cfg.userKey);
  if (needsKeys && !cache) openSettings();
  if (needsKeys || SRApp.isStale()) SRApp.refresh();
  setInterval(() => { if (!document.hidden && sheet.hidden && SRApp.isStale()) SRApp.refresh(); }, 5 * 60 * 1000);
  // checking for updates also fetches the other devices' latest settings and holdings at once
  $('btn-update').addEventListener('click', () => { showUpdateInfo('checking…'); if (N && N.checkUpdates) N.checkUpdates(); if (window.SRSync && window.SRSync.pull) window.SRSync.pull(); });
  whatsNew();
  // the page started: tell the app this build of the screens works
  try { if (N && N.booted) N.booted(); } catch (e) { /* older app */ }
})();
