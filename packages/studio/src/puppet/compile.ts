import { pathBounds } from '../core/path';
import { isGaze, reaching, readPaint, targets, twinId, type Mix, type Paint, type Part, type Puppet, type Test, type Value } from './doc';
import type { Doc, DocNode, DocPart, MixDoc } from './runtime';
import { cubics, isOpen, matched, shapePath, type Shape } from './shape';

/**
 * The document as the runtime wants it: names become numbers, twins become parts, a shape or a
 * colour that changes becomes a weight, so all a player ever does is arithmetic.
 */

const SLOT: Record<string, number> = { x: 0, y: 1, rot: 2, s: 3, sx: 4, sy: 5, q: 6, o: 7, dash: 8, trim: 9, blink: 10, sticker: 11, z: 12, ik: 13 };
const WEIGHTS = 14;
const OPS = ['=', '!=', '>', '<', '>=', '<='];
const r2 = (v: number) => Math.round(v * 100) / 100 || 0;
/** `folded:.4` is four tenths of the way to that shape or colour */
export const partly = (v: Value): [string, number] => { const m = /^([^:]+):(\d*\.?\d+)$/.exec(String(v)); return m ? [m[1], Math.min(1, +m[2])] : [String(v), 1]; };
type Full = Part & { /** the part it is the mirror image of */ mirrored?: string };

/** Every part, with each twin written out as the mirror image it is, stacked right after the one it mirrors. */
export function withTwins(p: Puppet): Full[] {
  const out: Full[] = [...p.parts], has = (id: string) => p.parts.some((x) => x.id === id);
  const kids = (id: string): Part[] => p.parts.filter((x) => x.parent === id).flatMap((x) => [x, ...kids(x.id)]);
  for (const root of p.parts.filter((x) => x.twin)) {
    const group = [root, ...kids(root.id)], made: Full[] = [], name = (id: string) => (group.some((x) => x.id === id) ? twinId(root, id) : id);
    for (const x of group) {
      if (has(twinId(root, x.id))) continue;
      const other = (id?: string) => { if (!id || id === '^') return id; const own = name(id); if (own !== id) return own; const r = p.parts.find((y) => y.twin && (y.id === id || kids(y.id).some((z) => z.id === id))); return r ? twinId(r, id) : id; };
      const side = (s: Shape): Shape => (s.kind === 'hose' ? { ...s, side: -(s.side ?? 1), tx: s.tx && -s.tx, target: other(s.target) } : { ...s, flip: !s.flip });
      const neg = (prop: string, v: number) => (prop === 'x' || prop === 'rot' ? -v : v);
      const y: Full = structuredClone({ ...x, id: twinId(root, x.id), parent: x === root ? x.parent : name(x.parent!), mirrored: x.id, at: [-x.at[0], x.at[1]] as [number, number] });
      delete y.twin;
      if (x.shape) y.shape = side(x.shape);
      if (x.variants) y.variants = Object.fromEntries(Object.entries(x.variants).map(([k, v]) => [k, side(v)]));
      if (x.pivot) y.pivot = [-x.pivot[0], x.pivot[1]];
      if (x.rot) y.rot = -x.rot;
      y.move = x.move?.map((m) => ({ ...m, amp: neg(m.prop, m.amp) }));
      y.drive = x.drive?.map((m) => ({ ...m, values: m.values.map((v) => neg(m.prop, v)) }));
      y.limit = x.limit?.map((m) => (m.prop === 'x' || m.prop === 'rot' ? { ...m, min: -m.max, max: -m.min } : m));
      y.mask = other(x.mask); y.cut = other(x.cut); y.on = other(x.on);
      // a mirrored bone points left, and bends the way it is drawn, which is already the other way
      if (x.bone) y.bone = -x.bone;
      if (x.ik) y.ik = { ...x.ik, part: other(x.ik.part)!, side: x.bone ? x.ik.side : x.ik.side < 0 ? 1 : -1 };
      if (x.skin) y.skin = { ...x.skin, bones: x.skin.bones.map((b) => other(b)!) };
      y.copy = x.copy?.map((c) => ({ ...c, part: other(c.part)! }));
      if (x.aim) y.aim = { ...x.aim, part: other(x.aim.part)! };
      made.push(y);
    }
    out.splice(Math.max(...group.map((x) => out.indexOf(x))) + 1, 0, ...made);
  }
  // a bone on a bone starts at the tip of that one
  return out.map((x) => { const up = x.bone ? out.find((y) => y.id === x.parent)?.bone : 0; return up ? { ...x, at: [up + x.at[0], x.at[1]] } : x; });
}

