// Today, shorter and arranged by him (build 208; Matteo, 29 Dec 2026, on the pictures of three ideas: "apply the idea you recommend, I trust you", "just preserve this green and
// red visualization"). Each part is open, one line with its main figure (a tap opens it in place) or off, in the order he gives them. Gareth and the sectors' tiles are open.
// On a wide window everything is open, as before. What has no part here (orders of a plan, a missing key, what changed since last time) always shows.
(function () {
  const KEY = 'sr.today', STATES = [['open', 'Open'], ['line', 'One line'], ['off', 'Off']], OPEN = { gareth: 1, sectors: 1 };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const read = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); return j && typeof j === 'object' ? { o: Array.isArray(j.o) ? j.o : [], s: j.s && typeof j.s === 'object' ? j.s : {} } : { o: [], s: {} }; } catch (e) { return { o: [], s: {} }; } };
  const write = (j) => { try { localStorage.setItem(KEY, JSON.stringify(j)); } catch (e) { /* as it was next time */ } };
  // the state of a part: his choice, or the usual one
  const usual = (id, wide) => (wide || OPEN[id] ? 'open' : id === 'scout' ? 'off' : 'line');
  const stateOf = (id, wide, j) => { const v = (j || read()).s[id]; return STATES.some(([k]) => k === v) ? v : usual(id, wide); };
  // his order; a part he has never placed (a new one) stays where the app puts it, after the one before it
  function order(ids, his) { const L = his.filter((id, i) => ids.includes(id) && his.indexOf(id) === i); ids.forEach((id, i) => { if (L.includes(id)) return; let at = 0; for (let k = i - 1; k >= 0; k--) { const p = L.indexOf(ids[k]); if (p >= 0) { at = p + 1; break; } } L.splice(at, 0, id); }); return L; }

  const opened = new Set(); let P = [], wide = false;
  // one line: name, figure, and its content under it once it is tapped
  function line(col, p) {
    const f = p.line(); if (!f) return;
    let g = col.lastElementChild; if (!g || !g.classList.contains('td-group')) g = col.appendChild(el('div', 'g-card td-group'));
    const w = g.appendChild(el('div', 'td-part')); w.dataset.part = p.id; const h = w.appendChild(el('button', 'td-h')); h.type = 'button';
    h.appendChild(el('b', '', p.name)); const v = h.appendChild(el('span', 'td-v')); h.appendChild(el('i', 'td-c')).setAttribute('aria-hidden', 'true');
    const sync = () => { if (!w.isConnected) return false; const x = p.line(); if (x) { v.textContent = x.t; v.className = 'td-v' + (x.c ? ' is-' + x.c : ''); } return true; };
    const show = () => { const on = opened.has(p.id); h.setAttribute('aria-expanded', String(on)); w.classList.toggle('is-open', on); const old = w.querySelector('.td-in'); if (old) old.remove(); if (on) { const b = w.appendChild(el('div', 'td-in')); p.draw(b); const d = b.querySelector(':scope > details'); if (d) d.open = true; if (!b.childElementCount) b.appendChild(el('div', 'g-line g-muted', 'Nothing to show now.')); } };
    h.addEventListener('click', () => { if (opened.has(p.id)) opened.delete(p.id); else opened.add(p.id); show(); });
    sync(); show(); if (p.live) p.live(sync);
  }
  // parts: { id, name, side: 'a' | 'b' (the column on a wide window), draw(box), line() -> { t, c } or null, live(sync) }; `after` draws what cannot be moved, under the first column's parts
  function draw(o) {
    P = o.parts; wide = !!o.two; const j = read(), by = new Map(P.map((p) => [p.id, p])), L = order(P.map((p) => p.id), j.o).map((id) => by.get(id)), last = L.filter((p) => p.side === 'a').pop();
    for (const p of L) { const s = stateOf(p.id, wide, j), col = wide && p.side === 'b' ? o.right : o.box; if (s === 'open') p.draw(col); else if (s === 'line') line(col, p); if (p === last && o.after) o.after(); }
    if (o.end) o.end(); const b = o.box.appendChild(el('button', 'td-arr', 'Arrange this page')); b.type = 'button'; b.addEventListener('click', arrange);
  }

  // ---- the sheet: order and how much of each ----
  const redraw = () => { if (window.SRApp && SRApp.renderDraw) SRApp.renderDraw('today'); };
  function arrange() {
    if (!window.SRPlan || !P.length) return;
    window.SRPlan.sheet('Arrange this page', 'td-sheet', (s) => {
      s.appendChild(el('p', 'td-say', 'Drag to move. Choose how much of each part you see.')); const box = s.appendChild(el('div', 'td-list'));
      const fill = () => {
        const j = read(), by = new Map(P.map((p) => [p.id, p])); box.replaceChildren();
        for (const id of order(P.map((p) => p.id), j.o)) {
          const r = box.appendChild(el('div', 'td-a')); r.dataset.part = id; const g = r.appendChild(el('button', 'td-g')); g.type = 'button'; g.setAttribute('aria-label', `Move ${by.get(id).name}: drag, or the up and down keys`);
          r.appendChild(el('b', '', by.get(id).name)); const q = r.appendChild(el('div', 'td-s')); q.setAttribute('role', 'group'); q.setAttribute('aria-label', by.get(id).name);
          for (const [k, t] of STATES) { const b = q.appendChild(el('button', '', t)), on = stateOf(id, wide, j) === k; b.type = 'button'; b.dataset.k = k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => { const n = read(); n.s[id] = k; write(n); opened.delete(id); for (const x of q.children) { const y = x === b; x.classList.toggle('is-on', y); x.setAttribute('aria-pressed', String(y)); } redraw(); }); }
          drag(box, r, g);
        }
      };
      fill(); const u = s.appendChild(el('button', 'g-link td-usual', 'Back to the usual page')); u.type = 'button'; u.addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch (e) { /* the same next time */ } opened.clear(); fill(); redraw(); });
    });
  }
  const keep = (box) => { const n = read(); n.o = [...box.children].map((r) => r.dataset.part); write(n); redraw(); };
  // the row stays where it is in the page and its neighbours step over it: a finger keeps hold of what it touched
  function drag(box, r, g) {
    g.addEventListener('keydown', (e) => { const n = e.key === 'ArrowUp' ? r.previousElementSibling : e.key === 'ArrowDown' ? r.nextElementSibling : null; if (!n) return; e.preventDefault(); if (e.key === 'ArrowUp') r.after(n); else r.before(n); keep(box); });
    g.addEventListener('pointerdown', (e) => {
      if (e.button) return; e.preventDefault(); g.focus({ preventScroll: true }); try { g.setPointerCapture(e.pointerId); } catch (x) { /* a finger that is already gone */ } let y0 = e.clientY, moved = false; r.classList.add('is-drag');
      const move = (v) => { const d = v.clientY - y0, n = d > 0 ? r.nextElementSibling : r.previousElementSibling; if (n && Math.abs(d) > n.offsetHeight / 2) { const h = n.offsetHeight; if (d > 0) { r.before(n); y0 += h; } else { r.after(n); y0 -= h; } moved = true; } r.style.transform = `translateY(${v.clientY - y0}px)`; };
      const end = () => { g.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) g.removeEventListener(t, end); r.style.transform = ''; r.classList.remove('is-drag'); if (moved) keep(box); };
      g.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) g.addEventListener(t, end);
    });
  }

  window.SRToday = { draw, arrange, order, stateOf, opened: () => [...opened], open: (L) => { opened.clear(); for (const x of Array.isArray(L) ? L : []) opened.add(x); redraw(); } };
  if (typeof module === 'object' && module.exports) module.exports = { order, stateOf, usual };
})();
