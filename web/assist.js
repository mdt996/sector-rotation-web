// The assistant (Matteo, 27 Dec 2026: "insert a kind of an AI claude assistant or a jarvis inside my gainview app"). His rule is free or nothing, and
// Claude's API is paid, so: it answers by itself, at once and on this device, from the figures the app already has; anything it cannot answer
// goes to his own Claude app (his plan, no extra cost), with the figures copied for him to paste, shown first. Above the questions, the watchdog
// (watch.js) says whether everything works. It describes; it never tells him what to buy or sell, and it sends nothing by itself.
(function () {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }, num = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sg = (x, t, plus) => (/^[0.,]*$/.test(t) ? '' : x < 0 ? '−' : plus ? '+' : '');   // what rounds to zero has no sign
  const eur = (x, sign) => { const t = num(Math.abs(x), Math.abs(x) < 100 ? 2 : 0); return `${sg(x, t, sign)}€${t}`; }, pct = (x, d) => { const t = num(Math.abs(100 * x), d == null ? 1 : d); return `${sg(x, t, true)}${t}%`; };
  const g = (f, d) => { try { const v = f(); return v == null ? d : v; } catch (e) { return d; } };
  const price = (x) => (x >= 1000 ? num(x, 0) : x >= 1 ? num(x, 2) : String(+x.toPrecision(4)));

  // ---- what he holds ----
  const held = () => g(() => window.SRGuide.holdings(), []).filter((h) => h.value > 0 && h.ticker !== 'CASH');
  function money() {
    const H = held(), T = g(() => SR.liveTotals(), null), all = g(() => window.SRGuide.holdings(), []), total = T && T.total > 0 ? T.total : all.reduce((a, h) => a + (h.value || 0), 0);
    const known = H.filter((h) => h.live && h.paid > 0), gain = known.reduce((a, h) => a + h.value - h.paid, 0), paid = known.reduce((a, h) => a + h.paid, 0);
    return { H, total, today: T && T.today != null ? T.today : null, todayPct: T && T.todayPct != null ? T.todayPct : null, gain: paid > 0 ? gain : null, gainPct: paid > 0 ? gain / paid : null, moved: H.filter((h) => h.chg != null).sort((a, b) => b.chg - a.chg) };
  }

  // ---- which asset a question is about: a holding first, then a symbol in capitals, then a name (the largest company of that name) ----
  const COMMON = new Set('A I AM PM AI ALL AN ANY APP ARE AS AT BE BEST BIG BUY BY CAN DAY DO ETF EU FED FOR GO GOOD HAS HOW IF IN IS IT KEY LIVE LOW MY NEW NEXT NO NOW OF OK ON ONE OPEN OR OUT PE P/E PLAN REAL RISK RUN SEE SELL SO THE TO TODAY TOP UP US UK VM WELL WHAT WHEN WHO WHY WORK YOU YOUR'.split(' ')), PLAIN = new Set('about after again asset assets before being better could crash today price prices market markets money every everything first going gains happen happened index inflation level levels losses month never other portfolio profit right shares should since stock stocks still target their there these thing think trade trades under value watch week where which while worst would year years doing works working shiller nasdaq insurance global capital energy health technology international group holdings financial general american national united first earnings results performer performing performance winner winners loser losers sector sectors currency dollar euro safe strong strongest weak weakest'.split(' '));
  function find(q, H, idx) {
    const raw = q.match(/[A-Za-z0-9.&'-]+/g) || [], up = raw.map((w) => w.replace(/['’]s$/i, '').replace(/[.'-]+$/, '').toUpperCase());
    for (const w of up) { const h = H.find((x) => x.ticker.toUpperCase() === w || (!COMMON.has(w) && w.length > 2 && String(x.tracks || '').toUpperCase() === w)); if (h && (!COMMON.has(w) || raw.includes(w))) return { h }; }
    for (let i = 0; i < raw.length; i++) if (raw[i] === up[i] && /[A-Z]/.test(up[i]) && !COMMON.has(up[i])) { const r = idx.find((x) => x.s === up[i]); if (r) return { r }; }
    const words = up.map((w) => w.toLowerCase()).filter((w) => w.length >= 4 && !PLAIN.has(w) && !COMMON.has(w.toUpperCase())); if (!words.length) return null;
    for (const w of words) { const h = H.find((x) => String(x.name || '').toLowerCase().split(/[^a-z0-9]+/).includes(w)); if (h) return { h }; }
    let best = null; for (const w of words) for (const r of idx) { const n = r.n.toLowerCase().split(/[^a-z0-9]+/); if (n[0] === w) { const s = (/ETF/i.test(r.cls) ? 0 : 5e13) + (/crypto/i.test(r.cls) ? 1e14 : 0) + (r.cap || 0); if (!best || s > best.s0) best = { r, s0: s }; } }
    if (best) { const h = H.find((x) => x.ticker === best.r.s || x.tracks === best.r.s); return h ? { h } : { r: best.r }; }
    return null;
  }
  const INTENTS = [
    ['health', /\b(works?|working|broken|bugs?|problems?|frozen|stuck|errors?|live|correct|sync(ed)?|up to date|updated?|repair(ed)?|fix(ed)?|check(ed)?)\b/],
    ['since', /\b(chang(e|ed|es)|since|happen(ed)?|missed?|news?|while i was)\b/],
    ['risk', /\b(risks?|risky|crash(es)?|fall|falls|drop|bets?|diversif\w*|exposure|exposed|concentrat\w*)\b/],
    ['tax', /\b(tax(es)?|fees?|if i s(e|o)ll|sell everything|cash out)\b/],
    ['demo', /\b(demo|labs?|practice)\b/],
    ['ahead', /\b(ahead|calendar|fed|cpi|jobs|this week|next week|tomorrow|earnings|results|coming)\b/],
    ['market', /\b(market|shiller|cape|expensive|valuation|s&p|sp500|nasdaq|bubble)\b/],
    ['todo', /\b(should i|what (do|can) i|to do|buy|sell|orders?|signals?|plan)\b/],
    ['money', /\b(portfolio|money|total|worth|gains?|loss(es)?|profits?|doing|holdings?|best|worst|winners?|losers?|today|how much)\b/],
  ];
  const intent = (q) => { const s = q.toLowerCase(); const x = INTENTS.find(([, re]) => re.test(s)); return x ? x[0] : null; };

  // ---- the answers: short lines (each at most 80 characters), a place to go, and whether Claude is worth asking ----
  const page = (d) => () => { window.SRPlan.close(); if (typeof window.appGo === 'function') window.appGo(d); };
  const A = {
    health() {
      const W = window.SRWatch.now(), bad = W.R.filter((r) => r.ok === false), fixed = window.SRWatch.log().filter((x) => x.what === 'fixed' && Date.now() - x.at < 864e5);
      const lines = !W.at ? ['The first check is on its way.'] : bad.length ? bad.map((r) => `${r.name}: ${r.say}`) : [`Everything works.${W.R.some((r) => r.id === 'right') ? ' Prices are live and match eToro’s own.' : W.R.some((r) => r.id === 'prices' && /closed/.test(r.say)) ? ' Markets are closed.' : W.R.some((r) => r.id === 'prices') ? ' Prices are live.' : ''}`];
      if (fixed.length) lines.push(`Repaired today: ${fixed.length}. The last: ${fixed[fixed.length - 1].say.split(':')[0]}.`);
      if (bad.some((r) => r.you)) lines.push('This one needs you.'); else if (bad.length) lines.push('I keep trying; what stays broken is passed on to Claude’s daily review.');
      return { lines, claude: bad.length > 0 };
    },
    money() {
      const M = money(); if (!M.H.length) return { lines: ['There are no holdings in the app yet.'], go: ['Portfolio', page('holdings')] };
      const lines = [`You have ${eur(M.total)}${M.today != null ? `, ${eur(M.today, true)} today${M.todayPct != null ? ` (${pct(M.todayPct)})` : ''}` : ''}.`]; if (M.gain != null) lines.push(`Since you bought: ${eur(M.gain, true)} (${pct(M.gainPct)}).`);
      const m = M.moved; if (m.length > 1) { const a = m[0], b = m[m.length - 1]; lines.push(`Best today: ${a.ticker} ${pct(a.chg)}. Worst: ${b.ticker} ${pct(b.chg)}.`); }
      const w = M.H.filter((h) => h.live && h.paid > 0).sort((a, b) => (a.value - a.paid) - (b.value - b.paid))[0]; if (w && w.value < w.paid) lines.push(`Your largest loss: ${w.ticker}, ${eur(w.value - w.paid)} (${pct(w.value / w.paid - 1)}).`);
      return { lines, go: ['Portfolio', page('holdings')], claude: true };
    },
    since() {
      const L = [...document.querySelectorAll('#today .g-card .g-bl')].slice(0, 5).map((r) => { const k = r.querySelector('.g-bl-k'), v = r.querySelector('.g-bl-v'); return `${k ? k.textContent + ': ' : ''}${v ? v.textContent : ''}`; }).filter(Boolean);
      return { lines: L.length ? L : ['Nothing worth a look since last time.'], go: ['Today', page('today')], claude: true };
    },
    risk() {
      const M = money(), big = M.H.slice().sort((a, b) => b.value - a.value)[0], T = [...document.querySelectorAll('#pfolio .ck-t')].map((t) => [t.dataset.check, (t.querySelector('b') || {}).textContent || '']), t = Object.fromEntries(T), lines = [];
      if (big && M.total > 0) lines.push(`Your largest holding is ${big.ticker}: ${Math.round(100 * big.value / M.total)}% of your money.`);
      if (/\d/.test(t.bets || '')) lines.push(`Your ${M.H.length} holdings move like about ${t.bets.replace(/[^\d]/g, '')} separate ones.`); if (/\d/.test(t.fall || '')) lines.push(`The worst fall of today's mix so far: ${t.fall}.`);
      if (!lines.length) lines.push('Your holdings are not read yet.'); lines.push('It can fall more than it ever has.');
      return { lines, go: ['The checks', page('holdings')], claude: true };
    },
    tax() {
      const S = g(() => window.SRTax.keepNow(), null), M = money(), lines = [`You have ${eur(M.total)}.`]; const v = S && (S.keep != null ? S.keep : S.after != null ? S.after : S.total);
      if (v > 0) lines[0] = `Sold today, about ${eur(v)} of your ${eur(M.total)} would be left.`; lines.push('That is after fees and the French tax on gains, as the app works them out.'); return { lines, go: ['Taxes', page('taxes')], claude: true };
    },
    market() {
      const z = g(() => window.SRCape.now(), null), q = g(() => SRLive.quotes.get(27), null), d = g(() => SRLive.dayChange(27), null), lines = [];
      if (q && q.price > 0) lines.push(`The S&P 500 is at ${num(q.price, 0)}${d && d.chg != null ? `, ${pct(d.chg)} today` : ''}.`);
      if (z) { lines.push(`The US market's Shiller P/E is ${z.v.toFixed(1)}; its average is 17.8.`); lines.push('High means lower returns over ten years, not a date for a fall.'); }
      return { lines: lines.length ? lines : ['No market price yet.'], go: z ? ['Shiller P/E', () => { window.SRPlan.close(); window.SRCape.open(); }] : null, claude: true };
    },
    ahead() { const E = g(() => window.SRChecks.ahead(), []); return { lines: E.length ? E.map((x) => x + '.') : ['No Fed, inflation or US jobs date within a week.'], go: ['Today', page('today')], claude: true }; },
    demo() { const D = g(() => window.SRTrade.brief(), null); return { lines: D && D.value > 0 ? [`The demo account has $${num(D.value, 0)}, with ${D.n} position${D.n === 1 ? '' : 's'} open.`, ...(D.day != null && D.dayBase > 0 ? [`Today: ${D.day < 0 ? '−' : '+'}$${num(Math.abs(D.day), 0)} (${pct(D.day / D.dayBase, 2)}).`] : [])] : ['The demo account is not read yet.'], go: ['Labs', page('demo')], claude: true }; },
    todo() {
      const v = g(() => document.querySelector('#today .g-verd-h').textContent.trim(), ''), T = g(() => window.SRScreen.top(3), []).map((r) => r.sym || r.s).filter(Boolean), lines = [];
      if (v) lines.push(`Your plan says: ${v}.`); if (T.length) lines.push(`Strongest buy signals now: ${T.join(', ')}.`); lines.push('Signals are odds from the past, not advice: you decide.'); return { lines, go: ['Today', page('today')], claude: true };
    },
  };
  async function asset(f, q) {
    const L = window.SRLive, h = f.h, l = h ? g(() => L.liveOf(h), null) : null, id = l ? +l.id : f.r ? +f.r.id : null, sym = h ? h.ticker : f.r.s, name = h ? h.name : f.r.n, lines = [];
    if (id && !g(() => L.quotes.get(id), null)) { g(() => L.want('assist', [id])); g(() => L.poll(true)); for (let i = 0; i < 12 && !g(() => L.quotes.get(id), null); i++) await new Promise((r) => setTimeout(r, 250)); }
    if (id) g(() => L.marketAsk([id])); const p = id ? g(() => L.quotes.get(id), null) : null, d = id ? g(() => L.dayChange(id), null) : null, chg = h && h.chg != null ? h.chg : d && d.chg != null ? d.chg : null;
    const who = `${sym}${name && name !== sym ? ` (${name.length > 26 ? name.slice(0, 25) + '…' : name})` : ''}`, twin = l && l.symbol && l.symbol !== sym ? ` It follows ${l.times ? `${l.times}× each day's move of ` : ''}${l.symbol}.` : '';
    lines.push(p && p.price > 0 && !twin ? `${who}: ${price(p.price)}${chg != null ? `, ${pct(chg)} today` : ''}.` : `${who}${chg != null ? `: ${pct(chg)} today.` : twin ? '.' : ': no price has arrived yet.'}${twin}`);
    if (h) lines.push(`You hold ${eur(h.value)}${h.paid > 0 ? `, ${eur(h.value - h.paid, true)} (${pct(h.value / h.paid - 1)}) since you bought` : ''}.`); else lines.push('You do not hold it.');
    if (id && window.SROwn) { await Promise.race([g(() => window.SROwn.load(id), null), new Promise((r) => setTimeout(r, 2500))]); const o = g(() => window.SROwn.now(id, 'own'), null), e = g(() => window.SROwn.now(id, 'pe'), null); if (o || e) lines.push(`${o ? `Its own Shiller P/E is ${o.toFixed(1)}` : 'It has no Shiller P/E of its own'}${e ? `, its P/E ${e.toFixed(1)}` : ''}.`); }
    if (/\bwhy\b/i.test(q)) lines.push('The reason is not in the app: Claude can look at the news.');
    return { lines, go: id ? ['Open its page', () => { window.SRPlan.close(); if (h) L.openAsset({ id, symbol: l.symbol, name: l.symbol === h.ticker ? h.name || '' : '', exchange: '' }); else L.openAsset({ id, symbol: sym, name, exchange: '' }); }] : null, claude: true };
  }
  async function answer(q) {
    const H = held(), f = find(q, H, g(() => window.SRScreen.index(), [])), k = intent(q);
    if (f && !(k === 'health' && !f.h)) return asset(f, q);
    if (k && A[k]) return A[k]();
    return { lines: ['I cannot answer that from the app. Your Claude can.'], claude: true };
  }

  // ---- for his own Claude: the question and the figures, as text he sees before he copies it ----
  function forClaude(q, withMoney) {
    const M = money(), W = window.SRWatch.now(), z = g(() => window.SRCape.now(), null), L = [q.trim() || 'How is my portfolio doing?', '', `From my GainView app, ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}:`];
    if (withMoney && M.H.length) { L.push(`Total ${eur(M.total)}${M.today != null ? `, ${eur(M.today, true)} today` : ''}.`); for (const h of M.H.slice().sort((a, b) => b.value - a.value)) L.push(`- ${h.ticker}${h.symbol && h.symbol !== h.ticker ? ` (follows ${h.times ? `${h.times}× each day's move of ` : ''}${h.symbol})` : ''}: ${eur(h.value)}${h.paid > 0 ? `, paid ${eur(h.paid)}` : ''}${h.chg != null ? `, ${pct(h.chg)} today` : ''}`); }
    if (z) L.push(`Shiller P/E of the S&P 500: ${z.v.toFixed(1)}.`); const bad = W.R.filter((r) => r.ok === false); if (bad.length) L.push('App problems: ' + bad.map((r) => `${r.name}: ${r.say}`).join(' '));
    for (const e of window.SRWatch.errors().slice(-3)) L.push(`Error: ${e.msg} (${e.src})`); L.push('', 'Analysis, not investment advice. Say what is uncertain.'); return L.join('\n');
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* the older way */ } const a = el('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); return ok; }
  function openClaude() { const u = 'https://claude.ai/new'; if (window.Native && window.Native.openExternal) window.Native.openExternal(u); else window.open(u, '_blank', 'noopener'); }

  // ---- the screen ----
  const talk = [];   // this session's questions and answers
  const DOT = { ok: 'Everything works', warn: 'Something needs a look', bad: 'Something is wrong' };
  let off = null;
  function open() {
    window.SRPlan.sheet('Assistant', 'as-sheet', (s) => {
      const top = s.appendChild(el('details', 'as-h')), sum = top.appendChild(el('summary')), dot = sum.appendChild(el('i', 'as-dot')), say = sum.appendChild(el('b')), when = sum.appendChild(el('small')), list = top.appendChild(el('div', 'as-list'));
      const paint = () => {
        const W = window.SRWatch.now(); dot.className = 'as-dot is-' + (W.at ? W.level : 'wait'); say.textContent = W.at ? DOT[W.level] : 'Checking…'; when.textContent = W.at ? `checked ${new Date(W.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '';
        list.replaceChildren(); for (const r of W.R) { const x = list.appendChild(el('div', 'as-r is-' + (r.ok === false ? (r.hard ? 'bad' : 'warn') : r.ok === null ? 'none' : 'ok'))); x.appendChild(el('i', 'as-dot')); x.appendChild(el('span', '', r.name)); x.appendChild(el('b', '', r.say)); }
        const log = window.SRWatch.log().filter((x) => x.what === 'fixed').slice(-4).reverse(); if (log.length) { list.appendChild(el('div', 'as-t', 'Repaired by itself')); for (const x of log) list.appendChild(el('p', 'bt-p', `${new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.say}`)); }
      };
      const box = s.appendChild(el('div', 'as-talk')); box.setAttribute('aria-live', 'polite');
      const chips = s.appendChild(el('div', 'as-chips')), form = s.appendChild(el('form', 'as-f')), inp = form.appendChild(el('input')), send = form.appendChild(el('button', '', 'Ask')); send.type = 'submit';
      inp.type = 'text'; inp.placeholder = 'Ask about your money or the app'; inp.setAttribute('aria-label', 'Ask the assistant'); inp.autocomplete = 'off'; inp.enterKeyHint = 'send'; inp.maxLength = 300;
      const down = () => { const p = box.lastElementChild; if (p) p.scrollIntoView({ block: 'nearest' }); };
      const put = (m) => {
        if (m.q) box.appendChild(el('div', 'as-q', m.q)); const a = box.appendChild(el('div', 'as-a')); for (const l of m.a.lines) a.appendChild(el('p', '', l));
        const b = a.appendChild(el('div', 'as-b')); if (m.a.go) { const x = b.appendChild(el('button', 'as-go', m.a.go[0] + ' ›')); x.type = 'button'; x.addEventListener('click', m.a.go[1]); }
        if (m.a.claude) { const x = b.appendChild(el('button', 'as-go is-claude', 'Ask Claude')); x.type = 'button'; x.addEventListener('click', () => { x.disabled = true; claudeBox(a, m.q || ''); down(); }); } if (!b.childElementCount) b.remove();
      };
      function claudeBox(a, q) {
        const c = a.appendChild(el('div', 'as-c')); c.appendChild(el('p', '', 'This goes to your own Claude. Nothing is sent until you paste it.'));
        const lab = c.appendChild(el('label', 'as-sw')); const w = lab.appendChild(el('input')); w.type = 'checkbox'; w.checked = true; lab.appendChild(el('span', '', 'With my holdings')); const t = c.appendChild(el('textarea')); t.rows = 7; t.setAttribute('aria-label', 'The text for Claude'); const fill = () => { t.value = forClaude(q, w.checked); }; fill(); w.addEventListener('change', fill);
        const b = c.appendChild(el('button', 'as-copy', 'Copy and open Claude')); b.type = 'button'; b.addEventListener('click', async () => { const ok = await copy(t.value); b.textContent = ok ? 'Copied: paste it in Claude' : 'Not copied: select the text above'; if (ok) openClaude(); });
      }
      async function ask(q) { q = q.trim(); if (!q) return; inp.value = ''; const w = box.appendChild(el('div', 'as-a is-wait', '…')); down(); let a; try { a = await answer(q); } catch (e) { window.SRWatch._failed(e.message, 'assistant'); a = { lines: ['That answer failed. It is noted for Claude’s daily review.'], claude: true }; } w.remove(); const m = { q, a }; talk.push(m); if (talk.length > 30) talk.shift(); if (box.isConnected) { put(m); down(); } }
      for (const q of ['How am I doing?', 'What changed?', 'What are my risks?', 'Is everything live?']) { const b = chips.appendChild(el('button', '', q)); b.type = 'button'; b.addEventListener('click', () => ask(q)); }
      form.addEventListener('submit', (e) => { e.preventDefault(); ask(inp.value); }); if (off) { off(); off = null; } window.SRWatch.round();   // before listening: the sheet is not on the page yet
      off = window.SRWatch.onChange(() => { if (s.isConnected) paint(); else if (off) { off(); off = null; } });
      paint(); if (talk.length) talk.forEach(put); else put({ a: A.money() });
    });
  }
  function mount() {
    const b = document.getElementById('btn-assist'); if (!b) return; b.addEventListener('click', open);
    const d = b.querySelector('.as-dot'), sync = () => { const W = window.SRWatch.now(); d.className = 'as-dot is-' + (W.at ? W.level : 'wait'); b.setAttribute('aria-label', 'Assistant. ' + (W.at ? DOT[W.level] : 'Checking')); }; window.SRWatch.onChange(sync); sync();
  }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); }
  window.SRAssist = { open, answer, find, intent, forClaude };
})();