/** how long an outline is */
const measure = (subs: number[][]) => {
  let all = 0;
  for (const s of subs) for (let i = 1; i + 7 < s.length; i += 6) {
    let x = s[i], y = s[i + 1];
    for (let j = 1; j <= 8; j++) {
      const t = j / 8, u = 1 - t, at = (k: number) => u * u * u * s[i + k] + 3 * u * u * t * s[i + 2 + k] + 3 * u * t * t * s[i + 4 + k] + t * t * t * s[i + 6 + k];
      all += Math.hypot(at(0) - x, at(1) - y); x = at(0); y = at(1);
    }
  }
  return all;
};
type M = number[];
const times = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const back = ([a, b, c, e, x, y]: M): M => { const q = a * e - b * c || 1e-6; return [e / q, -b / q, -c / q, a / q, (c * y - e * x) / q, (b * x - a * y) / q]; };
/** where a part is drawn on the one it hangs from, before anything moves */
const placed = (x: Part): M => { const r = ((x.rot ?? 0) * Math.PI) / 180, [sx, sy] = x.s ?? [1, 1], [px, py] = x.pivot ?? [0, 0], a = Math.cos(r) * sx, b = Math.sin(r) * sx, c = -Math.sin(r) * sy, e = Math.cos(r) * sy; return [a, b, c, e, x.at[0] + px - a * px - c * py, x.at[1] + py - b * px - e * py]; };
/** the same outlines in shorter pieces, with a point at each pin that is on the line, so there is something to bend there. `from` says where on the old outline each point is: 2.5 is half way from the third to the fourth */
function pieces(all: number[][][], pins: number[][], many = 6): { v: number[][][]; from: number[][] } {
  const b = all[0].flatMap((s) => s.slice(1)), xs = b.filter((_, i) => !(i % 2)), ys = b.filter((_, i) => i % 2), long = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / many || 1;
  const cuts = all[0].map((s) => Array.from({ length: (s.length - 3) / 6 }, (_, i) => {
    const q = s.slice(1 + i * 6, 9 + i * 6), on = (t: number, k: number) => { const u = 1 - t; return u * u * u * q[k] + 3 * u * u * t * q[2 + k] + 3 * u * t * t * q[4 + k] + t * t * t * q[6 + k]; }, n = Math.min(many + 2, Math.max(1, Math.ceil(measure([[0, ...q]]) / long)));
    const own = pins.flatMap(([x, y]) => { let best = long * 0.6, at = 0; for (let j = 1; j < 32; j++) { const far = Math.hypot(on(j / 32, 0) - x, on(j / 32, 1) - y); if (far < best) { best = far; at = j / 32; } } return at ? [at] : []; });
    return [...own, ...Array.from({ length: n - 1 }, (_, j) => (j + 1) / n).filter((t) => own.every((o) => Math.abs(o - t) > 0.5 / n))].sort((c, d) => c - d).filter((t, j, all) => !j || t > all[j - 1]);
  }));
  return { from: cuts.map((c) => [0, ...c.flatMap((ts, i) => [...ts.map((t) => i + t), i + 1])]), v: all.map((subs) => subs.map((s, k) => {
    const out = [s[0], s[1], s[2]];
    cuts[k].forEach((ts, i) => {
      let q = s.slice(1 + i * 6, 9 + i * 6), was = 0;
      for (const at of ts) { const t = (at - was) / (1 - was), mid = (u: number[], v: number[]) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t], P = [0, 2, 4, 6].map((j) => q.slice(j, j + 2)), A = mid(P[0], P[1]), B = mid(P[1], P[2]), C = mid(P[2], P[3]), D = mid(A, B), E = mid(B, C), F = mid(D, E); out.push(...A, ...D, ...F); q = [...F, ...E, ...C, ...P[3]]; was = at; }
      out.push(...q.slice(2));
    });
    return out.map((v, i) => (i ? r2(v) : v));
  })) };
}
/** How much of a point each bone has. The nearest has it all, but for `blend` times two thirds of a bone round a joint, where it goes over from one to the next. */
function shares(x: number, y: number, bones: number[][], blend: number): number[] {
  const round = Math.max(0.01, blend * 0.7 * (bones.reduce((n, [ax, ay, bx, by]) => n + Math.hypot(bx - ax, by - ay), 0) / bones.length));
  const far = bones.map(([ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y); }), near = Math.min(...far);
  const w = far.map((f) => Math.max(0, 1 - (f - near) / round) ** 2), all = w.reduce((a, b) => a + b, 0);
  return w.map((v) => Math.round((v / all) * 1000) / 1000);
}
/** `soft(fur)`: the colour with light on it from above, as if it were round. Three stops, so every format can show it. */
function softly(c: string, amount = 1): Paint {
  if (!COLOR.test(c)) return { color: c };
  const h = c.length < 6 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1), v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), rest = h.slice(6);
  const to = (goal: number[], k: number) => `#${v.map((x, i) => Math.round(x + (goal[i] - x) * k * amount).toString(16).padStart(2, '0')).join('')}${rest}`;
  // light is warm and shade is cool: grey over a colour only makes it dirty
  return { linear: { angle: 180, stops: [to([255, 252, 236], 0.3), c, to([v[0] * 0.55, v[1] * 0.45, v[2] * 0.62 + 16], 0.36)] } };
}
const COLOR = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const CSS: Record<string, string> = { white: '#ffffff', black: '#000000', red: '#ff0000', none: 'none', transparent: '#0000' };

