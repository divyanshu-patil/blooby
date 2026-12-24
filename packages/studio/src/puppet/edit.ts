import { reaching, asName, isGaze, names, numeric, ownHand, parse, pointsOf, PROPS, targets, twinId, type Clip, type Part, type Puppet, type Track, type Value } from './doc';
import { pathBounds } from '../core/path';
import { fromSvg } from './import';
import { KITS } from './kits';
import { ease } from './runtime';
import { handles, matched, shapePath, type Node, type Shape } from './shape';

/** Changes to a puppet, for the Studio: each mutates the document it is given. */

export const partOf = (p: Puppet, id: string | null | undefined) => p.parts.find((x) => x.id === id);
export const childrenOf = (p: Puppet, id?: string) => p.parts.filter((x) => x.parent === id);
export const under = (p: Puppet, id: string): Part[] => childrenOf(p, id).flatMap((x) => [x, ...under(p, x.id)]);

/** The part an id means, which for the far one of a pair is the one it mirrors. */
export function baseOf(p: Puppet, id: string | null | undefined): { part: Part; mirrored: boolean; other?: string } | null {
  if (!id) return null;
  for (const root of p.parts) {
    if (!root.twin) continue;
    for (const x of [root, ...under(p, root.id)]) { const far = twinId(root, x.id); if (x.id === id || (far === id && !partOf(p, far))) return { part: x, mirrored: far === id, other: far === id ? x.id : far }; }
  }
  const part = partOf(p, id);
  return part ? { part, mirrored: false } : null;
}
/** Both of a pair in one target: `eye*` when that means just those two. */
export function bothOf(p: Puppet, a: string, b: string): string {
  let n = 0; while (n < a.length && a[n] === b[n]) n++;
  const pattern = `${a.slice(0, n)}*`;
  return n && targets(names(p), pattern).length === 2 ? pattern : `${a}+${b}`;
}

export function freeId(p: Puppet, want: string): string {
  const used = new Set(names(p).map((x) => x.id)), base = want.replace(/[^\w-]+/g, '_').replace(/^[^A-Za-z_]+/, '') || 'part';
  if (!used.has(base)) return base;
  const stem = base.replace(/\d+$/, '');
  for (let i = 2; ; i++) if (!used.has(`${stem}${i}`)) return `${stem}${i}`;
}

/** Parents stay above their children in the file, so a part goes in after its parent's last. */
export function addPart(p: Puppet, part: Part): string {
  const id = freeId(p, part.id), family = part.parent ? [partOf(p, part.parent)!, ...under(p, part.parent)] : p.parts, last = Math.max(-1, ...family.map((x) => p.parts.indexOf(x)));
  p.parts.splice(last + 1, 0, { ...part, id });
  return id;
}

const FACE = new Set(Object.values(KITS).flatMap((k) => [...k.text.matchAll(/^(\w+) /gm)].map((m) => m[1])));
/** Where a ready-made part belongs when this one is selected: a smile goes on the head, not on the eye that was added before it. */
export function faceOf(p: Puppet, id?: string): string | undefined {
  let x = id === undefined ? undefined : partOf(p, id);
  while (x && FACE.has(x.id.replace(/\d+$/, ''))) x = x.parent === undefined ? undefined : partOf(p, x.parent);
  return x?.id;
}
/** A ready-made part as big as what it goes on asks for: the kits are drawn for a head 230 wide. */
export function kitLine(p: Puppet, kit: string, parent?: string): string {
  const s = parent === undefined ? undefined : partOf(p, parent)?.shape, b = s && s.kind !== 'hose' ? pathBounds(shapePath(s)) : null, k = b && kit !== 'badge' ? Math.min(3, Math.max(0.15, Math.min(b.x1 - b.x0, (b.y1 - b.y0) * 1.15) / 230)) : 1;
  const says = Math.abs(k - 1) < 0.08 ? [] : Object.entries(KITS[kit].with).filter(([n, v]) => ['x', 'y', 'size', 'gap', 'w', 'h', 'width'].includes(n) && +v).map(([n, v]) => `${n}=${Math.round(+v * k * 10) / 10}`);
  return ['use', kit, ...says].join(' ');
}

