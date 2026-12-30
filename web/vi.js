// Gareth Soloway and his team (Verified Investing), summed up every day (build 203; Matteo, 28 Dec 2026: "why don't you add a section that summarizes every
// day the suggestions of Gareth and his team?", "In this way I do not need to watch his videos entirely"). The summary is written by Claude's daily task from
// what Gemini saw and heard in each video and from VI Live's notes (sync repository: VI.md, tools/vi_day.py, vi/latest.json); the prices beside it are
// eToro's, live. Private: read with Matteo's own GitHub key only, never published, never served by the Worker. Their opinions, never advice of the app's.
(function () {
  'use strict';
  const KEY = 'sr.vi', KEYL = 'sr.viList', EVERY = 3 * 6e4, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let D = null, at = 0, busy = null, seg = 'ideas'; const days = new Map(), KEYW = 'sr.viWho', ALL = '*'; let who = 'Gareth'; try { who = localStorage.getItem(KEYW) || 'Gareth'; } catch (e) { /* Gareth */ }   // whose words are shown (NEW KEY, build 225): Gareth's first, `*` = everyone's
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (good(c)) D = c; } catch (e) { D = null; }
  // build 211 (Matteo, 29 Dec 2026: "make sure you watch all videos"): every video of the last two weeks, watched in full or not yet, the members' ones too
  // (sync repository, tools/vi_list.py, vi/list.json). It changes between two summaries, so it is a file of its own; private like the rest
  // build 212: `N` is the count against what the channels really PUBLISHED (tools/vi_feed.py): { since, count: [watched in full, published], own: the same for Gareth's own channel,
  // left: minutes still to watch, read: when the channels were last asked }. Before, the list held only what had been looked for, and could say "all" with 34 missing
  let V = [], N = null, vAt = 0; const tally = (j) => (j && Array.isArray(j.count) && j.since ? { since: j.since, count: j.count, own: j.own || [0, 0], left: j.left || 0, read: j.read || '', miss: j.miss || [], heard: j.heard || null, posts: j.posts && Array.isArray(j.posts.count) && Array.isArray(j.posts.items) ? j.posts : null } : null); const goodList = (j) => !!(j && Array.isArray(j.videos) && j.videos.every((v) => v && v.id && v.day && v.state));
  try { const c = JSON.parse(localStorage.getItem(KEYL)); if (goodList(c)) { V = c.videos; N = tally(c); } } catch (e) { V = []; }
  function takeList(j) { if (!goodList(j) || JSON.stringify([j.videos, tally(j)]) === JSON.stringify([V, N])) return false; V = j.videos; N = tally(j); try { localStorage.setItem(KEYL, JSON.stringify({ videos: V, ...(N || {}) })); } catch (e) { /* this session only */ } return true; }
  const mayRead = () => { const S = window.SRSync; return !!(S && S.getFile && !(S.canWrite && !S.canWrite())); };
  // build 228 (Matteo, 30 Dec 2026, 22:00: "You should read the posts of verified investing faster"): the app looked for a new summary every half hour only. Now every three minutes while it is on screen: it asks for the
  // small list, which says when the summary was last written (`edition`), and for the summary itself only when that changed
  let ED = ''; function loadList(now) { if (!mayRead() || (!now && Date.now() - vAt < 2 * 6e4)) return Promise.resolve(false); vAt = Date.now(); return window.SRSync.getFile('vi/list.json').then((j) => { ED = (j && j.edition) || ''; return takeList(j); }, () => { vAt = 0; ED = ''; return false; }); }
  function good(d) { return !!(d && /^\d{4}-\d\d-\d\d$/.test(d.date) && Array.isArray(d.ideas) && Array.isArray(d.market) && Array.isArray(d.videos)); }
  const redraw = () => { if (window.SRApp && SRApp.renderDraw) SRApp.renderDraw('today'); };
  // the page is open while something new comes: it says so and waits for a tap, nothing moves under his eyes
  function fresher(was) { if (!was || !body || !body.isConnected || shown !== was) return; const s = body.parentElement, o = s && s.querySelector('.vi-new'); if (o) o.remove(); const had = new Set(was.ideas.concat(was.market).map((x) => fn(x.who) + (x.sym || x.name) + (x.said || ''))), n = D.ideas.concat(D.market).filter((x) => !had.has(fn(x.who) + (x.sym || x.name) + (x.said || ''))).length, b = el('button', 'vi-new', n ? `${n} new: show` : 'Updated: show'); b.type = 'button'; b.addEventListener('click', () => open(null, seg)); s.insertBefore(b, s.querySelector('.vi-seg')); }
  function load(force) {
    const S = window.SRSync; if (busy || !S || !S.getFile || (S.canWrite && !S.canWrite()) || (!force && Date.now() - at < EVERY)) return busy || Promise.resolve(D);
    at = Date.now(); busy = loadList(true).then((n) => { if (n) redraw(); if (!force && D && ED && D.made === ED) return null; return S.getFile('vi/latest.json'); }).then((j) => {
      busy = null; if (good(j) && JSON.stringify(j) !== JSON.stringify(D)) { const was = D; D = j; try { localStorage.setItem(KEY, JSON.stringify(j)); } catch (e) { /* this session only */ } redraw(); fresher(was); } return D; }, () => { busy = null; at = 0; return D; }); return busy;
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
  function whoWhen(E, x, now, short) {
    const s = said(E, x), old = age(s, now), t = `${fn(x.who)}, ${x.recorded ? 'recorded ' : ''}${tell(s, now)}`, vid = x.src && x.t != null && !x.post, go = vid || (x.post && x.slug), w = el(go ? 'button' : 'span', 'vi-by' + (old ? ' is-old' : ''));
    if (short) { w.classList.add('vi-at'); const h = s.length > 10 ? new Date(s).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '', n = [h, short === 'who' ? fn(x.who) : ''].filter(Boolean).join(' '); if (go) { w.type = 'button'; w.setAttribute('aria-label', vid ? `${t}: open the video at ${clock(x.t)}` : `${t}: open the post`); w.insertAdjacentHTML('beforeend', vid ? PLAY : PAGE); w.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (vid) link(moment(x)); else openPost(x.slug); }); } w.appendChild(el('span', '', n)); return w; }   // under its day: the hour alone, and the name when everyone's stand together
    if (go) { w.type = 'button'; w.setAttribute('aria-label', vid ? `${t}: open the video at ${clock(x.t)}` : `${t}: open the post`); w.insertAdjacentHTML('beforeend', vid ? PLAY : PAGE); w.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (vid) link(moment(x)); else openPost(x.slug); }); }
    w.appendChild(el('span', '', t)); if (x.post) w.append(' ', el('small', '', 'post')); if (old) w.append(' ', el('small', '', old)); return w;
  }
  // two of them against each other on the same thing: said on both lines, whom he trusts more named first
  function against(L, x) { const o = { long: 'short', short: 'long' }[x.side], y = o && x.state !== 'closed' ? L.filter((q) => q !== x && q.state !== 'closed' && q.side === o && fn(q.who) !== fn(x.who) && (x.id ? +q.id === +x.id : q.sym === x.sym)).sort((a, b) => rank(a) - rank(b))[0] : null; return y ? `${fn(y.who)} disagrees: ${y.side}` : ''; }
  // build 225 (Matteo, 30 Dec 2026, 19:58: "Order the gareth info chronologically and grouping by day and improve even more that section and organize it better"): before, the ideas stood in groups
  // by person, inside them in the writer's order (15:27, 15:30, 15:25, 15:32 on his picture). Now everything in the section stands by day (Paris), the newest first: L = [{ s: the moment it was said, ... }]
  function byDay(L) { const G = new Map(); for (const q of [...L].sort((a, b) => (a.s < b.s ? 1 : a.s > b.s ? -1 : 0))) { const d = dayOf(q.s); if (!G.has(d)) G.set(d, []); G.get(d).push(q); } for (const [d, X] of G) G.set(d, X.filter((q) => q.s.length > 10).concat(X.filter((q) => q.s.length <= 10))); return [...G].sort((a, b) => (a[0] < b[0] ? 1 : -1)); }   // without an hour: after the others of its day
  function dayName(d, now) { const n = now || Date.now(), f = (o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', o).replace(',', ''); const t = f({ weekday: 'short', day: 'numeric', month: 'short' }); return d === parDay(n) ? ['Today', t] : d === parDay(n - DAY) ? ['Yesterday', t] : [t, age(d, n)]; }
  // when each of the six was last heard: today with the hour, or not yet. The day is New York's, as for the summary: a video of midnight in Paris belongs to the evening before
  function heardToday(now) { const H = N && N.heard; if (!H) return null; const ny = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }), d = ny(now || Date.now()), on = [], off = []; for (const w of TRUST) { const h = H[fn(w).toLowerCase()]; if (h && ny(Date.parse(h.at)) === d) on.push([fn(w), new Date(h.at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })]); else off.push(fn(w)); } return { on, off }; }
  const fresh = (E, L) => [...L].sort((a, b) => rank(a) - rank(b) || !!since(E, a) - !!since(E, b));   // his trust first, then what was said last, the rest in its order
  // the same man on the same thing in his other videos and posts (vi_day.py's `also`): each with its hour, a tap opens it. `other`: the first that differs and is of the other kind, for the closed line
  const told = (a, mk) => (mk ? { up: 'expects a rise', down: 'expects a fall', flat: 'expects no big move', wait: 'waits' }[a.view] || '' : a.side === 'avoid' ? 'stays away' : does(a)), other = (x) => (x.also || []).find((a) => !a.same && !!a.post !== !!x.post);
  // the others of his words on the same thing: the ones that differ, each on a line; the same view in one line
  const same = (x) => (x.also || []).filter((a) => a.same), differs = (x) => (x.also || []).filter((a) => !a.same && (a.post || !(x.before || []).some((b) => b.at === dayOf(a.said))));
  function also(box, x, mk) {
    for (const a of differs(x)) { const l = box.appendChild(el('div', 'vi-o vi-ot is-other')); l.appendChild(whoWhen(shown, { ...a, who: x.who })); l.appendChild(el('span', '', cap(told(a, mk)))); }
    const n = same(x).length; if (x.first || n) box.appendChild(el('p', 'vi-same', `Same view${x.first ? ` since ${day(dayOf(x.first), { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}${n ? `, said ${n + 1} times` : ''}`));
  }
  // everything else, one tap deeper: the rest of the reason, what he sees, what speaks against it, what he said before, and each time he said the same
  const DEEP = [['sees', 'What he sees'], ['means', 'What it means'], ['doubt', 'A doubt'], ['missing', 'What he did not say']];
  function more(box, x, rest) {
    const S = same(x), B = x.before || [], L = x.deep ? DEEP.filter(([k]) => x.deep[k]) : []; if (!rest && !L.length && !B.length && !S.length && x.seen !== 'said') return; const d = box.appendChild(el('details', 'vi-deep')); d.appendChild(el('summary', '', 'More')); if (rest) d.appendChild(el('p', 'vi-rest', rest));
    for (const [k, t] of L) { const s = d.appendChild(el('section')); s.appendChild(el('h4', '', t)); s.appendChild(el('p', '', x.deep[k])); } if (x.seen === 'said') d.appendChild(el('p', 'vi-rest', 'Said, not shown on a chart.'));
    if (B.length) { const s = d.appendChild(el('section')); s.appendChild(el('h4', '', 'Earlier')); for (const b of B) { const l = s.appendChild(el('p', 'vi-be')); l.appendChild(el('small', '', day(b.at) + ' ')); l.appendChild(el('span', '', b.say)); } }
    if (S.length) { const s = d.appendChild(el('section', 'vi-times')); s.appendChild(el('h4', '', 'Said the same')); for (const a of S) s.appendChild(whoWhen(shown, { ...a, who: x.who })); }
  }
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

  // build 226 (Matteo, 30 Dec 2026, 20:4x: "Can you use improve the verbosity of gareth section in gainview?"): a few words on every line, the sentences one tap away
  const shortSeen = (z) => { const a = /^(\d+) of (\d+) videos/.exec(z.t), b = /^(\d+) of (\d+) members/.exec(z.p || (a ? '' : z.t)); return a || b ? [a ? `Videos ${a[1]} of ${a[2]}` : '', b ? `${a ? 'p' : 'P'}osts ${b[1]} of ${b[2]}` : ''].filter(Boolean).join(', ') : z.t; };
  const lineOf = (z) => el('span', '', shortSeen(z)), seenLong = (z) => (z ? [z.t, z.m, z.p, z.pm].filter(Boolean) : []);
  // the first sentence of a reason, or two short ones; the rest goes under More
  function lead(t, most) { const P = String(t || '').replace(/([.!?])\s+(?=[A-Z0-9“"])/g, '$1\n').split('\n'), n = most || 110; let a = P.shift() || ''; while (P.length && (a + ' ' + P[0]).length <= n) a += ' ' + P.shift(); return [a, P.join(' ')]; }

  // ---- the card on Today ----
  function card(box, make) {
    load(); if (!D) return; const old = Date.now() - Date.parse(D.date + 'T22:00:00Z') > 4 * 864e5, c = make(box, 'vi', null), b = c.appendChild(el('button', 'vi-c')); b.type = 'button'; b.setAttribute('aria-label', 'Gareth and his team: open the summary');
    const h = b.appendChild(el('div', 'vi-ch')); h.appendChild(el('b', '', 'Gareth and his team')); h.appendChild(el('span', old ? 'is-old' : '', day(D.date))); b.appendChild(el('div', 'vi-head', D.head));
    const m = b.appendChild(el('div', 'vi-ms')); for (const x of fresh(D, D.market).slice(0, 5)) { const s = m.appendChild(el('span', 'vi-m')), o = since(D, x); s.appendChild(el('span', '', x.name)); s.appendChild(word(x.view)); if (o) s.appendChild(el('small', '', day(o))); }
    const H = held(), O = D.ideas.filter((x) => x.state !== 'closed'), n = O.length, t = O.filter((x) => dayOf(said(D, x)) === parDay(Date.now())).length, mine = D.ideas.filter((x) => H.has(+x.id)).length; b.appendChild(el('div', 'vi-n', `${n} idea${n === 1 ? '' : 's'}${t && t < n ? `, ${t} from today` : ''}${mine ? ` · ${mine} on what you hold` : ''}`)); const z = seenLine(D); if (z) { const q = b.appendChild(el('div', 'vi-n vi-sn')); q.appendChild(el('i', 'vi-dot is-' + (z.ok ? 'ok' : 'warn'))); q.appendChild(lineOf(z)); } b.addEventListener('click', () => open());
  }
  // the section in one line, when Matteo keeps it closed on Today (today.js)
  function line() { load(); if (!D) return ''; const n = D.ideas.filter((x) => x.state !== 'closed').length; return `${n} idea${n === 1 ? '' : 's'} · ${day(D.date)}`; }
  // build 207: his view in a word, not in a sign ("…" and "–" told nobody anything; the same trouble as "would enter" the day before)
  const WORD = { up: 'up', down: 'down', flat: 'sideways', wait: 'waiting' };
  const word = (v) => el('span', 'vi-a is-' + v, WORD[v] || '');

  // ---- the sheet: ideas, markets, what to learn, the videos ----
  let shown = null, body = null, timer = 0;
  function open(date, part, w) {
    if (!window.SRPlan) return; seg = part || seg || 'ideas'; if (w) who = w; const E = !date || date === D.date ? D : days.get(date); if (!E) return; shown = E;
    window.SRPlan.sheet('Gareth and his team', 'vi-sheet', (s) => {
      if (E.date !== parDay(Date.now())) s.appendChild(el('div', 'vi-d', `Summary of ${day(E.date, { weekday: 'long', day: 'numeric', month: 'long' })}`)); s.appendChild(el('div', 'vi-gist', E.head));   // its day only when it is not today's
      const sb = s.appendChild(el('button', 'vi-seen')); sb.type = 'button'; sb.sync = () => { const z = seenLine(E); sb.hidden = !z; if (z) sb.replaceChildren(el('i', 'vi-dot is-' + (z.ok ? 'ok' : 'warn')), lineOf(z), el('b', '', '›')); }; sb.sync();
      const T = s.appendChild(el('div', 'vi-seg')), hd = s.appendChild(el('div', 'vi-ppl')); T.ppl = hd; hd.sync = () => people(hd, T, E); T.setAttribute('role', 'tablist'); body = s.appendChild(el('div', 'vi-body'));
      for (const [k, n, q] of [['ideas', 'Ideas', E.ideas.length], ['market', 'Markets', E.market.length], ['learn', 'Learn', (E.learn || []).length], ['videos', 'Sources', 1]]) { if (!q && k !== 'videos') continue; const b = T.appendChild(el('button', '', n)); b.type = 'button'; b.dataset.k = k; b.setAttribute('role', 'tab'); b.appendChild(el('small')); b.addEventListener('click', () => { seg = k; pick(T); }); }
      if (![...T.children].some((b) => b.dataset.k === seg)) seg = T.children[0].dataset.k; pick(T); foot(s, E); sb.addEventListener('click', () => { seg = 'videos'; pick(T); T.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      loadList().then((n) => { if (!n || !body || !body.isConnected || shown !== E) return; sb.sync(); hd.sync(); counts(T, E); if (seg === 'videos' && !body.querySelector('.vi-r[open], .vi-todo[open]')) pick(T); redraw(); });
    });
    if (window.SRLive && SRLive.want) SRLive.want('vi', [...E.ideas, ...E.market].map((x) => +x.id).filter(Boolean));
    clearInterval(timer); timer = setInterval(() => { if (!body || !body.isConnected) { clearInterval(timer); if (window.SRLive && SRLive.want) SRLive.want('vi', []); return; } for (const f of body.querySelectorAll('.vi-live')) if (f.sync) f.sync(); }, 1000);
  }
  // whose words: one row of names in the order of his trust, each with the hour (or the day) of the last word; `Everyone` puts all of them on one line of time
  const HEAD = { ideas: (E) => E.ideas.map((x) => ({ s: said(E, x), x, w: fn(x.who) })), market: (E) => views(E), learn: (E) => (E.learn || []).map((x) => ({ s: said(E, x), x, w: '' })), videos: (E) => sources(E) };
  const mineOf = (E, k, w) => HEAD[k](E).filter((q) => w === ALL || !q.w || q.w === w);
  const speaks = (E) => new Set(E.ideas.map((x) => fn(x.who)).concat(views(E).map((q) => q.w)));
  function names(E) { const has = speaks(E); return TRUST.map(fn).concat(fn(HOUSE), [...has]).filter((n, i, A) => A.indexOf(n) === i && (has.has(n) || (E === D && N && N.heard && N.heard[n.toLowerCase()]))); }
  const whoIn = (E) => (who === ALL || speaks(E).has(who) ? who : ALL);   // one who says nothing in this summary: everyone's
  function people(box, T, E) {
    const L = names(E), on = whoIn(E), H = E === D && N ? N.heard : null, last = (n) => { const h = H && H[n.toLowerCase()], a = E.ideas.filter((x) => fn(x.who) === n).map((x) => said(E, x)).concat(h ? h.at : []).sort().pop(); return a ? tell(a).replace('today ', '') : ''; }; box.hidden = L.length < 2 || seg === 'learn'; if (box.hidden) return;
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Whose words'); box.replaceChildren(); for (const n of [L[0], ALL, ...L.slice(1)]) { const b = box.appendChild(el('button', n === on ? 'is-on' : '')), t = n === ALL ? '' : last(n); b.type = 'button'; b.dataset.who = n; b.setAttribute('aria-pressed', String(n === on)); b.appendChild(el('b', '', n === ALL ? 'Everyone' : n)); b.appendChild(el('small', '', n === ALL ? 'all' : t.length > 5 ? t.split(' ').slice(0, 3).join(' ').replace(/^yesterday.*/, 'yesterday') : t || 'not heard'));
      b.addEventListener('click', () => { who = n; try { localStorage.setItem(KEYW, n); } catch (e) { /* this look only */ } pick(T); }); }
    const cur = box.querySelector('.is-on'); if (cur && cur.offsetLeft + cur.offsetWidth > box.clientWidth) box.scrollLeft = cur.offsetLeft - 16;
  }
  function counts(T, E) { for (const b of T.children) b.querySelector('small').textContent = String(mineOf(E, b.dataset.k, whoIn(E)).length || ''); }
  function pick(T) { for (const b of T.children) { const on = b.dataset.k === seg; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); } const E = shown, y = T.ppl.scrollLeft; T.ppl.sync(); if (y) T.ppl.scrollLeft = y; counts(T, E); body.replaceChildren(); (seg === 'ideas' ? ideas : seg === 'market' ? market : seg === 'learn' ? learn : videos)(body, E); }
  // the days: the newest open, the others one tap away with what is in them; ten lines at first
  const TEN = 10;
  function timeline(box, L, draw, peek) {
    const G = byDay(L); G.forEach(([d, X], i) => {
      const w = box.appendChild(el('details', 'vi-day')), s = w.appendChild(el('summary')), t = s.appendChild(el('span')), [a, b] = dayName(d), P = X.map(peek).filter((q, n, A) => q && A.indexOf(q) === n); w.dataset.day = d; t.appendChild(el('b', '', a)); if (b) t.append(' ', el('small', '', b)); t.appendChild(el('small', 'vi-peek', P.slice(0, 5).join(', ') + (P.length > 5 ? ` +${P.length - 5}` : ''))); s.appendChild(el('small', 'vi-num', String(X.length)));
      const put = w.fill = () => { if (w.childElementCount > 1) return; const cutAt = X.length > TEN + 3 ? TEN : X.length; X.slice(0, cutAt).forEach((q) => draw(w, q)); if (X.length > cutAt) { const m = w.appendChild(el('button', 'vi-all', `Show ${X.length - TEN} more`)); m.type = 'button'; m.fill = () => { if (!m.isConnected) return; m.remove(); X.slice(TEN).forEach((q) => draw(w, q)); }; m.addEventListener('click', m.fill); } }; w.addEventListener('toggle', put); if (!i || L.length <= 6) { w.open = true; put(); }
    });
  }
  // a row that opens on a tap
  function row(box, cls, k) { const d = box.appendChild(el('details', 'vi-r ' + (cls || ''))), s = d.appendChild(el('summary')); d.dataset.k = k || ''; return { d, s, in: d.appendChild(el('div', 'vi-in')) }; }
  const link = (u) => window.SRLeave.open(u, 'video');
  const moment = (x) => `https://www.youtube.com/watch?v=${encodeURIComponent(x.src)}&t=${Math.floor(x.t || 0)}s`, clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function links(box, x) {
    const w = box.appendChild(el('div', 'vi-ls')); if (x.id && window.SRLive) { const b = w.appendChild(el('button', '', 'Chart')); b.type = 'button'; b.addEventListener('click', () => { window.SRPlan.close(); SRLive.openAsset({ id: +x.id, symbol: x.sym, name: x.name, exchange: '' }); }); }
    if (x.src && x.t != null) { const b = w.appendChild(el('button', '', `Watch ${clock(x.t)}`)); b.type = 'button'; b.addEventListener('click', () => link(moment(x))); } else if (x.post && x.slug) { const b = w.appendChild(el('button', '', 'Read the post')); b.type = 'button'; b.addEventListener('click', () => openPost(x.slug)); }
  }
  function ideas(box, E) {
    const H = held(), w = whoIn(E), L = mineOf(E, 'ideas', w); if (!L.length) { box.appendChild(el('p', 'vi-w vi-none', `No idea of ${w}'s in this summary.`)); return; } near(box, L.map((q) => q.x)); timeline(box, L, (d, q) => idea(d, E, q.x, E.ideas, H, w === ALL ? 'who' : 'hour'), (q) => q.x.sym);
  }
  // the ones whose price is there now, whatever their day: a tap goes to the line
  function near(box, L) {
    const w = box.appendChild(el('div', 'vi-near vi-live')); let was = null; w.sync = () => { const X = L.filter((x) => x.state !== 'closed' && x.state !== 'in' && x.entry && stand(x, price(x.id)).k === 'warn'), k = X.map((x) => x.sym).join(); if (k === was) return; was = k; w.hidden = !X.length; w.replaceChildren(el('span', '', 'Near the price now')); for (const x of X.slice(0, 4)) { const b = w.appendChild(el('button', 'is-' + x.side, x.sym)); b.type = 'button'; b.addEventListener('click', () => point(x.sym, x)); } if (X.length > 4) w.appendChild(el('span', '', `+${X.length - 4}`)); }; w.sync();
  }
  function idea(box, E, x, L, H, by) {
    {
      const r = row(box, 'vi-i', x.sym); r.d.x = x; const g = window.SRLogo ? window.SRLogo.logo(+x.id || 0, x.sym, 36) : null; if (g) r.s.appendChild(g);
      const a = r.s.appendChild(el('div', 'vi-ia')), t = a.appendChild(el('div', 'vi-it')); t.appendChild(el('b', '', x.sym)); t.appendChild(el('span', 'vi-side is-' + x.side, x.side === 'long' ? 'Long' : x.side === 'short' ? 'Short' : 'Stays away')); if (H.has(+x.id)) t.appendChild(el('span', 'vi-mine', 'you hold it'));
      const l2 = a.appendChild(el('div', 'vi-l2')), w = l2.appendChild(whoWhen(E, x, 0, by)), z = against(L, x), dz = brief(x); l2.appendChild(el('span', 'vi-w', dz)); if (w.classList.contains('is-old')) r.d.classList.add('is-old'); if (z) a.appendChild(el('div', 'vi-w vi-dis', z)); { const o = other(x); if (o) a.appendChild(el('div', 'vi-w vi-two', `${o.post ? 'Post' : 'Video'}, ${tell(o.said).replace(/ \d\d:\d\d$/, '')}: ${o.side !== x.side ? `${{ long: 'long', short: 'short' }[o.side] || 'stays away'}, ` : ''}${brief(o).toLowerCase()}`)); }
      const v = r.s.appendChild(el('div', 'vi-live vi-v')), p0 = v.appendChild(el('b')), p1 = v.appendChild(el('span')); v.sync = () => { const p = price(x.id), s = stand(x, p); p0.textContent = p ? num(p) : '—'; p1.textContent = s.say; p1.className = s.k ? 'is-' + s.k : ''; }; v.sync();
      if (x.stop || (x.targets && x.targets.length)) r.in.appendChild(track(x));
      if (window.SRRoom) window.SRRoom.idea(r.in, x);   // build 219: how often its usual movement alone reaches that stop
      const [a1, rest] = lead(x.why), q = el('div', 'vi-kv'), kv = (k, z, c) => { const l = q.appendChild(el('div')); l.appendChild(el('span', '', k)); l.appendChild(el('b', c || '', z)); }; r.in.appendChild(el('p', '', a1));   // only the facts there are; a missing stop is one of them
      if (x.targets && x.targets.length) kv('Target', x.targets.map(num).join(', ')); if (x.wrong || x.stop) kv('Wrong if', x.wrong || 'past ' + num(x.stop)); else if (x.state !== 'closed' && x.side !== 'avoid' && (x.entry || x.state === 'in')) kv('Stop', 'none given', 'is-warn'); if (x.horizon) kv('Time', x.horizon); if (src(E, x)) kv('Source', src(E, x)); if (q.childElementCount) r.in.appendChild(q);
      also(r.in, x); links(r.in, x); more(r.in, x, rest);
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
  // the same on its own line, where Long or Short stands beside the name already
  function brief(x) {
    const e = x.entry ? span(x.entry) : ''; if (x.state === 'closed') return 'Out'; if (x.state === 'in') return e ? `In from ${e}` : 'Already in'; if (x.state === 'plan') return e ? `Waits for ${x.break ? (x.side === 'short' ? 'a break below ' : 'a break above ') : ''}${e}` : 'Wants in, no price given'; return e ? `Watches ${e}` : 'Watching';
  }
  const span = (e) => (e[0] === e[1] ? num(e[0]) : `${num(e[0])}–${num(e[1])}`);
  // their stop, entry and target on one line, with the live price as a dot
  function track(x) {
    const w = el('div', 'vi-tr vi-live'), L = [['stop', x.stop], ['entry', mid(x)], ...(x.targets || []).slice(0, 2).map((t) => ['target', t])].filter((q) => q[1] > 0); w.setAttribute('role', 'img'); w.setAttribute('aria-label', L.map((q) => q[0] + ' ' + num(q[1])).join(', '));
    w.sync = () => { const p = price(x.id), V = L.map((q) => q[1]).concat(p || []), lo = Math.min(...V), hi = Math.max(...V), at = (v) => (hi > lo ? 4 + 92 * (v - lo) / (hi - lo) : 50) + '%'; w.replaceChildren(el('i', 'vi-line')); let last = -99; for (const [k, v] of [...L].sort((a, b) => a[1] - b[1])) { const m = w.appendChild(el('span', 'vi-mk is-' + k)), z = parseFloat(at(v)); m.style.left = z + '%'; if (z - last > 15) { const s = m.appendChild(el('small', z < 12 ? 'is-l' : z > 88 ? 'is-r' : '', num(v))); s.dataset.k = k; last = z; } } if (p) { const d = w.appendChild(el('span', 'vi-now')); d.style.left = at(p); } }; w.sync(); return w;
  }
  // each word on a market by the one who said it: the main one of the summary, and the others'
  function views(E) { const L = []; for (const m of E.market) { L.push({ s: said(E, m), x: m, m, w: fn(m.who) }); for (const o of m.others || []) L.push({ s: said(E, o), x: o, m, w: fn(o.who) }); } return L; }
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  function market(box, E) { const w = whoIn(E), L = mineOf(E, 'market', w); if (!L.length) { box.appendChild(el('p', 'vi-w vi-none', `No word of ${w}'s on the markets in this summary.`)); return; } timeline(box, L, (d, q) => view(d, E, q, w === ALL ? 'who' : 'hour'), (q) => q.m.name); }
  function view(box, E, { x, m }, by) {
    const r = row(box, 'vi-mr', m.sym || m.name), rest = [m, ...(m.others || [])].filter((o) => o !== x).sort((p, q) => rank(p) - rank(q)), foe = { up: 'down', down: 'up' }[x.view], y = foe && rest.find((o) => o.view === foe), a = r.s.appendChild(el('div', 'vi-ia')), t = a.appendChild(el('div', 'vi-it')); t.appendChild(el('b', '', m.name)); t.appendChild(word(x.view));
    const l2 = a.appendChild(el('div', 'vi-l2')), b1 = l2.appendChild(whoWhen(E, x, 0, by)), [s1, s2] = lead(cap(x.say), 62); l2.appendChild(el('span', 'vi-w', s1)); if (s2) r.in.appendChild(el('p', '', s2)); if (b1.classList.contains('is-old')) r.d.classList.add('is-old'); if (y) a.appendChild(el('div', 'vi-w vi-dis', `${fn(y.who)} disagrees: ${WORD[y.view]}`)); const v = r.s.appendChild(el('div', 'vi-live vi-v')), b = v.appendChild(el('b')); v.sync = () => { const p = price(m.id); b.textContent = p ? num(p) : ''; }; v.sync();
    const q = el('div', 'vi-kv'), kv = (k, z) => { const l = q.appendChild(el('div')); l.appendChild(el('span', '', k)); l.appendChild(el('b', '', z)); }; for (const [k, n] of [['target', 'Target'], ['resistance', 'Ceiling'], ['support', 'Floor']]) if (x[k] && x[k].length) kv(n, x[k].map(num).join(', '));
    if (q.childElementCount) r.in.appendChild(q); also(r.in, x, true); if (rest.length) r.in.appendChild(el('h4', 'vi-h vi-ah', 'The others')); for (const o of rest) { const l = r.in.appendChild(el('div', 'vi-o vi-ot')), h = l.appendChild(el('div', 'vi-it')); h.appendChild(o.said || o.src || o.at ? whoWhen(E, o) : el('span', 'vi-by', fn(o.who))); h.appendChild(word(o.view)); l.appendChild(el('span', '', cap(o.say))); } links(r.in, { ...x, id: m.id, sym: m.sym, name: m.name }); more(r.in, x, '');
  }
  function learn(box, E) { timeline(box, mineOf(E, 'learn', ALL), (d, { x }) => { const r = row(d, 'vi-lr', x.name), a = r.s.appendChild(el('div', 'vi-ia')); a.appendChild(el('b', '', x.name)); a.appendChild(el('div', 'vi-w', x.say)); r.in.appendChild(el('p', '', x.more)); links(r.in, x); }, ({ x }) => x.name); }
  // the posts of a summary's day (New York's; for the newest one also what came after it). One that only announces a show, or sums one up in a picture, is not listed: the show is among the videos
  const nyDay = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }), postsOf = (E) => { const P = N && N.posts; if (!P) return []; const newest = !D || E.date >= D.date; return P.items.filter((p) => p.kind === 'post' && (nyDay(p.at) === E.date || (newest && nyDay(p.at) > E.date))); };
  // whose video it is: the summary says so; else his own channel, else the one whose idea points at it
  function manOf(E, v) { const e = E.videos.find((q) => q.id === v.id), i = E.ideas.find((q) => q.src === v.id); return (e && e.who) || (v.own ? TRUST[0] : '') || (i && i.who) || ''; }
  function sources(E) {
    const R = rows(E), P = N && N.posts, newest = !D || E.date >= D.date, posts = !P ? [] : newest ? P.items.filter((p) => p.kind === 'post') : postsOf(E);
    return R.day.concat(R.old).filter((v) => v.state !== 'live').map((v) => ({ s: /T\d\d:\d\d/.test(v.at || '') ? new Date(v.at).toISOString() : v.day || E.date, v, w: fn(manOf(E, v)) || '?' })).concat(posts.map((p) => ({ s: new Date(p.at).toISOString(), p, w: fn(p.who) })));
  }
  function post(box, p, by) {
    const b = box.appendChild(el('button', 'vi-po')), a = b.appendChild(el('span')), X = (p.x || []).map((x) => `${x.s}: ${does({ side: x.side, state: x.state, entry: x.e })}`).concat((p.m || []).map((m) => `${m.s}: ${told(m, true)}`)), n = p.state !== 'read'; b.type = 'button'; a.appendChild(el('b', n ? 'is-new' : '', n ? `${p.sym ? p.sym + ', ' : ''}${p.state === 'changed' ? 'changed since it was read' : 'new, not read yet'}` : X.join('. ') || p.sym || 'A post'));
    a.appendChild(el('small', '', `${new Date(p.at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })}${by === 'who' ? ' ' + fn(p.who) : ''}, post`)); b.insertAdjacentHTML('beforeend', PAGE); b.setAttribute('aria-label', `${fn(p.who)}, ${tell(p.at)}: open the post`); if (p.slug) b.addEventListener('click', () => openPost(p.slug)); else b.disabled = true;
  }
  function videos(box, E) {
    const R = rows(E), w = whoIn(E), L = mineOf(E, 'videos', w), by = w === ALL ? 'who' : 'hour', un = L.filter((q) => q.p && q.p.state !== 'read').length;
    if (R.todo.length) {
      const d = box.appendChild(el('details', 'vi-todo')), m = R.todo.reduce((q, v) => q + (v.sec || 0), 0) / 60, h = m >= 90 ? `${Math.round(m / 60)} h` : `${Math.round(m)} min`; d.appendChild(el('summary', '', `Published, not watched yet: ${R.todo.length}${m >= 1 ? ', ' + h : ''}`));
      const put = d.fill = () => { if (d.childElementCount === 1) for (const v of R.todo) video(d, v, true); }; d.addEventListener('toggle', put); if (R.todo.length < 4) { d.open = true; put(); }
    }
    for (const t of seenLong(seenLine(E))) box.appendChild(el('p', 'vi-w vi-cnt', t));
    if (un) box.appendChild(el('p', 'vi-w vi-none', `${un} post${un === 1 ? '' : 's'} not read yet`)); if (!L.length) { box.appendChild(el('p', 'vi-w vi-none', w === ALL ? 'No new video that day.' : `Nothing of ${w}'s here.`)); return; }
    { const X = R.day.filter((v) => v.state === 'live'); if (X.length) { const d = box.appendChild(el('details', 'vi-todo vi-soon')); d.appendChild(el('summary', '', `Live or still to come: ${X.length}`)); const put = d.fill = () => { if (d.childElementCount === 1) for (const v of X) video(d, v, false); }; d.addEventListener('toggle', put); } }
    timeline(box, L, (d, q) => (q.p ? post(d, q.p, by) : video(d, q.v, false, by === 'who' && q.w !== '?' ? q.w : '')), (q) => (q.p ? q.p.sym : ''));
  }
  function video(box, v, dated, man) {
    const r = row(box, 'vi-vr', v.id), n = NOTE[v.state] || NOTE.notes, a = r.s.appendChild(el('div', 'vi-ia')); a.appendChild(el('b', '', v.title)); const w = a.appendChild(el('div', 'vi-w')); if (v.members) w.appendChild(el('span', 'vi-mem', 'Members')); else if (v.own && dated && v.state !== 'full') w.appendChild(el('span', 'vi-mem', 'Gareth')); w.appendChild(el('i', 'vi-dot is-' + n[0])); { const i = w.lastChild; i.setAttribute('role', 'img'); i.setAttribute('aria-label', n[1]); } const len = v.sec ? Math.max(1, Math.round(v.sec / 60)) + ' min' : ''; w.appendChild(el('span', '', `${v.state === 'full' && len ? len : n[1] + (len ? ', ' + len : '')}${dated ? ` · ${v.about ? 'about ' : ''}${day(v.day)}` : ''}`)); if (!dated && v.state !== 'live' && /T\d\d:\d\d/.test(v.at || '')) w.prepend(el('span', 'vi-hh', [new Date(v.at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }), man].filter(Boolean).join(' ')));
    if (v.state === 'live') { r.in.appendChild(el('p', 'vi-w', 'It is live, or still to come. It counts once it has ended.')); } else if (v.state !== 'full' && v.why) r.in.appendChild(el('p', 'vi-w', `Why: ${v.why}. It stays on the list until it is watched.`));
    if (v.state === 'full' && v.by === 'mac' && v.pics) r.in.appendChild(el('p', 'vi-w', `On your Mac: all the sound, ${v.pics} pictures, at most ${Math.round(v.gap)} seconds apart.`));
    if (v.state !== 'live') r.in.appendChild(el('p', '', v.gist || (v.state === 'full' ? 'Watched after this summary was written. The next one takes it in.' : 'Nothing of it is in the summary yet.')));
    const w2 = r.in.appendChild(el('div', 'vi-ls')), b = w2.appendChild(el('button', '', 'Open the video')); b.type = 'button'; b.addEventListener('click', () => link('https://www.youtube.com/watch?v=' + encodeURIComponent(v.id)));
  }
  function foot(s, E) {
    const m = s.appendChild(el('details', 'bt-more')), R = E.record; m.appendChild(el('summary', '', 'How far to trust it')); const P = [];
    if (R && R.ended > 0) P.push(`${R.reached} of ${R.ended} finished ideas reached their target since ${day(R.since)} (${Math.round(100 * R.reached / R.ended)}%).`);
    P.push('They rarely give a stop, so losses are hard to count.', 'Their opinions, not advice. The app does not follow them.', 'Written by Claude from the videos and posts. It can be wrong: check the moment.', 'A post signed by the house is not Gareth’s. Hours are Paris time.'); for (const p of P) m.appendChild(el('p', 'bt-p', p));
    const B = (D.before || []).filter((d) => d !== E.date).slice(0, 6), all = E === D ? B : [D.date, ...B]; if (!all.length) return; const w = s.appendChild(el('div', 'vi-days')); w.appendChild(el('span', '', E === D ? 'Earlier summaries' : 'Other summaries'));
    for (const d of all) { const b = w.appendChild(el('button', '', day(d))); b.type = 'button'; b.addEventListener('click', async () => { if (d !== D.date && !days.has(d)) { b.disabled = true; const j = await window.SRSync.getFile(`vi/days/${d}.json`).catch(() => null); if (!b.isConnected) return; if (!good(j)) { b.textContent = 'not read'; return; } days.set(d, j); } open(d); }); }
  }
  // build 206: one line of the open sheet, opened and brought into view: by its symbol or its name (door.js, place.js)
  const ALSO = { SPX: 'S&P 500', SPY: 'S&P 500', SP500: 'S&P 500', SPX500: 'S&P 500', IXIC: 'NASDAQ COMPOSITE', NASDAQ: 'NASDAQ COMPOSITE', QQQ: 'NASDAQ COMPOSITE', NDX: 'NASDAQ COMPOSITE', XAU: 'GOLD', XAG: 'SILVER', WTI: 'OIL', BITCOIN: 'BTC', DXY: 'US DOLLAR', DOLLAR: 'US DOLLAR', US10Y: 'US 10-YEAR YIELD', YIELD: 'US 10-YEAR YIELD', NATGAS: 'UNG', GAS: 'UNG' };
  function point(q, x0) {
    if (!body || !body.isConnected) return false; const U = String(q || '').toUpperCase(), T = body.parentElement.querySelector('.vi-seg'), look = () => {
      const TD = [...body.querySelectorAll('.vi-todo')]; for (const t of TD) t.fill(); for (const g of body.querySelectorAll('.vi-day')) g.fill(); for (const b of body.querySelectorAll('.vi-all')) b.fill(); const L = [...body.querySelectorAll('.vi-r')], is = (w) => L.find((r) => r.dataset.k.toUpperCase() === w), r = (x0 && L.find((z) => z.x === x0)) || is(U) || is(ALSO[U]) || (U.length > 3 && L.find((x) => x.dataset.k.toUpperCase().includes(U))); if (!r) return false;
      for (const t of TD) if (t.contains(r)) t.open = true; const g = r.closest('.vi-day'); if (g) g.open = true; r.open = true; setTimeout(() => r.scrollIntoView({ block: 'center' }), 60); return true; };
    if (look()) return true; const was = who; if (whoIn(shown) === ALL) return false; who = ALL; pick(T); if (look()) return true; who = was; pick(T); return false;   // not among his words: among everyone's
  }
  if (window.addEventListener && typeof document !== 'undefined') { const look = () => { if (!document.hidden) load(); }; const iv = setInterval(look, EVERY); if (iv && iv.unref) iv.unref(); if (document.addEventListener) document.addEventListener('visibilitychange', look); }
  const opened = () => { const r = body && body.isConnected ? body.querySelector('.vi-r[open]') : null; return r ? r.dataset.k : undefined; };
  window.SRVi = { point, load, line, card, open, stand, does, state: () => ({ date: shown ? shown.date : null, seg, who, open: opened() }), data: () => D, first: fn, _set: (d, l) => { D = good(d) ? d : null; at = vAt = Date.now(); V = goodList(l) ? l.videos : []; N = tally(l); }, rows, since, fresh, said, tell, age, against, byDay, dayName, brief, lead, shortSeen, views, sources, names, heardToday, postLine, other, told, postsOf, seen: () => (D ? seenLine(D) : null) };
})();
