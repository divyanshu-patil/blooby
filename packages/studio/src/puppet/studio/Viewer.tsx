import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { pathBounds } from '../../core/path';
import { useEditor } from '../../core/store';
import { Icon } from '../../ui/bits';
import type { Part, Puppet } from '../doc';
import { addNode, addPart, baseOf, nearestOn, partOf, resized, shiftWeights, under } from '../edit';
import { runner } from '../frames';
import { mount, type Mounted } from '../player.js';
import { boxOf, groupBox } from '../review';
import { markup, matrix, type Doc, type InputValue, type St } from '../runtime';
import { apply, handles, isOpen, nodesToPath, shapeNodes, shapePath, SHAPES, warp, type Node, type Shape, type ShapeKind } from '../shape';
import { edit, indexOf, isLive, parentMatrix, round, say, sayTo, scene, select, targetOf, ui, undo, usePuppet, useStudio, valueOn } from './state';
import { startTour } from '../../kit/tour';
import { CHARACTERS } from '../characters';
import { Picture } from '../Picture';
import { FIRST_CHARACTER } from './tours';
import { addBone, BoneIcon, bonePath as bone, hostOf, limbOf, sharesOf, Skeleton, tipAt, tipOf, turnBone, type Stage } from './Bones';

/** The running character, for the panels that poke it. */
export const usePlayer = create<{ player: Mounted | null; states: Record<string, string>; events: string[] }>(() => ({ player: null, states: {}, events: [] }));

/** Alive: it looks at the pointer, takes taps and drags, and keeps its state while its rules are changed. */
function Live({ doc }: { doc: Doc }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = usePlayer.getState().player, had = was?.now, d0 = was?.doc, same = d0?.n === doc.n;
    const inputs: Record<string, InputValue> = {};
    if (same && had && d0) d0.in.forEach((q, i) => { const now = doc.in.find((x) => x.n === q.n); if (now && q.t !== 't' && i > 3 && now.t === q.t) inputs[q.n] = q.t === 'c' ? q.o![had.raw[i]] : had.raw[i]; });
    const state = same && had && d0 ? d0.layers[0]?.states[had.L[0]?.s]?.n : undefined;
    const player = mount(el.current!, doc, {
      always: true, background: null, inputs, ...(state && doc.layers[0]?.states.some((s) => s.n === state) ? { state } : {}),
      onState: (n, layer) => usePlayer.setState((s) => ({ states: { ...s.states, [layer]: n } })),
      onEvent: (n) => usePlayer.setState((s) => ({ events: [n, ...s.events].slice(0, 5) })),
    });
    usePlayer.setState({ player, states: Object.fromEntries(doc.layers.map((l, i) => [l.n, l.states[player.now.L[i].s].n])) });
    return () => player.stop();
  }, [doc]);
  useEffect(() => () => usePlayer.setState({ player: null, states: {}, events: [] }), []);
  return <div ref={el} className="px-fill" />;
}

const mul = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const clean = (n: Node): Node => ({ ...n, x: round(n.x), y: round(n.y), ...(n.in ? { in: [round(n.in[0]), round(n.in[1])] as [number, number] } : {}), ...(n.out ? { out: [round(n.out[0]), round(n.out[1])] as [number, number] } : {}) });
/** the shape being drawn: the part's own, or another of its shapes */
export const shapeOf = (x: Part, variant: string | null): Shape | undefined => (variant ? x.variants?.[variant] : x.shape);
export const putShape = (p: Puppet, id: string, variant: string | null, s: Shape) => { const x = partOf(p, id); if (!x) return; if (variant) x.variants![variant] = s; else x.shape = s; };
let drags = 0;

