import { prop, reduce } from '../export/lottie';
import type { PuppetFile } from './export';
import { writeZip } from '../export/zip';
import type { Input, Mix, Puppet, Test } from './doc';
import { cast, lengthOf, type Shot } from './frames';
import { set, start, tick, turned, type DocNode, type St } from './runtime';
import { cubics } from './shape';

/**
 * A puppet as Lottie: what a state does, written down frame by frame, for where nothing but
 * Lottie will play. Each part is a layer that only moves; one that changes shape carries its
 * points; a mask is a matte, and a group that is masked or blended is a composition of its own.
 */

const BLEND: Record<string, number> = { multiply: 1, screen: 2, overlay: 3, darken: 4, lighten: 5, 'color-dodge': 6, 'color-burn': 7, 'hard-light': 8, 'soft-light': 9, difference: 10, exclusion: 11, hue: 12, saturation: 13, color: 14, luminosity: 15 };
const r2 = (v: number) => Math.round(v * 100) / 100 || 0, still = (k: unknown) => ({ a: 0, k });
type Shot1 = { m: number[]; o: number[]; d: string; f: string | null; l: string | null; dash: number; trim: number; /** how much border */ st: number; /** how much of each thing it turns into */ ov: number[] };
type L = Record<string, unknown>;

const rgb = (c: string) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (m) { const [r, g, b, a = 1] = m[1].split(',').map(Number); return [r / 255, g / 255, b / 255, a]; } const h = c.length < 6 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1); return [0, 2, 4, 6].map((i) => (h.length > i ? parseInt(h.slice(i, i + 2), 16) / 255 : 1)); };
const c3 = (v: number) => Math.round(v * 1000) / 1000;

/** a straight run between two keys, said in fewer letters: a third of the file is this */
const small = (v: unknown) => JSON.stringify(v).replaceAll('"i":{"x":[1],"y":[1]},"o":{"x":[0],"y":[0]}', '"i":{"x":1,"y":1},"o":{"x":0,"y":0}');

