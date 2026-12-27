// Settings sync between your devices, through your private GitHub repository mdt996/sector-rotation-sync
// (one file, settings.json). Holdings, watchlist and alert choices travel; eToro keys and the sync key never do.
(function () {
  'use strict';
  const API = 'https://api.github.com/repos/mdt996/sector-rotation-sync/contents/settings.json';
  const SYNCED = ['holdings', 'holdingsBase', 'watch', 'starred', 'tradePlans', 'limits', 'source', 'notify', 'notifyGo', 'notifyPhase', 'notifyWatch', 'notifyRegime', 'notifyHoldings', 'plan', 'alerts', 'notifyAlerts', 'revxPub', 'trades', 'staking'];
  const $ = (id) => document.getElementById(id);
  const b64e = (s) => btoa(unescape(encodeURIComponent(s)));
  const b64d = (s) => decodeURIComponent(escape(atob(String(s).replace(/\s/g, ''))));
  const token = () => String(SRApp.config().syncToken || '').replace(/\s+/g, '');
  const headers = (t) => ({ Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  const device = () => { try { return { mac: 'Mac', web: 'iPhone' }[JSON.parse(window.Native.appInfo() || '{}').platform] || 'phone'; } catch (e) { return 'phone'; } };
  const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  let sha = null, busy = null, status = '', lastPull = 0, pushTimer = null;

  let okAt = 0;   // when GitHub last answered as it should (the assistant's watchdog)
  function setStatus(s) { status = s; if (/^Synced/.test(s)) okAt = Date.now(); showStatus(); }
  function showStatus() { const e = $('sync-status'); if (e) e.textContent = token() ? status : 'Not set up: holdings are kept on this device only.'; }
  function why(r) {
    if (r.status === -1) return 'This version of the app cannot sync: install the latest one.';
    if (r.status === 401) return 'GitHub refused the key (401): check it, or make a new one.';
    if (r.status === 403 || r.status === 404) return `GitHub answered ${r.status}: the key needs access to sector-rotation-sync, with Contents read and write.`;
    return `Could not reach GitHub (${r.status || 'no connection'}).`;
  }

  async function fetchRemote(t) {
    const r = await SRApp.request('GET', API + '?t=' + Date.now(), headers(t));
    if (r.status === 404) {
      // 404 means either "no file yet" or "no access": listing the repository tells them apart
      const repo = await SRApp.request('GET', API.replace(/settings\.json$/, '') + '?t=' + Date.now(), headers(t));
      return repo.status === 200 ? { none: true } : { error: why(repo) };
    }
    if (r.status !== 200) return { error: why(r) };
    const j = JSON.parse(r.body);
    sha = j.sha;
    return { doc: JSON.parse(b64d(j.content)) };
  }

  // What this device last had in common with GitHub: a short mark per setting (syncSeen). A setting still at its mark was not changed here,
  // so a newer copy on GitHub wins; one that moved was changed here, so it goes up. (24 Dec 2026: an iPhone asleep since November put its
  // old holdings and trades over the newer ones, because a price anchor filled in by itself counted as a change of everything.)
  const mark = (v) => { const t = JSON.stringify(v === undefined ? null : v); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return t.length + '.' + (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const marks = (s) => { const o = {}; for (const k of SYNCED) o[k] = mark(s[k]); return o; };

  // a newer copy from GitHub: taken setting by setting. Returns the settings really changed on this device since, which stay and go up
  function take(doc) {
    const cfg = SRApp.config(), s = doc.settings || {}, seen = cfg.syncSeen, kept = [];
    let changed = false;
    const set = (k) => { if (JSON.stringify(cfg[k]) !== JSON.stringify(s[k])) { cfg[k] = s[k]; changed = true; } };
    for (const k of SYNCED) {
      if (!(k in s) || k === 'holdingsBase') continue;
      if (seen && mark(cfg[k]) !== seen[k] && mark(cfg[k]) !== mark(s[k])) { kept.push(k); continue; }
      set(k);
    }
    // the price anchors follow the holdings they were taken for, and are never a change of their own
    if (!kept.includes('holdings') && s.holdingsBase && s.holdingsBase.text === s.holdings) set('holdingsBase');
    cfg.syncAt = doc.at; cfg.syncSeen = marks(s); if (!kept.length) delete cfg.syncDirty;
    SRApp.saveConfig(cfg);
    if (changed) SRApp.applyConfig();
    return kept;
  }
  const upToDate = (doc) => { const who = ['phone', 'Mac', 'iPhone'].includes(doc.device) ? 'the ' + doc.device : doc.device || 'the other device'; setStatus(`Synced at ${hhmm(Date.now())}: last change from ${who}, ${new Date(doc.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.`); };

  async function pushNow(t) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (sha === null) {   // never written over unread: a newer copy is taken first
        const g = await fetchRemote(t); if (g.error) return setStatus(g.error);
        if (g.doc && (g.doc.at || 0) > (SRApp.config().syncAt || 0) && !take(g.doc).length) return upToDate(g.doc);
      }
      const cfg = SRApp.config(), at = Math.max(Date.now(), (cfg.syncAt || 0) + 1), doc = { v: 1, at, device: device(), settings: {} };
      for (const k of SYNCED) if (cfg[k] !== undefined) doc.settings[k] = cfg[k];
      const body = JSON.stringify({ message: 'Settings from the ' + doc.device, content: b64e(JSON.stringify(doc, null, 1)), ...(sha ? { sha } : {}) });
      const r = await SRApp.request('PUT', API, headers(t), body);
      if (r.status === 200 || r.status === 201) {
        sha = JSON.parse(r.body).content.sha;
        const c = SRApp.config(); c.syncAt = at; c.syncSeen = marks(doc.settings); delete c.syncDirty; SRApp.saveConfig(c);
        return setStatus(`Synced at ${hhmm(at)}: this ${doc.device}'s settings are the latest.`);
      }
      if (r.status === 409 || r.status === 422) { sha = null; continue; } // changed meanwhile: read it, then write again
      return setStatus(why(r));
    }
    setStatus('Could not write to GitHub; it will try again.');
  }

  // read the other device's latest settings; what was changed here and not sent yet goes up on top of them
  async function pull() {
    const t = token();
    if (!t) return showStatus();
    lastPull = Date.now();
    const got = await fetchRemote(t);
    if (got.error) return setStatus(got.error);
    const doc = got.doc, cfg = SRApp.config();
    if (got.none || !doc) return pushNow(t);
    if ((doc.at || 0) > (cfg.syncAt || 0)) { if (take(doc).length) return pushNow(t); }
    else if (cfg.syncDirty) return pushNow(t);
    else if (!cfg.syncSeen && doc.at === cfg.syncAt) { cfg.syncSeen = marks(doc.settings || {}); SRApp.saveConfig(cfg); }
    upToDate(doc);
  }
  const once = (fn) => () => { if (!busy) busy = fn().catch((e) => setStatus('Sync failed: ' + (e && e.message ? e.message : e))).finally(() => { busy = null; }); return busy; };
  const pullOnce = once(pull);

  // after Save in Settings: a new key reads what's there first; otherwise this device's settings go up
  function afterSave(prevToken) {
    const t = token();
    if (!t) { setStatus(''); return; }
    const cfg = SRApp.config();
    if (t !== String(prevToken || '').replace(/\s+/g, '')) { sha = null; cfg.syncAt = 0; delete cfg.syncDirty; delete cfg.syncSeen; SRApp.saveConfig(cfg); pullOnce(); return; }
    cfg.syncDirty = Date.now(); SRApp.saveConfig(cfg);
    once(() => pushNow(t))();
  }
  function pushSoon() {
    if (!token()) return;
    const cfg = SRApp.config(); cfg.syncDirty = Date.now(); SRApp.saveConfig(cfg);
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => once(() => pushNow(token()))(), 4000);
  }

  // another file of the private repository (the nightly scan's ranking): read-only
  // GitHub's usual answer carries the file only up to 1 MB: the raw form is asked for, which has no such limit (the scan's ranking grows with its list of assets)
  async function getFile(name) {
    const t = token();
    if (!t) {   // other people's phones: the same market files, read-only, through the app's Worker (never the settings or the demo account's record)
      if (!/^(scan\.json|scanmeta\.json|about\/(meta|\d{2})\.json|packs\/\d{1,8}\.json)$/.test(name)) return null;
      let web = false; try { web = JSON.parse(window.Native.appInfo() || '{}').platform === 'web'; } catch (e) { web = false; }
      const r = await SRApp.request('GET', (web ? location.origin : 'https://sector-rotation.mdt996.workers.dev') + '/data/' + name);
      if (r.status !== 200) return null;
      try { return JSON.parse(r.body); } catch (e) { return null; }
    }
    // the candle files live on their own branch ("packs": one commit, replaced when they are rewritten, so the repository does not grow); the main branch is tried if a file is not there
    const url = API.replace(/settings\.json$/, name) + '?t=' + Date.now(), hd = { ...headers(t), Accept: 'application/vnd.github.raw+json' };
    let r = await SRApp.request('GET', url + (/^packs\//.test(name) ? '&ref=packs' : /^liq\//.test(name) ? '&ref=liq' : /^lab(-[a-z0-9]+)?\.json$/.test(name) ? '&ref=lab' : ''), hd);   // lab.json, lab-live.json, lab-<key>.json: the paper labs' branch
    if (r.status === 404 && /^packs\//.test(name)) r = await SRApp.request('GET', url, hd);
    if (r.status !== 200) return null;
    const j = JSON.parse(r.body);
    return j && typeof j.content === 'string' && j.encoding === 'base64' && j.sha ? JSON.parse(b64d(j.content)) : j;   // the usual answer, if the raw form was not given
  }
  // the files the app writes besides the settings: a device's health when something stays broken (health/<device>.json, watch.js: technical words
  // only), and the paper portfolios made in the app (lab/custom.json; the labs on the VM read it
  // when they start, and a change there restarts them). Only on a device with the owner's sync key.
  async function putFile(name, obj, message) {
    const t = token(); if (!t) return { ok: false, why: 'Only on a device with your GitHub sync key.' };
    if (name !== 'lab/custom.json' && !/^health\/(phone|mac|iphone)\.json$/.test(name)) return { ok: false, why: 'Not a file the app writes.' };
    const url = API.replace(/settings\.json$/, name), g = await SRApp.request('GET', url + '?t=' + Date.now(), headers(t));
    let s0 = null; if (g.status === 200) { try { s0 = JSON.parse(g.body).sha || null; } catch (e) { s0 = null; } } else if (g.status !== 404) return { ok: false, why: why(g) };
    const body = JSON.stringify({ message: (message || 'Paper portfolios') + ' [skip ci]', content: b64e(JSON.stringify(obj, null, 1) + '\n'), ...(s0 ? { sha: s0 } : {}) });
    const r = await SRApp.request('PUT', url, headers(t), body);
    return r.status === 200 || r.status === 201 ? { ok: true } : { ok: false, why: why(r) };
  }
  const canWrite = () => !!token();
  const info = () => ({ on: !!token(), at: okAt || null, err: !status || /^Synced/.test(status) ? '' : status });
  window.SRSync = { pull: pullOnce, afterSave, pushSoon, showStatus, getFile, readFile: getFile, putFile, canWrite, info };   // readFile: the reader itself, also where a check stands in for getFile
  // when the app opens, when you come back to it, and every 5 minutes while it is open
  setTimeout(pullOnce, 1500);
  setInterval(() => { if (!document.hidden) pullOnce(); }, 5 * 60 * 1000);
  const resume = window.appResume;
  window.appResume = () => { if (resume) resume(); if (Date.now() - lastPull > 30000) pullOnce(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastPull > 30000) pullOnce(); });
})();