/** Whole lines of the format — a kit, something copied — put on a part. Names already taken get a number. */
export function addLines(p: Puppet, text: string, parent?: string): string[] {
  const { puppet: q } = parse(`puppet x 100\n${text}`), renamed = new Map<string, string>(), out: string[] = [];
  for (const x of q.parts) renamed.set(x.id, freeId({ ...p, parts: [...p.parts, ...[...renamed.values()].map((id) => ({ id, at: [0, 0] as [number, number] }))] }, x.id));
  const to = (id?: string) => (id === undefined ? undefined : renamed.get(id) ?? id);
  for (const x of q.parts) {
    const part: Part = { ...structuredClone(x), id: renamed.get(x.id)!, parent: x.parent ? to(x.parent) : parent };
    refer(part, (n) => to(n)!);
    if (part.twin && names(p).some((n) => n.id === part.twin)) part.twin = freeId(p, part.twin);
    if (part.parent === undefined) delete part.parent;
    out.push(addPart(p, part));
  }
  return out;
}
export function addSvg(p: Puppet, svg: string, parent?: string): string[] | null {
  const got = fromSvg(svg);
  if (!got) return null;
  const map = new Map<string, string>(), out: string[] = [];
  for (const x of got.puppet.parts) { const id = addPart(p, { ...x, ...(x.parent ? { parent: map.get(x.parent) } : parent ? { parent } : {}) }); map.set(x.id, id); out.push(id); }
  return out;
}

export function removePart(p: Puppet, id: string) {
  const gone = new Set([id, ...under(p, id).map((x) => x.id)]);
  p.parts = p.parts.filter((x) => !gone.has(x.id));
  forget(p);
}
/** every `mix.part=` there is, on a state or on the way to one */
const mixes = (p: Puppet) => p.layers.flatMap((l) => [...l.states, ...l.moves]).flatMap((x) => (x.mix?.parts ? [x.mix] : []));
/** Lets go of names that are not there any more, a twin's included. */
function forget(p: Puppet) {
  const all = names(p), left = new Set(all.map((x) => x.id)), lost = (id?: string) => id !== undefined && id !== '^' && !left.has(id);
  // an arm with nothing left to reach for cannot be drawn
  const arm = p.parts.find((x) => lost(x.shape?.target));
  if (arm) return removePart(p, arm.id);
  for (const x of p.parts) { if (lost(x.mask)) delete x.mask; if (lost(x.cut)) delete x.cut; if (lost(x.aim?.part)) delete x.aim; if (lost(x.ik?.part) || !x.parent || ownHand(p, x)) delete x.ik; if (x.ik?.bones) { const n = reaching(p.parts, x).length; if (n < x.ik.bones) x.ik.bones = n; } if (lost(x.on)) delete x.on;
    if (x.copy) { x.copy = x.copy.filter((c) => !lost(c.part) && !under(p, x.id).some((y) => y.id === c.part)); if (!x.copy.length) delete x.copy; }
    // the shares of a skin are one for each of its bones, so without one of them they are worked out again
    const kept = x.skin?.bones.filter((b) => !lost(b) && !under(p, x.id).some((y) => y.id === b)); if (kept && kept.length < x.skin!.bones.length) { delete x.weights; if (kept.length) x.skin!.bones = kept; else delete x.skin; } }
  const lives = (target: string) => isGaze(target, 'x') || targets(all, target).length > 0;
  for (const x of p.poses) x.set = x.set.filter((s) => lives(s.target));
  for (const c of p.clips) c.tracks = c.tracks.filter((t) => lives(t.target));
  for (const m of mixes(p)) m.parts = m.parts!.filter((x) => lives(x.target));
}
const refer = (x: Part, to: (id: string) => string) => {
  if (x.mask) x.mask = to(x.mask);
  if (x.cut) x.cut = to(x.cut);
  if (x.on) x.on = to(x.on);
  if (x.aim) x.aim.part = to(x.aim.part);
  if (x.ik) x.ik.part = to(x.ik.part);
  if (x.skin) x.skin.bones = x.skin.bones.map(to);
  for (const c of x.copy ?? []) c.part = to(c.part);
  if (x.shape?.target) x.shape.target = to(x.shape.target);
};