export function compile(p: Puppet): Doc {
  const flat = withTwins(p), sorted: Full[] = [], met = new Set<Full>(), called = (id?: string) => flat.find((x) => x.id === id && !x.hidden);
  const kidsOf = (id: string | undefined) => flat.filter((x) => x.parent === id && !x.hidden).map((x, i) => ({ x, i })).sort((a, b) => (a.x.z ?? 0) - (b.x.z ?? 0) || a.i - b.i).map((k) => k.x);
  // each after what it depends on: the part it is on, the pins there, what a pin is held to, what it points at, and the hand its arm reaches for
  const chains = new Map(flat.filter((x) => x.ik && !x.hidden).map((x) => { const c = reaching(flat, x); return [c[0].id, c]; }));
  const before = (id?: string) => { for (let y = called(id); y; y = called(y.parent)) if (met.has(y) && !sorted.includes(y)) return; visit(called(id)); };
  const visit = (x: Full | undefined) => {
    if (!x) return;
    visit(called(x.parent));
    if (met.has(x)) return;
    met.add(x);
    if (!x.pin && x.parent !== undefined) kidsOf(x.parent).filter((y) => y.pin).forEach(visit);
    before(x.on); before(x.aim?.part); before(chains.get(x.id)?.at(-1)!.ik!.part);
    x.skin?.bones.forEach(before); x.copy?.forEach((c) => before(c.part));
    sorted.push(x);
  };
  // what is needed first is the part, not all it carries: that may be waiting for the one who asked
  const walk = (x: Full) => { visit(x); kidsOf(x.id).forEach(walk); };
  kidsOf(undefined).forEach(walk);
  const index = new Map(sorted.map((x, i) => [x.id, i])), order: number[] = [];
  const node = (x: Full): DocNode => { const k = kidsOf(x.id), back = k.filter((y) => (y.z ?? 0) < 0).map(node); order.push(index.get(x.id)!); return [index.get(x.id)!, back, k.filter((y) => (y.z ?? 0) >= 0).map(node)]; };
  const tree = kidsOf(undefined).map(node);

  // colours: each one once, the palette's by name so a player can change them
  const cols: Doc['cols'] = [], seen = new Map<string, number>(), names: Record<string, number> = {};
  const hex = (c: string): string => { const v = p.colors[c] ?? CSS[c] ?? c; return v !== c && p.colors[v] ? hex(v) : COLOR.test(v) || v === 'none' ? v : '#d9d9d9'; };
  const color = (q: Paint | string): number => {
    const said = typeof q === 'string' ? readPaint(q) : q, x: Paint = said.soft ? softly(hex(said.soft.color), said.soft.amount) : said, key = JSON.stringify(x);
    if (seen.has(key)) return seen.get(key)!;
    if (x.color !== undefined) { const v = hex(x.color); cols.push(v === 'none' ? { none: 1 } : v); if (p.colors[x.color]) names[x.color] = cols.length - 1; }
    else cols.push(x.linear ? { a: x.linear.angle, s: x.linear.stops.map(hex) } : { s: x.radial!.map(hex) });
    seen.set(key, cols.length - 1);
    return cols.length - 1;
  };

  // inputs, all plain numbers from here on
  const spring = [170, 24];
  const inputs: Doc['in'] = ['look', 'turn'].flatMap((n) => { const own = p.inputs.find((i) => i.name === n); return ['x', 'y'].map((a) => ({ n: `${n}.${a}`, t: 'n' as const, a: n === 'turn' ? -4 : -1, b: n === 'turn' ? 4 : 1, v: 0, k: own?.spring ?? (n !== 'look' ? [120, 13] : p.parts.some((x) => x.blink) ? [420, 37] : [140, 18]) })); });
  for (const i of p.inputs) {
    if (i.name === 'look' || i.name === 'turn') continue;
    const k = i.spring ?? spring;
    if (i.type === 'number') inputs.push({ n: i.name, t: 'n', a: i.min, b: i.max, v: i.value, k });
    else if (i.type === 'boolean') inputs.push({ n: i.name, t: 'b', a: 0, b: 1, v: +i.value, k });
    else if (i.type === 'choice') inputs.push({ n: i.name, t: 'c', a: 0, b: i.options.length - 1, v: Math.max(0, i.options.indexOf(i.value)), k, o: i.options });
    else if (i.type === 'trigger') inputs.push({ n: i.name, t: 't', a: 0, b: 1, v: 0, k });
    else for (const a of ['x', 'y']) inputs.push({ n: `${i.name}.${a}`, t: 'n', a: -1, b: 1, v: 0, k });
  }
  const uses = (n: string) => p.parts.some((x) => x.drive?.some((d) => d.input === n));
  // the pointer over it, and down on it: every player sets these, so they are only there when something asks
  const asks = (n: string) => uses(n) || p.parts.some((x) => x.show?.input === n) || p.layers.some((l) => l.moves.some((m) => m.when.some((t) => t.input === n)));
  for (const n of ['hover', 'press']) if (asks(n) && !inputs.some((i) => i.n === n)) inputs.push({ n, t: 'b', a: 0, b: 1, v: 0, k: spring });
  if (uses('blink')) inputs.push({ n: 'blink', t: 'n', a: 0, b: 1, v: 0, k: [0, 0] });
  const inAt = (n: string) => inputs.findIndex((i) => i.n === n);
  const test = (t: Test): [number, number, number] => {
    if (t.input === 'done') return [-1, 0, 0];
    if (t.input === 'after') return [-2, OPS.indexOf(t.op), Number(t.value)];
    const i = inAt(t.input), q = inputs[i];
    if (!q) return [-1, 0, 0];
    return q.t === 't' ? [i, 6, 0] : [i, OPS.indexOf(t.op), q.t === 'c' && typeof t.value === 'string' ? q.o!.indexOf(t.value) : Number(t.value)];
  };

  // the other shapes and colours each part turns to, one weight each
  const weights = sorted.map((x) => ({ shape: Object.keys(x.variants ?? {}), fill: [] as string[], line: [] as string[] }));
  const wanted = (i: number, prop: string, said: Value) => { const [v] = partly(said); if ((prop === 'fill' || prop === 'line') && v !== 'rest' && !weights[i][prop].includes(v)) weights[i][prop].push(v); };
  const each = (target: string, prop: string, f: (i: number, prop: string) => void) => { for (const id of targets(sorted, target)) f(index.get(id)!, prop); };
  const note = (i: number, prop: string, v: Value) => { const w = /^(fill|line)\/(.+)$/.exec(prop); if (w) wanted(i, w[1], w[2]); else wanted(i, prop, v); };
  for (const s of p.poses) for (const q of s.set) each(q.target, q.prop, (i, prop) => note(i, prop, q.value));
  for (const c of p.clips) for (const t of c.tracks) for (const k of t.keys) each(t.target, t.prop, (i, prop) => note(i, prop, k.v));
  sorted.forEach((x, i) => { x.drive?.forEach((q) => note(i, q.prop, 0)); if (x.blink?.fill) wanted(i, 'fill', x.blink.fill); });
  const slotOf = (i: number, prop: string): number => {
    if (prop in SLOT) return SLOT[prop];
    const [, kind, name] = /^(shape|fill|line)\/(.+)$/.exec(prop) ?? [], w = weights[i], at = kind ? w[kind as 'shape'].indexOf(name) : -1;
    return at < 0 ? -1 : WEIGHTS + at + (kind === 'shape' ? 0 : w.shape.length) + (kind === 'line' ? w.fill.length : 0);
  };

  const ch: [number, number][] = [], chAt = new Map<string, number>();
  const channel = (i: number, slot: number) => { const key = `${i}.${slot}`; if (!chAt.has(key)) { chAt.set(key, ch.length); ch.push([i, slot]); } return chAt.get(key)!; };
  /** a value on a target → the channels it sets. Said of both sides at once, it mirrors on the twin, as everything else does. */
  /** opacity is said as it is, and so is how much a limb reaches, and kept as the difference from how the part was drawn */
  const drawn = (i: number, slot: number) => (slot === 7 ? sorted[i].o ?? 1 : slot === SLOT.ik ? sorted[i].ik?.mix ?? 1 : 0);
  const spread = (target: string, prop: string, f: (channel: number, value: (v: Value) => number) => void) => { const all = targets(sorted, target); if (!all.length && isGaze(target, prop)) return f(channel(-1, -1 - inAt(`${target}.${prop}`)), Number); return each(target, prop, (i) => {
    const flip = all.includes(sorted[i].mirrored ?? '') && (prop === 'x' || prop === 'rot');
    if (prop === 'shape' || prop === 'fill' || prop === 'line') { for (const name of weights[i][prop]) f(channel(i, slotOf(i, `${prop}/${name}`)), (v) => { const [to, much] = partly(v); return to === name ? much : 0; }); return; }
    const slot = slotOf(i, prop);
    if (slot >= 0) f(channel(i, slot), (v) => (flip ? -Number(v) : Number(v) - drawn(i, slot)));
  }); };
  const easing = (e?: string): string | number[] | null => (!e || e === 'io' ? null : e.startsWith('b(') ? e.slice(2, -1).split(',').map(Number) : e);
  const poses = p.poses.map((s) => { const out: number[] = []; for (const q of s.set) spread(q.target, q.prop, (c, val) => out.push(c, val(q.value))); return out; });
  const clips: Doc['clips'] = p.clips.map((c) => {
    const k: Doc['clips'][0]['k'] = [];
    for (const t of c.tracks) spread(t.target, t.prop, (at, val) => { const keys = t.keys.map((q) => { const e = t.prop === 'z' ? 'hold' : easing(q.ease); return (e ? [q.t, val(q.v), e] : [q.t, val(q.v)]) as [number, number, (string | number[])?]; }); if (keys.length) k.push([at, keys]); });
    return { n: c.name, ms: c.ms, ...(c.loop ? { loop: 1 as const } : {}), k };
  });
  const mix = (m?: Mix): { mix?: MixDoc } => {
    if (!m) return {};
    const own: Record<number, [number, string | number[] | null, number]> = {};
    for (const x of m.parts ?? []) for (const id of targets(sorted, x.target)) ch.forEach(([i], c) => { if (i === index.get(id)) own[c] = [x.ms, easing(x.ease), x.after ?? 0]; });
    return { mix: [m.ms, easing(m.ease), ...(m.after || m.parts ? [m.after ?? 0] : []), ...(m.parts ? [own] : [])] as MixDoc };
  };
  const layers: Doc['layers'] = p.layers.filter((l) => l.states.length).map((l) => {
    const at = (n?: string) => l.states.findIndex((s) => s.name === n), known = (a: string[], b: { name: string }[]) => a.map((n) => b.findIndex((x) => x.name === n)).filter((i) => i >= 0);
    return {
      n: l.name,
      states: l.states.map((s) => { const c = known(s.play ?? [], p.clips); return { n: s.name, p: known(s.pose ?? [], p.poses), c, ms: Math.max(0, ...(c.some((i) => !p.clips[i].loop) ? c.filter((i) => !p.clips[i].loop) : c).map((i) => p.clips[i].ms)), ...(s.for ? { for: s.for } : {}), then: at(s.then), ...mix(s.mix), ...(s.emit ? { emit: s.emit } : {}) }; }),
      moves: l.moves.filter((m) => at(m.to) >= 0).map((m) => ({ ...(m.from ? { f: m.from.map(at).filter((i) => i >= 0) } : {}), to: at(m.to), w: m.when.map(test), ...mix(m.mix) })),
    };
  });

  const world = (i: number): M => { const x = sorted[i], up = x.parent === undefined ? -1 : index.get(x.parent)!; return up < 0 ? placed(x) : times(world(up), placed(x)); };
  const slots = new Set(ch.map(([i, s]) => `${i}.${s}`)), masks = new Set<number>(), cuts = new Set<number>();
  // only a character whose layers change places pays for working out their order
  const zs = ch.some(([i, s]) => i >= 0 && s === SLOT.z), flatAt = new Map(flat.map((x, i) => [x, i]));
  /** its line: its own, or the outline of what it is on. A finger gets a thinner one than a belly */
  const lineOf = (x: Part) => {
    if (x.line) return x.line.width ? x.line : undefined;
    if (!x.fill || !x.shape || x.shape.kind === 'text' || (x.shape.kind === 'hose' ? !x.shape.thick : isOpen(x.shape))) return undefined;
    let ink: Part['outline'];
    for (let up: Part | undefined = x; up; up = up.parent === undefined ? undefined : sorted[index.get(up.parent)!]) { if (up.mask) return undefined; ink ??= up.outline; }
    if (!ink?.width) return undefined;
    const b = x.shape.kind === 'hose' ? null : pathBounds(shapePath(x.shape)), small = b ? Math.min(b.x1 - b.x0, b.y1 - b.y0) : 99;
    return { color: ink.color, width: r2(ink.width * Math.min(1, Math.max(0.5, 0.4 + small / 80))) };
  };
  const boneAt = (id: string) => { const n = index.get(id) ?? -1, m = n < 0 ? null : world(n); return m && sorted[n].bone ? [m[4], m[5], m[0] * sorted[n].bone! + m[4], m[1] * sorted[n].bone! + m[5]] : null; };
  const parts: DocPart[] = sorted.map((x, i) => {
    const line = lineOf(x), s = x.shape, w = weights[i], q: DocPart = { id: x.id, p: x.parent === undefined ? -1 : index.get(x.parent)!, at: x.at, w: w.shape.length + w.fill.length + w.line.length };
    if (x.pivot && (x.pivot[0] || x.pivot[1])) q.pv = x.pivot;
    if (x.rot) q.rot = x.rot;
    if (x.s) q.s = x.s;
    if (x.o !== undefined) q.o = x.o;
    if (x.lift) q.lift = x.lift;
    const ref = (id?: string) => (id === '^' ? q.p : id ? index.get(id) ?? -1 : -1);
    let subs: number[][] | undefined;
    if (s?.kind === 'hose') { const to = ref(s.target); if (to >= 0) q.hose = [to, s.tx ?? 0, s.ty ?? 0, s.length ?? 90, s.side ?? 1, ...(s.thick || s.elbow ? [s.thick?.[0] ?? 0, s.thick?.[1] ?? 0, s.elbow ?? 0] : [])]; } else if (s) {
      const d = shapePath(s);
      if (w.shape.length) { q.v = matched([d, ...w.shape.map((n) => shapePath(x.variants![n]))]); subs = q.v[0]; } else { q.d = d; subs = cubics(d); }
      const pins = sorted.filter((y) => y.pin && y.parent === x.id);
      if (pins.length) { q.pins = pins.map((y) => y.at); q.v = pieces(q.v ?? [subs], q.pins).v; delete q.d; subs = q.v[0]; }
      const bones = x.skin?.bones.map(boneAt) ?? [];
      if (bones.length && !pins.length && bones.every((b) => b)) {
        const here = world(i), away = back(here), to = ([ax, ay, bx, by]: number[]) => [[ax, ay], [bx, by]].map(([a, b]) => [away[0] * a + away[2] * b + away[4], away[1] * a + away[3] * b + away[5]]), own = bones.map((b) => to(b!).flat()), hard = w.shape.length ? undefined : x.weights;
        // a share set by hand is of a point as it was drawn; the points put in between go from one to the next
        const evenly = (s: number[]) => { const o = [...s]; for (let e = 3; e < o.length; e += 6) if (o[e] === o[e - 2] && o[e + 1] === o[e - 1] && o[e + 2] === o[e + 4] && o[e + 3] === o[e + 5]) for (const c of [0, 1]) { const a = o[e - 2 + c], b = o[e + 4 + c]; o[e + c] = a + (b - a) / 3; o[e + 2 + c] = b - (b - a) / 3; } return o; };
        const cut = pieces((q.v ?? [subs]).map((v) => v.map(evenly)), own.flatMap(([ax, ay, bx, by]) => [[ax, ay], [bx, by]]), 10), auto = (a: number, b: number) => shares(a, b, own, x.skin!.blend ?? 1), whole = subs;
        let n = 0;
        q.sw = cut.v[0].map((s, k) => {
          const many = (whole[k].length - 3) / 6, first = n, said = (j: number) => { const g = hard?.[first + 1 + (whole[k][0] ? j % many : j)], sum = g?.reduce((a, b) => a + b, 0); return g && sum ? g.map((v) => v / sum) : undefined; };
          n += many + (whole[k][0] ? 0 : 1);
          return cut.from[k].map((f, j) => { const a = Math.floor(f), t = f - a, u = said(a), v = t ? said(a + 1) : u, at = (e: number) => auto(whole[k][1 + e * 6], whole[k][2 + e * 6]); if (!u && !v) return auto(s[1 + j * 6], s[2 + j * 6]); const c = u ?? at(a), e = v ?? at(a + 1); return c.map((g, y) => Math.round((g + (e[y] - g) * t) * 1000) / 1000); });
        });
        q.v = cut.v; delete q.d; subs = q.v[0];
        // how the shares change along the line, for a px of it
        q.sg = q.sw.map((w, k) => w.map((_, j) => {
          const last = w.length - 1, s = subs![k], a = j ? j - 1 : s[0] ? last - 1 : 0, b = j < last ? j + 1 : s[0] ? 1 : last, long = (e: number, f: number) => Math.hypot(s[1 + e * 6] - s[1 + f * 6], s[2 + e * 6] - s[2 + f * 6]), px = (j ? long(j, a) : s[0] ? long(last, a) : 0) + (j < last ? long(b, j) : s[0] ? long(1, 0) : 0);
          return w[a].map((v, c) => (px ? Math.round(((w[b][c] - v) / px) * 1e5) / 1e5 : 0));
        }));
        q.skin = x.skin!.bones.map((b) => [index.get(b)!, ...times(back(world(index.get(b)!)), here)]);
      }
      const b = pathBounds(d);
      if (b) q.box = [b.x0, b.y0, b.x1, b.y1].map(r2);
    }
    // what is on a skin goes with the skin under it
    const on = q.p >= 0 ? sorted[q.p] : undefined, under = on?.skin?.bones.map(boneAt);
    if (under?.every((b) => b)) { const m = world(q.p); q.held = shares(m[0] * x.at[0] + m[2] * x.at[1] + m[4], m[1] * x.at[0] + m[3] * x.at[1] + m[5], under as number[][], on!.skin!.blend ?? 1); }
    if (x.bone) q.bone = x.bone;
    if (x.pin && q.p >= 0) {
      q.pin = [sorted.filter((y) => y.pin && y.parent === x.parent).indexOf(x), ...back(placed(x))];
      const on = ref(x.on); if (on >= 0) q.on = [on, ...times(back(world(on)), world(q.p))];
      if (x.grab || x.tap) q.box = [-26, -26, 26, 26];     // somewhere to take hold of it
    }
    // what is not said is drawn grey, so it is seen; a line on its own has nothing in it
    const solid = !!s && (s.kind === 'hose' ? !!s.thick : !isOpen(s));
    if (s && (s.kind !== 'hose' || s.thick) && (x.fill || !line) && (solid || x.fill)) q.f = [color(x.fill ?? '#d9d9d9'), ...w.fill.map(color)];
    if (s && (line || (!x.fill && !solid && !x.line))) { q.l = [color(line?.color ?? '#24100a'), ...w.line.map(color)]; q.lw = line?.width ?? 6; if (x.cap) q.cap = x.cap; }
    const trims = slots.has(`${i}.9`) || x.drive?.some((d) => d.prop === 'trim') || x.move?.some((d) => d.prop === 'trim');
    if (x.dash) q.dash = x.dash.length % 2 ? [...x.dash, ...x.dash] : x.dash;
    if (trims) { q.trim = 1; q.len = r2(measure(subs ?? [])); }
    if (x.blend) q.blend = x.blend;
    if (ref(x.mask) >= 0) masks.add(q.mask = ref(x.mask));
    if (ref(x.cut) >= 0) cuts.add(q.cut = ref(x.cut));
    // a gradient cannot be mixed with anything, so what is one, or turns into one, is drawn over what it was
    const flat = (c: number) => typeof cols[c] === 'string', turns = (list: number[] | undefined, line: 0 | 1) => (list ?? []).flatMap((c, k) => (k && !(flat(list![0]) && flat(c)) ? [[k, line] as [number, 0 | 1]] : []));
    const ov = [...turns(q.f, 0), ...turns(q.l, 1)]; if (ov.length) q.ov = ov;
    if (zs) q.z = [x.z ?? 0, flatAt.get(x)!];
    if (x.sticker) q.st = [x.sticker.width, hex(x.sticker.color), ...(x.sticker.edge ? [hex(x.sticker.edge)] : [])] as DocPart['st'];
    if (x.look) q.look = x.look as number[];
    if (x.lag) q.lag = x.lag as number[];
    if (x.swing) q.swing = x.swing as number[];
    if (x.move?.length) q.move = x.move.map((m) => [slotOf(i, m.prop), m.amp, m.hz, m.phase ?? 0]).filter((m) => m[0] >= 0);
    if (x.limit?.length) q.limit = x.limit.map((m) => [slotOf(i, m.prop), m.min - drawn(i, slotOf(i, m.prop)), m.max - drawn(i, slotOf(i, m.prop))]).filter((m) => m[0] >= 0);
    const drives = (x.drive ?? []).map((m) => [inAt(m.input), slotOf(i, m.prop), m.values.map((v) => v - drawn(i, slotOf(i, m.prop)))] as [number, number, number[]]).filter((m) => m[0] >= 0 && m[1] >= 0);
    if (drives.length) q.drive = drives;
    if (x.blink && slotOf(i, x.blink.prop) >= 0) q.blink = [slotOf(i, x.blink.prop), x.blink.value - drawn(i, slotOf(i, x.blink.prop)), ...(x.blink.fill ? [slotOf(i, `fill/${x.blink.fill}`), 1] : [])];
    if (x.show) q.show = test(x.show);
    if (x.aim && ref(x.aim.part) >= 0) q.aim = [ref(x.aim.part), x.aim.amount];
    if (x.ik?.mix !== undefined) q.mix = x.ik.mix;
    for (const c of x.copy ?? []) { const slot = slotOf(i, c.prop); if (index.has(c.part) && slot >= 0 && slot < WEIGHTS) (q.copy ??= []).push([index.get(c.part)!, slot, c.amount]); }
    const chain = chains.get(x.id)?.filter((y) => index.has(y.id)), low = chain?.at(-1), hand = low?.ik ? ref(low.ik.part) : -1;
    if (chain && low && hand >= 0) {
      const pv = (y: Part) => y.pivot ?? [0, 0], next = chain[1], side = low.bone ? (next?.rot ? Math.sign(next.rot) : low.mirrored ? -1 : 1) * low.ik!.side : low.ik!.side;
      q.ik = [hand, ...pv(sorted[hand]), side, low.ik!.soft ?? 0, low.ik!.stretch ? 1 : 0];
      // from each joint to the next, and from the last to the tip: of a plain part that is its joint, seen from the other side
      q.chain = chain.map((y, k) => { const z = chain[k + 1], [a, b] = pv(y); return [index.get(y.id)!, ...(z ? [z.at[0] + pv(z)[0] - a, z.at[1] + pv(z)[1] - b] : y.bone ? [y.bone, 0] : [-2 * a, -2 * b]).map(r2)]; });
    }
    if (x.tap) q.tap = x.tap;
    if (x.grab) q.grab = x.grab;
    if (q.aim || q.swing) {
      // the way it points: from its pivot to the far side of what it is
      if (x.bone) { q.tip = [x.bone, 0]; return q; }
      const kid = sorted.find((y) => y.parent === x.id), b = q.box, pv = x.pivot ?? [0, 0], mid = b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : kid ? kid.at : [0, 40], v = [(mid[0] - pv[0]) * 2, (mid[1] - pv[1]) * 2];
      q.tip = Math.hypot(v[0], v[1]) < 4 ? [0, 40] : v.map(r2);
    }
    return q;
  });
  // eyes are what blinks, and what is on them: they look first, and everything else comes after
  const ofEye = (i: number): boolean => i >= 0 && (!!parts[i].blink || ofEye(parts[i].p));
  if (parts.some((q) => q.blink)) parts.forEach((q, i) => { if ((q.look || q.drive?.some((x) => x[0] < 2)) && !ofEye(i)) q.late = 1; });
  for (const i of cuts) if (parts[i].d) parts[i].c = cubics(parts[i].d!);
  for (const n of Object.keys(p.colors)) color(n);
  return {
    v: 1, n: p.name, w: p.size[0], h: p.size[1], ...(p.bg ? { bg: hex(p.bg) } : {}), cols, names, parts, tree, order, masks: [...masks], cuts: [...cuts], ...(zs ? { zs: 1 as const } : {}), ch, in: inputs, poses, clips, layers,
    ...(p.blink || p.parts.some((x) => x.blink) ? { blink: p.blink ?? { every: [2.4, 5] as [number, number], close: 70, open: 130, double: 0.15 } } : {}), blinkIn: inAt('blink'), ...(p.pointer ? { ptr: p.pointer } : {}),
  };
}
