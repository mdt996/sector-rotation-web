// "How often is a stop hit by chance?": the list, the 3D map and the table, for any part of the market (build 224; Matteo, 30 Dec 2026, 16:33: "this 3D map
// should be available for all sectors and assets, not only for the ones I own"). Before (219 to 223, in room.js) it held only his holdings and the ideas.
// One row a name: a holding, a company of a sector, a fund, a coin, or a whole sector (its middle large company). Along a row the stop stands further away;
// the height, the colour and the number say how many of 100 two-week periods (coins: ten days) hit it by the price's ordinary movement. The daily movement of
// every asset comes with the nightly scan (`sd`), his own from their daily candles. It states what happened: never a direction, never where to put a stop.
(function () {
  'use strict';
  const R = window.SRRoom, { el, pc, num, D, slider, small, ZONE, want } = R._h, { chance, many, times, kindIn, ofIdea, ofHolding, ofAsset, open } = R;
  const VIEW = 'sr.roomView', GROUP = 'sr.roomGroup', FIRST = 12, MORE = 20;   // sr.roomGroup: NEW KEY (224), the part of the market he looked at last
  const ls = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* now only */ } };

  // ---- the parts of the market ----
  const S = () => window.SRScreen || {}, index = () => (S().index ? S().index() : []), sectors = () => (S().sectors ? S().sectors() : []);
  const KIND = { ETF: 'Funds', Crypto: 'Crypto', Commodity: 'Commodities', Indices: 'Indices', Forex: 'Currencies' };
  const nameOf = (g) => (g === 'yours' ? 'what you hold' : g === 'sectors' ? 'all sectors' : KIND[g] || (sectors().find((x) => 's:' + x.sec === g) || {}).name || g.slice(2));
  const isGroup = (g) => g === 'yours' || g === 'sectors' || !!KIND[g] || sectors().some((x) => 's:' + x.sec === g);
  // the part an asset belongs to; a sector's own fund belongs to its sector
  function groupOf(o) {
    if (!o || o.mine || o.who) return 'yours'; const f = S().sectorOf ? S().sectorOf(o.sym) : null, r = index().find((x) => +x.id === +o.id); if (f) return 's:' + f;
    return r && r.cls === 'Stocks' ? (r.sec ? 's:' + r.sec : 'sectors') : r && KIND[r.cls] ? r.cls : 'sectors';
  }
  const word1 = (n) => n.toLowerCase().replace(/^the /, '').split(/[\s,.]+/)[0];
  // its assets: shares by size, one line a company (Shell has three listings), the rest by how many follow them
  function members(g, keepId) {
    const X = index().filter((r) => r.sd > 0 && (g[0] === 's' && g[1] === ':' ? r.cls === 'Stocks' && r.sec === g.slice(2) : r.cls === g)); if (g[1] !== ':') return X.sort((a, b) => (a.pop || 1e9) - (b.pop || 1e9));
    const by = new Map(); for (const r of X.sort((a, b) => (+b.id === keepId) - (+a.id === keepId) || (a.pop || 1e9) - (b.pop || 1e9))) { const k = word1(r.n), L = by.get(k) || by.set(k, []).get(k); if (!(r.cap > 0 && L.some((q) => Math.abs(q.cap / r.cap - 1) < 0.08))) L.push(r); }
    return [...by.values()].flat().sort((a, b) => b.cap - a.cap);
  }
  const called = (r) => (/^\d/.test(r.s) && r.n ? (r.n.length > 15 ? r.n.slice(0, 14).trim() + '…' : r.n) : r.s);   // Hong Kong's symbols are only numbers: on the map and in the table the name instead
  const middle = (L) => { const a = [...L].sort((p, q) => p - q), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; };
  const at = (o, far) => { const q = { ...o, dist: o.dist || far }; return { ...q, x: chance({ k: q.k, sd: q.sd, dist: q.dist, up: q.up, days: 10, close: q.close }) }; };
  // his: the ideas with a stop, and what he holds, as if a stop stood `far` away when he has none
  function yours(far) {
    const O = [], V = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, H = window.SRGuide ? window.SRGuide.holdings().filter((h) => h.value > 0 && h.ticker !== 'CASH') : [], off = (o) => Math.abs(o.stop / o.from - 1);
    for (const x of (V && V.ideas) || []) { const o = ofIdea(x); if (o && o.sd > 0) O.push({ ...o, kind: 'idea', label: `${o.sym} ${window.SRVi.first ? window.SRVi.first(o.who) : ''}`.trim(), dist: off(o), up: o.stop > o.from }); }
    const seen = new Set(); for (const h of H) { const o = ofHolding(h); if (!o || !(o.sd > 0) || !o.k || seen.has(o.sym)) continue; seen.add(o.sym); O.push({ ...o, kind: 'held', label: o.sym, dist: o.stop ? off(o) : 0, up: o.stop ? o.stop > o.from : false, as: !o.stop }); }
    return O.map((o) => at(o, far)).filter((o) => o.x);
  }
  // { P, n, of }: the names to show, out of how many
  function pick(g, far, n, focus) {
    if (g === 'yours') { const P = yours(far); return { P, n: P.length, of: P.length }; }
    if (g === 'sectors') { const P = sectors().map(({ sec, name }) => { const L = members('s:' + sec).filter((r) => kindIn(r) === 'big'); return { group: 's:' + sec, sym: name, label: name, name: `${L.length} large companies`, k: 'big', sd: middle(L.map((r) => r.sd)), as: true, kind: 'held' }; }).filter((o) => o.sd > 0).map((o) => at(o, far)).filter((o) => o.x); return { P, n: P.length, of: P.length }; }
    const id = focus && +focus.id, all = members(g, id).map((r) => ({ id: +r.id, sym: r.s, label: called(r), name: r.n, k: kindIn(r), sd: r.sd, from: r.px, as: true, kind: 'held' })).filter((o) => o.k && at(o, far).x), L = all.slice(0, n), f = id && !L.some((o) => o.id === id) ? all.find((o) => o.id === id) || (focus.sd > 0 && focus.k ? { ...focus, label: focus.sym, stop: null, as: true, kind: 'held' } : null) : null; if (f) L.push(f);
    return { P: L.map((o) => at({ ...o, dist: 0 }, far)).filter((o) => o.x), n: Math.min(n, all.length), of: all.length };
  }
  // the rows of the map and the table, calm at one end and wild at the other
  const rowsOf = (P) => { const st = D().stops, L = P.map((o) => ({ o, row: st.map((d) => (chance({ k: o.k, sd: o.sd, dist: d, up: o.up, days: 10, close: o.close }) || { p: 0 }).p) })); return L.sort((a, b) => a.row.reduce((p, q) => p + q, 0) - b.row.reduce((p, q) => p + q, 0)); };

  // ---- the sheet ----
  let last = null;
  function map(focus, group, v0) {
    if (!window.SRPlan) return; const mine = !!yours(0.05).length || !!(window.SRGuide && window.SRGuide.holdings().some((h) => h.value > 0 && h.ticker !== 'CASH')), was = ls(GROUP);
    let far = 0.05, view = v0 || ls(VIEW), sel = focus ? focus.sym : '', g = isGroup(group) ? group : isGroup(was) ? was : 'yours', n = MORE; if (!['3d', 'table'].includes(view)) view = 'list'; if (g === 'yours' && !mine && !group) g = 'sectors';
    window.SRPlan.sheet('How often is a stop hit by chance?', 'map-sheet', (s) => {
      const bar = s.appendChild(el('div', 'rm-bar')), sel1 = bar.appendChild(el('select', 'rm-pick')), look = bar.appendChild(el('button', 'rm-look', 'Any asset')), find = s.appendChild(el('div', 'rm-find')), seg = s.appendChild(el('div', 'vi-seg')), lead = s.appendChild(el('p', 'rm-p')), sl = slider(s, far, (f) => { far = f; draw(); }), box = s.appendChild(el('div', 'rm-map')), key = s.appendChild(el('div', 'rm-key')), say = s.appendChild(el('div', 'rm-say'));
      key.append(el('span', 'is-lo', 'rarely, under 20'), el('span', 'is-mid', 'sometimes'), el('span', 'is-hi', 'often, over 50')); say.setAttribute('aria-live', 'polite'); look.type = 'button'; find.hidden = true; sel1.setAttribute('aria-label', 'The part of the market');
      const opt = (p, v, t) => { const o = p.appendChild(el('option', '', t)); o.value = v; }, og = (t) => { const o = sel1.appendChild(el('optgroup')); o.label = t; return o; };
      function options() { sel1.replaceChildren(); if (mine || g === 'yours') opt(sel1, 'yours', 'What you hold'); opt(sel1, 'sectors', 'All sectors'); const a = og('One sector'); for (const x of sectors()) opt(a, 's:' + x.sec, x.name); const b = og('Other kinds'); for (const [k, t] of Object.entries(KIND)) opt(b, k, t); sel1.value = g; }
      sel1.addEventListener('change', () => go(sel1.value)); look.addEventListener('click', () => { find.hidden = !find.hidden; look.setAttribute('aria-expanded', String(!find.hidden)); if (!find.hidden) find.querySelector('input').focus(); }); finder(find, (o) => open(o, { map: true, far, cube: view === '3d' }));
      const go = (k) => { g = k; n = MORE; sel = ''; keep(GROUP, g); sel1.value = g; draw(); };
      let V = null, tried = false;
      // a tap in the list: a sector opens its companies, an asset its own sheet. On the map: first what the dot says, then the same from there
      const into = (o) => (o.group ? go(o.group) : open(o, { map: true, far, cube: view === '3d' }));
      function tell(o) {
        say.replaceChildren(); if (view !== '3d') { say.hidden = true; return; } say.hidden = false; if (!o) { say.appendChild(el('p', '', 'Turn it with a finger. Tap a dot for its figures.')); return; }
        say.appendChild(el('p', '', `${o.label}: moves ${pc(o.sd)} a day. A stop ${pc(o.dist)} away is ${o.close ? 'passed' : 'hit'} ${times(o.x)}.`)); const b = say.appendChild(el('button', '', o.group ? `Its companies ›` : `Open ${o.sym} ›`)); b.type = 'button'; b.addEventListener('click', () => into(o));
      }
      const count = (q, m) => (g === 'yours' ? '' : g === 'sectors' ? 'Each sector: its middle large company.' : `The ${Math.min(m, q.of)} ${g[1] === ':' ? 'largest' : 'most followed'} of ${q.of}.`), SPAN = () => (g === 'Crypto' ? 'ten-day' : 'two-week');
      function draw() {
        const big = view === 'list' ? n : FIRST, q = pick(g, far, big, focus), P = q.P; sl.hidden = view === 'table' || (P.length > 0 && !P.some((o) => o.as)); for (const e of [key]) e.hidden = !P.length;
        lead.textContent = [count(q, big), view === '3d' ? (g === 'yours' ? 'Higher and redder: hit more often.' : g === 'sectors' ? '' : 'Higher: hit more often.') : g === 'yours' || view === 'list' && g !== 'sectors' ? `Hits in 100 ${SPAN()} periods.` : 'Hits in 100.'].filter(Boolean).join(' ');
        if (!P.length) { V.none(!index().length ? 'The list of assets is on its way.' : g === 'yours' ? 'Reading the last 20 days of what you hold.' : 'These figures come with tonight’s scan.'); tell(null); more(); return; }
        const p = P.find((o) => o.label === sel || o.sym === sel); V.set(P, p ? p.label : ''); tell(p); if (view === 'list' && q.of > q.n) { const b = V.more(`Show ${Math.min(2 * MORE, q.of - q.n)} more`); b.addEventListener('click', () => { n += 2 * MORE; draw(); }); } if (!P.some((o) => o.id) && g !== 'sectors') more();
      }
      const more = () => { if (tried || !S().loadWide || (index().length && index().some((r) => r.sd > 0))) return; tried = true; Promise.resolve(S().loadWide(index().length > 0)).then(() => { if (box.isConnected) { options(); draw(); } }).catch(() => null); };   // the list not here yet, or one kept from before it held these figures
      function mode() {
        box.replaceChildren(); V = (view === 'list' ? list : view === 'table' ? table : cube)(box, (o) => { if (view !== '3d') return into(o); sel = o ? o.label : ''; tell(o); return V.mark(sel); }, () => { view = 'list'; mode(); });
        for (const b of seg.children) { const on = b.dataset.k === view; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); } draw();
      }
      for (const [k, t] of [['list', 'List'], ['3d', '3D map'], ['table', 'Table']]) { const b = seg.appendChild(el('button', '', t)); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { view = k; keep(VIEW, k); mode(); }); }
      last = () => ({ g, view }); options(); mode(); more(); small(s, null, ['A sector: the middle one of its companies worth 10 billion dollars or more.', 'How much each moves a day comes with the nightly scan.']);
      const J = window.SRVi && window.SRVi.data ? window.SRVi.data() : null, ids = [...((J && J.ideas) || []).filter((x) => x.id && x.stop > 0).map((x) => +x.id), ...(window.SRGuide && window.SRLive ? window.SRGuide.holdings().map((h) => (SRLive.liveOf(h) || {}).id) : [])]; want([...new Set(ids)], () => { if (box.isConnected && g === 'yours') draw(); });
    }, true);
  }
  // any asset by its name or symbol: the app's own list at once, eToro's search when that has little
  function finder(w, then) {
    const q = w.appendChild(el('input')), L = w.appendChild(el('div', 'rm-found')); q.type = 'search'; q.placeholder = 'Name or symbol'; q.setAttribute('aria-label', 'Find any asset by its name or symbol'); q.autocomplete = 'off'; q.spellcheck = false; let no = 0, t = 0;
    const show = (X, end) => { L.replaceChildren(); for (const r of X.slice(0, 6)) { const b = L.appendChild(el('button')); b.type = 'button'; b.append(el('b', '', r.symbol), el('span', '', r.name || '')); b.addEventListener('click', () => { const get = () => ofAsset(r), o = get(), miss = () => { b.querySelector('span').textContent = 'Too little daily history to count from.'; }; if (o && o.sd > 0) return then(o); b.querySelector('span').textContent = 'Reading its last 20 days.'; return want([r.id], () => { const z = get(); if (!b.isConnected) return; if (z && z.sd > 0) { b.querySelector('span').textContent = r.name || ''; then(z); } else miss(); }); }); } if (!X.length && end) L.appendChild(el('p', 'rm-p', 'Nothing found.')); };
    q.addEventListener('input', () => { const v = q.value.trim(), my = ++no; clearTimeout(t); if (!v) { L.replaceChildren(); return; } const X = window.SRLive && SRLive.near ? SRLive.near(v) : []; show(X, false); if (X.length < 3 && window.SRLive && SRLive.search) t = setTimeout(() => SRLive.search(v).catch(() => []).then((Y) => { if (my !== no) return; const ids = new Set(X.map((r) => +r.id)); show([...X, ...Y.filter((r) => !ids.has(+r.id))], true); }), 450); });
  }
  const none = (box) => (t) => box.replaceChildren(el('p', 'rm-p', t));

  // the list, most often hit first, as if a stop stood where the slider says; the ideas at their own stop
  function list(box, tap) {
    const line = (o) => { const b = box.appendChild(el('button', 'rm-row')); b.type = 'button'; b.dataset.k = o.sym; const n = b.appendChild(el('span', 'rm-n')); n.append(el('b', '', o.sym), el('small', '', o.as ? o.name || '' : `${o.kind === 'idea' ? (window.SRVi.first ? window.SRVi.first(o.who) : '') + ', ' : ''}stop ${num(o.stop)}`)); const u = b.appendChild(el('i')).appendChild(el('u', 'is-' + ZONE(o.x))); u.style.width = Math.max(2, Math.min(100, o.x.p)) + '%'; b.appendChild(el('b', 'rm-v', many(o.x).replace('about ', '').replace('under ', '<').replace('over ', '>'))); b.setAttribute('aria-label', `${o.sym}: hit ${times(o.x)}${o.group ? '; opens its companies' : ''}`); b.addEventListener('click', () => tap(o)); };
    const set = (L, on) => { box.replaceChildren(); const by = (a, b) => b.x.p - a.x.p || (a.sym < b.sym ? -1 : 1), H = L.filter((o) => o.as).sort(by), I = L.filter((o) => !o.as).sort(by); for (const [t, G] of [['What you hold', H], ['With a stop of their own', I]]) { if (G.length && H.length && I.length) box.appendChild(el('h4', 'rm-h', t)); G.forEach(line); } if (on) for (const b of box.children) b.classList.toggle('is-me', b.dataset.k === on); };
    return { set, none: none(box), mark() { /* a tap opens it */ }, more(t) { const b = box.appendChild(el('button', 'rm-more', t)); b.type = 'button'; return b; } };
  }
  const ZC = { lo: [46, 158, 122], mid: [214, 168, 60], hi: [226, 92, 72] }, colOf = () => (p) => { const u = Math.max(0, Math.min(1, (p - 14) / 7)), v = Math.max(0, Math.min(1, (p - 49) / 7)), f = 0.84 + 0.24 * (p < 17.5 ? p / 17.5 : p <= 52.5 ? (p - 17.5) / 35 : (p - 52.5) / 47.5); return ZC.mid.map((m, i) => Math.min(255, Math.round((v > 0 ? m + (ZC.hi[i] - m) * v : ZC.lo[i] + (m - ZC.lo[i]) * u) * (u < 1 && u > 0 || v < 1 && v > 0 ? 0.96 : f)))); };
  const ink = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 140 ? '#14122a' : '#fff');
  const isDark = () => { const c = getComputedStyle(document.body).getPropertyValue('--color-panel').trim() || getComputedStyle(document.body).backgroundColor, m = /#([0-9a-f]{6})/i.exec(c), v = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : (c.match(/\d+/g) || [0, 0, 0]).map(Number); return v[0] + v[1] + v[2] < 380; };
  const yAt = (d) => { const S = D().stops; let j = 0; while (j + 2 < S.length && d > S[j + 1]) j++; return Math.max(0, Math.min(S.length - 1, j + (d - S[j]) / (S[j + 1] - S[j]))); };
  // the table: the same rows as numbers, the wildest first; a stop of its own is ringed
  function table(box, tap) {
    const set = (P, on) => {
      const st = D().stops, col = colOf(isDark()), t = el('table', 'rm-t'), hr = t.appendChild(el('thead')).appendChild(el('tr')), b = t.appendChild(el('tbody')); hr.appendChild(el('td')); for (const d of st) hr.appendChild(el('th', '', Math.round(100 * d) + '%'));
      for (const { o, row } of rowsOf(P).reverse()) { const tr = b.appendChild(el('tr', o.label === on ? 'is-me' : '')), h = tr.appendChild(el('th')).appendChild(el('button', '', o.label)); h.type = 'button'; h.addEventListener('click', () => tap(o)); const j = o.as ? -1 : st.reduce((a, d, i) => (Math.abs(d - o.dist) < Math.abs(st[a] - o.dist) ? i : a), 0); row.forEach((v, i) => { const td = tr.appendChild(el('td', i === j ? 'is-on' : '')), c = col(v); td.style.background = `rgb(${c})`; td.style.color = ink(c); td.appendChild(el('span', '', String(Math.round(v)))); }); }
      box.replaceChildren(t);
    };
    return { set, none: none(box), mark() { /* a tap opens it */ } };
  }

  // the 3D map of the same rows, each name a dot where its stop stands
  function cube(box, tap, slow) {
    let V = null; const set = (P, on) => { const L = rowsOf(P); if (!V) { box.replaceChildren(); V = solid(box, tap, slow); } V.set(L.map(({ o }, i) => ({ ...o, at: i })), on, L.map((z) => z.row)); };
    return { set, none(t) { V = null; none(box)(t); }, mark: (l) => V && V.mark(l), _state: () => V && V._state() };
  }
  // 3D: the rows as a landscape, drawn on a plain canvas, the furthest squares first; one finger turns it. ends: the words at its first and its last row.
  // set(P, name, T): P the dots { label, dist, x, at: its row }, T the rows, each with its figure at every distance
  function solid(box, tap, slow, ends) {
    const cv = box.appendChild(el('canvas', 'rm-cv')), x = cv.getContext('2d'), M = D().stops.length - 1, dark = isDark(), col = colOf(dark), W = () => box.clientWidth || 340, H = () => Math.min(420, Math.max(290, Math.round(W() * 0.92)));
    let T = [], N = 1, yaw = -0.62, tilt = 0.52, P = [], on = '', spots = [], frame = 0, cost = []; cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A map: calm prices and far stops low, wild prices and near stops high. The list and the table have the numbers.');
    const at = (i, j) => { const a = Math.min(N - 1, Math.floor(i)), b = Math.min(M - 1, Math.floor(j)), u = i - a, v = j - b; return T[a][b] * (1 - u) * (1 - v) + T[a + 1][b] * u * (1 - v) + T[a][b + 1] * (1 - u) * v + T[a + 1][b + 1] * u * v; };
    const pro = (i, j, p) => { const X = i / N - 0.5, Y = 0.5 - j / M, Z = p / 100 - 0.42, c = Math.cos(yaw), s = Math.sin(yaw), a = X * c - Y * s, b = X * s + Y * c, k = 1 / (1 + 0.22 * b), w = Math.min(W(), H() * 1.08) * 0.66, up = Math.cos(tilt) * Z * 0.86 + Math.sin(tilt) * b; return [W() / 2 + a * w * k, H() * 0.4 - up * w * k, b]; };
    function paint() {
      frame = 0; const t0 = performance.now(), r = Math.min(3, window.devicePixelRatio || 1), w = W(), h = H(); if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); cv.style.height = h + 'px'; } x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
      const fg = dark ? '#e9e9f2' : '#1d1b2e', mu = dark ? '#9a9ab0' : '#6a6880', move = !!(d && d.far > 3), K = move ? 3 : 7, KN = Math.max(1, Math.ceil((move ? 20 : 45) / N)), Q = []; if (!T.length) return; x.lineWidth = 1; x.strokeStyle = dark ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.14)'; x.beginPath(); for (let i = 0; i <= N; i++) { const a = pro(i, 0, 0), b = pro(i, M, 0); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } for (let j = 0; j <= M; j++) { const a = pro(0, j, 0), b = pro(N, j, 0); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } x.stroke();
      for (let i = 0; i < N * KN; i++) for (let j = 0; j < M * K; j++) { const a = i / KN, b = j / K, d = 1 / K, e = 1 / KN, c = [[a, b], [a + e, b], [a + e, b + d], [a, b + d]].map(([u, v]) => pro(u, v, at(u, v))); Q.push([c.reduce((q, z) => q + z[2], 0), c, at(a + e / 2, b + d / 2)]); }
      Q.sort((a, b) => b[0] - a[0]); for (const [, c, p] of Q) { const k = `rgb(${col(p)})`; x.fillStyle = k; x.strokeStyle = k; x.beginPath(); c.forEach((z, i) => (i ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]))); x.closePath(); x.fill(); x.stroke(); }
      x.strokeStyle = dark ? 'rgba(10,10,22,.35)' : 'rgba(255,255,255,.55)'; x.lineWidth = 0.8; for (let i = 0; i <= N; i++) { x.beginPath(); for (let j = 0; j <= M * K; j++) { const z = pro(i, j / K, at(i, j / K)); if (j) x.lineTo(z[0], z[1]); else x.moveTo(z[0], z[1]); } x.stroke(); } for (let j = 0; j <= M; j++) { x.beginPath(); for (let i = 0; i <= N * KN; i++) { const z = pro(i / KN, j, at(i / KN, j)); if (i) x.lineTo(z[0], z[1]); else x.moveTo(z[0], z[1]); } x.stroke(); }
      // the words on the floor's near edges, and the height
      x.textAlign = 'center'; const front = pro(0, 0, 0)[2] + pro(N, 0, 0)[2] < pro(0, M, 0)[2] + pro(N, M, 0)[2] ? -0.55 : M + 0.55, side = pro(0, 0, 0)[2] + pro(0, M, 0)[2] < pro(N, 0, 0)[2] + pro(N, M, 0)[2] ? -0.09 * N : N * 1.09, had = [];
      const put = (t, i, j) => { const z = pro(i, j, 0), q = x.measureText(t).width / 2 + 4, a = Math.max(q, Math.min(w - q, z[0])), c = Math.min(h - 6, z[1] + 5); if (had.some((o) => Math.abs(o[0] - a) < o[2] + q && Math.abs(o[1] - c) < 14)) return; had.push([a, c, q]); x.fillText(t, a, c); };   // the names of the two sides first; a figure that would touch another is left out
      x.fillStyle = fg; x.font = '650 13px Archivo, system-ui, sans-serif'; const F2 = front < 0 ? front - 0.35 : front + 0.35, S2 = side < 0 ? side - 0.08 * N : side + 0.08 * N; { const e = ends || ['calm price', 'wild price']; put(e[0], N * 0.12, F2); put(e[1], N * 0.88, F2); } put('near stop', S2, 0.7); put('far stop', S2, M - 0.7);
      for (const [t, i, j] of [['often hit', N * 0.86, 0.75], ['rarely hit', N * 0.14, M - 1]]) { const z = pro(i, j, at(i, j)), q = x.measureText(t).width / 2 + 4; x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3; x.lineJoin = 'round'; const a = Math.max(q, Math.min(w - q, z[0])); x.strokeText(t, a, z[1]); x.fillText(t, a, z[1]); had.push([a, z[1], q]); }
      // the dots on their stems, the nearest last; a name is left out where it would cover another
      spots = P.map((o) => { const i = o.at, j = yAt(o.dist), a = pro(i, j, 0), b = pro(i, j, Math.max(o.x.p, at(i, j))); return { o, a, b, z: b[2] }; }).sort((p, q) => (p.o.label === on) - (q.o.label === on) || q.z - p.z); const taken = [...spots.map((q) => [q.b[0] - 6, q.b[1] - 18, 12, 12]), ...had.map(([a, c, q]) => [a - q, c - 11, 2 * q, 14])]; x.font = '600 12px Archivo, system-ui, sans-serif'; x.textAlign = 'left';
      for (const q of spots) { const y = q.b[1] - 12, me = q.o.label === on; x.strokeStyle = fg; x.lineWidth = me ? 1.6 : 1; x.beginPath(); x.moveTo(q.b[0], q.b[1]); x.lineTo(q.b[0], y); x.stroke(); x.beginPath(); x.arc(q.b[0], y, me ? 6.5 : 4.5, 0, 7); x.fillStyle = q.o.kind === 'idea' ? '#a99bff' : '#ffffff'; x.fill(); x.strokeStyle = '#14122a'; x.lineWidth = 1.8; x.stroke(); q.y = y; }
      for (const q of [...spots].reverse()) { const tw = x.measureText(q.o.label).width, me = q.o.label === on; for (const [dx, dy] of [[9, 4], [-tw - 9, 4], [-tw / 2, -11], [9, -9], [-tw - 9, -9], [9, 17], [-tw / 2, 24], [-tw / 2, -27], [-tw / 2, 40], [-tw / 2, -43], [-tw / 2, 56], [-tw / 2, -59]]) { const b = [q.b[0] + dx, q.y + dy - 11, tw, 14]; if (b[0] < 2 || b[0] + tw > w - 2 || b[1] < 2) continue; if (taken.some((t) => b[0] < t[0] + t[2] + 3 && t[0] < b[0] + b[2] + 3 && b[1] < t[1] + t[3] && t[1] < b[1] + b[3])) continue; taken.push(b); if (Math.abs(dy) > 22) { x.lineWidth = 1; x.strokeStyle = fg; x.globalAlpha = 0.55; x.beginPath(); x.moveTo(q.b[0], q.y + (dy > 0 ? 6 : -6)); x.lineTo(q.b[0], q.y + (dy > 0 ? dy - 11 : dy + 4)); x.stroke(); x.globalAlpha = 1; } x.lineWidth = 3.5; x.lineJoin = 'round'; x.strokeStyle = dark ? 'rgba(10,10,20,.88)' : 'rgba(255,255,255,.92)'; x.strokeText(q.o.label, b[0], b[1] + 11); x.fillStyle = me ? (dark ? '#fff' : '#000') : fg; x.fillText(q.o.label, b[0], b[1] + 11); q.named = true; break; } }
      if (move) cost.push(performance.now() - t0); if (move && cost.length === 8 && cost.slice(3).sort((a, b) => a - b)[2] > 90 && slow) slow();   // a slow phone: the flat view
    }
    const again = () => { if (!frame) frame = requestAnimationFrame(paint); }; let d = null;   // coarser while a finger turns it, sharp when it rests
    cv.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, yaw, tilt, far: 0 }; if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (q) { /* a pointer of a test */ } } });
    cv.addEventListener('pointermove', (e) => { if (!d) return; const a = e.clientX - d.x, b = e.clientY - d.y; d.far = Math.max(d.far, Math.hypot(a, b)); yaw = d.yaw + a * 0.009; tilt = Math.max(0.15, Math.min(1.25, d.tilt + b * 0.006)); again(); });
    cv.addEventListener('pointerup', (e) => { if (d && d.far < 7) { const r = cv.getBoundingClientRect(), a = e.clientX - r.left, b = e.clientY - r.top, q = spots.map((s) => [Math.hypot(s.b[0] - a, s.y - b), s.o]).sort((m, n) => m[0] - n[0])[0]; tap(q && q[0] < 34 ? q[1] : null); } d = null; again(); }); cv.addEventListener('pointercancel', () => { d = null; again(); });
    cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; tilt = Math.max(0.15, Math.min(1.25, tilt + k[1])); again(); });
    if (window.ResizeObserver) new ResizeObserver(again).observe(box); return { set(L, l, G) { P = L; on = l; T = G.length === 1 ? [G[0], G[0]] : G; N = Math.max(1, T.length - 1); again(); }, mark(l) { on = l; again(); }, _state: () => ({ yaw, tilt, spots: spots.map((s) => ({ l: s.o.label, x: s.b[0], y: s.y, named: !!s.named })), cost }) };
  }
  window.SRRoomMap = { yAt, map, yours, pick, members, groupOf, nameOf, isGroup, rowsOf, solid, last: () => (last ? last() : {}) };
})();