export function Viewer() {
  const { puppet, doc: whole } = usePuppet(), s = useStudio(), host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }), [lines, setLines] = useState<{ x?: number; y?: number }[]>([]), [marquee, setMarquee] = useState<number[] | null>(null), [draft, setDraft] = useState<Node[]>([]), [mouse, setMouse] = useState<[number, number] | null>(null), [space, setSpace] = useState(false), [root, setRoot] = useState<[number, number] | null>(null);
  const [over, setNamed] = useState<string | null>(null);
  const [W, H] = puppet.size, live = isLive(s), on = targetOf(puppet, s.on);
  // measured before it is first painted: a page that lays the stage out again must not flash it empty
  useLayoutEffect(() => { const el = host.current!, see = () => setSize({ w: el.clientWidth, h: el.clientHeight }), o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, []);
  const fit = Math.max(0.05, Math.min((size.w - 72) / W, (size.h - 88) / H)), z = s.zoom ?? fit, ox = size.w / 2 - (W * z) / 2 + s.pan[0], oy = size.h / 2 - (H * z) / 2 + s.pan[1] - 6, view = [z, 0, 0, z, ox, oy];

  const doc = useMemo(() => (live ? whole : scene(puppet, s.page, on, baseOf(puppet, s.sel[0])?.part.id, s.variant)), [live, whole, puppet, s.page, on?.kind, on?.name, s.variant, s.variant ? s.sel[0] : null]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMemo(() => runner(doc), [doc]);
  const st = useMemo((): St => {
    const at = run(s.page === 'animate' && !live ? s.at + s.turns * ((on?.kind === 'clip' && puppet.clips.find((c) => c.name === on.name)?.ms) || 0) : 0), see = s.sel.map((id) => indexOf(doc, id)).filter((i) => i >= 0 && at.a[i] < 0.05);
    if (!see.length || s.playing) return { ...at, m: at.m.slice() };
    // what is hidden at rest shows faintly while it is selected, so it can be worked on
    const o = at.o.slice(), a = at.a.slice();
    for (const i of see) { for (let j = i; j >= 0; j = doc.parts[j].p) if (o[j] < 0.05) o[j] = 0.5; doc.parts.forEach((q, j) => { for (let k = j; k >= 0; k = doc.parts[k].p) if (k === i) { a[j] = Math.max(a[j], 0.5); if (j !== i && q.p === i && o[j] < 0.05) o[j] = 0; } }); }
    return { ...at, m: at.m.slice(), o, a };
  }, [run, doc, s.page, live, s.at, s.turns, s.sel, s.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const art = useMemo(() => (live ? '' : markup(doc, st, { id: 'v', bg: null })), [live, doc, st]);
  const ghosts = useMemo(() => (!s.onion || s.page !== 'animate' || live || s.playing || on?.kind !== 'clip' ? [] : [-160, -80, 80].map((d) => s.at + d).filter((t) => t >= 0).map((t, i) => ({ t, svg: markup(doc, runner(doc)(t), { id: `o${i}`, bg: null }) }))), [s.onion, s.page, live, s.playing, s.at, doc, on?.kind]);

  // ---- pointing
  const stage = (e: { clientX: number; clientY: number }): [number, number] => { const r = host.current!.getBoundingClientRect(); return [(e.clientX - r.left - ox) / z, (e.clientY - r.top - oy) / z]; };
  const drag = (e: React.PointerEvent, move: (x: number, y: number, ev: PointerEvent, label: string) => void, done?: (moved: boolean) => void) => {
    e.stopPropagation(); e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.();
    const label = `drag${++drags}`, x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const go = (ev: PointerEvent) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return; moved = true; const [x, y] = stage(ev); move(x, y, ev, label); };
    const up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); setLines([]); done?.(moved); };
    addEventListener('pointermove', go); addEventListener('pointerup', up);
  };
  const pan = (e: React.PointerEvent) => { const [px, py] = s.pan, x0 = e.clientX, y0 = e.clientY; drag(e, (_x, _y, ev) => ui({ pan: [px + ev.clientX - x0, py + ev.clientY - y0], zoom: z })); };
  const zoomTo = (next: number, x = size.w / 2, y = size.h / 2) => { const k = Math.max(0.05, Math.min(16, next)) / z; ui({ zoom: z * k, pan: [s.pan[0] + (x - ox - (W * z) / 2) * (1 - k), s.pan[1] + (y - oy - (H * z) / 2) * (1 - k)] }); };
  useEffect(() => {
    const el = host.current!, wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomTo(z * Math.exp(-e.deltaY * 0.008), e.clientX - r.left, e.clientY - r.top); else ui({ pan: [s.pan[0] - e.deltaX, s.pan[1] - e.deltaY], zoom: z });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Space' && s.page !== 'animate' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target as HTMLElement).tagName)) { setSpace(e.type === 'keydown'); e.preventDefault(); } if (draft.length && e.type === 'keydown' && (e.key === 'Enter' || e.key === 'Escape')) { e.stopImmediatePropagation(); finish(draft, false); } };
    addEventListener('keydown', key, true); addEventListener('keyup', key, true);
    return () => { removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); };
  });
  useEffect(() => { if (s.tool !== 'pen') setDraft([]); if (s.tool !== 'bone') setRoot(null); }, [s.tool]);

  // ---- what is selected, and drawing something new on it
  const items = s.sel.map((id) => ({ id, i: indexOf(doc, id), base: baseOf(puppet, id)! })).filter((x) => x.i >= 0 && x.base), one = items.length === 1 ? items[0] : null;
  const onto = one && !one.base.mirrored ? one : null, ontoM = onto ? st.m[onto.i] : [1, 0, 0, 1, W / 2, H / 2];
  const make = (shape: Shape, x: number, y: number) => {
    const ink = isOpen(shape), id = edit((p) => addPart(p, { id: shape.kind === 'pen' ? 'path' : shape.kind, ...(onto ? { parent: onto.base.part.id } : {}), shape, at: [round(x, 0.5), round(y, 0.5)], ...(ink ? { line: { color: p.colors.ink ? 'ink' : '#24100a', width: 6 } } : { fill: { color: Object.keys(p.colors).find((c) => c !== 'ink' && c !== onto?.base.part.fill?.color) ?? (onto ? '#ffffff' : '#fbbf79') } }) }));
    ui({ tool: 'select' }); select([id]);
  };
  const finish = (nodes: Node[], closed: boolean) => {
    setDraft([]);
    if (nodes.length < 2) return ui({ tool: 'select' });
    const local = nodes.map((n) => { const [x, y] = undo(ontoM, n.x, n.y); return { ...n, x, y, ...(n.in ? { in: undo(ontoM, ...n.in, true), out: undo(ontoM, ...n.out!, true) } : {}) }; }), b = pathBounds(nodesToPath(local, closed))!, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    make({ kind: 'pen', w: round(b.x1 - b.x0), h: round(b.y1 - b.y0), nodes: local.map((n) => clean({ ...n, x: n.x - cx, y: n.y - cy })), ...(closed ? {} : { open: true }) }, cx, cy);
  };

  /** the part whose pins are on show: what is selected, or what the selected pin is in */
  const pinned = one ? (one.base.part.pin ? doc.parts[one.i].p : one.i) : -1, pins = live ? [] : doc.parts.flatMap((q, i) => (q.pin && (q.p === pinned || s.sel.includes(q.id) || (!one && s.page === 'rig' && s.bones)) ? [i] : []));
  const pinAt = (e: React.PointerEvent) => {
    const hitEl = (e.target as Element).closest?.('[data-r="s"]'), i = pinned >= 0 && doc.parts[pinned].box ? pinned : hitEl ? +hitEl.getAttribute('data-p')! : -1, on = i >= 0 ? baseOf(puppet, doc.parts[i].id) : null;
    if (!on?.part.shape) return;
    const m0 = st.m[i], k = on.mirrored ? -1 : 1, at = (x: number, y: number): [number, number] => { const [lx, ly] = undo(m0, x, y); return [round(lx * k, 0.5), round(ly, 0.5)]; };
    edit((p) => addPart(p, { id: `${on.part.id}Pin`, parent: on.part.id, pin: true, at: at(...stage(e)) }));
    select([doc.parts[i].id]); e.preventDefault();
  };

  // ---- bones: the first click is where one starts, each after it the tip of the next
  const v: Stage = { puppet, doc, st, view, page: s.page, on, at: stage, drag, move: (e, ids, click, joint) => move(e, ids, click, joint), say: (p, id, prop, f, from) => say1(p, prop, f, from, id) };
  const boned = s.tool === 'bone' && one && !one.base.mirrored && one.base.part.bone ? one : null, first = boned ? tipOf(st, boned.i, boned.base.part.bone!) : root;
  const boneAt = (e: React.PointerEvent) => {
    const [x, y] = stage(e), on = tipAt(v, [x, y]), near = first && Math.hypot(first[0] - x, first[1] - y) * z < 10, end = (a: number, b: number, q: PointerEvent | React.PointerEvent): [number, number] => { if (!first && !on) return [a, b]; const [cx, cy] = first ?? [x, y], l = Math.hypot(a - cx, b - cy), t = Math.round(Math.atan2(b - cy, a - cx) / (Math.PI / 12)) * (Math.PI / 12); return q.shiftKey ? [cx + Math.cos(t) * l, cy + Math.sin(t) * l] : [a, b]; };
    // a tip that is there already: the next one goes on from it
    if (on && !near && on !== boned?.id) { setRoot(null); select([baseOf(puppet, on)!.part.id]); return e.preventDefault(); }
    const from = first, host = boned ? boned.base.part.id : hostOf(puppet, one?.base.part.id);
    let to = end(x, y, e);
    if (!from) { setRoot([x, y]); setMouse([x, y]); }
    drag(e, (a, b, ev) => { to = end(a, b, ev); setMouse(to); }, (moved) => { const a = from ?? (moved ? ([x, y] as [number, number]) : null); if (!a || Math.hypot(to[0] - a[0], to[1] - a[1]) * z < 8) return; setRoot(null); select([addBone(v, host, a, to)]); });
  };

  const down = (e: React.PointerEvent) => {
    if (e.button === 1 || space || s.tool === 'hand') return pan(e);
    if (e.button || live) return;
    const [x, y] = stage(e);
    if (s.tool === 'pin') return pinAt(e);
    if (s.tool === 'bone') return boneAt(e);
    if (s.tool === 'bind') return;
    if (s.weights) return drag(e, (nx, ny) => { const m = [Math.min(x, nx), Math.min(y, ny), Math.max(x, nx), Math.max(y, ny)]; setMarquee(m); ui({ pts: sharesOf(v, s.sel[0]).filter(({ p }) => { const a = (p[0] - ox) / z, b = (p[1] - oy) / z; return a >= m[0] && a <= m[2] && b >= m[1] && b <= m[3]; }).map((q) => q.n) }); }, (moved) => { setMarquee(null); if (!moved) ui({ pts: [] }); });
    if (s.tool === 'pen') {
      if (draft.length > 2 && Math.hypot(draft[0].x - x, draft[0].y - y) * z < 9) { e.preventDefault(); return finish(draft, true); }
      const next = [...draft, { x, y }];
      setDraft(next);
      return drag(e, (nx, ny) => setDraft([...draft, { x, y, smooth: true, out: [nx - x, ny - y], in: [x - nx, y - ny] }]));
    }
    if (s.tool !== 'select') {
      const kind = s.tool as ShapeKind;
      let box: number[] | null = null;
      return drag(e, (nx, ny, ev) => { let w = nx - x, h = ny - y; if (ev.shiftKey) h = Math.sign(h || 1) * Math.abs(w); box = ev.altKey ? [x - w, y - h, x + w, y + h] : [x, y, x + w, y + h]; setMarquee(box); }, () => {
        setMarquee(null);
        const info = SHAPES[kind], k = 1 / (Math.hypot(ontoM[0], ontoM[1]) || 1), b = box ?? [x - 40, y - 40, x + 40, y + 40], [cx, cy] = undo(ontoM, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        const w = round(Math.abs(b[2] - b[0]) * k, 1) || 80, h = round((box ? Math.abs(b[3] - b[1]) : info.h ?? 80) * k, 1);
        // letters as tall as what was dragged, and as wide as they are
        make({ kind, w: kind === 'text' ? h : w, h, ...structuredClone(info.init ?? {}) }, cx, cy);
      });
    }
    const hitEl = (e.target as Element).closest?.('[data-r="s"]'), hit = hitEl ? doc.parts[+hitEl.getAttribute('data-p')!] : null;
    if (!hit) {
      if (!e.shiftKey) select(s.page === 'rig' ? puppet.parts.filter((q) => !q.parent).slice(0, 1).map((q) => q.id) : []);
      return drag(e, (nx, ny) => { const m = [Math.min(x, nx), Math.min(y, ny), Math.max(x, nx), Math.max(y, ny)]; setMarquee(m); select(puppet.parts.map((q) => q.id).filter((id) => { const i = indexOf(doc, id), b = i >= 0 && st.a[i] > 0.05 ? boxOf(doc, st, i) : null; return b && b[0] >= m[0] && b[1] >= m[1] && b[2] <= m[2] && b[3] <= m[3]; })); }, () => setMarquee(null));
    }
    // while drawing, the very shape under the pointer. While rigging and animating, what carries it: the
    // head by its face, then one step further in with each click, and round again. ⌘ goes outwards.
    const chain: string[] = [];
    for (let i = doc.parts.indexOf(hit); i >= 0; i = doc.parts[i].p) chain.unshift(doc.parts[i].id);
    const top = chain.length > 1 && !partOf(puppet, chain[0])?.shape ? 1 : 0, deep = chain.reduce((d, c, i) => (s.sel.includes(c) ? i : d), -1);
    const id = e.metaKey || e.ctrlKey ? doc.parts[hit.p]?.id ?? hit.id : s.page === 'draw' ? hit.id : chain[deep < 0 ? top : Math.min(chain.length - 1, Math.max(top, deep + 1))], had = s.sel.includes(id), sel = e.shiftKey ? (had ? s.sel.filter((q) => q !== id) : [...s.sel, id]) : had ? s.sel : [id];
    // dragged by something it carries, what is picked moves; only a click picks what is under the pointer
    const by = !had && !e.shiftKey && !e.metaKey && !e.ctrlKey && s.sel.some((q) => under(puppet, baseOf(puppet, q)?.part.id ?? '').some((u) => u.id === baseOf(puppet, id)?.part.id)), moved = by ? s.sel : sel;
    select(moved);
    move(e, moved, () => { if ((had || by) && !e.shiftKey) select([had && s.page !== 'draw' ? chain[top] : id]); });
  };

  /** Moves parts: where they sit, or where the clip or pose has them. */
  const move = (e: React.PointerEvent, ids: string[], click?: () => void, joint?: boolean) => {
    // a bone is turned by what is on it; where it starts is moved by its joint
    const lone = ids.length === 1 && !joint ? indexOf(doc, ids[0]) : -1;
    if (lone >= 0 && doc.parts[lone].bone) return turnBone(v, e, lone, click);
    // an arm that reaches is posed by its hand
    if (s.page === 'animate' && !joint) ids = [...new Set(ids.map((id) => { const arm = limbOf(doc, st, indexOf(doc, id)); return arm ? doc.parts[arm.ik![0]].id : id; }))];
    const from = puppet, seen = new Set<string>(), all = ids.map((id) => ({ id, i: indexOf(doc, id), base: baseOf(from, id)! })).filter((q) => q.i >= 0 && q.base && !ids.some((o) => o !== q.id && under(from, baseOf(from, o)?.part.id ?? '').some((u) => u.id === q.base.part.id)) && !seen.has(q.base.part.id) && seen.add(q.base.part.id));
    if (!all.length) return;
    const [x0, y0] = stage(e), family = new Set(all.flatMap((q) => [q.base.part.id, ...under(from, q.base.part.id).map((u) => u.id)])), own = all.map((q) => groupBox(doc, st, q.i)).filter((b): b is number[] => !!b);
    const me = own.length ? [Math.min(...own.map((b) => b[0])), Math.min(...own.map((b) => b[1])), Math.max(...own.map((b) => b[2])), Math.max(...own.map((b) => b[3]))] : null;
    const others = doc.parts.flatMap((q, i) => { const b = st.a[i] > 0.05 && !family.has(baseOf(from, q.id)?.part.id ?? q.id) ? boxOf(doc, st, i) : null; return b ? [b] : []; }), xs = [W / 2, ...others.flatMap((b) => [b[0], (b[0] + b[2]) / 2, b[2]])], ys = [H / 2, ...others.flatMap((b) => [b[1], (b[1] + b[3]) / 2, b[3]])];
    const parents = all.map((q) => parentMatrix(doc, st, q.i));
    drag(e, (x, y, ev, label) => {
      let dx = x - x0, dy = y - y0;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const guides: { x?: number; y?: number }[] = [];
      if (me && !ev.metaKey && !ev.ctrlKey) {
        const near = (list: number[], a: number, b: number, d: number) => { let best = 5 / z, off = 0, at: number | undefined; for (const l of list) for (const edge of [a, (a + b) / 2, b]) { const far = l - edge - d; if (Math.abs(far) < best) { best = Math.abs(far); off = far; at = l; } } return { off, at }; };
        const gx = near(xs, me[0], me[2], dx), gy = near(ys, me[1], me[3], dy);
        if (dx && gx.at !== undefined) { dx += gx.off; guides.push({ x: gx.at }); }
        if (dy && gy.at !== undefined) { dy += gy.off; guides.push({ y: gy.at }); }
      }
      setLines(guides);
      edit((p) => all.forEach((q, k) => {
        const [lx, ly] = undo(parents[k], dx, dy, true);
        if (s.page === 'animate') {
          if (!on) return;
          const target = sayTo(p, q.id, s.both), k2 = q.base.mirrored && target !== q.id ? -1 : 1;
          for (const [prop, d] of [['x', lx * k2], ['y', ly]] as const) { const was = valueOn(from, on, target, prop, s.at); if (Math.abs(d) > 0.05 || was !== undefined) say(p, on, target, prop, s.at, round(Number(was ?? 0) + d, 0.5)); }
        } else { const part = partOf(p, q.base.part.id)!; part.at = [round(q.base.part.at[0] + (q.base.mirrored ? -lx : lx), 0.5), round(q.base.part.at[1] + ly, 0.5)]; }
      }), label, from);
    }, (moved) => { if (!moved) click?.(); });
  };

  // ---- handles of the one that is selected
  const q = one ? doc.parts[one.i] : null, part = one?.base.part, m = one ? st.m[one.i] : null, sm = m ? mul(view, m) : null, side = one?.base.mirrored ? -1 : 1, shape = part && shapeOf(part, s.variant), pivot: [number, number] = [(part?.pivot?.[0] ?? 0) * side, part?.pivot?.[1] ?? 0];
  const box = st.box[one?.i ?? -1] ?? q?.box ?? null, group = !one || box || q!.bone ? null : !q!.pin ? groupBox(doc, st, one.i) : s.page === 'animate' ? [m![4] - 26 / z, m![5] - 26 / z, m![4] + 26 / z, m![5] + 26 / z] : null;
  const say1 = (p: Puppet, prop: string, f: (was: number) => number, from: Puppet, id = one?.id) => { if (!on || !id) return; const target = sayTo(p, id, s.both), k = prop === 'rot' && baseOf(p, id)?.mirrored && target !== id ? -1 : 1; say(p, on, target, prop, s.at, round(k * f(k * Number(valueOn(from, on, target, prop, s.at) ?? (prop[0] === 's' ? 1 : 0))), prop[0] === 's' ? 0.01 : 0.5)); };

  const resize = (e: React.PointerEvent, hx: number, hy: number) => {
    if (!part || !m || !one || (!box && s.page !== 'animate')) return;
    const from = puppet, b = box ?? (() => { const [a0, a1] = undo(m, group![0], group![1]), [b0, b1] = undo(m, group![2], group![3]); return [Math.min(a0, b0), Math.min(a1, b1), Math.max(a0, b0), Math.max(a1, b1)]; })(), w = b[2] - b[0], h = b[3] - b[1], mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], pm = parentMatrix(doc, st, one.i), m0 = m;
    drag(e, (x, y, ev, label) => edit((p) => {
      const [px, py] = undo(m0, x, y);
      if (s.page === 'animate') {
        const edge = [hx > 0 ? b[2] : b[0], hy > 0 ? b[3] : b[1]], k = (a: number, pv: number, at: number) => Math.max(0.02, (at - pv) / (Math.abs(a - pv) < 1 ? Math.sign(a - pv || 1) : a - pv)), kx = hx ? k(edge[0], pivot[0], px) : 1, ky = hy ? k(edge[1], pivot[1], py) : 1;
        if (hx && hy) say1(p, 's', (v) => v * Math.max(kx, ky), from); else say1(p, hx ? 'sx' : 'sy', (v) => v * (hx ? kx : ky), from);
        return;
      }
      const s0 = shapeOf(part, s.variant)!, nw = hx ? Math.max(1, ev.altKey ? 2 * Math.abs(px - mid[0]) : hx > 0 ? px - b[0] : b[2] - px) : w, nh = hy ? Math.max(1, ev.altKey ? 2 * Math.abs(py - mid[1]) : hy > 0 ? py - b[1] : b[3] - py) : h;
      let kx = w > 0.5 ? nw / w : 1, ky = h > 0.5 ? nh / h : 1;
      if (ev.shiftKey) kx = ky = hx && hy ? Math.max(kx, ky) : hx ? kx : ky;
      const next = resized(s0, kx, ky);
      if (h <= 0.5 && hy) next.h = nh;
      next.w = round(next.w, 0.5); next.h = round(next.h, 0.5); if (next.nodes) next.nodes = next.nodes.map(clean);
      putShape(p, part.id, s.variant, next);
      if (s.variant) return;
      // the far side stays where it is
      const far = [ev.altKey || !hx ? mid[0] : hx > 0 ? b[0] : b[2], ev.altKey || !hy ? mid[1] : hy > 0 ? b[1] : b[3]], lx = far[0] * (1 - kx), ly = far[1] * (1 - ky), [dx, dy] = undo(pm, m0[0] * lx + m0[2] * ly, m0[1] * lx + m0[3] * ly, true);
      partOf(p, part.id)!.at = [round(part.at[0] + dx * side, 0.5), round(part.at[1] + dy, 0.5)];
    }, label, from));
  };
  const turn = (e: React.PointerEvent) => {
    if (!part || !m) return;
    const from = puppet, [px, py] = apply(m, ...pivot), [x0, y0] = stage(e), a0 = Math.atan2(y0 - py, x0 - px);
    drag(e, (x, y, ev, label) => edit((p) => {
      let a = ((Math.atan2(y - py, x - px) - a0) * 180) / Math.PI;
      if (a > 180) a -= 360; if (a < -180) a += 360;
      const snap = (v: number) => (ev.shiftKey ? Math.round(v / 15) * 15 : round(v, 0.5));
      if (s.page === 'animate') say1(p, 'rot', (v) => snap(v + a), from); else partOf(p, part.id)!.rot = snap((part.rot ?? 0) + a * side) || undefined;
    }, label, from));
  };
  const setPart = (fn: (x: Part, p: Puppet) => void, label: string, from: Puppet) => edit((p) => fn(partOf(p, part!.id)!, p), label, from);
  const S = (x: number, y: number): [number, number] => apply(sm!, x, y);
  const editing = s.points && s.page === 'draw' && shape?.kind === 'pen' && !!sm, nodes = shape && !editing && ['rect', 'poly', 'star'].includes(shape.kind) ? shapeNodes(shape) : editing ? shape!.nodes! : null, closed = shape ? !isOpen(shape) : true;
  const bent = shape && nodes ? warp(shape, nodesToPath(nodes, closed)) : null, at = (n: { x: number; y: number }) => { const w = bent ? bent(n) : { x: n.x * 1, y: n.y }; return S(w.x * (editing ? 1 : side), w.y); };
  const setNodes = (list: Node[], label: string, from: Puppet) => edit((p) => putShape(p, part!.id, s.variant, { ...shape!, nodes: list.map(clean) }), label, from);

  /** the dot inside a corner that rounds it: all of them at once, or one with alt */
  const corners = !nodes || s.tool === 'pin' || s.page !== 'draw' || !sm ? [] : nodes.flatMap((n, i) => {
    const N = nodes.length, a = nodes[(i - 1 + N) % N], b = nodes[(i + 1) % N];
    if (n.smooth || n.in || n.out || a.smooth || a.in || a.out || b.smooth || b.in || b.out || (!closed && (i === 0 || i === N - 1))) return [];
    const ua = [a.x - n.x, a.y - n.y], ub = [b.x - n.x, b.y - n.y], la = Math.hypot(ua[0], ua[1]) || 1, lb = Math.hypot(ub[0], ub[1]) || 1, d = [ua[0] / la + ub[0] / lb, ua[1] / la + ub[1] / lb], dl = Math.hypot(d[0], d[1]);
    if (dl < 0.05) return [];
    // the middle of the round corner is r / sin(half the angle) in from the point
    const dir = [d[0] / dl, d[1] / dl], sin = Math.sqrt(Math.max(0.02, 1 - (dir[0] * (ua[0] / la) + dir[1] * (ua[1] / la)) ** 2)), scale = Math.hypot(sm[0], sm[1]), far = Math.min(Math.max((n.r ?? 0) / sin, 13 / scale), Math.min(la, lb) * 0.6 / Math.max(0.3, dir[0] * (ua[0] / la) + dir[1] * (ua[1] / la)));
    return [{ i, p: at({ x: n.x + dir[0] * far, y: n.y + dir[1] * far }), drag: (e: React.PointerEvent) => {
      const from = puppet, r0 = n.r ?? 0, [x0, y0] = undo(m!, ...stage(e)), kx = editing ? 1 : side;
      drag(e, (x, y, ev, label) => {
        const [lx, ly] = undo(m!, x, y), r = Math.max(0, Math.round(r0 + ((lx - x0) * kx * dir[0] + (ly - y0) * dir[1]) * sin));
        if (editing) return setNodes(nodes.map((o, j) => (j === i || (!ev.altKey && o.r === n.r && !o.smooth) ? { ...o, r } : o)), label, from);
        edit((p) => {
          const t = structuredClone(shape!), slot = t.kind === 'star' ? i % 2 : t.kind === 'rect' ? i : 0;
          if (t.kind === 'rect' && ev.altKey) { const four = [0, 1, 2, 3].map((j) => t.r?.[j] ?? t.r?.[0] ?? 0); four[slot] = r; t.r = four; }
          else if (t.kind === 'star') { const two = [t.r?.[0] ?? 0, t.r?.[1] ?? t.r?.[0] ?? 0]; two[slot] = r; t.r = two; }
          else t.r = [r];
          putShape(p, part!.id, s.variant, t);
        }, label, from);
      });
    } }];
  });
  const dragNode = (e: React.PointerEvent, i: number, list = nodes!, from = puppet) => {
    ui({ node: i });
    const pull = e.altKey, [x0, y0] = undo(m!, ...stage(e)), n = list[i];
    drag(e, (x, y, ev, label) => {
      let [dx, dy] = undo(m!, x, y); dx -= x0; dy -= y0;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      setNodes(list.map((o, j) => (j !== i ? o : pull ? { ...o, smooth: true, out: [dx, dy], in: [-dx, -dy] } : { ...o, x: n.x + dx, y: n.y + dy })), label, from);
    });
  };
  const dragHandle = (e: React.PointerEvent, i: number, which: 'in' | 'out') => {
    const from = puppet, list = nodes!, h = handles(list, i, closed), n = list[i], other = which === 'in' ? 'out' : 'in', len = Math.hypot(...h[other]);
    drag(e, (x, y, ev, label) => {
      const [lx, ly] = undo(m!, x, y), v: [number, number] = [lx - n.x, ly - n.y], l = Math.hypot(...v) || 1;
      setNodes(list.map((o, j) => (j !== i ? o : ({ ...o, smooth: true, [which]: v, [other]: ev.altKey ? h[other] : [(-v[0] / l) * (len || l), (-v[1] / l) * (len || l)] } as Node))), label, from);
    });
  };
  const near = editing && mouse && m ? (() => { const [lx, ly] = undo(m, ...mouse), n = nearestOn(nodes!, lx, ly, closed); return n.far * z < 9 && !nodes!.some((o) => Math.hypot(o.x - lx, o.y - ly) * z < 9) ? n : null; })() : null;
  const toggleNode = (i: number) => setNodes(nodes!.map((o, j) => { if (j !== i) return o; const { x, y } = o; return o.smooth || o.in || o.out ? { x, y } : { x, y, smooth: true }; }), '', puppet);

  const corner = (x: number, y: number) => S(x, y), frame = box && sm ? [corner(box[0], box[1]), corner(box[2], box[1]), corner(box[2], box[3]), corner(box[0], box[3])] : group ? [[group[0], group[1]], [group[2], group[1]], [group[2], group[3]], [group[0], group[3]]].map(([x, y]) => apply(view, x, y)) : null;
  const top = frame ? (() => { const a = frame[0], b = frame[1], d = frame[3], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, ux = a[0] - d[0], uy = a[1] - d[1], l = Math.hypot(ux, uy) || 1; return [x, y, x + (ux / l) * 24, y + (uy / l) * 26]; })() : null;
  const joints = (s.page === 'rig' || s.page === 'animate') && s.bones && !live && !s.playing && s.tool !== 'pin' && s.tool !== 'bone' && s.tool !== 'bind' && !s.weights ? doc.parts.map((d, i) => ({ d, i, p: apply(mul(view, st.m[i]), ...((d.pv ?? [0, 0]) as [number, number])) })) : [];
  // a plate that is only fixed to a bone has no joint worth showing, and a bone is drawn as one
  const quiet = (d: Doc['parts'][0], i: number) => !!d.bone || !!d.skin || (d.p >= 0 && !!doc.parts[d.p].bone && !s.sel.includes(d.id) && !doc.parts.some((x) => x.p === i)), limbs = joints.flatMap(({ d }) => (d.chain && !d.bone ? [d] : [])), ends = new Set(limbs.flatMap((d) => d.chain!.map((c) => c[0])));
  const far = (i: number, p: number) => (!!one && i !== one.i && p !== one.i && doc.parts[one.i].p !== i && !s.sel.includes(doc.parts[i].id)) || undefined;
  const named = joints.find((j) => j.d.id === over);
  const cursor = s.tool === 'hand' || space ? 'grab' : s.tool === 'select' ? undefined : 'crosshair';
  const list = one && part && sm && s.page === 'rig' && !live && s.tool === 'select' ? <RuleMarks grab={(e) => move(e, s.sel)} {...{ part, puppet, doc, st, i: one.i, view, side, drag, setPart }} /> : null;

  return (
    <div ref={host} className="px-viewer" data-tour="px-viewer" style={{ cursor }} onPointerDown={down} onPointerMove={(e) => { if (editing || draft.length || (s.tool === 'bone' && !e.buttons)) setMouse(stage(e)); }}
      onDoubleClick={(e) => { if (live) return; if (s.tool === 'pen') return finish(draft.slice(0, -1), false); if (s.tool === 'bone') return; const hit = (e.target as Element).closest?.('[data-r="s"]'), b = hit && baseOf(puppet, doc.parts[+hit.getAttribute('data-p')!].id); if (s.page === 'draw' && b?.part.shape?.kind === 'pen' && !editing) { select([b.part.id]); ui({ points: true }); } }}>
      <div className="px-plate" style={{ left: ox, top: oy, width: W * z, height: H * z, background: puppet.bg ? whole.bg : undefined }} />
      {ghosts.map((g) => <div key={g.t} className="px-art px-ghost" style={{ left: ox, top: oy, width: W * z, height: H * z }} dangerouslySetInnerHTML={{ __html: g.svg }} />)}
      <div className="px-art" data-live={live || undefined} data-dim={(s.page === 'rig' && s.bones && !live) || undefined} style={{ left: ox, top: oy, width: W * z, height: H * z }} {...(live ? {} : { dangerouslySetInnerHTML: { __html: art } })}>{live ? <Live doc={doc} /> : undefined}</div>

      <div className="px-outside" style={{ left: ox, top: oy, width: W * z, height: H * z }} />
      {!live && !s.playing && <svg className="px-over" width={size.w} height={size.h}>
        {lines.map((l, i) => (l.x !== undefined ? <line key={i} className="px-guide" x1={ox + l.x * z} x2={ox + l.x * z} y1={0} y2={size.h} /> : <line key={i} className="px-guide" y1={oy + l.y! * z} y2={oy + l.y! * z} x1={0} x2={size.w} />))}
        {joints.map(({ d, i, p }) => joints[d.p] && !quiet(d, i) && !ends.has(i) && <path key={`b${i}`} className="px-tie" data-on={s.sel.includes(d.id) || undefined} data-far={far(i, d.p)} d={`M${joints[d.p].p}L${p}`} />)}
        {limbs.flatMap((d) => d.chain!.map(([i], k) => <path key={`k${i}`} className="px-bone" data-on={s.sel.includes(doc.parts[i].id) || undefined} data-far={far(i, d.p)} d={bone(joints[i].p, d.chain![k + 1] ? joints[d.chain![k + 1][0]].p : apply(view, ...tipIk(st, doc, d)))} />))}
        {items.map((x) => st.d[x.i] && <path key={x.id} className="px-line" d={st.d[x.i]} transform={matrix(mul(view, st.m[x.i]))} />)}
        {joints.map(({ d, i, p }) => !d.pin && !quiet(d, i) && !(list && one?.i === i) && <circle key={i} className="px-joint" onPointerEnter={() => setNamed(d.id)} onPointerLeave={() => setNamed(null)} data-on={s.sel.includes(d.id) || undefined} data-far={far(i, d.p)} cx={p[0]} cy={p[1]} r={d.p < 0 ? 9 : 5.5} data-root={d.p < 0 || undefined} onPointerDown={(e) => { if (e.button || s.tool !== 'select' || space) return; const ids = s.sel.includes(d.id) ? s.sel : [d.id]; select(ids); move(e, ids); }}><title>{d.p < 0 ? `${d.id}: drag to move all of it` : `${d.id}: drag to move it and what it carries`}</title></circle>)}
        {list}
        {(s.page === 'rig' || s.page === 'animate') && (s.bones || s.tool === 'bone' || s.tool === 'bind') && s.tool !== 'pin' && <Skeleton v={v} draft={s.tool === 'bone' && first && mouse ? [first, mouse] : null} />}
        {named && <g className="px-label" transform={`translate(${named.p[0] + 12} ${named.p[1] - 12})`}><rect x={-6} y={-13} width={named.d.id.length * 6.7 + 12} height={19} rx={4} /><text>{named.d.id}</text></g>}
        {frame && !editing && s.tool === 'select' && !s.weights && <>
          <polygon className="px-frame" points={frame.map((p) => p.join(',')).join(' ')} />
          {top && <><line className="px-frame" x1={top[0]} y1={top[1]} x2={top[2]} y2={top[3]} /><g className="px-turn" transform={`translate(${top[2]} ${top[3]})`} onPointerDown={turn}><circle r={10} /><path d="M4.6 -1.6A4.9 4.9 0 1 0 4.6 1.9M5.4 -5V-1.4H1.8" /><title>Drag to turn it. Shift for steps of 15°</title></g></>}
          {s.page !== 'rig' && (box || s.page === 'animate') && [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].filter(([a, b]) => box || (a && b)).map(([hx, hy]) => { const u = (hx + 1) / 2, v = (hy + 1) / 2, [a, b, c, d] = frame, x = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, y = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v; return <rect key={`${hx}${hy}`} className="px-knob" x={x - 4} y={y - 4} width={8} height={8} rx={1.5} style={{ cursor: hx && hy ? (hx * hy > 0 ? 'nwse-resize' : 'nesw-resize') : hx ? 'ew-resize' : 'ns-resize' }} onPointerDown={(e) => resize(e, hx, hy)} />; })}
        </>}
        {pins.map((i) => { const d = doc.parts[i], p = apply(view, st.m[i][4], st.m[i][5]), b = baseOf(puppet, d.id)!.part, held = !!b.on; return <g key={`p${i}`} className="px-pin" data-on={s.sel.includes(d.id) || undefined} data-held={held || undefined} transform={`translate(${p[0]} ${p[1]})`} onPointerDown={(e) => { if (e.button || s.tool === 'hand' || space) return; const had = s.sel.includes(d.id); ui({ tool: 'select' }); select([d.id]); move(e, [d.id], had ? () => select([doc.parts[d.p].id]) : undefined); }}><circle r={7} />{held ? <rect x={-2.5} y={-2.5} width={5} height={5} /> : <circle r={2.5} />}<title>{held ? `${d.id}: held to ${b.on}` : `${d.id}: the outline goes where this goes`}</title></g>; })}
        {corners.map((c) => <circle key={c.i} className="px-round" cx={c.p[0]} cy={c.p[1]} r={4.5} onPointerDown={c.drag}><title>Corner radius. Alt for this corner only</title></circle>)}
        {editing && nodes!.map((n, i) => { const h = handles(nodes!, i, closed), p = at(n), curved = n.smooth || n.in || n.out, own = i === s.node; return <g key={i}>
          {curved && (own || nodes!.length < 9) && (['in', 'out'] as const).map((k) => { if (!h[k][0] && !h[k][1]) return null; const e = at({ x: n.x + h[k][0], y: n.y + h[k][1] }); return <g key={k}><line className="px-frame" x1={p[0]} y1={p[1]} x2={e[0]} y2={e[1]} /><circle className="px-round" cx={e[0]} cy={e[1]} r={4} onPointerDown={(ev) => { ui({ node: i }); dragHandle(ev, i, k); }}><title>Alt moves this side only</title></circle></g>; })}
          <rect className="px-node" data-on={own || undefined} x={p[0] - 4.5} y={p[1] - 4.5} width={9} height={9} rx={curved ? 4.5 : 1.5} onPointerDown={(e) => dragNode(e, i)} onDoubleClick={(e) => { e.stopPropagation(); toggleNode(i); }}><title>Double-click: round or sharp. Alt-drag pulls out its handles. Delete removes it</title></rect>
        </g>; })}
        {near && (() => { const p = at(near); return <circle className="px-add" cx={p[0]} cy={p[1]} r={5} onPointerDown={(e) => { const list2 = addNode(nodes!, near.i, near.t, closed).map(clean), from = structuredClone(puppet); if (!s.variant) shiftWeights(partOf(from, part!.id)!, near.i, 1); setNodes(list2, '', from); dragNode(e, near.i + 1, list2, from); }}><title>Add a point</title></circle>; })()}
        {draft.length > 0 && <><path className="px-line" d={nodesToPath(draft, false)} transform={matrix(view)} />{mouse && <line className="px-frame" x1={ox + draft[draft.length - 1].x * z} y1={oy + draft[draft.length - 1].y * z} x2={ox + mouse[0] * z} y2={oy + mouse[1] * z} />}{draft.map((n, i) => <rect key={i} className="px-node" x={ox + n.x * z - 4} y={oy + n.y * z - 4} width={8} height={8} rx={n.smooth ? 4 : 1} style={{ pointerEvents: 'none' }} />)}</>}
        {marquee && <rect className="px-marquee" x={ox + Math.min(marquee[0], marquee[2]) * z} y={oy + Math.min(marquee[1], marquee[3]) * z} width={Math.abs(marquee[2] - marquee[0]) * z} height={Math.abs(marquee[3] - marquee[1]) * z} />}
      </svg>}

      {!puppet.parts.length && s.tool === 'select' && <Empty />}
      {!live && s.page !== 'animate' && <Tools />}
      <div className="px-viewbar" onPointerDown={(e) => e.stopPropagation()}>
        <button className="px-mini" title="Smaller (−)" aria-label="Zoom out" onClick={() => zoomTo(z / 1.25)}>−</button>
        <button className="px-mini px-num" title="Fit it in the window (0)" onClick={() => ui({ zoom: null, pan: [0, 0] })}>{Math.round(z * 100)}%</button>
        <button className="px-mini" title="Larger (+)" aria-label="Zoom in" onClick={() => zoomTo(z * 1.25)}>+</button>
        {(s.page === 'rig' || s.page === 'animate') && !live && <button className="px-mini" aria-pressed={s.bones} title="Show the joints and what each is attached to" onClick={() => ui({ bones: !s.bones })}>Joints</button>}
        {s.page === 'animate' && !live && <button className="px-mini" aria-pressed={s.onion} title="Show the moments just before and after this one" onClick={() => ui({ onion: !s.onion })}>Onion skin</button>}
        {s.page !== 'states' && s.page !== 'deliver' && <button className="px-mini px-live" data-tour="px-live" aria-pressed={live} title="Bring it to life: it looks at the pointer, and you can tap and drag it (L)" onClick={() => ui({ live: !s.live, playing: false })}><i />Live</button>}
        {live && <button className="px-mini" aria-pressed={puppet.pointer?.follow !== false} title="Whether it looks at the mouse. How much is under Mouse and touch, on Rig and Deliver" onClick={() => edit((p) => { p.pointer = { ...p.pointer, follow: p.pointer?.follow === false }; })}>Follows the mouse</button>}
        {live && <button className="px-mini" title="Shake it, to see what trails and swings" onClick={() => { const p = usePlayer.getState().player; p?.set('turn', [0.4, 0]); setTimeout(() => p?.set('turn', [-0.3, 0]), 140); setTimeout(() => p?.set('turn', [0, 0]), 300); }}>Shake</button>}
        <span className="px-hint">{live ? (puppet.pointer?.follow === false ? 'It takes no notice of the mouse. Tap it, drag it' : 'Move the pointer, tap it, drag it') : editing ? 'Drag points and handles · double-click a point to round it · click the line to add one · Esc when done' : s.tool === 'bone' ? (first ? 'Click where it ends, and go on for the next · Shift for steps of 15° · click a tip to go on from there · Esc lifts the pen, twice when done' : 'Click where the first bone starts, or drag it out in one go') : s.tool === 'bind' ? `Click the bones ${one?.id ?? 'it'} bends with · Esc when done` : s.weights ? 'Click a point, or drag a box round some · then share it out on the right · Esc when done' : s.tool === 'pin' ? (pinned >= 0 && doc.parts[pinned].box ? `Click ${doc.parts[pinned].id} at each point you want hold of · then pick a pin to hold it still, give it a rule or animate it` : 'Click a shape to pin a point of it') : s.tool === 'pen' ? 'Click for a corner, drag for a curve · click the first point to close it · Enter to leave it open' : s.tool !== 'select' && s.tool !== 'hand' ? `Drag to draw it${onto ? ` on ${onto.base.part.id}` : ''} · Shift keeps it even · Alt from the middle` : s.page === 'animate' && !on ? 'Make a clip or a pose below first: then what you drag is recorded in it' : joints.length ? (one ? `${q?.bone ? (s.page === 'rig' ? 'Drag the bone to turn it, its tip for how long it is, its start to move it' : limbOf(doc, st, one.i) ? 'Drag it, or the ring it reaches for: a key is kept' : 'Drag to turn it: a key is kept') + ' ·' : s.page === 'rig' ? 'Drag the arrows, or the drawing itself, to move' : 'Drag to move'} ${one.id}${q?.bone ? '' : `${one.base.part.parent ? '' : ' and all it carries'} · the round arrow turns it · click again to go further in`}` : 'Click the character or a joint, then drag it') : ''}</span>
      </div>
    </div>
  );
}

