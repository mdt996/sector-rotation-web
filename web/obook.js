// Order books of the coins on Revolut X (build 189; Matteo, 17 Dec 2026, with a screenshot of Revolut's order book for MSTR:
// "Implement something like this, in real time, and create a real time ranking, based on this, on the assets, per category, that
// are the most indicated to buy or sell").
// - eToro gives no order book, and no free, legal live book exists for stocks: coins only, from Revolut X's public books (no key).
// - On a coin's page, the part "Book": the depth chart (bids green on the left, asks red on the right, as Revolut draws it) and
//   the nearest levels. Live every 2 seconds where the app can ask Revolut X itself (Android app 1.0.77 or later: appInfo revxBook);
//   elsewhere the VM's copy (lab-book.json, every 2 minutes) with its age.
// - On Markets, "Order books": per group of coins (large, mid, small by market value), where buyers or sellers are heaviest within
//   1% of the price, averaged over 30 minutes (the VM, sync repo lab/book.js).
// - The words stay "buyers heavier" and "sellers heavier": the VM tests the pressure live after costs (15 minutes to 1 day), and
//   only a horizon at its proof bar ("holding") may turn them into "leans up" and "leans down". Never "buy" or "sell" before that.
(function () {
  'use strict';
  const FILE = 'lab-book.json', LIVE_EVERY = 2000, FILE_EVERY = 60000, SHOW = 5, MORE = 12, BAND = 0.01;
  // Revolut X's books are mostly market makers' ladders (the same sizes each side: $5K, $15K, $35K ... $1.5M, $5M for bitcoin on
  // 17 Dec 2026): the big coins' pressure sits near 0 all the time. Under 0.1 either way a book is "balanced"; 0.1 to 0.3 "more";
  // from 0.3 (the VM's test threshold) "heavier".
  const SOME = 0.1, HEAVY = 0.3;
  const URL = (s) => `https://revx.revolut.com/api/2.0/public/order-book/${s}-USD?limit=50&region=EEA`;
  const st = { j: null, at: 0, busy: null, group: 'large' };
  try { const g = localStorage.getItem('sr.obGroup'); if (/^(large|mid|small)$/.test(g || '')) st.group = g; } catch (e) { /* large */ }   // NEW KEY (build 189), never rename
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const appInfo = () => { try { return JSON.parse((window.Native && window.Native.appInfo()) || '{}'); } catch (e) { return {}; } };
  const canLive = () => appInfo().revxBook === true && window.SRApp && typeof SRApp.request === 'function';
  // eToro's symbol as Revolut X writes it ("XM" is eToro's per-million unit: SHIBXM is SHIB), as on the VM (lab/book.js revxSym)
  const symOf = (s) => { s = String(s || '').toUpperCase(); if (s === 'MIOTA') return 'IOTA'; return /^[A-Z0-9]{2,}XM$/.test(s) ? s.slice(0, -2) : s; };
  const money = (v) => (window.SRChart && SRChart.moneyShort ? SRChart.moneyShort(v) : '$' + Math.round(v));
  // one book's prices all with the same decimals, set by its middle price (2 from $10, 3 at $1, 8 for a coin at $0.00001)
  const decOf = (mid) => (mid >= 10 ? 2 : Math.min(10, Math.max(2, 3 - Math.floor(Math.log10(mid > 0 ? mid : 1)))));
  const fmtP = (x, dec) => { if (!(x > 0)) return '—'; const d = dec == null ? decOf(x) : dec; return x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }); };
  const fmtQ = (q) => (q >= 1e6 ? (q / 1e6).toFixed(1) + 'M' : q >= 1e4 ? Math.round(q / 1e3) + 'K' : q >= 100 ? String(Math.round(q)) : q >= 1 ? q.toFixed(2) : q.toPrecision(2));
  const sgn = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2);
  const agoText = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };

  async function load(force) {
    if (!force && st.j && Date.now() - st.at < FILE_EVERY) return st.j;
    if (st.busy) return st.busy;
    st.busy = (async () => {
      try { const j = window.SRSync && window.SRSync.getFile ? await window.SRSync.getFile(FILE) : null; if (j && j.v === 1 && j.coins && j.rank) st.j = j; } catch (e) { /* kept */ }
      st.at = Date.now(); st.busy = null; return st.j;
    })();
    return st.busy;
  }
  const coinOf = (sym) => (st.j && st.j.coins[symOf(sym)]) || null;
  const tested = () => { const T = st.j && st.j.test; if (!T || T.verdict !== 'holding') return null; const h = Object.entries(T.horizons || {}).find(([, x]) => x.verdict === 'holding'); return h ? h[0] : null; };
  // the words for a pressure: tested -> "leans up/down", else what the book shows
  function words(p) {
    if (p == null) return { w: 'No reading', c: '' };
    const h = tested();
    if (p >= HEAVY) return { w: h ? `Leans up (tested, ${h})` : 'Buyers heavier', c: 'is-up' };
    if (p <= -HEAVY) return { w: h ? `Leans down (tested, ${h})` : 'Sellers heavier', c: 'is-down' };
    if (p >= SOME) return { w: 'More buyers', c: 'is-up' };
    if (p <= -SOME) return { w: 'More sellers', c: 'is-down' };
    return { w: 'Balanced', c: '' };
  }

  // every read of Revolut X's books goes through one gate: at most one about every 1.1 s from this device (Revolut X allows one a
  // second per address), whether the coin's page or Markets' ranking asks
  const GAP = 1100; let gate = Promise.resolve(), lastReq = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const gated = (fn) => { const run = gate.then(async () => { const w = lastReq + GAP - Date.now(); if (w > 0) await sleep(w); lastReq = Date.now(); return fn(); }); gate = run.catch(() => null); return run; };
  // one live book from Revolut X, read by the app itself (no key); a 429 is said to the caller
  async function liveBook(s) {
    const r = await gated(() => SRApp.request('GET', URL(s), { Accept: 'application/json' }));
    if (r.status === 429) { const e = new Error('Revolut X: too many requests'); e.code = 429; throw e; }
    if (r.status !== 200) return null;
    let j; try { j = JSON.parse(r.body); } catch (e) { return null; }
    const rows = (a) => (Array.isArray(a) ? a : []).map((x) => [+x.price, +x.quantity]).filter(([p, q]) => p > 0 && q > 0);
    const bids = rows(j.data && j.data.bids).sort((a, b) => b[0] - a[0]), asks = rows(j.data && j.data.asks).sort((a, b) => a[0] - b[0]);
    return bids.length && asks.length && asks[0][0] > bids[0][0] ? { bids, asks, t: Date.now(), live: true } : null;
  }
  // dollars within 1% each side, and the pressure now
  function measure(b) {
    const mid = (b.bids[0][0] + b.asks[0][0]) / 2; let B = 0, A = 0;
    for (const [p, q] of b.bids) if (p >= mid * (1 - BAND)) B += p * q;
    for (const [p, q] of b.asks) if (p <= mid * (1 + BAND)) A += p * q;
    return { mid, sp: (b.asks[0][0] - b.bids[0][0]) / mid, B, A, i: B + A > 0 ? (B - A) / (B + A) : 0 };
  }

  // ---- the depth chart: cumulative quantity, bids stepping down to the middle from the left, asks up from it to the right ----
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at || {})) e.setAttribute(k, v); return e; };
  function depthSvg(b, n) {
    const W = 360, H = 140, bids = b.bids.slice(0, n), asks = b.asks.slice(0, n), mid = (bids[0][0] + asks[0][0]) / 2;
    const half = Math.max(mid - bids[bids.length - 1][0], asks[asks.length - 1][0] - mid) || mid * 0.01;
    const cum = (a) => { let s = 0; return a.map(([p, q]) => [p, (s += q)]); }, cb = cum(bids), ca = cum(asks);
    const top = Math.max(cb[cb.length - 1][1], ca[ca.length - 1][1]) * 1.04 || 1;
    const X = (p) => ((p - (mid - half)) / (2 * half)) * W, Y = (v) => H - 4 - (v / top) * (H - 12);
    const stepPath = (pts, side) => {   // from the middle outwards, as steps
      let d = `M${X(mid).toFixed(1)},${(H - 4).toFixed(1)}`, prevY = H - 4;
      for (const [p, v] of pts) { const x = X(p).toFixed(1); d += ` L${x},${prevY.toFixed(1)} L${x},${Y(v).toFixed(1)}`; prevY = Y(v); }
      const end = side < 0 ? 0 : W; d += ` L${end},${prevY.toFixed(1)}`;
      return { line: d, area: d + ` L${end},${H - 4} Z` };
    };
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ob-depth', role: 'img', preserveAspectRatio: 'none' });
    svg.setAttribute('aria-label', `Order book depth: ${fmtQ(cb[cb.length - 1][1])} waiting to buy and ${fmtQ(ca[ca.length - 1][1])} to sell over the nearest ${n} levels`);
    const defs = svg.appendChild(sv('defs'));
    for (const [id, c] of [['obg-up', 'var(--av-up)'], ['obg-dn', 'var(--av-down)']]) {
      const g = defs.appendChild(sv('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }));
      g.appendChild(sv('stop', { offset: '0', 'stop-color': c, 'stop-opacity': '0.34' })); g.appendChild(sv('stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0.02' }));
    }
    const pb = stepPath(cb, -1), pa = stepPath(ca, 1);
    svg.appendChild(sv('path', { d: pb.area, fill: 'url(#obg-up)' })); svg.appendChild(sv('path', { d: pa.area, fill: 'url(#obg-dn)' }));
    svg.appendChild(sv('path', { d: pb.line, fill: 'none', stroke: 'var(--av-up)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
    svg.appendChild(sv('path', { d: pa.line, fill: 'none', stroke: 'var(--av-down)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
    svg.appendChild(sv('line', { x1: W / 2, x2: W / 2, y1: 4, y2: H - 4, stroke: 'var(--color-fg-muted)', 'stroke-dasharray': '3 4', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
    return svg;
  }
  // the levels as rows: quantity and price of a bid, price and quantity of an ask, a bar behind each as long as its quantity
  function levels(b, n) {
    const t = el('div', 'ob-levels'), rows = Math.min(n, b.bids.length, b.asks.length), dec = decOf((b.bids[0][0] + b.asks[0][0]) / 2);
    const max = Math.max(...b.bids.slice(0, rows).map((x) => x[1]), ...b.asks.slice(0, rows).map((x) => x[1])) || 1;
    for (let k = 0; k < rows; k++) {
      const r = t.appendChild(el('div', 'ob-row')), [bp, bq] = b.bids[k], [ap, aq] = b.asks[k];
      const L = r.appendChild(el('div', 'ob-b')); L.style.setProperty('--w', (100 * bq / max).toFixed(1) + '%'); L.append(el('span', 'ob-q', fmtQ(bq)), el('b', '', fmtP(bp, dec)));
      const R = r.appendChild(el('div', 'ob-a')); R.style.setProperty('--w', (100 * aq / max).toFixed(1) + '%'); R.append(el('b', '', fmtP(ap, dec)), el('span', 'ob-q', fmtQ(aq)));
    }
    return t;
  }

  // ---- the asset page's part ----
  // returns null when the coin has no Revolut X book known (the part stays hidden); else { box, destroy }
  function part(box, inst) {
    const s = symOf(inst.symbol); let dead = false, more = false, last = null, timer = null, failed = 0;
    box.hidden = true; box.classList.add('ob-part'); box.dataset.sym = s;
    const head = el('div', 'ob-head'), chart = el('div', 'ob-chart'), lv = el('div'), foot = el('div', 'ob-foot');
    const moreBtn = el('button', 'sr-more ob-more', 'More levels'); moreBtn.type = 'button';
    moreBtn.addEventListener('click', () => { more = !more; moreBtn.textContent = more ? 'Fewer levels' : 'More levels'; if (last) draw(last); });
    const info = el('button', 'sr-more ob-info', 'What this shows'); info.type = 'button';
    const note = el('div', 'ob-note'); note.hidden = true; info.addEventListener('click', () => { note.hidden = !note.hidden; if (!note.hidden) fillNote(); });
    box.replaceChildren(head, chart, lv, moreBtn, foot, info, note);
    function fillNote() {
      const c = coinOf(s), T = st.j && st.j.test, m = last ? measure(last) : null; note.replaceChildren();
      if (m) note.appendChild(el('p', '', `Within 1% of ${fmtP(m.mid)}: ${money(m.B)} waiting to buy, ${money(m.A)} to sell. Spread ${(m.sp * 100).toFixed(3)}%.`));
      if (c && c.p != null) note.appendChild(el('p', '', `Pressure over 30 minutes: ${sgn(c.p)} (−1 only sellers, +1 only buyers).`));
      if (T) {
        const H = T.horizons || {}, h1 = H['1h'] || {};
        note.appendChild(el('p', '', `Tested live on the VM after costs since ${new Date(T.since || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${T.verdict}` + (h1.n ? ` (1 hour: ${h1.n} of 300 periods, ${h1.net == null ? '' : (h1.net * 100).toFixed(2) + '% a trade'}).` : '.')));
      }
      note.appendChild(el('p', 'g-muted', 'Studies: a book foretells seconds to about a minute. A reading, not advice. Revolut X only: other exchanges differ.'));
    }
    function draw(b) {
      last = b; const n = more ? MORE : SHOW, m = measure(b), c = coinOf(s), p = c && c.p != null && !b.live ? c.p : c && c.p != null ? c.p : m.i, w = words(p);
      box.hidden = false;
      head.replaceChildren(el('b', 'ob-word ' + w.c, w.w), el('span', 'ob-p', `${sgn(m.i)} now` + (c && c.p != null ? ` · ${sgn(c.p)} 30 min` : '')));
      chart.replaceChildren(depthSvg(b, more ? 25 : 12));
      lv.replaceChildren(levels(b, n));
      const lab = el('div', 'ob-lab'); lab.append(el('span', 'ob-bid', 'Bid'), el('span', 'ob-ask', 'Ask')); lv.prepend(lab);
      foot.replaceChildren(el('span', b.live ? 'ob-dot is-live' : 'ob-dot', ''), el('span', '', b.live ? 'Live · Revolut X' : `Revolut X · ${agoText(b.t)}`));
      box.dataset.live = b.live ? '1' : '0'; box.dataset.i = m.i.toFixed(3);
      if (!note.hidden) fillNote();
    }
    const visible = () => box.isConnected && !box.classList.contains('av-off') && !document.hidden;
    async function tick() {
      if (dead || !box.isConnected) { stop(); return; }
      if (!visible() && last) return;
      if (canLive() && failed < 3) {
        const b = await liveBook(s).catch(() => null);
        if (dead) return;
        if (b) { failed = 0; draw(b); return; }
        failed++;
      }
      const j = await load(); if (dead) return;
      const c = j && j.coins[s];
      if (c && c.bids && c.bids.length && c.asks && c.asks.length) draw({ bids: c.bids, asks: c.asks, t: c.t, live: false });
    }
    function stop() { dead = true; clearInterval(timer); }
    load().then((j) => { if (dead) return; if ((j && j.coins[s]) || canLive()) { tick(); timer = setInterval(tick, canLive() ? LIVE_EVERY : FILE_EVERY / 2); } });
    return { box, destroy: stop };
  }

  // ---- Markets: the ranking per group, live where the app can read Revolut X itself (Matteo, 17 Dec 2026, 23:04: "Yes" to the
  // ranking itself live on Android). While the card is on screen (Markets, its door open, no coin's page over it, the app in front)
  // the phone reads one coin's book about every 1.1 s: the coins on the lists first (each again about every 10 to 20 s), the
  // rest of the group in turn. A coin read in the last 2 minutes is ranked by those reads (their mean: one snapshot is mostly a
  // market maker's ladder moving); the others keep the VM's 30-minute figure. Thin books stay out. A 429 pauses it 30 s. ----
  const LIVE_WIN = 2 * 60e3, SHOWN_BONUS = 20e3;
  const LV = { reads: {}, at: {}, card: null, timer: null, busy: false, wait: 0, shown: new Set(), paintAt: 0, asked: [] };
  const sheetOpen = () => !!document.querySelector('.sheet:not([hidden]) .av, .sheet:not([hidden]) .av-book');
  const cardOn = () => { const c = LV.card; return !!(c && c.isConnected && c.getClientRects().length && !c.closest('[hidden]') && !document.hidden && !sheetOpen()); };
  function liveOf(s, now) {
    const rs = (LV.reads[s] || []).filter((x) => now - x.t <= LIVE_WIN);
    if (!rs.length) return null;
    return { p: rs.reduce((a, x) => a + x.i, 0) / rs.length, thin: rs[rs.length - 1].thin, n: rs.length, t: rs[rs.length - 1].t };
  }
  // the coin to read next: never read first, then the oldest read, the coins on the lists counted 20 s older
  function nextCoin(now) {
    const j = st.j; if (!j) return null; let best = null, bs = -1;
    for (const [s, c] of Object.entries(j.coins)) {
      if (!c || c.g !== st.group) continue;
      const age = LV.at[s] ? now - LV.at[s] : 1e12, sc = age + (LV.shown.has(s) ? SHOWN_BONUS : 0);
      if (sc > bs) { bs = sc; best = s; }
    }
    return best;
  }
  async function rankTick() {
    if (!LV.card || !LV.card.isConnected) { clearInterval(LV.timer); LV.timer = null; return; }
    if (LV.busy || !canLive() || !cardOn() || Date.now() < LV.wait || !st.j) return;
    const s = nextCoin(Date.now()); if (!s) return;
    LV.busy = true; LV.at[s] = Date.now();
    try {
      const b = await liveBook(s);
      if (b) {
        const m = measure(b), rs = LV.reads[s] || (LV.reads[s] = []);
        rs.push({ t: Date.now(), i: m.i, thin: m.B + m.A < 10000 || m.sp > 0.01 });
        while (rs.length && Date.now() - rs[0].t > LIVE_WIN) rs.shift();
        LV.asked.push(Date.now()); while (LV.asked.length && Date.now() - LV.asked[0] > 60e3) LV.asked.shift();
      }
    } catch (e) { if (e && e.code === 429) LV.wait = Date.now() + 30e3; }
    finally { LV.busy = false; }
    if (LV.card && LV.card.isConnected && Date.now() - LV.paintAt >= 2000 && LV.card.__lists) LV.card.__lists();
  }

  // Build 192: the VM's test in plain words: the shortest period that has an answer, else how far the count is
  function testLine(T) {
    const H = T.horizons || {}, W = { '15m': '15 minutes', '1h': '1 hour', '4h': '4 hours', '1d': '1 day' }, ks = ['15m', '1h', '4h', '1d'].filter((k) => H[k]);
    const k = ks.find((x) => H[x].verdict === 'holding') || ks.find((x) => H[x].verdict === 'losing' || H[x].verdict === 'luck');
    if (!k) return ks.length ? `Followed as a signal: too early to say (${H[ks[0]].n} of 300)` : '';
    const h = H[k], net = `${h.net < 0 ? '−' : '+'}${Math.abs(100 * h.net).toFixed(2)}%`;
    return `Followed for ${W[k]}: ${net} a trade after costs, ${{ holding: 'holding up', losing: 'losing', luck: 'could be luck' }[h.verdict]}`;
  }

  function rankCard(box) {
    box.classList.add('ob-rank');
    let lists = null;
    const rowsOf = (j, now) => {   // [sym, coin, pressure, live?] for the group
      const out = [], seen = new Set();
      for (const s of j.rank[st.group] || []) { seen.add(s); const c = j.coins[s]; if (!c) continue; const L = liveOf(s, now); if (L && L.thin) continue; const p = L ? L.p : c.p; if (p != null) out.push([s, c, p, !!L]); }
      for (const [s, c] of Object.entries(j.coins)) { if (seen.has(s) || !c || c.g !== st.group) continue; const L = liveOf(s, now); if (L && !L.thin) out.push([s, c, L.p, true]); }
      return out;
    };
    const paintLists = () => {
      const j = st.j; if (!j || !lists) return;
      const now = Date.now(); LV.paintAt = now;
      const list = rowsOf(j, now).sort((a, b) => b[2] - a[2]);
      const up = list.filter((x) => x[2] >= SOME).slice(0, 5), dn = list.filter((x) => x[2] <= -SOME).reverse().slice(0, 5), even = list.filter((x) => Math.abs(x[2]) < SOME).length;
      LV.shown = new Set([...up, ...dn].map((x) => x[0]));
      lists.replaceChildren();
      for (const [cap, rows, cls] of [[tested() ? 'Leans up' : 'More buyers', up, 'is-up'], [tested() ? 'Leans down' : 'More sellers', dn, 'is-down']]) {
        lists.appendChild(el('div', 'ob-cap ' + cls, cap));
        if (!rows.length) { lists.appendChild(el('p', 'g-muted ob-none', 'None now.')); continue; }
        for (const [s, c, p, live] of rows) {
          const r = lists.appendChild(el('button', 'ob-r' + (live ? ' is-live' : ''))); r.type = 'button'; r.dataset.sym = s;
          const bar = el('span', 'ob-bar ' + cls); bar.style.setProperty('--w', Math.min(100, Math.abs(p) * 100).toFixed(0) + '%');
          r.append(el('b', '', s), bar, el('span', 'ob-v', sgn(p)));
          r.setAttribute('aria-label', `${s}: pressure ${sgn(p)} ` + (live ? 'over the last 2 minutes, live' : 'over 30 minutes'));
          r.addEventListener('click', () => { if (window.SRLive && SRLive.openAsset && c.eid) { if (SRLive.wantPart) SRLive.wantPart('Book'); SRLive.openAsset({ id: c.eid, symbol: c.eto || s, name: '', exchange: '', type: 'Crypto' }); } });
        }
      }
      const T = j.test || {}, nLive = list.filter((x) => x[3]).length, on = canLive() && nLive > 0;
      if (even) lists.appendChild(el('p', 'g-muted ob-even', `${even} balanced (within ±${SOME})`));
      const f = lists.appendChild(el('p', 'g-muted ob-rfoot'));
      if (on) f.append(el('span', 'ob-dot is-live', ''));
      f.append((on ? `Live · ${nLive} of ${list.length} read in 2 min` : `Revolut X · ${agoText(j.made)}`) + ''); { const w = testLine(T); if (w) lists.appendChild(el('p', 'g-muted ob-rtest', w)); }
      f.title = 'Pressure: dollars waiting to buy against to sell within 1% of the price; live coins over the last 2 minutes, the others over 30 minutes (the VM). Thin books left out.';
      box.dataset.live = on ? '1' : '0';
    };
    const paint = () => {
      const j = st.j; box.querySelectorAll('.ob-rank-in').forEach((x) => x.remove());
      const inn = box.appendChild(el('div', 'ob-rank-in')); lists = null;
      if (!j) { inn.appendChild(el('p', 'g-muted', window.SRSync && window.SRSync.getFile ? 'Reading the order books…' : 'Only on a device with your GitHub sync key.')); return; }
      const tabs = inn.appendChild(el('div', 'ob-groups')); tabs.setAttribute('role', 'tablist');
      for (const [g, lab] of [['large', 'Large'], ['mid', 'Mid'], ['small', 'Small']]) {
        const n = Object.values(j.coins).filter((c) => c && c.g === g).length;
        const b = tabs.appendChild(el('button', 'ob-g' + (g === st.group ? ' is-on' : ''), `${lab} (${canLive() ? n : (j.rank[g] || []).length})`)); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(g === st.group));
        b.addEventListener('click', () => { st.group = g; try { localStorage.setItem('sr.obGroup', g); } catch (e) { /* not kept */ } paint(); });
      }
      lists = inn.appendChild(el('div', 'ob-lists'));
      paintLists();
    };
    box.__lists = paintLists;
    LV.card = box;
    if (canLive() && !LV.timer) LV.timer = setInterval(rankTick, GAP);
    paint(); load().then(() => { if (box.isConnected) paint(); });
    return box;
  }

  window.SROBook = { load, part, rankCard, symOf, measure, words, _st: st, _lv: LV };
})();
