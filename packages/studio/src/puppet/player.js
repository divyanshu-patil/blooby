import { go, hit, markup, matrix, outside, point, pointer, recolor, set, settle, start, tick } from './runtime.js';

/** Puts a puppet in an element and keeps it alive: looks at the pointer, takes taps and drags, runs its states. */
export function mount(el, d, o = {}) {
  const id = `p${Math.random().toString(36).slice(2, 8)}`, still = !o.always && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = start(d, o);
  if (o.pointer !== undefined) pointer(d, st, o.pointer);
  el.innerHTML = markup(d, st, { id, bg: o.background === undefined ? d.bg || null : o.background });
  const svg = el.firstElementChild;
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label || d.n);
  svg.style.display = 'block'; svg.style.overflow = 'visible';
  if (d.parts.some((q) => q.grab)) svg.style.touchAction = 'none';
  const nodes = [...svg.querySelectorAll('[data-p]')].map((e) => [e, +e.dataset.p, e.dataset.r, {}]);
  const put = (e, was, k, v) => { if (was[k] !== v) { was[k] = v; if (v === null) e.removeAttribute(k); else e.setAttribute(k, v); } };
  const paint = (c) => (c && c.startsWith('url(#') ? `url(#${id}-${c.slice(5)}` : c || 'none');
  const draw = () => {
    for (const [e, i, r, was] of nodes) {
      if (r === 'g') { put(e, was, 'opacity', st.o[i] < 1 ? Math.round(st.o[i] * 1000) / 1000 : null); put(e, was, 'display', st.o[i] <= 0 ? 'none' : null); continue; }
      if (r === 'c') { put(e, was, 'd', outside(d, st, i)); continue; }
      put(e, was, 'd', st.d[i]); put(e, was, 'transform', matrix(st.m[i]));
      if (r === 'h') put(e, was, 'opacity', st.a[i] < 1 ? Math.round(st.a[i] * 1000) / 1000 : null);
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
  const wake = () => { if (!raf && seen && !still) raf = requestAnimationFrame(frame); else if (!raf) last = 0; };
  const poke = () => { if (still) { settle(d, st); draw(); } else wake(); };
  const at = (e) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : { x: 0, y: 0 }; };
  const has = (n) => d.in.some((q) => q.n === n), hovers = has('hover'), presses = has('press');
  let held = null, over = false;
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
  const eye = new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }); eye.observe(svg);
  poke();
  return {
    /** a number, true/false, one of its names, [x, y]; nothing for a trigger */
    set: (name, value = true) => { const ok = set(d, st, name, value); poke(); return ok; },
    go: (state) => { const ok = go(d, st, state); poke(); return ok; },
    color: (name, value) => { const ok = recolor(d, st, name, value); tick(d, st, 0); draw(); return ok; },
    /** false: takes no notice of the pointer. Or some of { follow, touch, sensitivity, amount, smooth, near } */
    pointer: (how) => { pointer(d, st, how); poke(); },
    speed: (v) => { speed = v; }, doc: d, now: st, element: svg,
    stop: () => { cancelAnimationFrame(raf); seen = false; eye.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('pointerleave', away); svg.remove(); },
  };
}