/** What a part's rules allow it, drawn where it happens: how far it looks, trails, swings and turns. */
/** the far end of two plain parts that reach */
const tipIk = (st: St, doc: Doc, d: Doc['parts'][0]) => { const [i, x, y] = d.chain!.at(-1)!, pv = doc.parts[i].pv ?? [0, 0]; return apply(st.m[i], pv[0] + x, pv[1] + y) as [number, number]; };
function RuleMarks({ part, puppet, doc, st, i, view, side, drag, setPart, grab }: { grab: (e: React.PointerEvent) => void; part: Part; puppet: Puppet; doc: Doc; st: St; i: number; view: number[]; side: number; drag: (e: React.PointerEvent, move: (x: number, y: number, ev: PointerEvent, label: string) => void) => void; setPart: (fn: (x: Part) => void, label: string, from: Puppet) => void }) {
  const q = doc.parts[i], m = st.m[i], pm = parentMatrix(doc, st, i), pv: [number, number] = [q.pv?.[0] ?? 0, q.pv?.[1] ?? 0], P = apply(m, ...pv), p = apply(view, ...P), k = view[0], sx = Math.hypot(pm[0], pm[1]) * k, mid = apply(view, ...apply(m, 0, 0));
  const tip = q.tip ?? (q.box ? [(q.box[0] + q.box[2]) - pv[0] * 2, (q.box[1] + q.box[3]) - pv[1] * 2] : [0, 60]), len = Math.max(34, Math.min(140, Math.hypot(tip[0], tip[1]) * sx)), a0 = Math.atan2(m[1] * tip[0] + m[3] * tip[1], m[0] * tip[0] + m[2] * tip[1]) * (180 / Math.PI), ray = (deg: number) => { const a = (deg * Math.PI) / 180; return [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len]; };
  const wedge = (from: number, to: number, cls: string, title: string) => { const a = ray(a0 + from), b = ray(a0 + to); return <path className={cls} d={`M${p[0]} ${p[1]}L${a[0]} ${a[1]}A${len} ${len} 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${b[0]} ${b[1]}Z`}><title>{title}</title></path>; };
  const rot = part.limit?.find((l) => l.prop === 'rot'), look = part.look;
  const lookBy = (axis: 0 | 1) => (e: React.PointerEvent) => { const from = puppet, [ox, oy] = apply(m, 0, 0); drag(e, (x, y, _ev, label) => { const d = undo(pm, x - ox, y - oy, true); setPart((t) => { const l = [...t.look!] as [number, number, number?]; l[axis] = Math.round(d[axis]) * (look![axis] < 0 ? -1 : 1); t.look = l; }, label, from); }); };
  return <>
    {part.swing && wedge(-(part.swing[2] ?? 60), part.swing[2] ?? 60, 'px-swing', 'How far it swings')}
    {rot && wedge(side < 0 ? -rot.max : rot.min, side < 0 ? -rot.min : rot.max, 'px-limit', 'Where its turning stops')}
    {part.lag?.[2] && <circle className="px-lag" cx={p[0]} cy={p[1]} r={part.lag[2] * k}><title>How far it can trail behind</title></circle>}
    {look && <g><ellipse className="px-look" cx={mid[0]} cy={mid[1]} rx={Math.abs(look[0]) * sx} ry={Math.abs(look[1]) * sx} />
      <circle className="px-round" cx={mid[0] + Math.abs(look[0]) * sx} cy={mid[1]} r={4.5} onPointerDown={lookBy(0)}><title>How far it goes sideways with the gaze</title></circle>
      <circle className="px-round" cx={mid[0]} cy={mid[1] + Math.abs(look[1]) * sx} r={4.5} onPointerDown={lookBy(1)}><title>How far it goes up and down with the gaze</title></circle></g>}
    {part.bone === undefined && !part.skin && <g className="px-pivot" transform={`translate(${p[0]} ${p[1]})`} onPointerDown={(e) => {
      if (!e.altKey) return grab(e);
      const from = puppet;
      drag(e, (x, y, ev, label) => { let [lx, ly] = undo(m, x, y); if (!ev.metaKey && q.box) for (const [c, v] of [[0, 0], [0, (q.box[0] + q.box[2]) / 2], [0, q.box[0]], [0, q.box[2]], [1, 0], [1, (q.box[1] + q.box[3]) / 2], [1, q.box[1]], [1, q.box[3]]]) if (Math.abs((c ? ly : lx) - v) * k < 6) { if (c) ly = v; else lx = v; } setPart((t) => { const n: [number, number] = [Math.round(lx * side), Math.round(ly)]; if (n[0] || n[1]) t.pivot = n; else delete t.pivot; }, label, from); });
    }}><circle r={13} /><path d="M-7.5 0H7.5M0 -7.5V7.5M-7.5 0l2.4 -2.4M-7.5 0l2.4 2.4M7.5 0l-2.4 -2.4M7.5 0l-2.4 2.4M0 -7.5l-2.4 2.4M0 -7.5l2.4 2.4M0 7.5l-2.4 -2.4M0 7.5l2.4 -2.4" /><title>Drag to move it and what it carries. Alt-drag moves only the joint, the point it turns, scales and swings about</title></g>}
  </>;
}