/** A new name, everywhere the old one was said. What hangs on one of a pair is renamed on the far side with it. */
export function renamePart(p: Puppet, id: string, want: string): string {
  if (want === id || !want.trim()) return id;
  const called = freeId({ ...p, parts: p.parts.filter((x) => x.id !== id) }, want.trim()), was = names(p);
  for (const x of p.parts) { if (x.id === id) x.id = called; if (x.parent === id) x.parent = called; }
  const now = names(p), map = new Map(was.map((x, i) => [x.id, now[i].id])), to = (n: string) => map.get(n) ?? n;
  const say = (target: string) => { const meant = targets(was, target).map(to); return !meant.length || String(targets(now, target)) === String(meant) ? target : meant.join('+'); };
  for (const x of p.parts) refer(x, to);
  for (const x of p.poses) for (const s of x.set) s.target = say(s.target);
  for (const c of p.clips) for (const t of c.tracks) t.target = say(t.target);
  for (const m of mixes(p)) for (const x of m.parts!) x.target = say(x.target);
  return called;
}

export function duplicatePart(p: Puppet, id: string): string {
  const map = new Map<string, string>(), to = (n: string) => map.get(n) ?? n;
  for (const x of [partOf(p, id)!, ...under(p, id)]) {
    const copy = structuredClone(x);
    if (copy.twin) copy.twin = freeId(p, copy.twin);
    if (copy.parent) copy.parent = to(copy.parent);
    if (x.id === id) copy.at = [copy.at[0] + 12, copy.at[1] + 12];
    map.set(x.id, addPart(p, copy));
  }
  for (const made of map.values()) refer(partOf(p, made)!, to);
  return map.get(id)!;
}

/** Puts a part in another, before or after one of its new siblings. `at` is where it then sits, so it need not jump. */
export function movePart(p: Puppet, id: string, to: { parent?: string; before?: string; after?: string }, at?: [number, number]) {
  const x = partOf(p, id)!;
  if (to.parent === id || under(p, id).some((y) => y.id === to.parent) || (x.pin && !partOf(p, to.parent)?.shape)) return;
  const family = [x, ...under(p, id)];
  p.parts = p.parts.filter((y) => !family.includes(y));
  if (to.parent === undefined) delete x.parent; else x.parent = to.parent;
  if (at) x.at = at;
  const beside = to.before ?? to.after, i = beside ? p.parts.findIndex((y) => y.id === beside) : -1;
  if (i < 0) { const last = to.parent ? Math.max(...[partOf(p, to.parent)!, ...under(p, to.parent)].map((y) => p.parts.indexOf(y))) : p.parts.length - 1; p.parts.splice(last + 1, 0, ...family); return forget(p); }
  const after = to.after ? Math.max(...[p.parts[i], ...under(p, beside!)].map((y) => p.parts.indexOf(y))) + 1 : i;
  if (p.parts[i].z !== undefined) x.z = p.parts[i].z; else delete x.z;
  p.parts.splice(after, 0, ...family);
  forget(p);
}

export const freeName = (list: { name: string }[], want: string) => { let n = want; for (let i = 2; list.some((x) => x.name === n); i++) n = `${want}${i}`; return n; };
/** a clip, pose or input by another name, in the states and rules that say it */
export function renameIn(p: Puppet, kind: 'clip' | 'pose' | 'input' | 'state', from: string, want: string): string {
  const to = asName(want), swap = (list?: string[]) => list?.map((x) => (x === from ? to : x));
  const list = kind === 'clip' ? p.clips : kind === 'pose' ? p.poses : kind === 'input' ? p.inputs : p.layers.flatMap((l) => l.states);
  if (!to || to === from || list.some((x) => x.name === to)) return from;
  for (const x of list) if (x.name === from) x.name = to;
  for (const l of p.layers) {
    for (const s of l.states) { if (kind === 'clip') s.play = swap(s.play); if (kind === 'pose') s.pose = swap(s.pose); if (kind === 'state' && s.then === from) s.then = to; if (!s.play) delete s.play; if (!s.pose) delete s.pose; }
    for (const m of l.moves) { if (kind === 'state') { if (m.to === from) m.to = to; m.from = swap(m.from); if (!m.from) delete m.from; } if (kind === 'input') for (const t of m.when) if (t.input === from) t.input = to; }
  }
  if (kind === 'input') for (const x of p.parts) { for (const d of x.drive ?? []) if (d.input === from || d.input.startsWith(`${from}.`)) d.input = to + d.input.slice(from.length); if (x.show?.input === from) x.show.input = to; if (x.tap === from) x.tap = to; }
  return to;
}

