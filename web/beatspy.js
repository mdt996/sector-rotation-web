// beatspy.js: "Can a rule beat holding the S&P 500?" (build 169), on Portfolio → 26-year test.
// Matteo, 28 Nov 2026, 19:57: "The goal is to beat the sp500, and for now you don't ... Why can't you beat the market?"; offered
// A (the S&P 500 with a monthly sector tilt) and B (a trend switch), tested on history against simply holding, he said "both"
// (21:19). The test is tools/beat/beat.py (daily prices with dividends from the research-data branch, Revolut's fee, the 31.4%
// French tax, the same euros on the same dates, a walk-forward pick, random picks as the yardstick); its result is
// web-src/data/beat.json, given to the page as window.SR_BEAT by make_web.py. Past results, never a forecast, never advice.
(function () {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ui = { cur: 'eur', open: new Set() };
  const cs = (c) => (c === 'EUR' ? '€' : '$');
  const money = (x, c) => cs(c) + Math.round(x).toLocaleString('en-US');
  const pct = (x, sign) => (sign && x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(100 * x).toFixed(1) + '%';
  const yr = (d) => d.slice(0, 4), mon = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const KEYS = (R) => Object.keys(R).filter((k) => k !== 'random');

  // the walk-forward's choices, years run together: "2009–10 B · 10-month average · 2013–26 Hold the S&P 500"
  function choices(log, R) {
    const out = []; for (const [y, k] of log || []) { const l = out[out.length - 1]; if (l && l.k === k && +l.b + 1 === +y) l.b = y; else out.push({ a: y, b: y, k }); }
    return out.map((x) => `${x.a === x.b ? x.a : x.a + '–' + x.b.slice(2)} ${(R[x.k] && R[x.k].short) || x.k}`).join(' · ');
  }

  function detail(panel, k, r, T, B) {
    const c = T.cur;
    panel.appendChild(el('div', 'bs-label', r.label));
    const pairs = [['Before costs and tax', money(r.kept0, c)], ['After costs', money(r.kept1, c)], ['After tax: kept', money(r.kept, c)],
      ['A year, after tax', pct(r.cagr_kept, true)], ['A year, before tax', pct(r.cagr_pre, true)], ['Worst fall', pct(r.max_dd), 'down'],
      ['Trades', String(r.trades)], ['Costs paid', money(r.fees, c)], ['Tax paid', money(r.tax, c)]];
    if (r.years_better) pairs.push(['Years better than the S&P 500', `${r.years_better[0]} of ${r.years_better[1]}`]);
    if (r.rank_pre != null) pairs.push(['Its picks against random ones', `better than ${Math.round(100 * r.rank_pre)}%`]);
    if (window.SRBook) SRBook.grid(panel, pairs);
    else for (const [a, b] of pairs) panel.appendChild(el('div', 'g-hint', `${a}: ${b}`));
    if (k === 'picked' && r.log) panel.appendChild(el('div', 'g-hint', 'Chose: ' + choices(r.log, T.rules)));
    if (r.rank_pre != null) panel.appendChild(el('div', 'g-hint', `Against ${T.rules.random.n} random picks of 3 sectors a month, before costs and tax. Near 50% is what luck gives.`));
    if (k === 'spy') panel.appendChild(el('div', 'g-hint', 'Bought once, sold once at the end: the tax is paid once, so the money taxed later kept growing.'));
  }

  function draw(box) {
    const B = window.SR_BEAT; box.replaceChildren();
    if (!B || !B.eur) { box.appendChild(el('div', 'g-hint', 'This test is not in this build.')); return; }
    const T = B[ui.cur] || B.eur, R = T.rules, c = T.cur, spy = R.spy, ks = KEYS(R), others = ks.filter((k) => k !== 'spy'), beat = others.filter((k) => R[k].kept > spy.kept);
    const h = box.appendChild(el('div', 'g-hero bs-hero'));
    h.appendChild(el('div', 'g-hero-k', 'Can a rule beat holding the S&P 500?'));
    h.appendChild(el('div', 'g-hero-v', beat.length ? `${beat.length} of ${others.length} rules did` : `None of ${others.length} rules did`));
    h.appendChild(el('div', 'g-hero-chg', `${mon(T.from)} – ${mon(T.to)}, after Revolut's fee and the ${(100 * B.tax).toFixed(1)}% tax`));
    const sw = box.appendChild(el('div', 'pf-view bs-cur'));
    for (const [k, l] of [['eur', `Euros, from ${yr(B.eur.from)}`], ['usd', `Dollars, from ${yr(B.usd.from)}`]]) {
      if (!B[k]) continue; const b = sw.appendChild(el('button', 'pf-view-b' + (ui.cur === k ? ' is-on' : ''), l)); b.type = 'button'; b.dataset.cur = k; b.setAttribute('aria-pressed', String(ui.cur === k));
      b.addEventListener('click', () => { ui.cur = k; SRApp.renderDraw('beatspy'); });
    }
    box.appendChild(el('div', 'bs-cap', `What ${money(B.start, c)} became, sold at the end and the tax paid`));
    const list = box.appendChild(el('div', 'bs-list')), max = Math.max(...ks.map((k) => R[k].kept));
    for (const k of ks.slice().sort((a, b) => R[b].kept - R[a].kept)) {
      const r = R[k], isOpen = ui.open.has(ui.cur + k), row = list.appendChild(el('div', 'bs-row' + (k === 'spy' ? ' is-spy' : '') + (isOpen ? ' open' : ''))); row.dataset.k = k;
      const b = row.appendChild(el('button', 'bs-head')); b.type = 'button'; b.setAttribute('aria-expanded', String(isOpen));
      b.appendChild(el('span', 'bs-n', r.short || k)); b.appendChild(el('span', 'bs-v', money(r.kept, c)));
      const t = b.appendChild(el('span', 'bs-t')); t.appendChild(el('i')).style.width = (100 * r.kept / max).toFixed(1) + '%';
      b.appendChild(el('span', 'bs-s', `${pct(r.cagr_kept, true)} a year · worst fall ${pct(r.max_dd)}`));
      const panel = row.appendChild(el('div', 'bs-detail')); panel.hidden = !isOpen; if (isOpen) detail(panel, k, r, T, B);
      b.addEventListener('click', () => { const now = !ui.open.has(ui.cur + k); if (now) ui.open.add(ui.cur + k); else ui.open.delete(ui.cur + k);
        row.classList.toggle('open', now); b.setAttribute('aria-expanded', String(now)); panel.hidden = !now; if (now && !panel.childNodes.length) detail(panel, k, r, T, B); });
    }
    const rnd = R.random;
    if (rnd) box.appendChild(el('div', 'g-hint', `Yardstick: 3 sectors drawn at random each month, before costs and tax, kept more than holding in ${Math.round(100 * rnd.beat_spy)}% of ${rnd.n} draws.`));
    box.appendChild(el('div', 'x-legal fold-me', `Past results, not a forecast, not advice. Daily prices with dividends; US funds stand in for the UCITS funds you can buy; today's ${(100 * B.tax).toFixed(1)}% applied to every year; T-bills when out of the market; ${(100 * B.costs.fee).toFixed(2)}% a trade (at least ${cs('EUR')}${B.costs.min}) and half a spread.`));
  }
  if (window.dash) dash.draw('beatspy', draw);
  window.SRBeat = { draw, ui };
})();
