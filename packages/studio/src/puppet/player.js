import { go, hit, markup, matrix, outside, point, pointer, recolor, set, settle, start, tick, turned } from './runtime.js';

/** Puts a puppet in an element and keeps it alive: looks at the pointer, takes taps and drags, runs its states. */
export function mount(el, d, o = {}) {
  const id = `p${Math.random().toString(36).slice(2, 8)}`, still = !o.always && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let st = start(d, o), tree = st.tree, held = null, over = false, paused = false;
  if (o.pointer !== undefined) pointer(d, st, o.pointer);
  el.innerHTML = markup(d, st, { id, bg: o.background === undefined ? d.bg || null : o.background });
  const svg = el.firstElementChild;
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label || d.n);
  svg.style.display = 'block'; svg.style.overflow = 'visible';
  if (d.parts.some((q) => q.grab)) svg.style.touchAction = 'none';
  const nodes = [...svg.querySelectorAll('[data-p]')].map((e) => [e, +e.dataset.p, e.dataset.r, {}]);
  const put = (e, was, k, v) => { if (was[k] !== v) { was[k] = v; if (v === null) e.removeAttribute(k); else e.setAttribute(k, v); } };
  const paint = (c) => (c && c.startsWith('url(#') ? `url(#${id}-${c.slice(5)}` : c || 'none');
  // the layers changed places: each group's own things, laid down again back to front. What it is drawn over (its border) stays first
  const stack = (list, up) => { for (const [i, back, front] of list) { const g = svg.querySelector(`[data-p="${i}"][data-r="g"]`), box = d.parts[i].cut >= 0 ? g.firstElementChild : g, own = [...box.children].filter((e) => e.tagName === 'path' && /^[so]/.test(e.dataset.r)); up.append(g); stack(back, box); box.append(...own); stack(front, box); } };
  const draw = () => {
    if (st.tree !== tree) { tree = st.tree; stack(tree, svg); }
    for (const [e, i, r, was] of nodes) {
      if (r === 'g') { put(e, was, 'opacity', st.o[i] < 1 ? Math.round(st.o[i] * 1000) / 1000 : null); put(e, was, 'display', st.o[i] <= 0 ? 'none' : null); continue; }
      if (r === 'c') { put(e, was, 'd', outside(d, st, i)); continue; }
      put(e, was, 'd', st.d[i]); put(e, was, 'transform', matrix(st.m[i]));
      if (r === 'h') { const k = st.P[+e.dataset.o][11]; put(e, was, 'opacity', st.a[i] < 1 ? Math.round(st.a[i] * 1000) / 1000 : null); put(e, was, 'display', k < 0.01 ? 'none' : null); put(e, was, 'stroke-width', Math.round(((d.parts[i].lw || 0) + e.dataset.w * 2 * k) * 100) / 100); }
      if (r[0] === 'o') put(e, was, 'opacity', Math.round(turned(d, st, i, +r.slice(1)) * 1000) / 1000);
      if (r !== 's') continue;
      put(e, was, 'fill', paint(st.f[i]));
      if (d.parts[i].l) put(e, was, 'stroke', paint(st.l[i]));
      if (st.k[i]) { put(e, was, 'stroke-dasharray', st.k[i][0].join(' ')); put(e, was, 'stroke-dashoffset', st.k[i][1]); } else if (was['stroke-dasharray']) { put(e, was, 'stroke-dasharray', null); put(e, was, 'stroke-dashoffset', null); }
    }
    for (const [kind, name, more] of st.events.splice(0)) { if (kind === 'state') o.onState?.(more, name); else o.onEvent?.(name); }
  };
  svg.querySelector(':scope > rect')?.setAttribute('pointer-events', 'none');   // its background is not it
  let raf = 0, last = 0, seen = true, speed = 1;
  const frame = (now) => { raf = 0; tick(d, st, Math.min(50, last ? now - last : 16) * speed); last = now; draw(); wake(); };
  const wake = () => { if (!raf && seen && !still && !paused) raf = requestAnimationFrame(frame); else if (!raf) last = 0; };
  const poke = () => { if (still && !paused) { settle(d, st); draw(); } else wake(); };
  const at = (e) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : { x: 0, y: 0 }; };
  const has = (n) => d.in.some((q) => q.n === n), hovers = has('hover'), presses = has('press');
  const on = (e, is) => { const now = is && st.ptr.touch && e.target !== svg && svg.contains(e.target); if (now === over) return; over = now; if (hovers) { set(d, st, 'hover', now); poke(); } };
  const move = (e) => {
    on(e, true);
    if (held) { const p = at(e); st.drag = { p: held.p, x: p.x - held.x, y: p.y - held.y }; poke(); return; }
    if (still) return;
    const b = svg.getBoundingClientRect();
    point(d, st, e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2, b.width, Math.max(260, b.width * 1.2));
  };
  const down = (e) => {
    move(e);
    if (!st.ptr.touch) return;
    const p = at(e), g = hit(d, st, p.x, p.y, 'grab'), t = hit(d, st, p.x, p.y, 'tap');
    if (g >= 0) { held = { p: g, x: p.x, y: p.y }; st.drag = { p: g, x: 0, y: 0 }; }
    if (t >= 0) { set(d, st, d.parts[t].tap, true); o.onTap?.(d.parts[t].id); }
    if (presses && over) set(d, st, 'press', true);
    poke();
  };
  const up = (e) => { held = null; st.drag = null; if (presses) set(d, st, 'press', false); if (e.pointerType !== 'mouse') on(e, false); if (st.ptr.follow && e.pointerType !== 'mouse') set(d, st, 'look', [0, 0]); poke(); };
  const away = () => { if (st.ptr.follow) set(d, st, 'look', [0, 0]); };
  svg.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('pointerleave', away);
  // what was asked for takes effect now, not a frame later: whoever asks next gets the new state
  const turn = () => { if (!still && !paused) { tick(d, st, 0.001); draw(); } poke(); };
  const eye = new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }); eye.observe(svg);
  poke();
  return {
    /** a number, true/false, one of its names, [x, y]; nothing for a trigger */
    set: (name, value = true) => { const ok = set(d, st, name, value); turn(); return ok; },
    go: (state) => { const ok = go(d, st, state); turn(); return ok; },
    /** the state it is in: already the new one right after set() and go() */
    get state() { return d.layers.length ? d.layers[0].states[st.L[0].s].n : ''; },
    /** stops at exactly that moment of a state, always the same picture. play() goes on from there */
    seek: (ms, state) => { const cols = st.cols, ptr = st.ptr; paused = true; cancelAnimationFrame(raf); raf = 0; st = start(d, { ...o, state: state || o.state }); st.cols = cols; st.ptr = ptr; for (let t = 0; t < ms - 1e-6;) { const step = Math.min(1000 / 60, ms - t); tick(d, st, step); t += step; } st.events = []; tick(d, st, 0); draw(); },
    pause: () => { paused = true; cancelAnimationFrame(raf); raf = 0; last = 0; },
    play: () => { paused = false; poke(); },
    color: (name, value) => { const ok = recolor(d, st, name, value); tick(d, st, 0); draw(); return ok; },
    /** false: takes no notice of the pointer. Or some of { follow, touch, sensitivity, amount, smooth, near } */
    pointer: (how) => { pointer(d, st, how); poke(); },
    speed: (v) => { speed = v; }, doc: d, get now() { return st; }, element: svg,
    stop: () => { cancelAnimationFrame(raf); seen = false; eye.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('pointerleave', away); svg.remove(); },
  };
}