/** What the shots look like, one after another in one composition: every part is a layer all the way through */
function bake(p: Puppet, shots: (Shot & { ms?: number; once?: boolean })[], fps: number, background?: string | null) {
  const d = cast(p, shots[0]), at: Shot1[][] = [], marks = shots.map((shot) => {
    const w = structuredClone(cast(p, shot)), ms = shot.ms ?? lengthOf(p, shot), n = Math.max(1, Math.round((ms / 1000) * fps)), first = w.layers[0]?.states.find((s) => s.n === shot.state) ?? w.layers[0]?.states[0], loop = !shot.ms && !shot.once && (!first || first.c.every((c) => w.clips[c].loop)), from = at.length;
    // a loop has to meet itself, so what sways by itself does so a whole number of times
    if (loop) { for (const q of w.parts) for (const m of q.move ?? []) m[2] = Math.max(1, Math.round((m[2] * ms) / 1000)) / (ms / 1000); delete w.blink; }
    const st: St = start(w, { state: shot.state, inputs: shot.inputs }), cues = [...(shot.cues ?? [])];
    // and what trails has already been round once
    if (loop) for (let t = 0; t < Math.max(ms, Math.ceil(1500 / ms) * ms) - 0.01; t += 1000 / 60) tick(w, st, 1000 / 60);
    for (let i = 0; i <= n; i++) {
      if (i) tick(w, st, 1000 / fps);
      while (cues[0] && cues[0].at <= (i * 1000) / fps) { const c = cues.shift()!; set(w, st, c.name, c.value); }
      at.push(w.parts.map((q, j) => ({ m: st.m[j].slice(), o: [st.o[j]], d: st.d[j], f: st.f[j], l: st.l[j], dash: -st.P[j][8], trim: Math.min(1, Math.max(0, st.P[j][9])), st: st.P[j][11], ov: (q.ov ?? []).map((_, k) => turned(w, st, j, k)) })));
    }
    if (loop) at[at.length - 1] = at[from];
    return { from, frames: n, loop };
  }), n = at.length - 1;

  const assets: L[] = [], inv = ([a, b, c, e, x, y]: number[]) => { const q = a * e - b * c; return [e / q, -b / q, -c / q, a / q, (c * y - e * x) / q, (b * x - a * y) / q]; }, mul = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  /** where a part is, seen from another: -1 is the canvas. While that one has no size there is no telling, and nothing to see */
  const from = (j: number, h: number): number[][] => { if (h < 0) return at.map((f) => f[j].m); const good = (m: number[]) => Math.abs(m[0] * m[3] - m[1] * m[2]) > 1e-3, rows = at.map((f) => (good(f[h].m) ? mul(inv(f[h].m), f[j].m) : null)); let last = rows.find((r) => r) ?? [1, 0, 0, 1, 0, 0]; return rows.map((r) => (last = r ?? last)); };
  const steady = (rows: number[][]) => rows.every((r) => r.every((v, i) => Math.abs(v - rows[0][i]) < (i < 4 ? 0.002 : 0.05)));
  // what moves by itself carries the rest: a part is keyed once, however many hang from it
  const moves = d.parts.map((q, j) => !steady(from(j, q.p))), hosts = d.parts.map((q) => { let h = q.p; while (h >= 0 && !moves[h]) h = d.parts[h].p; return h; });
  const place = (j: number, h = -1) => {
    let was = 0;
    const p2: number[][] = [], s: number[][] = [], r: number[][] = [], k: number[][] = [], rows = from(j, h), held = steady(rows);
    for (const row of held ? [rows[0]] : rows) {
      const [a, b, c, e, x, y] = row, sx = Math.hypot(a, b) || 1e-4, sy = (a * e - b * c) / sx, shear = (a * c + b * e) / sx;
      let rot = (Math.atan2(b, a) * 180) / Math.PI;
      while (rot - was > 180) rot -= 360; while (rot - was < -180) rot += 360;
      was = rot;
      p2.push([r2(x), r2(y)]); s.push([r2(sx * 100), r2(sy * 100)]); r.push([r2(rot)]);
      k.push([Math.abs(sy) < 1e-3 ? 0 : r2((-Math.atan(shear / sy) * 180) / Math.PI)]);
    }
    return { a: still([0, 0]), p: prop(p2, 0.15, 0), s: prop(s, 0.15, 0), r: prop(r, 0.08, 0), ...(k.some(([v]) => Math.abs(v) > 0.4) ? { sk: prop(k, 0.3, 0), sa: still(0) } : {}) };
  };
  const none = () => ({ a: still([0, 0]), p: still([0, 0]), s: still([100, 100]), r: still(0) });
  /** how much a part shows, itself and what it is on, up to the composition it is drawn in */
  const shown = (j: number, stop: number) => at.map((f) => { let o = 1; for (let i = j; i >= 0 && i !== stop; i = d.parts[i].p) o *= f[i].o[0]; return [r2(o * 100)]; });
  const seen = (o: number[][]) => o.some(([v]) => v > 0.5);

  // a tenth of a pixel is as fine as an outline that moves can be seen to be
  const bez = (path: string, r = r2) => cubics(path).map((s) => {
    const v: number[][] = [[s[1], s[2]]], i: number[][] = [[0, 0]], o: number[][] = [];
    for (let k = 3; k < s.length; k += 6) { const a = v[v.length - 1], e = [s[k + 4], s[k + 5]]; o.push([r(s[k] - a[0]), r(s[k + 1] - a[1])]); v.push(e); i.push([r(s[k + 2] - e[0]), r(s[k + 3] - e[1])]); }
    o.push([0, 0]);
    const last = v.length - 1;
    if (s[0] && last > 0 && Math.hypot(v[last][0] - v[0][0], v[last][1] - v[0][1]) < 0.05) { i[0] = i[last]; v.pop(); i.pop(); o.pop(); }
    return { c: !!s[0], v: v.map(([x, y]) => [r(x), r(y)]), i, o };
  });
  const outline = (j: number): L[] => {
    const all = at.map((f) => f[j].d), one = all.every((x) => x === all[0]), rows = one ? [bez(all[0])] : all.map((x) => bez(x, (v) => Math.round(v * 10) / 10 || 0));
    return rows[0].map((_, k) => {
      if (one) return { ty: 'sh', ks: still(rows[0][k]) };
      const flat = rows.map((r) => [...r[k].v, ...r[k].i, ...r[k].o].flat()), keep = flat.every((f) => f.length === flat[0].length) ? reduce(flat, 0.4) : flat.map((_, i) => i);
      return { ty: 'sh', ks: { a: 1, k: keep.map((i, m) => ({ t: i, s: [rows[i][k]], ...(m < keep.length - 1 ? { i: { x: 1, y: 1 }, o: { x: 0, y: 0 } } : {}) })) } };
    });
  };
  const paint = (j: number, which: 'f' | 'l', to?: number): L | null => {
    const one = to === undefined ? null : d.cols[to], cs = at.map((f) => (one === null ? f[j][which] : typeof one === 'string' ? one : `url(#${to})`)), g = /^url\(#(\d+)\)$/.exec(cs[0] ?? '');
    if (!cs[0] || cs[0] === 'none') return null;
    if (g) {
      const c = d.cols[+g[1]] as { a?: number; s: string[] }, b = d.parts[j].box ?? [-50, -50, 50, 50], w = b[2] - b[0], h = b[3] - b[1], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, a = ((c.a ?? 0) * Math.PI) / 180, vx = (Math.sin(a) * w) / 2, vy = (-Math.cos(a) * h) / 2, stops = c.s.map(rgb), pos = (i: number) => c3(i / Math.max(1, stops.length - 1));
      return { ty: which === 'f' ? 'gf' : 'gs', o: still(100), ...(which === 'f' ? { r: 1 } : {}), t: c.a === undefined ? 2 : 1, s: still(c.a === undefined ? [r2(cx), r2(cy)] : [r2(cx - vx), r2(cy - vy)]), e: still(c.a === undefined ? [r2(cx + (w + h) / 4), r2(cy)] : [r2(cx + vx), r2(cy + vy)]), g: { p: stops.length, k: still([...stops.flatMap((s, i) => [pos(i), c3(s[0]), c3(s[1]), c3(s[2])]), ...(stops.some((s) => s[3] < 1) ? stops.flatMap((s, i) => [pos(i), c3(s[3])]) : [])]) } };
    }
    const v = cs.map((c) => rgb(c ?? 'rgb(0,0,0)')), alpha = v.map((c) => [r2(c[3] * 100)]);
    return { ty: which === 'f' ? 'fl' : 'st', c: prop(v.map((c) => [c3(c[0]), c3(c[1]), c3(c[2]), 1]), 0.004, 0), o: prop(alpha, 0.5, 0), ...(which === 'f' ? { r: 1 } : {}) };
  };
  const cap = { butt: 1, round: 2, square: 3 } as Record<string, number>;
  const layer = (nm: string, ks: L, more: L): L => ({ ddd: 0, nm, sr: 1, ks, ao: 0, ip: 0, op: n, st: 0, bm: 0, ...more });
  const drawn = (j: number) => { const q = d.parts[j]; return q.d !== undefined || !!q.v || !!q.hose; };
  /** a part's own outline as a layer; `halo` is a border round it in one colour; `flat` for a matte */
  const shape = (j: number, stop: number, halo?: { w: number; c: string; by: number }, flat?: boolean, turn?: number): L[] => {
    const q = d.parts[j], much = (f: Shot1[]) => (halo ? (f[halo.by].st < 0.01 ? 0 : 1) : turn === undefined ? 1 : f[j].ov[turn]), o = flat ? at.map(() => [100]) : shown(j, stop).map(([v], i) => [r2(v * much(at[i]))]), ov = turn === undefined ? null : q.ov![turn];
    if (!drawn(j) || !seen(o) || (!q.f && !q.l && !flat)) return [];
    const it: L[] = [...outline(j)], ws = at.map((f) => [r2((q.lw ?? 0) + (halo ? halo.w * 2 * f[halo.by].st : 0))]), w = Math.max(...ws.map(([v]) => v)), solid = (c: string) => { const v = rgb(c); return { c: still([c3(v[0]), c3(v[1]), c3(v[2]), 1]), o: still(r2(v[3] * 100)) }; };
    const line = halo ? { ty: 'st', ...solid(halo.c) } : flat || ov?.[1] === 0 ? null : paint(j, 'l', ov ? q.l![ov[0]] : undefined), fill = halo ? (q.f ? { ty: 'fl', r: 1, ...solid(halo.c) } : null) : flat ? { ty: 'fl', r: 1, ...solid('#ffffff') } : ov?.[1] === 1 ? null : paint(j, 'f', ov ? q.f![ov[0]] : undefined);
    if (!halo && !flat && q.trim) { it.push({ ty: 'tm', s: still(0), e: prop(at.map((f) => [r2(f[j].trim * 100)]), 0.4, 0), o: still(0), m: 1 }); }
    if (line && w) it.push({ ...line, w: ws.every(([v]) => v === ws[0][0]) ? still(ws[0][0]) : prop(ws, 0.2, 0), lc: halo ? 2 : cap[q.cap ?? 'round'], lj: 2, ...(!halo && q.dash ? { d: [...q.dash.map((v, i) => ({ n: i % 2 ? 'g' : 'd', nm: `dash${i}`, v: still(v) })), { n: 'o', nm: 'offset', v: prop(at.map((f) => [r2(f[j].dash)]), 0.3, 0) }] } : {}) });
    if (fill) it.push(fill);
    it.push({ ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) });
    return [layer(q.id, { o: prop(o, 0.4, 0) }, { ty: 4, of: j, shapes: [{ ty: 'gr', nm: q.id, it }] })];
  };
  const comp = (nm: string, layers: L[], o: L): L => { const id = `c${assets.length}`; assets.push({ id, layers: number(layers) }); return layer(nm, { ...none(), o }, { ty: 0, refId: id, w: d.w, h: d.h }); };
  /** the layers of one composition: numbered, and each hung from what moves it. Something that carries only one layer is not worth a layer of its own */
  const number = (list: L[]) => {
    const up = (j: number) => (moves[j] ? j : hosts[j]), carried = new Map<number, Set<number | string>>(), hang = (h: number, who: number | string) => { if (h < 0) return; const has = carried.get(h); if (has) { has.add(who); return; } carried.set(h, new Set([who])); hang(hosts[h], h); };
    list.forEach((l, i) => { if (l.of !== undefined) hang(up(l.of as number), `l${i}`); });
    const kept = (h: number): number => (h < 0 || carried.get(h)!.size > 1 ? h : kept(hosts[h])), nulls = [...carried.keys()].filter((h) => kept(h) === h), ind = (h: number) => (h < 0 ? {} : { parent: list.length + nulls.indexOf(h) + 1 });
    return [...list.map((l, i) => { if (l.of === undefined) return { ind: i + 1, ...l }; const { of, ...rest } = l, h = kept(up(of as number)); return { ind: i + 1, ...ind(h), ...rest, ks: { ...place(of as number, h), ...(l.ks as L) } }; }),
      ...nulls.map((h, i) => { const on = kept(hosts[h]); return { ind: list.length + i + 1, ...ind(on), ...layer(d.parts[h].id, { ...place(h, on), o: still(0) }, { ty: 3 }) }; })];
  };
  const under = (nd: DocNode, top?: boolean): number[] => (d.parts[nd[0]].mask !== undefined && d.parts[nd[0]].mask! >= 0 && !top ? [] : [...nd[1].flatMap((x) => under(x)), ...(drawn(nd[0]) ? [nd[0]] : []), ...nd[2].flatMap((x) => under(x))]);
  /** everything a part draws, the back of it first */
  const node = (nd: DocNode, stop: number): L[] => {
    const j = nd[0], q = d.parts[j], apart = (q.mask ?? -1) >= 0 || (q.cut ?? -1) >= 0 || !!q.blend, inner = apart ? j : stop;
    if (!seen(shown(j, stop))) return [];
    const all: L[] = [];
    if (q.st) {
      const [w, c, edge] = q.st, list = under(nd, true);
      if (edge) { const v = rgb(edge), solid = `rgb(${v.slice(0, 3).map((x) => Math.round(x * 255)).join(',')})`, sh = comp(`${q.id} shadow`, list.flatMap((i) => shape(i, inner, { w: w + 1, c: solid, by: j })).reverse(), still(r2(v[3] * 100))); (sh.ks as L).p = still([0, r2(w * 0.55)]); all.push(sh); }
      all.push(...list.flatMap((i) => shape(i, inner, { w, c, by: j })));
    }
    all.push(...nd[1].flatMap((x) => node(x, inner)), ...shape(j, inner), ...(q.ov ?? []).flatMap((_, k) => shape(j, inner, undefined, undefined, k)), ...nd[2].flatMap((x) => node(x, inner)));
    if (!apart || !all.length) return all;
    const o = prop(shown(j, stop), 0.4, 0) as L, one = all.length === 1 ? { ...all[0], ks: { ...(all[0].ks as L), o } } : comp(q.id, [...all].reverse(), o);
    if (q.blend) one.bm = BLEND[q.blend] ?? 0;
    const gate = (by: number, tt: number, it: L): L[] => { const m = shape(by, -1, undefined, true)[0]; return m ? [{ ...it, tt }, { ...m, nm: `${q.id} mask`, td: 1 }] : [it]; };
    if ((q.mask ?? -1) >= 0 && (q.cut ?? -1) >= 0) return gate(q.cut!, 2, comp(`${q.id} in`, gate(q.mask!, 1, one).reverse(), still(100)));
    return (q.mask ?? -1) >= 0 ? gate(q.mask!, 1, one) : (q.cut ?? -1) >= 0 ? gate(q.cut!, 2, one) : [one];
  };
  const layers = d.tree.flatMap((nd) => node(nd, -1)).reverse(), bg = background === undefined ? d.bg : background;
  if (bg) layers.push(layer('background', { ...none(), o: still(100) }, { ty: 1, sw: d.w, sh: d.h, sc: bg }));
  const lost = [
    ...(d.zs ? ['A Lottie layer keeps its place, so what goes behind or in front on the way (z in a pose or a clip) stays where it was drawn. Draw it twice and fade between them, or use a live format.'] : []),
  ];
  return { d, marks, lost, json: { v: '5.9.0', fr: fps, ip: 0, op: n, w: d.w, h: d.h, nm: p.name, ddd: 0, assets, layers: number(layers) } as L };
}

