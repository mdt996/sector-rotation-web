// The one way out of the app (build 216; Matteo, 29 Dec 2026, 19:25: "when I click on watch it, on the mac version of gainview, it does not redirect me to
// the video on youtube"). Every address that is opened outside goes through SRLeave.open: the phone's own way where there is one, else a real link, clicked.
// window.open is not used anywhere: the Mac program blocks every outside address in the page, so it ended there without a word, while a clicked link is
// handed to the browser (tried on WebKit with that same rule). A click that opens nothing says so, with the address to copy. Test: test/leave.test.js.
(function () {
  'use strict';
  const WAIT = 5000, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let bar = null, timer = 0;
  const shut = () => { clearTimeout(timer); if (bar) { bar.remove(); bar = null; } };
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* the older way */ } const a = el('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); return ok; }
  function failed(u, what) {
    shut(); bar = document.body.appendChild(el('div', 'lv-bar')); bar.setAttribute('role', 'alert'); bar.appendChild(el('b', '', `The ${what || (/youtu/.test(u) ? 'video' : 'page')} could not be opened`));
    bar.appendChild(el('span', 'lv-u', u)); const w = bar.appendChild(el('div', 'lv-b')), c = w.appendChild(el('button', '', 'Copy the address')), x = w.appendChild(el('button', '', 'Close')); c.type = x.type = 'button';
    c.addEventListener('click', async () => { c.textContent = (await copy(u)) ? 'Copied' : 'Hold the address to copy it'; }); x.addEventListener('click', shut); timer = setTimeout(shut, 30000);
  }
  // the browser comes to the front when an address is opened: a page still in front five seconds later has opened nothing. Not judged on the web, where
  // a phone can lay the browser over the app without telling it
  const where = () => { try { return JSON.parse(window.Native.appInfo() || '{}').platform || 'phone'; } catch (e) { return 'web'; } };
  function check(u, what) {
    if (where() === 'web') return; let left = false; const gone = () => { left = true; }, hid = () => { if (document.hidden) left = true; };
    window.addEventListener('blur', gone); window.addEventListener('pagehide', gone); document.addEventListener('visibilitychange', hid);
    setTimeout(() => { window.removeEventListener('blur', gone); window.removeEventListener('pagehide', gone); document.removeEventListener('visibilitychange', hid); if (!left && !document.hidden) failed(u, what); }, WAIT);
  }
  function open(u, what) {
    shut(); u = String(u || ''); if (!/^https:\/\/[^\s]+$/.test(u)) { failed(u, what); return false; } check(u, what);
    if (window.Native && window.Native.openExternal) { try { window.Native.openExternal(u); return true; } catch (e) { failed(u, what); return false; } }
    const a = el('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); return true;
  }
  window.SRLeave = { open, failed, copy, shut };
})();
