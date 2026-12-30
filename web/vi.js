// Gareth Soloway and his team (Verified Investing), summed up every day (build 203; Matteo, 28 Dec 2026: "why don't you add a section that summarizes every
// day the suggestions of Gareth and his team?", "In this way I do not need to watch his videos entirely"). The summary is written by Claude's daily task from
// what Gemini saw and heard in each video and from VI Live's notes (sync repository: VI.md, tools/vi_day.py, vi/latest.json); the prices beside it are
// eToro's, live. Private: read with Matteo's own GitHub key only, never published, never served by the Worker. Their opinions, never advice of the app's.
(function () {
  'use strict';
  const KEY = 'sr.vi', KEYL = 'sr.viList', EVERY = 30 * 6e4, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let D = null, at = 0, busy = null, seg = 'ideas'; const days = new Map();
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (good(c)) D = c; } catch (e) { D = null; }
  // build 211 (Matteo, 29 Dec 2026: "make sure you watch all videos"): every video of the last two weeks, watched in full or not yet, the members' ones too
  // (sync repository, tools/vi_list.py, vi/list.json). It changes between two summaries, so it is a file of its own; private like the rest
  // build 212: `N` is the count against what the channels really PUBLISHED (tools/vi_feed.py): { since, count: [watched in full, published], own: the same for Gareth's own channel,
  // left: minutes still to watch, read: when the channels were last asked }. Before, the list held only what had been looked for, and could say "all" with 34 missing
  let V = [], N = null, vAt = 0; const tally = (j) => (j && Array.isArray(j.count) && j.since ? { since: j.since, count: j.count, own: j.own || [0, 0], left: j.left || 0, read: j.read || '', miss: j.miss || [], heard: j.heard || null, posts: j.posts && Array.isArray(j.posts.count) && Array.isArray(j.posts.items) ? j.posts : null } : null); const goodList = (j) => !!(j && Array.isArray(j.videos) && j.videos.every((v) => v && v.id && v.day && v.state));
  try { const c = JSON.parse(localStorage.getItem(KEYL)); if (goodList(c)) { V = c.videos; N = tally(c); } } catch (e) { V = []; }
  function takeList(j) { if (!goodList(j) || JSON.stringify([j.videos, tally(j)]) === JSON.stringify([V, N])) return false; V = j.videos; N = tally(j); try { localStorage.setItem(KEYL, JSON.stringify({ videos: V, ...(N || {}) })); } catch (e) { /* this session only */ } return true; }
  const mayRead = () => { const S = window.SRSync; return !!(S && S.getFile && !(S.canWrite && !S.canWrite())); };
  function loadList() { if (!mayRead() || Date.now() - vAt < 2 * 6e4) return Promise.resolve(false); vAt = Date.now(); return window.SRSync.getFile('vi/list.json').then(takeList, () => { vAt = 0; return false; }); }
  function good(d) { return !!(d && /^\d{4}-\d\d-\d\d$/.test(d.date) && Array.isArray(d.ideas) && Array.isArray(d.market) && Array.isArray(d.videos)); }
  const redraw = () => { if (window.SRApp && SRApp.renderDraw) SRApp.renderDraw('today'); };
  function load(force) {
    const S = window.SRSync; if (busy || !S || !S.getFile || (S.canWrite && !S.canWrite()) || (!force && Date.now() - at < EVERY)) return busy || Promise.resolve(D);
    at = Date.now(); const li = loadList(); busy = S.getFile('vi/latest.json').then(async (j) => { if (await li) redraw(); busy = null; if (good(j) && JSON.stringify(j) !== JSON.stringify(D)) { D = j; try { localStorage.setItem(KEY, JSON.stringify(j)); } catch (e) { /* this session only */ } redraw(); } return D; }, () => { busy = null; at = 0; return D; }); return busy;
  }
  const price = (id) => { const q = id && window.SRLive && SRLive.quotes ? SRLive.quotes.get(+id) : null; if (q && q.price > 0) return q.price; const r = id && window.SRScreen && window.SRScreen.all ? window.SRScreen.all().find((x) => +x.id === +id) : null; return r && r.px > 0 ? r.px : null; };
  const num = (v) => (v == null ? '' : v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+(+v).toPrecision(5))), day = (s, o) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', o || { day: 'numeric', month: 'short' });
  const held = () => { try { return new Set((window.SRGuide ? window.SRGuide.holdings() : []).filter((h) => h.value > 0).map((h) => { const l = window.SRLive && SRLive.liveOf ? SRLive.liveOf(h) : null; return l ? +l.id : 0; }).filter(Boolean)); } catch (e) { return new Set(); } };
  const mid = (x) => (x.entry ? (x.entry[0] + x.entry[1]) / 2 : null);
  // where an idea stands against the live price: worked out here, from their levels only. Never "buy" or "sell"
  function stand(x, p) {
    if (!p) return { k: '', say: '' }; const L = x.side === 'long' ? 1 : -1, t = x.targets && x.targets[0];
    if (x.state === 'closed') return { k: '', say: 'closed' };
    if (x.stop && L * (p - x.stop) <= 0) return { k: 'bad', say: 'past their stop' };
    if (t && L * (p - t) >= 0) return { k: 'ok', say: 'target reached' };
    if (!x.entry) return { k: '', say: '' };
    if (x.state === 'in') { const g = 100 * L * (p / mid(x) - 1); return { k: g >= 0 ? 'ok' : 'bad', say: `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}% so far` }; }   // he is in: what it made
    const [a, b] = x.entry; if (p >= a * 0.997 && p <= b * 1.003) return { k: 'warn', say: 'at its price' };
    const e = p < a ? a : b, d = 100 * Math.abs(p / e - 1); return { k: d <= 1.5 ? 'warn' : '', say: `${d < 10 ? d.toFixed(1) : Math.round(d)}% away` };
  }
  const NOTE = { full: ['ok', 'Watched in full'], part: ['warn', 'Watched, a part missing'], notes: ['warn', 'Not watched yet, summed up from notes'], wait: ['warn', 'Not watched yet'], live: ['off', 'Not finished yet'] };
  // the videos of a summary: those of its day (for the newest one also those that came after it), then older ones it draws on or that are still to be watched
  function rows(E) {
    const own = new Map(E.videos.map((v) => [v.id, v])), used = new Set(), newest = !D || E.date >= D.date, of = (v) => { const e = own.get(v.id) || {}; used.add(v.id); return { ...e, ...v, title: v.title || e.title, sec: v.sec || e.sec, gist: e.gist, told: own.has(v.id), state: v.state === 'wait' && own.has(v.id) ? 'notes' : v.state }; };
    const day = V.filter((v) => v.day === E.date || (newest && v.day > E.date)).map(of), last = (E.before || [])[0] || new Date(Date.parse(E.date + 'T12:00:00Z') - 4 * 864e5).toISOString().slice(0, 10), old = V.filter((v) => v.day < E.date && (own.has(v.id) || (newest && (v.state !== 'full' || v.day > last)))).map(of);   // those since the summary before (a weekend's belong to Monday's)
    for (const e of E.videos) if (!used.has(e.id)) { const d = String(e.at || '').slice(0, 10) || E.date; (d < E.date ? old : day).push({ ...e, day: d, told: true, state: e.watched || 'notes' }); }
    // the newest summary also shows everything published that nobody has watched yet: Gareth's own channel first, then the newest
    const todo = newest ? old.filter((v) => !v.told && (v.state === 'wait' || v.state === 'part') && (!N || v.day >= N.since)).sort((a, b) => !!b.own - !!a.own || (a.at < b.at ? 1 : -1)) : [];
    // the summary's own order (build 214: Gareth's newest first, an advert never above it), then what came after it was written, and what is still to come last; a video of a later day stands above them all
    const place = new Map(E.videos.map((v, i) => [v.id, i])), at = (v) => (v.state === 'live' ? 2e3 : v.day > E.date ? -1 : place.has(v.id) ? place.get(v.id) : 1e3);
    day.sort((a, b) => at(a) - at(b));
    return { day, old: old.filter((v) => !todo.includes(v) && (v.told || v.state === 'full' || !N)), todo, full: day.filter((v) => v.state === 'full').length, n: day.filter((v) => v.state !== 'live').length };
  }
  // the day he last spoke of it (Matteo, 29 Dec 2026: "give more weight to gareth's latest videos, using the previous ones also to create the context"): set by
  // tools/vi_day.py (`last`), else the day of its video. '' = said on the day of the summary; an older word is never shown as if it were said that day
  function since(E, x) { const v = x.src && V.find((q) => q.id === x.src), e = x.src && E.videos.find((q) => q.id === x.src), d = x.last || (v && v.day) || String((e && e.at) || x.at || '').slice(0, 10); return /^\d{4}-\d\d-\d\d$/.test(d) && d < E.date ? d : ''; }
  // ---- build 215: who, which day, at which hour (Matteo, 29 Dec 2026, 19:07: "gainview should say in which day and at which hour gareth or Verified investing team
  // said that. Make alqays sure you cover all its members with particular focus on Gareth ... followed by Drew Disek, and Nick Valdez in order of trust") ----
  const TRUST = ['Gareth Soloway', 'Drew Dosek', 'Nick Valdez', 'Lawton Ho', 'Jake Sweeney', 'Tabby Pearce'], TZ = 'Europe/Paris', DAY = 864e5;
  // build 218 (Matteo, 29 Dec 2026, 23:19: "In gainview you should also consider the Verified investing app posts inside the gareth area ... and integrate those info with the ones got from
  // watching every vidro"): a post signed "Verified Investing" is the house's, by nobody: never Gareth's. A post opens in the members' app, where his own login is
  const HOUSE = 'Verified Investing', fn = (w) => { if (String(w || '').trim() === HOUSE) return 'The house'; const k = String(w || '').trim().split(' ')[0]; return /^tab/i.test(k) ? 'Tabby' : k; }, rank = (x) => { const i = TRUST.findIndex((w) => fn(w) === fn(x && x.who)); return i < 0 ? TRUST.length : i; };
  // the moment it was said: vi_day.py's `said` (in a live show the hour and the second in it), else from its video; a day alone when no hour is known
  function said(E, x) {
    if (x.said) return x.said; const v = x.src && V.find((q) => q.id === x.src), e = x.src && E.videos.find((q) => q.id === x.src), at = (v && v.at) || (e && e.at) || x.at || '';
    if (/T\d\d:\d\d/.test(at)) { const t = Date.parse(at) + (v && v.stream && x.t ? x.t * 1000 : 0); if (t) return new Date(t).toISOString(); } return x.last || (v && v.day) || String(at).slice(0, 10) || E.date;
  }
  const parDay = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ }), dayOf = (s) => (s.length > 10 ? parDay(Date.parse(s)) : s), SHUT = new Set(['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);   // New York's exchange is shut
  function tell(s, now) {   // "today 15:26", "yesterday 23:12", "Thu 24 Dec 19:47"; without an hour: the day
    const d = dayOf(s), n = now || Date.now(), h = s.length > 10 ? ' ' + new Date(s).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '';
    return (d === parDay(n) ? 'today' : d === parDay(n - DAY) ? 'yesterday' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')) + h;
  }
  function age(s, now) {   // older than two trading days: how many days, else ''
    const a = Date.parse(dayOf(s) + 'T12:00:00Z'), b = Date.parse(parDay(now || Date.now()) + 'T12:00:00Z'); let n = 0; for (let t = a + DAY; t <= b && n < 3; t += DAY) { const w = new Date(t).getUTCDay(); if (w && w < 6 && !SHUT.has(new Date(t).toISOString().slice(0, 10))) n++; }
    return n > 2 ? `${Math.round((b - a) / DAY)} days ago` : '';
  }
  // his line: the name, the day and the hour; a tap opens the video at that second
  const openPost = (slug) => window.SRLeave.open('https://command.verifiedinvesting.com/vi/post/' + encodeURIComponent(slug), 'page'), PLAY = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z"/></svg>', PAGE = '<svg class="is-post" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 .5h7v9h-7zM3 3h4M3 5h4M3 7h2.5"/></svg>';
  function whoWhen(E, x, now) {
    const s = said(E, x), old = age(s, now), t = `${fn(x.who)}, ${x.recorded ? 'recorded ' : ''}${tell(s, now)}`, vid = x.src && x.t != null && !x.post, go = vid || (x.post && x.slug), w = el(go ? 'button' : 'span', 'vi-by' + (old ? ' is-old' : ''));
    if (go) { w.type = 'button'; w.setAttribute('aria-label', vid ? `${t}: open the video at ${clock(x.t)}` : `${t}: open the post`); w.insertAdjacentHTML('beforeend', vid ? PLAY : PAGE); w.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (vid) link(moment(x)); else openPost(x.slug); }); }
    w.appendChild(el('span', '', t)); if (x.post) w.append(' ', el('small', '', 'post')); if (old) w.append(' ', el('small', '', old)); return w;
  }
  // two of them against each other on the same thing: said on both lines, whom he trusts more named first
  function against(L, x) { const o = { long: 'short', short: 'long' }[x.side], y = o && x.state !== 'closed' ? L.filter((q) => q !== x && q.state !== 'closed' && q.side === o && fn(q.who) !== fn(x.who) && (x.id ? +q.id === +x.id : q.sym === x.sym)).sort((a, b) => rank(a) - rank(b))[0] : null; return y ? `${fn(y.who)} disagrees: ${y.side}` : ''; }
  const start = (E, x) => { const v = x.src && V.find((q) => q.id === x.src); return x.on || (v && v.at) || said(E, x); };   // one show is one moment for the order: inside it, the writer's own
  const byTrust = (E, L) => [...L].sort((a, b) => rank(a) - rank(b) || (a.state === 'closed') - (b.state === 'closed') || (start(E, a) < start(E, b) ? 1 : start(E, a) > start(E, b) ? -1 : 0));
  // when each of the six was last heard: today with the hour, or not yet. The day is New York's, as for the summary: a video of midnight in Paris belongs to the evening before
  function heardToday(now) { const H = N && N.heard; if (!H) return null; const ny = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }), d = ny(now || Date.now()), on = [], off = []; for (const w of TRUST) { const h = H[fn(w).toLowerCase()]; if (h && ny(Date.parse(h.at)) === d) on.push([fn(w), new Date(h.at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })]); else off.push(fn(w)); } return { on, off }; }
  const fresh = (E, L) => [...L].sort((a, b) => rank(a) - rank(b) || !!since(E, a) - !!since(E, b));   // his trust first, then what was said last, the rest in its order
  // the same man on the same thing in his other videos and posts (vi_day.py's `also`): each with its hour, a tap opens it. `other`: the first that differs and is of the other kind, for the closed line
  const told = (a, mk) => (mk ? { up: 'expects a rise', down: 'expects a fall', flat: 'expects no big move', wait: 'waits' }[a.view] || '' : a.side === 'avoid' ? 'stays away' : does(a)), other = (x) => (x.also || []).find((a) => !a.same && !!a.post !== !!x.post);
  function also(box, x, mk) {
    const L = (x.also || []).filter((a) => a.post || !(x.before || []).some((b) => b.at === dayOf(a.said))); if (!L.length) return; box.appendChild(el('h4', 'vi-h vi-ah', 'Also said'));
    for (const a of L) { const l = box.appendChild(el('div', 'vi-o vi-ot' + (a.same ? '' : ' is-other'))), b = whoWhen(shown, { ...a, who: x.who }); l.appendChild(b); l.appendChild(el('span', '', (a.same ? 'the same: ' : '') + told(a, mk))); }
  }
  function before(box, x) { if (x.first) box.appendChild(el('p', 'vi-o vi-be')).appendChild(el('small', '', `First said on ${day(dayOf(x.first), { weekday: 'short', day: 'numeric', month: 'short' })}, the same view since.`)); for (const b of x.before || []) { const l = box.appendChild(el('p', 'vi-o vi-be')); l.appendChild(el('small', '', `Before, ${day(b.at)}:`)); l.appendChild(el('span', '', ' ' + b.say)); } }
  // the posts: how many were read whole, when the last one came; not green when the members' app went quiet, or when nobody looked for a while (their list says when it was last looked at)
  function postLine(now) {
    const P = N && N.posts; if (!P || !P.count[1]) return null; const [x, y] = P.count, n = now || Date.now(), old = P.made ? n - Date.parse(P.made) > (P.every ? 45 : 90) * 6e4 : true, iso = (s) => s.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/, (t) => tell(t, n));
    const m = P.quiet ? iso(P.quiet) : old ? `last looked ${tell(P.made, n)}` : ''; return { ok: x === y && !m, t: `${x} of ${y} members’ posts read, the last ${tell(P.last, n)}`, m };
  }
  // in one sentence, shown on the card and under the summary
  function seenLine(E) { const z = videoLine(E), q = !D || E.date >= D.date ? postLine() : null; return z && q ? { ...z, ok: z.ok && q.ok, p: q.t, pm: q.m } : z || q; }
  function videoLine(E) {
    const newest = !D || E.date >= D.date;
    if (newest && N && N.count[1]) {
      const [x, y] = N.count, [g, h] = N.own, late = N.read && Date.now() - Date.parse(N.read) > 30 * 36e5;
      return { ok: x === y && !late, t: `${x} of ${y} videos watched in full since ${day(N.since)}`, m: late ? `the channels were last read on ${day(N.read.slice(0, 10))}` : g < h ? `Gareth’s own: ${g} of ${h}` : '' };
    }
    const R = rows(E), n = R.n; if (!n) return null; const m = R.day.concat(R.old, R.todo).filter((v) => v.members && v.state !== 'full').length;
    return { ok: R.full === n && !m, t: R.full === n ? (n === 1 ? 'The day’s video was watched in full' : `All ${n} videos of the day watched in full`) : `${R.full} of ${n} videos watched in full`, m: m ? `${m} members’ video${m === 1 ? '' : 's'} missing` : '' };
  }

  const lineOf = (z) => { const s = el('span', '', z.t); for (const q of [z.m, z.p, z.pm]) if (q) s.appendChild(el('small', '', q)); return s; };

  // ---- the card on Today ----
  function card(box, make) {
    load(); if (!D) return; const old = Date.now() - Date.parse(D.date + 'T22:00:00Z') > 4 * 864e5, c = make(box, 'vi', null), b = c.appendChild(el('button', 'vi-c')); b.type = 'button'; b.setAttribute('aria-label', 'Gareth and his team: open the summary');
    const h = b.appendChild(el('div', 'vi-ch')); h.appendChild(el('b', '', 'Gareth and his team')); h.appendChild(el('span', old ? 'is-old' : '', day(D.date))); b.appendChild(el('div', 'vi-head', D.head));
    const m = b.appendChild(el('div', 'vi-ms')); for (const x of fresh(D, D.market).slice(0, 5)) { const s = m.appendChild(el('span', 'vi-m')), o = since(D, x); s.appendChild(el('span', '', x.name)); s.appendChild(word(x.view)); if (o) s.appendChild(el('small', '', day(o))); }
    const H = held(), n = D.ideas.filter((x) => x.state !== 'closed').length, mine = D.ideas.filter((x) => H.has(+x.id)).length; b.appendChild(el('div', 'vi-n', `${n} idea${n === 1 ? '' : 's'}${mine ? ` · ${mine} on what you hold` : ''}`)); const z = seenLine(D); if (z) { const q = b.appendChild(el('div', 'vi-n vi-sn')); q.appendChild(el('i', 'vi-dot is-' + (z.ok ? 'ok' : 'warn'))); q.appendChild(lineOf(z)); } b.addEventListener('click', () => open());
  }
  // the section in one line, when Matteo keeps it closed on Today (today.js)
  function line() { load(); if (!D) return ''; const n = D.ideas.filter((x) => x.state !== 'closed').length; return `${n} idea${n === 1 ? '' : 's'} · ${day(D.date)}`; }
  // build 207: his view in a word, not in a sign ("…" and "–" told nobody anything; the same trouble as "would enter" the day before)
  const WORD = { up: 'up', down: 'down', flat: 'sideways', wait: 'waiting' };
  const word = (v) => el('span', 'vi-a is-' + v, WORD[v] || '');

  // ---- the sheet: ideas, markets, what to learn, the videos ----
  let shown = null, body = null, timer = 0;
  function open(date, part) {
    if (!window.SRPlan) return; seg = part || seg || 'ideas'; const E = !date || date === D.date ? D : days.get(date); if (!E) return; shown = E;
    window.SRPlan.sheet('Gareth and his team', 'vi-sheet', (s) => {
      s.appendChild(el('div', 'vi-d', `${day(E.date, { weekday: 'long', day: 'numeric', month: 'long' })}`)); s.appendChild(el('div', 'vi-gist', E.head));
      const sb = s.appendChild(el('button', 'vi-seen')); sb.type = 'button'; sb.sync = () => { const z = seenLine(E); sb.hidden = !z; if (z) sb.replaceChildren(el('i', 'vi-dot is-' + (z.ok ? 'ok' : 'warn')), lineOf(z), el('b', '', '›')); }; sb.sync();
      const hd = E === D ? s.appendChild(el('div', 'vi-heard')) : null, T = s.appendChild(el('div', 'vi-seg')); if (hd) { hd.sync = () => heardLine(hd, T); hd.sync(); } T.setAttribute('role', 'tablist'); body = s.appendChild(el('div', 'vi-body'));
      for (const [k, n, q] of [['ideas', 'Ideas', E.ideas.length], ['market', 'Markets', E.market.length], ['learn', 'Learn', (E.learn || []).length], ['videos', 'Sources', rows(E).day.length + postsOf(E).length]]) { if (!q && k !== 'videos') continue; const b = T.appendChild(el('button', '', n)); b.type = 'button'; b.dataset.k = k; b.setAttribute('role', 'tab'); b.appendChild(el('small', '', String(q))); b.addEventListener('click', () => { seg = k; pick(T); }); }
      if (![...T.children].some((b) => b.dataset.k === seg)) seg = T.children[0].dataset.k; pick(T); foot(s, E); sb.addEventListener('click', () => { seg = 'videos'; pick(T); T.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      loadList().then((n) => { if (!n || !body || !body.isConnected || shown !== E) return; sb.sync(); if (hd) hd.sync(); const c = T.querySelector('[data-k=videos] small'); if (c) c.textContent = String(rows(E).day.length + postsOf(E).length); if (seg === 'videos' && !body.querySelector('.vi-r[open], .vi-posts[open]')) pick(T); redraw(); });
    });
    if (window.SRLive && SRLive.want) SRLive.want('vi', [...E.ideas, ...E.market].map((x) => +x.id).filter(Boolean));
    clearInterval(timer); timer = setInterval(() => { if (!body || !body.isConnected) { clearInterval(timer); if (window.SRLive && SRLive.want) SRLive.want('vi', []); return; } for (const f of body.querySelectorAll('.vi-live')) if (f.sync) f.sync(); }, 1000);
  }
  // "Heard today: Gareth 15:19, Nick 14:39. Not yet: Drew": who is missing, at a glance; a tap on a name goes to his ideas
  function heardLine(box, T) {
    const H = heardToday(); box.hidden = !H; if (!H) return; const btn = (n, h) => { const b = el('button', '', n); b.type = 'button'; if (h) b.append(' ', el('small', '', h)); b.addEventListener('click', () => { if (seg !== 'ideas') { seg = 'ideas'; pick(T); } const g = body.querySelector(`.vi-who[data-who=${n}]`); if (g) { g.open = true; g.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }); return b; };
    box.replaceChildren(el('span', '', H.on.length ? 'Heard today' : 'Nobody heard today')); for (const [n, h] of H.on) box.appendChild(btn(n, h)); if (H.on.length && H.off.length) { box.appendChild(el('span', '', 'Not yet')); for (const n of H.off) { const b = btn(n); b.classList.add('is-off'); box.appendChild(b); } }
  }
  function pick(T) { for (const b of T.children) { const on = b.dataset.k === seg; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); } body.replaceChildren(); (seg === 'ideas' ? ideas : seg === 'market' ? market : seg === 'learn' ? learn : videos)(body, shown); }
  // a row that opens on a tap
  function row(box, cls, k) { const d = box.appendChild(el('details', 'vi-r ' + (cls || ''))), s = d.appendChild(el('summary')); d.dataset.k = k || ''; return { d, s, in: d.appendChild(el('div', 'vi-in')) }; }
  // build 206: the longer explanation of an idea or a market, one tap deeper: his view first, then what speaks against it and what he did not say
  const DEEP = [['sees', 'What he sees'], ['means', 'What it means'], ['doubt', 'A doubt'], ['missing', 'What he did not say']];
  function deeper(box, x) { const L = x.deep ? DEEP.filter(([k]) => x.deep[k]) : []; if (!L.length) return; const d = box.appendChild(el('details', 'vi-deep')); d.appendChild(el('summary', '', 'Go deeper')); for (const [k, t] of L) { const s = d.appendChild(el('section')); s.appendChild(el('h4', '', t)); s.appendChild(el('p', '', x.deep[k])); } }
  const link = (u) => window.SRLeave.open(u, 'video');
  const moment = (x) => `https://www.youtube.com/watch?v=${encodeURIComponent(x.src)}&t=${Math.floor(x.t || 0)}s`, clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function links(box, x) {
    const w = box.appendChild(el('div', 'vi-ls')); if (x.id && window.SRLive) { const b = w.appendChild(el('button', '', 'Open its chart')); b.type = 'button'; b.addEventListener('click', () => { window.SRPlan.close(); SRLive.openAsset({ id: +x.id, symbol: x.sym, name: x.name, exchange: '' }); }); }
    if (x.src && x.t != null) { const b = w.appendChild(el('button', '', `Watch it at ${clock(x.t)}`)); b.type = 'button'; b.addEventListener('click', () => link(moment(x))); } else if (x.post && x.slug) { const b = w.appendChild(el('button', '', 'Read the post')); b.type = 'button'; b.addEventListener('click', () => openPost(x.slug)); }
  }
  const SIX = 6;
  function ideas(box, E) {
    const H = held(), L = byTrust(E, E.ideas), who = new Map(); for (const x of L) { const k = fn(x.who); if (!who.has(k)) who.set(k, []); who.get(k).push(x); }
    let first = true; for (const [k, G] of who) {   // one group a person, in the order of his trust; the first is open, the others one tap away
      const mine = G.filter((x) => H.has(+x.id)).length, d = box.appendChild(el('details', 'vi-who')), s = d.appendChild(el('summary')), t = s.appendChild(el('span')); d.dataset.who = k; d.open = first || L.length <= 6; first = false;
      t.appendChild(el('b', '', TRUST.find((w) => fn(w) === k) || G[0].who)); t.appendChild(el('small', '', `${G[0].who === HOUSE ? 'the house, signed by nobody · ' : ''}last word ${tell(G.map((x) => said(E, x)).sort().pop())}${mine ? ` · ${mine} you hold` : ''}`)); s.appendChild(el('small', 'vi-num', String(G.length))); for (const x of G.slice(0, SIX)) idea(d, E, x, L, H); if (G.length > SIX) { const b = d.appendChild(el('button', 'vi-all', `Show ${G.length - SIX} more`)); b.type = 'button'; b.fill = () => { if (!b.isConnected) return; b.remove(); for (const x of G.slice(SIX)) idea(d, E, x, L, H); }; b.addEventListener('click', b.fill); }
    }
  }
  function idea(box, E, x, L, H) {
    {
      const r = row(box, 'vi-i', x.sym), g = window.SRLogo ? window.SRLogo.logo(+x.id || 0, x.sym, 36) : null; if (g) r.s.appendChild(g);
      const a = r.s.appendChild(el('div', 'vi-ia')), t = a.appendChild(el('div', 'vi-it')); t.appendChild(el('b', '', x.sym)); t.appendChild(el('span', 'vi-side is-' + x.side, x.side === 'long' ? 'Long' : x.side === 'short' ? 'Short' : 'Stays away')); if (H.has(+x.id)) t.appendChild(el('span', 'vi-mine', 'you hold it'));
      const w = a.appendChild(whoWhen(E, x)), z = against(L, x), dz = does(x); a.appendChild(el('div', 'vi-w', dz[0].toUpperCase() + dz.slice(1))); if (w.classList.contains('is-old')) r.d.classList.add('is-old'); if (z) a.appendChild(el('div', 'vi-w vi-dis', z)); { const o = other(x); if (o) a.appendChild(el('div', 'vi-w vi-two', `In a ${o.post ? 'post' : 'video'}, ${tell(o.said)}: ${told(o)}`)); }
      const v = r.s.appendChild(el('div', 'vi-live vi-v')), p0 = v.appendChild(el('b')), p1 = v.appendChild(el('span')); v.sync = () => { const p = price(x.id), s = stand(x, p); p0.textContent = p ? num(p) : '—'; p1.textContent = s.say; p1.className = s.k ? 'is-' + s.k : ''; }; v.sync();
      if (x.stop || (x.targets && x.targets.length)) r.in.appendChild(track(x));
      if (window.SRRoom) window.SRRoom.idea(r.in, x);   // build 219: how often its usual movement alone reaches that stop
      r.in.appendChild(el('p', '', x.why)); const q = r.in.appendChild(el('div', 'vi-kv')); for (const [k, z] of [['Target', x.targets && x.targets.length ? x.targets.map(num).join(', ') : 'none given'], ['Wrong if', x.wrong || (x.stop ? 'past ' + num(x.stop) : 'he does not say')], ['Time', x.horizon || 'not said'], ['Seen', x.seen === 'said' ? 'said, not on a chart' : 'on his chart'], ...(src(E, x) ? [['Source', src(E, x)]] : [])]) { const l = q.appendChild(el('div')); l.appendChild(el('span', '', k)); l.appendChild(el('b', '', z)); }
      also(r.in, x); before(r.in, x); deeper(r.in, x); links(r.in, x);
    }
  }
  // an idea out of a video that nobody has watched in full yet says so itself
  const src = (E, x) => { if (x.post) return x.who === HOUSE ? 'a post signed by the house, not by Gareth' : 'a post in the members’ app'; if (x.notes) return 'notes, the video was not watched in full'; if (!x.src) return ''; const v = V.find((q) => q.id === x.src), e = E.videos.find((q) => q.id === x.src), k = v ? v.state : e ? e.watched : 'full'; return k === 'full' ? '' : k === 'part' ? 'a video watched in part' : 'notes, the video is not watched yet'; };
  // what he does about it, long or short in so many words (28 Dec 2026, Matteo: "when you say would enter: do you mean in long or in short?")
  function does(x) {
    const L = x.side === 'long', S = x.side === 'short', at = x.entry ? (x.break ? (S ? ' below ' : ' above ') : ' at ') + span(x.entry) : '', act = L ? 'buy' : S ? 'go short' : 'enter';
    if (x.state === 'closed') return 'got out'; if (x.state === 'in') return `is ${L ? 'long' : S ? 'short' : 'in'}${x.entry ? ' from ' + span(x.entry) : ''}`;
    if (x.state === 'plan') return `would ${act}${at || ', no price given'}`;
    return x.entry ? `watches ${span(x.entry)} to ${act}` : L ? 'watches it, expects a rise' : S ? 'watches it, expects a fall' : 'watches it';
  }
  const span = (e) => (e[0] === e[1] ? num(e[0]) : `${num(e[0])}–${num(e[1])}`);
  // their stop, entry and target on one line, with the live price as a dot
  function track(x) {
    const w = el('div', 'vi-tr vi-live'), L = [['stop', x.stop], ['entry', mid(x)], ...(x.targets || []).slice(0, 2).map((t) => ['target', t])].filter((q) => q[1] > 0); w.setAttribute('role', 'img'); w.setAttribute('aria-label', L.map((q) => q[0] + ' ' + num(q[1])).join(', '));
    w.sync = () => { const p = price(x.id), V = L.map((q) => q[1]).concat(p || []), lo = Math.min(...V), hi = Math.max(...V), at = (v) => (hi > lo ? 4 + 92 * (v - lo) / (hi - lo) : 50) + '%'; w.replaceChildren(el('i', 'vi-line')); let last = -99; for (const [k, v] of [...L].sort((a, b) => a[1] - b[1])) { const m = w.appendChild(el('span', 'vi-mk is-' + k)), z = parseFloat(at(v)); m.style.left = z + '%'; if (z - last > 15) { const s = m.appendChild(el('small', z < 12 ? 'is-l' : z > 88 ? 'is-r' : '', num(v))); s.dataset.k = k; last = z; } } if (p) { const d = w.appendChild(el('span', 'vi-now')); d.style.left = at(p); } }; w.sync(); return w;
  }
  function market(box, E) {
    for (const x of fresh(E, E.market)) { const r = row(box, 'vi-mr', x.sym || x.name), foe = { up: 'down', down: 'up' }[x.view], y = foe && (x.others || []).filter((o) => o.view === foe).sort((p, q) => rank(p) - rank(q))[0], by = whoWhen(E, x); if (by.classList.contains('is-old')) r.d.classList.add('is-old'); const a = r.s.appendChild(el('div', 'vi-ia')), t = a.appendChild(el('div', 'vi-it')); t.appendChild(el('b', '', x.name)); t.appendChild(word(x.view)); a.appendChild(by); a.appendChild(el('div', 'vi-w', x.say)); if (y) a.appendChild(el('div', 'vi-w vi-dis', `${fn(y.who)} disagrees: ${WORD[y.view]}`)); const v = r.s.appendChild(el('div', 'vi-live vi-v')), b = v.appendChild(el('b')); v.sync = () => { const p = price(x.id); b.textContent = p ? num(p) : ''; }; v.sync();
      const q = r.in.appendChild(el('div', 'vi-kv')), kv = (k, z) => { const l = q.appendChild(el('div')); l.appendChild(el('span', '', k)); l.appendChild(el('b', '', z)); }; kv('Who', `${x.who}, ${tell(said(E, x))}`); for (const [k, n] of [['target', 'Target'], ['resistance', 'Ceiling'], ['support', 'Floor']]) if (x[k] && x[k].length) kv(n, x[k].map(num).join(', '));
      also(r.in, x, true); before(r.in, x); for (const o of [...(x.others || [])].sort((p, q) => rank(p) - rank(q))) { const l = r.in.appendChild(el('div', 'vi-o vi-ot')), h = l.appendChild(el('div', 'vi-it')); h.appendChild(o.said || o.src || o.at ? whoWhen(E, o) : el('span', 'vi-by', fn(o.who))); h.appendChild(word(o.view)); l.appendChild(el('span', '', o.say[0].toUpperCase() + o.say.slice(1))); } deeper(r.in, x); links(r.in, x); }
  }
  function learn(box, E) { for (const x of E.learn || []) { const r = row(box, 'vi-lr', x.name); const a = r.s.appendChild(el('div', 'vi-ia')); a.appendChild(el('b', '', x.name)); a.appendChild(el('div', 'vi-w', x.say)); r.in.appendChild(el('p', '', x.more)); links(r.in, x); } }
  // the posts of a summary's day (New York's; for the newest one also what came after it). One that only announces a show, or sums one up in a picture, is not listed: the show is among the videos
  const nyDay = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }), postsOf = (E) => { const P = N && N.posts; if (!P) return []; const newest = !D || E.date >= D.date; return P.items.filter((p) => p.kind === 'post' && (nyDay(p.at) === E.date || (newest && nyDay(p.at) > E.date))); };
  function posts(box, E) {
    const P = N && N.posts, day = postsOf(E), rest = P && (!D || E.date >= D.date) ? P.items.filter((p) => p.kind === 'post' && !day.includes(p)) : []; if (!day.length && !rest.length) return;
    const d = box.appendChild(el('details', 'vi-todo vi-posts')), n = day.concat(rest), un = n.filter((p) => p.state !== 'read').length; d.appendChild(el('summary', '', `Members’ posts: ${n.length}${un ? `, ${un} not read yet` : ''}`)); d.open = !!un;
    const order = (L) => [...L].sort((a, b) => (a.state === 'read') - (b.state === 'read') || (a.at < b.at ? 1 : -1)), put = d.fill = () => { if (d.childElementCount > 1) return; for (const p of order(day)) post(d, p); if (rest.length) { d.appendChild(el('h4', 'vi-h', 'From the days before')); for (const p of order(rest)) post(d, p); } }; d.addEventListener('toggle', put); if (d.open) put();
  }
  function post(box, p) {
    const b = box.appendChild(el('button', 'vi-po')), a = b.appendChild(el('span')), X = (p.x || []).map((x) => `${x.s}: ${does({ side: x.side, state: x.state, entry: x.e })}`).concat((p.m || []).map((m) => `${m.s}: ${told(m, true)}`)); b.type = 'button'; a.appendChild(el('b', '', `${fn(p.who)}, ${tell(p.at)}`));
    a.appendChild(el('small', p.state === 'read' ? '' : 'is-new', p.state === 'read' ? X.join('. ') : `${p.sym ? p.sym + ', ' : ''}${p.state === 'changed' ? 'changed since it was read' : 'new, not read yet'}`)); b.insertAdjacentHTML('beforeend', PAGE); b.setAttribute('aria-label', `${fn(p.who)}, ${tell(p.at)}: open the post`); if (p.slug) b.addEventListener('click', () => openPost(p.slug)); else b.disabled = true;
  }
  function videos(box, E) {
    posts(box, E); const R = rows(E); if (!R.day.length) box.appendChild(el('p', 'vi-w', 'No new video that day.')); for (const v of R.day) video(box, v, false);
    if (R.todo.length) {
      const d = box.appendChild(el('details', 'vi-todo')), m = R.todo.reduce((q, v) => q + (v.sec || 0), 0) / 60, h = m >= 90 ? `${Math.round(m / 60)} h` : `${Math.round(m)} min`; d.appendChild(el('summary', '', `Published, not watched yet: ${R.todo.length}${m >= 1 ? ', ' + h : ''}`));
      const put = d.fill = () => { if (d.childElementCount === 1) for (const v of R.todo) video(d, v, true); }; d.addEventListener('toggle', put); if (R.todo.length < 4) { d.open = true; put(); }
    }
    if (!R.old.length) return; box.appendChild(el('h4', 'vi-h', 'From the days before')); for (const v of R.old) video(box, v, true);
  }
  function video(box, v, dated) {
    const r = row(box, 'vi-vr', v.id), n = NOTE[v.state] || NOTE.notes, a = r.s.appendChild(el('div', 'vi-ia')); a.appendChild(el('b', '', v.title)); const w = a.appendChild(el('div', 'vi-w')); if (v.members) w.appendChild(el('span', 'vi-mem', 'Members')); else if (v.own && dated && v.state !== 'full') w.appendChild(el('span', 'vi-mem', 'Gareth')); w.appendChild(el('i', 'vi-dot is-' + n[0])); w.appendChild(el('span', '', `${n[1]}${v.sec ? ', ' + Math.max(1, Math.round(v.sec / 60)) + ' min' : ''}${dated ? ` · ${v.about ? 'about ' : ''}${day(v.day)}` : ''}`));
    if (v.state === 'live') { r.in.appendChild(el('p', 'vi-w', 'It is live, or still to come. It counts once it has ended.')); } else if (v.state !== 'full' && v.why) r.in.appendChild(el('p', 'vi-w', `Why: ${v.why}. It stays on the list until it is watched.`));
    if (v.state === 'full' && v.by === 'mac' && v.pics) r.in.appendChild(el('p', 'vi-w', `On your Mac: all the sound, ${v.pics} pictures, at most ${Math.round(v.gap)} seconds apart.`));
    if (v.state !== 'live') r.in.appendChild(el('p', '', v.gist || (v.state === 'full' ? 'Watched after this summary was written. The next one takes it in.' : 'Nothing of it is in the summary yet.')));
    const w2 = r.in.appendChild(el('div', 'vi-ls')), b = w2.appendChild(el('button', '', 'Open the video')); b.type = 'button'; b.addEventListener('click', () => link('https://www.youtube.com/watch?v=' + encodeURIComponent(v.id)));
  }
  function foot(s, E) {
    const m = s.appendChild(el('details', 'bt-more')), R = E.record; m.appendChild(el('summary', '', 'How far to trust it')); const P = [];
    if (R && R.ended > 0) P.push(`Since ${day(R.since)}, ${R.reached} of their ${R.ended} finished ideas with a target reached it (${Math.round(100 * R.reached / R.ended)}%).`);
    P.push('They rarely give a stop, so their losses are hard to count.', 'It says what they think. It is not advice, and the app does not follow it.', '"Watched in full": all the sound, and a picture at least every few seconds.', 'The latest word decides. What he said earlier has its day beside it.', 'Hours are Paris time; in a live show, the very moment he said it.', 'The order is your trust: Gareth, Drew, Nick, then Lawton, Jake, Tabby.', 'Members’ videos are watched on your Mac, with your own membership.', 'Members’ posts are read whole, chart too. A tap opens them in their app.', 'A post signed “Verified Investing” is the house’s, not Gareth’s.', 'The count is against everything his channels published.', 'Summary by Claude, prices live from eToro. It can hold mistakes: watch the moment itself before you rely on it.'); for (const p of P) m.appendChild(el('p', 'bt-p', p));
    const B = (D.before || []).filter((d) => d !== E.date).slice(0, 6), all = E === D ? B : [D.date, ...B]; if (!all.length) return; const w = s.appendChild(el('div', 'vi-days')); w.appendChild(el('span', '', E === D ? 'Earlier' : 'Other days'));
    for (const d of all) { const b = w.appendChild(el('button', '', day(d))); b.type = 'button'; b.addEventListener('click', async () => { if (d !== D.date && !days.has(d)) { b.disabled = true; const j = await window.SRSync.getFile(`vi/days/${d}.json`).catch(() => null); if (!b.isConnected) return; if (!good(j)) { b.textContent = 'not read'; return; } days.set(d, j); } open(d); }); }
  }
  // build 206: one line of the open sheet, opened and brought into view: by its symbol or its name (door.js, place.js)
  const ALSO = { SPX: 'S&P 500', SPY: 'S&P 500', SP500: 'S&P 500', SPX500: 'S&P 500', IXIC: 'NASDAQ COMPOSITE', NASDAQ: 'NASDAQ COMPOSITE', QQQ: 'NASDAQ COMPOSITE', NDX: 'NASDAQ COMPOSITE', XAU: 'GOLD', XAG: 'SILVER', WTI: 'OIL', BITCOIN: 'BTC', DXY: 'US DOLLAR', DOLLAR: 'US DOLLAR', US10Y: 'US 10-YEAR YIELD', YIELD: 'US 10-YEAR YIELD', NATGAS: 'UNG', GAS: 'UNG' };
  function point(q) { if (!body || !body.isConnected) return false; const U = String(q || '').toUpperCase(), td = body.querySelector('.vi-todo:not(.vi-posts)'); if (td && td.fill) td.fill(); for (const b of body.querySelectorAll('.vi-all')) if (b.fill) b.fill(); const L = [...body.querySelectorAll('.vi-r')], is = (w) => L.find((r) => r.dataset.k.toUpperCase() === w), r = is(U) || is(ALSO[U]) || (U.length > 3 && L.find((x) => x.dataset.k.toUpperCase().includes(U))); if (!r) return false; if (td && td.contains(r)) td.open = true; { const g = r.closest('.vi-who'); if (g) g.open = true; } r.open = true; setTimeout(() => r.scrollIntoView({ block: 'start' }), 60); return true; }
  const opened = () => { const r = body && body.isConnected ? body.querySelector('.vi-r[open]') : null; return r ? r.dataset.k : undefined; };
  window.SRVi = { point, load, line, card, open, stand, does, state: () => ({ date: shown ? shown.date : null, seg, open: opened() }), data: () => D, first: fn, _set: (d, l) => { D = good(d) ? d : null; at = vAt = Date.now(); V = goodList(l) ? l.videos : []; N = tally(l); }, rows, since, fresh, said, tell, age, against, byTrust, heardToday, postLine, other, told, postsOf, seen: () => (D ? seenLine(D) : null) };
})();