/** An empty stage: the ways to begin, as things to press. The same card the other editor's inspector starts with. */
function Empty() {
  const library = (then: () => void) => { ui({ page: 'draw' }); setTimeout(() => { document.querySelector<HTMLElement>('[data-tour="px-library"]')?.click(); setTimeout(then); }); };
  return <div className="px-begin" onPointerDown={(e) => e.stopPropagation()}><div className="getting-started">
    <strong>An empty stage</strong>
    <span>Draw a character out of parts, then give each part a rule to move by.</span>
    <div className="gs-steps">
      <button className="gs-step" title="Every step, from the first shape to a character that answers a tap" onClick={() => startTour(FIRST_CHARACTER.key, FIRST_CHARACTER.steps, { force: true })}><Icon name="sparkle" size={18} /><span><b>Make one with me</b><small>A step-by-step tour that builds it with you</small></span></button>
      <button className="gs-step" title="The circle tool (O)" onClick={() => ui({ page: 'draw', tool: 'ellipse' })}><Icon name="pen" size={18} /><span><b>Draw the first shape</b><small>Circles, squircles, blobs, stars, or a pen</small></span></button>
      <button className="gs-step" title="From Figma, Affinity or Illustrator" onClick={() => library(() => document.querySelector<HTMLElement>('[data-act="svg"]')?.click())}><Icon name="upload" size={18} /><span><b>Bring in a drawing</b><small>An SVG: each named layer becomes a part</small></span></button>
    </div>
    <span className="px-or">Or take an example apart</span>
    <div className="px-examples">{CHARACTERS.map((c) => <button key={c.id} title={`${c.name}: ${c.tagline}`} aria-label={`Open ${c.name}`} onClick={() => { useEditor.getState().setPuppet(c.text); ui({ sel: [], on: null }); }}><Picture text={c.text} size={48} /></button>)}</div>
  </div></div>;
}