/** another of a part's shapes by another name, where poses and clips turn it into that */
export function renameShape(p: Puppet, id: string, from: string, want: string): string {
  const x = partOf(p, id)!, to = want.trim().replace(/[^\w-]+/g, '-');
  if (!to || to === 'rest' || x.variants?.[to]) return from;
  x.variants = Object.fromEntries(Object.entries(x.variants!).map(([k, s]) => [k === from ? to : k, s]));
  const b = baseOf(p, id)!, mine = (target: string) => targets(names(p), target).some((t) => t === id || t === b.other);
  for (const q of p.poses) for (const s of q.set) if (mine(s.target)) { if (s.prop === 'shape' && s.value === from) s.value = to; if (s.prop === `shape/${from}`) s.prop = `shape/${to}`; }
  for (const c of p.clips) for (const t of c.tracks) if (mine(t.target)) { if (t.prop === 'shape') for (const k of t.keys) if (k.v === from) k.v = to; if (t.prop === `shape/${from}`) t.prop = `shape/${to}`; }
  for (const d of x.drive ?? []) if (d.prop === `shape/${from}`) d.prop = `shape/${to}`;
  return to;
}

// ---------------------------------------------------------------------------
// keys

/** What a track says at a moment. */
export function trackValue(t: Track, ms: number): Value {
  const { keys } = t;
  if (!keys.length) return PROPS[t.prop]?.step ? PROPS[t.prop].rest : 'rest';
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= ms) i++;
  const a = keys[i], b = keys[i + 1];
  if (!b || ms <= a.t || typeof a.v !== 'number' || typeof b.v !== 'number') return a.v;
  return Math.round((a.v + (b.v - a.v) * easeOf(b.ease, (ms - a.t) / (b.t - a.t))) * 1000) / 1000;
}
/** an easing as it is written, at a point of the way */
export const easeOf = (e: string | undefined, u: number) => ease(e?.startsWith('b(') ? e.slice(2, -1).split(',').map(Number) : e, u);
const restOf = (p: Puppet, target: string, prop: string): Value => (prop === 'o' ? partOf(p, target)?.o ?? 1 : prop === 'ik' ? partOf(p, target)?.ik?.mix ?? 1 : numeric(prop) ? PROPS[prop]?.rest ?? 0 : 'rest');

/** A key at a moment. The first one on a property also holds how it was at the start, so it moves from there. */
export function writeKey(p: Puppet, clip: string, target: string, prop: string, ms: number, v: Value) {
  const c = p.clips.find((x) => x.name === clip)!, t = Math.round(Math.max(0, Math.min(c.ms, ms)));
  let track = c.tracks.find((x) => x.target === target && x.prop === prop);
  if (!track) { track = { target, prop, keys: t > 0 ? [{ t: 0, v: restOf(p, target, prop) }] : [] }; c.tracks.push(track); }
  const had = track.keys.find((k) => Math.abs(k.t - t) < 1);
  if (had) had.v = v; else { track.keys.push({ t, v }); track.keys.sort((a, b) => a.t - b.t); }
}
export function setPose(p: Puppet, pose: string, target: string, prop: string, value: Value) {
  const x = p.poses.find((y) => y.name === pose)!, had = x.set.find((s) => s.target === target && s.prop === prop);
  if (had) had.value = value; else x.set.push({ target, prop, value });
}
/** Keys keep their place in the clip when it gets longer or shorter. */
export function stretchClip(c: Clip, ms: number) { const k = ms / c.ms; for (const t of c.tracks) for (const key of t.keys) key.t = Math.round(key.t * k); c.ms = Math.round(ms); }

/** A shape scaled to another size, its points and handles with it. */
export function resized(s: Shape, kx: number, ky: number): Shape {
  const out: Shape = { ...s, w: s.w * kx, h: s.h * ky };
  if (s.nodes) out.nodes = s.nodes.map((n) => ({ ...n, x: n.x * kx, y: n.y * ky, ...(n.in ? { in: [n.in[0] * kx, n.in[1] * ky] as [number, number] } : {}), ...(n.out ? { out: [n.out[0] * kx, n.out[1] * ky] as [number, number] } : {}) }));
  if (s.kind === 'path' && s.d) { const m = matched([shapePath(s)])[0]; out.d = m.map((q) => { let d = ''; for (let i = 1; i < q.length; i += 2) d += `${i === 1 ? 'M' : i % 6 === 3 ? 'C' : ' '}${Math.round(q[i] * kx * 10) / 10} ${Math.round(q[i + 1] * ky * 10) / 10}`; return d + (q[0] ? 'Z' : ''); }).join(''); }
  return out;
}