const fileName = (p: Puppet) => p.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'mascot';

export function toLottie(p: Puppet, shot: Shot & { ms?: number; fps?: number; background?: string | null }): PuppetFile {
  const { d, json, lost } = bake(p, [shot], shot.fps ?? 60, shot.background);
  return { filename: `${fileName(p)}${shot.state ? `-${shot.state}` : shot.clip ? `-${shot.clip}` : ''}.json`, text: small(json), warnings: [...lost, ...(p.inputs.length || d.parts.some((q) => q.look) ? ['It plays what it does in this state. Gaze, taps and inputs need one of the live formats.'] : [])] };
}

const OPS: Record<Test['op'], string> = { '=': 'Equal', '!=': 'NotEqual', '>': 'GreaterThan', '<': 'LessThan', '>=': 'GreaterThanOrEqual', '<=': 'LessThanOrEqual' };
/**
 * Every state of its first layer in one composition, and what takes it from one to another as
 * dotLottie's own state machine, for apps that already play .lottie files. The names are its
 * engine's: one it does not know and the whole machine is silently left out.
 */
export async function toDotLottie(p: Puppet, o: { fps?: number; background?: string | null } = {}): Promise<{ filename: string; blob: Blob; warnings: string[] }> {
  const main = p.layers[0], states = main?.states ?? [], warnings: string[] = [], fps = o.fps ?? 60;
  if (!states.length) throw new Error(`${p.name} has no states yet, and a .lottie is made of them.`);
  const { d, marks, json, lost } = bake(p, states.map((s) => ({ state: s.name, once: !!s.then })), fps, o.background), own = ['hover', 'press'].filter((n) => d.in.some((i) => i.n === n) && !p.inputs.some((i) => i.name === n)), can: Exclude<Input, { type: 'xy' }>[] = [...p.inputs.filter((i): i is Exclude<Input, { type: 'xy' }> => i.type !== 'xy'), ...own.map((name) => ({ name, type: 'boolean' as const, value: false }))], kind = (name: string) => can.find((i) => i.name === name)?.type;
  json.markers = states.map((s, i) => ({ cm: s.name, tm: marks[i].from, dr: marks[i].frames }));
  const go = (toState: string, guards: L[], mix?: Mix): L => { const ms = mix?.ms ?? states.find((s) => s.name === toState)?.mix?.ms ?? 220; return ms ? { type: 'Tweened', toState, guards, duration: ms / 1000, easing: [0.42, 0, 0.58, 1] } : { type: 'Transition', toState, guards }; };
  const guard = (t: Test): L => (kind(t.input) === 'trigger' ? { type: 'Event', inputName: t.input } : { type: { boolean: 'Boolean', number: 'Numeric', choice: 'String' }[kind(t.input) as 'boolean'], inputName: t.input, conditionType: OPS[t.op], compareTo: t.value });
  const usable = main.moves.filter((m) => m.when.every((t) => kind(t.input))), taps = [...new Set(p.parts.flatMap((q) => (q.tap && kind(q.tap) === 'trigger' ? [q.tap] : [])))];
  const machine = {
    initial: states[0].name,
    inputs: [...can.map((i) => (i.type === 'trigger' ? { type: 'Event', name: i.name } : { type: { boolean: 'Boolean', number: 'Numeric', choice: 'String' }[i.type], name: i.name, value: i.value })), ...(states.some((s) => s.then) ? [{ type: 'Event', name: 'finished' }] : [])],
    states: states.map((s, i) => ({ type: 'PlaybackState', name: s.name, animation: 'character', segment: s.name, autoplay: true, loop: marks[i].loop, transitions: [...usable.filter((m) => m.to !== s.name && (!m.from || m.from.includes(s.name))).map((m) => go(m.to, m.when.map(guard), m.mix)), ...(s.then ? [go(s.then, [{ type: 'Event', inputName: 'finished' }])] : [])] })),
    interactions: [...own.flatMap((inputName) => (inputName === 'hover' ? ['PointerEnter', 'PointerExit'] : ['PointerDown', 'PointerUp']).map((type, i) => ({ type, actions: [{ type: 'SetBoolean', inputName, value: !i }] }))), ...taps.map((inputName) => ({ type: 'PointerDown', ...(taps.length > 1 ? { layerName: p.parts.find((q) => q.tap === inputName)!.id } : {}), actions: [{ type: 'Fire', inputName }] })), ...states.filter((s) => s.then).map((s) => ({ type: 'OnComplete', stateName: s.name, actions: [{ type: 'Fire', inputName: 'finished' }] }))],
  };
  warnings.push(...lost);
  if (main.moves.some((m) => m.mix?.parts) || states.some((s) => s.mix?.parts)) warnings.push('Every part takes the same time from one state to another here: mix.part= is for the live formats.');
  if (p.layers.length > 1) warnings.push(`Only the layer "${main.name}" is in it: a .lottie is in one state at a time. What has to be there with it goes into that layer's own clips.`);
  if (d.parts.some((q) => q.look) || p.inputs.length > can.length - own.length) warnings.push('It does not follow the pointer. That needs one of the live formats.');
  const bytes = (v: unknown) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v)) as Uint8Array<ArrayBuffer>;
  return { filename: `${fileName(p)}.lottie`, warnings, blob: await writeZip([
    { name: 'manifest.json', data: bytes({ version: '2', generator: 'Blooby', description: 'Made with Blooby', initial: { animation: 'character', stateMachine: 'states' }, animations: [{ id: 'character' }], stateMachines: [{ id: 'states', name: `${p.name} states` }] }) },
    { name: 'a/character.json', data: bytes(small(json)) }, { name: 's/states.json', data: bytes(machine) },
  ]) };
}