export const PinIcon = ({ size = 17 }: { size?: number }) => <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round"><circle cy={-3.5} r={5.5} fill="currentColor" fillOpacity={0.28} /><path d="M0 2V9.5" /></svg>;
const TOOLS: { id: 'select' | 'pen' | 'hand'; icon: 'cursor' | 'pen' | 'pan'; title: string }[] = [{ id: 'select', icon: 'cursor', title: 'Select and move (V). ⌘-click picks what it is attached to' }, { id: 'hand', icon: 'pan', title: 'Move the view (H, or hold space)' }, { id: 'pen', icon: 'pen', title: 'Draw with points and curves (P)' }];
export const ShapeIcon = ({ kind, size = 18 }: { kind: ShapeKind; size?: number }) => {
  const s: Shape = { kind, w: 18, h: kind === 'arc' ? 7 : kind === 'wave' ? 6 : kind === 'line' ? 12 : kind === 'rect' ? 14 : 18, ...(SHAPES[kind].init ?? {}), ...(kind === 'rect' ? { r: [3] } : kind === 'star' ? { r: [1.5, 1] } : kind === 'poly' ? { r: [2] } : kind === 'drop' ? { r: [1.5] } : {}) };
  const d = kind === 'pen' ? 'M-9 8C-9 -4 -2 -9 9 -8' : kind === 'path' ? 'M-9 -6L2 -9L9 3L-3 9Z' : kind === 'hose' ? 'M-8 -8C-8 6 2 9 8 7' : kind === 'text' ? 'M-8 -5V-8H8V-5M0 -8V8M-3 8H3' : shapePath(s);
  return <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden><path d={d} fill={isOpen(s) || kind === 'pen' || kind === 'text' ? 'none' : 'currentColor'} fillOpacity={0.28} stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round" /></svg>;
};
export const DRAWN: ShapeKind[] = ['rect', 'ellipse', 'poly', 'star', 'flower', 'squircle', 'blob', 'drop', 'heart', 'arc', 'wave', 'line', 'text'];