/** A point put into an outline without changing it, `t` of the way from node i to the next. */
export function addNode(nodes: Node[], i: number, t: number, closed: boolean): Node[] {
  const n = nodes.length, j = (i + 1) % n, a = nodes[i], b = nodes[j], [ox, oy] = handles(nodes, i, closed).out, [ix, iy] = handles(nodes, j, closed).in, out = nodes.map((x) => ({ ...x }));
  const mix = (p: number[], q: number[]) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], r = (v: number) => Math.round(v * 10) / 10 || 0;
  if (!ox && !oy && !ix && !iy) { const [x, y] = mix([a.x, a.y], [b.x, b.y]); out.splice(i + 1, 0, { x: r(x), y: r(y) }); return out; }
  const p = [[a.x, a.y], [a.x + ox, a.y + oy], [b.x + ix, b.y + iy], [b.x, b.y]], q = [mix(p[0], p[1]), mix(p[1], p[2]), mix(p[2], p[3])], s = [mix(q[0], q[1]), mix(q[1], q[2])], [x, y] = mix(s[0], s[1]);
  out[i] = { ...a, in: handles(nodes, i, closed).in, out: [r(q[0][0] - a.x), r(q[0][1] - a.y)] };
  out[j] = { ...b, in: [r(q[2][0] - b.x), r(q[2][1] - b.y)], out: handles(nodes, j, closed).out };
  out.splice(i + 1, 0, { x: r(x), y: r(y), smooth: true, in: [r(s[0][0] - x), r(s[0][1] - y)], out: [r(s[1][0] - x), r(s[1][1] - y)] });
  return out;
}
/** Where a point is nearest an outline: after which node, and how far on to the next. */
export function nearestOn(nodes: Node[], x: number, y: number, closed: boolean): { i: number; t: number; far: number; x: number; y: number } {
  let best = { i: 0, t: 0.5, far: Infinity, x: 0, y: 0 };
  for (let i = 0; i < nodes.length - (closed ? 0 : 1); i++) {
    const j = (i + 1) % nodes.length, a = nodes[i], b = nodes[j], o = handles(nodes, i, closed).out, q = handles(nodes, j, closed).in;
    for (let k = 1; k < 24; k++) {
      const t = k / 24, u = 1 - t, px = u * u * u * a.x + 3 * u * u * t * (a.x + o[0]) + 3 * u * t * t * (b.x + q[0]) + t * t * t * b.x, py = u * u * u * a.y + 3 * u * u * t * (a.y + o[1]) + 3 * u * t * t * (b.y + q[1]) + t * t * t * b.y, far = Math.hypot(px - x, py - y);
      if (far < best.far) best = { i, t, far, x: px, y: py };
    }
  }
  return best;
}

/** Shares set by hand go with their points: one was put in after point `at` (from 0), or that one was taken out. Where a point is not one of the outline's (a rounded corner is two), they are worked out again. */
export function shiftWeights(x: Part, at: number, by: 1 | -1) {
  if (!x.weights) return;
  if (pointsOf(x.shape!).length !== x.shape!.nodes?.length) { delete x.weights; return; }
  x.weights = Object.fromEntries(Object.entries(x.weights).flatMap(([k, w]) => (by < 0 && +k === at + 1 ? [] : [[+k > at + 1 ? +k + by : k, w]])));
}
/** Lets go of shares for points an outline no longer has. */
export function tidyWeights(p: Puppet) { for (const x of p.parts) if (x.weights) { const n = x.shape ? pointsOf(x.shape).length : 0; for (const k of Object.keys(x.weights)) if (+k > n) delete x.weights[+k]; if (!x.skin || !Object.keys(x.weights).length) delete x.weights; } }

/** Every colour said anywhere, through a function: to rename one, or put another in its place. */
export function mapColors(p: Puppet, f: (c: string) => string) {
  for (const x of p.parts) {
    for (const q of [x.fill, x.line, x.outline] as ({ color?: string; linear?: { stops: string[] }; radial?: string[] } | undefined)[]) { if (q?.color) q.color = f(q.color); if (q?.linear) q.linear.stops = q.linear.stops.map(f); if (q?.radial) q.radial = q.radial.map(f); }
    if (x.sticker) { x.sticker.color = f(x.sticker.color); if (x.sticker.edge) x.sticker.edge = f(x.sticker.edge); }
  }
  const prop = (k: string) => k.replace(/^(fill|line)\/(.+)$/, (_, a: string, c: string) => `${a}/${f(c)}`), is = (k: string) => k === 'fill' || k === 'line';
  for (const x of p.poses) for (const s of x.set) { if (is(s.prop) && s.value !== 'rest') s.value = f(String(s.value)); s.prop = prop(s.prop); }
  for (const c of p.clips) for (const t of c.tracks) { if (is(t.prop)) for (const k of t.keys) if (k.v !== 'rest') k.v = f(String(k.v)); t.prop = prop(t.prop); }
}

export interface KeyAt { target: string; prop: string; t: number }
const isKey = (refs: KeyAt[], t: Track, ms: number) => refs.some((r) => r.target === t.target && r.prop === t.prop && r.t === ms);
/** Keys put down again from `at` on. In a clip that goes round, what runs over its end comes in at its start: so half a walk is the other leg. */
export function pasteKeys(p: Puppet, clip: string, keys: { target: string; prop: string; t: number; v: number | string; ease?: string }[], at: number): { target: string; prop: string; t: number }[] {
  const c = p.clips.find((x) => x.name === clip)!, put = [] as { target: string; prop: string; t: number }[];
  for (const k of keys) {
    const t = at + k.t;
    for (const to of !c.loop ? [Math.min(c.ms, t)] : t === c.ms ? [t, 0] : [t % c.ms]) {
      writeKey(p, clip, k.target, k.prop, to, k.v);
      const key = c.tracks.find((x) => x.target === k.target && x.prop === k.prop)?.keys.find((x) => x.t === to);
      if (key && k.ease && to) key.ease = k.ease;
      put.push({ target: k.target, prop: k.prop, t: to });
    }
  }
  return put;
}

/** Slides keys along a clip, or a copy of them. One that lands on another takes its place. */
export function moveKeys(p: Puppet, clip: string, refs: KeyAt[], by: number, copy = false): KeyAt[] {
  const c = p.clips.find((x) => x.name === clip)!, to = (t: number) => Math.round(Math.max(0, Math.min(c.ms, t + by)));
  for (const t of c.tracks) {
    const mine = t.keys.filter((k) => isKey(refs, t, k.t));
    if (!mine.length) continue;
    const moved = mine.map((k) => ({ ...k, t: to(k.t) })), stay = t.keys.filter((k) => (copy || !mine.includes(k)) && !moved.some((m) => m.t === k.t));
    t.keys = [...stay, ...moved.filter((k, i) => moved.findIndex((m) => m.t === k.t) === i)].sort((a, b) => a.t - b.t);
  }
  return refs.map((r) => ({ ...r, t: to(r.t) }));
}
export function removeKeys(p: Puppet, clip: string, refs: KeyAt[]) { const c = p.clips.find((x) => x.name === clip)!; for (const t of c.tracks) t.keys = t.keys.filter((k) => !isKey(refs, t, k.t)); c.tracks = c.tracks.filter((t) => t.keys.length); }

/** Takes a clip, pose, state or input away, and everything that asked for it. */
export function removeIn(p: Puppet, kind: 'clip' | 'pose' | 'input' | 'state', name: string) {
  if (kind === 'clip') p.clips = p.clips.filter((x) => x.name !== name);
  if (kind === 'pose') p.poses = p.poses.filter((x) => x.name !== name);
  if (kind === 'input') {
    p.inputs = p.inputs.filter((x) => x.name !== name);
    const about = (input: string) => input === name || input.startsWith(`${name}.`);
    for (const x of p.parts) { x.drive = x.drive?.filter((d) => !about(d.input)); if (!x.drive?.length) delete x.drive; if (x.show && about(x.show.input)) delete x.show; if (x.tap === name) delete x.tap; }
    for (const l of p.layers) l.moves = l.moves.flatMap((m) => { const when = m.when.filter((t) => !about(t.input)); return when.length ? [{ ...m, when }] : []; });
  }
  for (const l of p.layers) {
    for (const s of l.states) { if (kind === 'clip') s.play = s.play?.filter((x) => x !== name); if (kind === 'pose') s.pose = s.pose?.filter((x) => x !== name); if (!s.play?.length) delete s.play; if (!s.pose?.length) delete s.pose; if (kind === 'state' && s.then === name) { delete s.then; delete s.for; } }
    if (kind !== 'state') continue;
    l.states = l.states.filter((s) => s.name !== name);
    l.moves = l.moves.flatMap((m) => { if (m.to === name) return []; const from = m.from?.filter((x) => x !== name); return m.from && !from!.length ? [] : [{ ...m, ...(from ? { from } : {}) }]; });
  }
}