function Tools() {
  const tool = useStudio((s) => s.tool);
  return (
    <div className="px-tools" role="toolbar" aria-label="Tools" data-tour="px-tools" onPointerDown={(e) => e.stopPropagation()}>
      {TOOLS.map((t) => <button key={t.id} aria-pressed={tool === t.id} title={t.title} aria-label={t.title} onClick={() => ui({ tool: t.id, points: false })}><Icon name={t.icon} size={17} /></button>)}
      <button aria-pressed={tool === 'bone'} data-tool="bone" title="Bones: click where one starts, then where it ends. Each click after that is the next one, from its tip (B)" aria-label="Bone" onClick={() => ui({ tool: 'bone', points: false, page: 'rig', weights: false })}><BoneIcon /></button>
      <button aria-pressed={tool === 'pin'} title="Pin points of a shape, so it stretches from there (N)" aria-label="Pin" onClick={() => ui({ tool: 'pin', points: false })}><PinIcon /></button>
      <hr />
      {DRAWN.map((k) => <button key={k} aria-pressed={tool === k} title={`${SHAPES[k].label}${k === 'rect' ? ' (R)' : k === 'ellipse' ? ' (O)' : ''}: ${SHAPES[k].help}`} aria-label={SHAPES[k].label} onClick={() => ui({ tool: k, points: false })}><ShapeIcon kind={k} /></button>)}
    </div>
  );
}
