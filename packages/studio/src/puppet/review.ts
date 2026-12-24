import { pathBounds } from '../core/path';
import { compile } from './compile';
import { NUMERIC, targets, type Puppet } from './doc';
import { watch } from './frames';
import { go, start, tick, type Doc, type St } from './runtime';

/** What a person would notice looking at it, in words: so it can be checked without a picture. */

const corners = (b: number[]) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
/** where a part is on the stage: [left, top, right, bottom] */
export function boxOf(d: Doc, st: St, i: number): number[] | null {
  const q = d.parts[i], m = st.m[i], b = st.box[i] ?? q.box ?? (q.hose ? (() => { const x = pathBounds(st.d[i]); return x && [x.x0, x.y0, x.x1, x.y1]; })() : null);
  if (!b) return null;
  const w = ((q.lw ?? 0) / 2), at = corners([b[0] - w, b[1] - w, b[2] + w, b[3] + w]).map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
/** a part with everything on it */
export function groupBox(d: Doc, st: St, i: number): number[] | null {
  const on = (j: number): boolean => { for (let k = j; k >= 0; k = d.parts[k].p) if (k === i) return true; return false; };
  const all = d.parts.flatMap((_, j) => (on(j) && st.o[j] > 0 ? [boxOf(d, st, j)] : [])).filter((b): b is number[] => !!b);
  return all.length ? [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))] : null;
}

/** px between the tip of reaching bones and what they reach for, unless they were let go of it */
const gapOf = (d: Doc, st: St, [to, tx, ty]: number[], chain: number[][]) => { const [low, bx, by] = chain.at(-1)!, T = st.m[to], m = st.m[low], q = d.parts[low], pv = q.pv ?? [0, 0], x = pv[0] + bx, y = pv[1] + by; return (q.mix ?? 1) + st.P[low][13] < 0.99 ? 0 : Math.hypot(m[0] * x + m[2] * y + m[4] - T[0] * tx - T[2] * ty - T[4], m[1] * x + m[3] * y + m[5] - T[1] * tx - T[3] * ty - T[5]); };

/** px a hose is pulled past its own length: a little is rubber, a lot is a stick */
const stretchOf = (st: St, i: number, [to, tx, ty, length]: number[]) => { const T = st.m[to], m = st.m[i], x = T[0] * tx + T[2] * ty + T[4] - m[4], y = T[1] * tx + T[3] * ty + T[5] - m[5]; return Math.hypot(x, y) / Math.max(0.01, Math.hypot(m[0], m[1])) - length; };

/** Every way from one state to another, played at 60 a second: what is somewhere else from one picture to the next, with nothing like it before or after */
function jumps(d: Doc, p: Puppet): string[] {
  const worst = new Map<number, [number, string]>();
  for (const l of p.layers) for (const [from, to] of [...new Set(l.moves.flatMap((m) => (m.from ?? l.states.map((s) => s.name)).filter((f) => f !== m.to).map((f) => `${f} ${m.to}`)))].slice(0, 30).map((x) => x.split(' '))) {
    const st = start(d, { state: from }), film: (number[] | null)[][] = [], see = () => film.push(st.m.map((m, i) => (st.a[i] > 0.15 ? [m[4], m[5]] : null)));
    for (let k = 0; k < 40; k++) tick(d, st, 1000 / 60);
    see(); go(d, st, to);
    // twice as often as it is shown: a quick move is in both halves of a frame, a jump is in one
    for (let k = 0; k < 120; k++) { tick(d, st, 1000 / 120); see(); }
    const step = (k: number, i: number) => { const a = film[k - 1]?.[i], b = film[k]?.[i]; return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
    for (let k = 1; k < film.length; k++) d.parts.forEach((_, i) => { const px = step(k, i); if (px > Math.max(d.w, d.h) * 0.03 && px > 5 * Math.max(step(k - 1, i), step(k + 1, i)) && px > (worst.get(i)?.[0] ?? 0)) worst.set(i, [px, `${from} to ${to}, ${Math.round((k * 1000) / 120)}ms in`]); });
  }
  const top = [...worst].filter(([i]) => !worst.has(d.parts[i].p)).slice(0, 4);
  return top.length ? [`it jumps: ${top.map(([i, [px, when]]) => `${d.parts[i].id} by ${Math.round(px)}px in one frame (${when})`).join(', ')}. Give that state mix=200, or its clip a key to come from.`] : [];
}

export function review(p: Puppet): string[] {
  const out: string[] = [], d = compile(p), states = p.layers.flatMap((l) => l.states.map((s) => ({ l, s })));
  for (const c of p.clips) {
    for (const t of c.tracks) {
      const a = t.keys[0], b = t.keys.at(-1);
      if (!a || !b) continue;
      // what is not there when the loop comes round can be anywhere
      const seen = c.tracks.find((x) => x.target === t.target && x.prop === 'o')?.keys, gone = !!seen && Number(seen[0]?.v) === 0 && Number(seen.at(-1)?.v) === 0;
      const round = t.prop === 'rot' ? 360 : t.target === 'turn' ? 4 : 0, back = a.v === b.v || (round && (Number(b.v) - Number(a.v)) % round === 0);
      if (c.loop && !gone && (!back || b.t < c.ms || a.t > 0)) out.push(`clip ${c.name}: ${t.target}.${t.prop} starts at ${a.v} (${a.t}ms) and ends at ${b.v} (${b.t}ms of ${c.ms}), so the loop jumps. Begin and end on the same value.`);
      if (b.t > c.ms) out.push(`clip ${c.name}: ${t.target}.${t.prop} has a key at ${b.t}ms, after the clip ends at ${c.ms}.`);
    }
    if (!states.some(({ s }) => s.play?.includes(c.name))) out.push(`clip ${c.name} is never played. Add play=${c.name} to a state.`);
  }
  for (const x of p.poses) if (!states.some(({ s }) => s.pose?.includes(x.name))) out.push(`pose ${x.name} is never used. Add pose=${x.name} to a state.`);
  for (const { l, s } of states) if (s !== l.states[0] && !l.moves.some((m) => m.to === s.name) && !l.states.some((x) => x.then === s.name)) out.push(`nothing leads to the state ${s.name}. Add: on <input> -> ${s.name}`);
  for (const i of p.inputs) if (i.name !== 'look' && i.name !== 'turn' && !p.layers.some((l) => l.moves.some((m) => m.when.some((w) => w.input === i.name))) && !p.parts.some((x) => x.drive?.some((q) => q.input.split('.')[0] === i.name) || x.show?.input === i.name)) out.push(`input ${i.name} does nothing yet: use it in on … ->, drive= or show=.`);
  // a handle that points back the way the line came makes a spike there
  for (const x of p.parts) for (const [v, s] of [['', x.shape] as const, ...Object.entries(x.variants ?? {})]) for (let i = 0; s?.kind === 'pen' && s.nodes && i < s.nodes.length; i++) {
    const n = s.nodes, q = n[i], a = n[(i + n.length - 1) % n.length], b = n[(i + 1) % n.length], [ox, oy] = q.out ?? [0, 0], on = ox * (b.x - q.x) + oy * (b.y - q.y), from = ox * (q.x - a.x) + oy * (q.y - a.y);
    if (q.smooth && on < 0 && from < 0 && !(s.open && (i === 0 || i === n.length - 1))) out.push(`${x.id}${v && `/${v}`}: the handle at ${q.x},${q.y} points back the way the line came, which makes a spike. Write it as ${q.x},${q.y}~${-ox},${-oy}.`);
  }
  for (const x of p.poses) for (const q of x.set) if (q.prop === 'o' && Number(q.value) === 0 && /^eye/i.test(q.target) && x.set.some((y) => y !== q && y.prop === 'o' && Number(y.value) === 1 && /shut|lid|joy|happy|closed/i.test(y.target))) out.push(`pose ${x.name}: ${q.target} fades out while a line fades in over it, and that shows. Let the eye itself curve shut: eyeL/happy arc 36x-17 thick=7 after the eye, then eye*.shape=happy.`);
  // a pin inside its shape is a bone and one on the edge a handle; one outside pulls at the nearest corner, and pinches it
  for (const [n, q] of d.parts.entries()) if (q.pins && q.v) {
    const edge = q.v[0].map((s) => Array.from({ length: (s.length - 3) / 6 }, (_, i) => Array.from({ length: 8 }, (_, j) => { const t = j / 8, u = 1 - t, at = (k: number) => u * u * u * s[1 + i * 6 + k] + 3 * u * u * t * s[3 + i * 6 + k] + 3 * u * t * t * s[5 + i * 6 + k] + t * t * t * s[7 + i * 6 + k]; return [at(0), at(1)]; })).flat());
    const own = d.parts.filter((x) => x.pin && x.p === n), inside = ([x, y]: number[]) => edge.reduce((k, e) => k + e.filter(([ax, ay], i) => { const [bx, by] = e[(i + 1) % e.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax; }).length, 0) % 2 === 1;
    for (const x of own) { const [far, a, b] = edge.flat().map(([a, b]) => [Math.hypot(a - x.at[0], b - x.at[1]), a, b]).sort((a, b) => a[0] - b[0])[0]; if (far > 14 && !inside(x.at)) out.push(`the pin ${x.id} is ${Math.round(far)}px outside ${q.id}, so it pinches it. The nearest point of its outline is at=${Math.round(a)},${Math.round(b)}.`); }
    if (own.every((x) => x.on) && (q.look || q.lag || q.swing || q.move || d.ch.some(([i, s]) => i === n && s < 7))) out.push(`${q.id} is told to move, but every one of its pins is held to another part (on=), so its outline stays. Leave on= out on at least one pin.`);
  }
  if (!states.length && p.parts.length) out.push('there is no state, so nothing can change. Add: state idle');
  // now run it
  const slack = new Map<number, number>(), outside = new Map<number, [number, string]>(), short = new Map<number, [number, string]>(), seen = new Set<number>(), names = states.length ? states.map(({ s }) => s.name) : [undefined];
  for (const state of names) {
    // to the end of what it plays: a long scene can go wrong late
    const plays = states.find(({ s }) => s.name === state)?.s.play ?? [], long = Math.min(12000, Math.max(1800, ...p.clips.filter((c) => plays.includes(c.name)).map((c) => c.ms))), times = Array.from({ length: Math.ceil(long / 60) + 1 }, (_, i) => i * 60);
    const film = watch(d, { state }, times, (st) => ({ far: d.parts.map((q, i) => (q.hose ? stretchOf(st, i, q.hose) + q.hose[3] : 0)), m: st.m.map((m) => m.join()), box: d.parts.map((_, i) => (st.o[i] > 0.02 ? boxOf(d, st, i) : null)), gap: d.parts.map((q, i) => (q.ik ? gapOf(d, st, q.ik, q.chain!) : q.hose && stretchOf(st, i, q.hose) > q.hose[3] * 0.3 ? stretchOf(st, i, q.hose) : 0)) }));
    // an arm that is much longer than it needs while nothing happens looks endless once it stretches out
    if (state === names[0]) d.parts.forEach((q, i) => { if (q.hose && Math.abs(q.hose[4]) > 1) { const far = Math.max(...film.map((f) => f.far[i])); if (far < q.hose[3] * 0.76) slack.set(i, Math.round(far / 0.9)); } });
    film.forEach((f, k) => f.gap.forEach((g, i) => { if (g > 10 && g > (short.get(i)?.[0] ?? 0)) short.set(i, [Math.round(g), `${state ?? 'rest'} at ${times[k]}ms`]); }));
    film.forEach((f, k) => f.box.forEach((b, i) => {
      if (!b) return;
      seen.add(i);
      if (d.parts[i].mask !== undefined) return;
      const past = Math.round(Math.max(-b[0], -b[1], b[2] - d.w));     // the bottom is where a bust is meant to be cut
      if (past > 4 && past > (outside.get(i)?.[0] ?? 0)) outside.set(i, [past, `${state ?? 'rest'} at ${times[k]}ms`]);
    }));
    if (states.length && new Set(film.map((f) => f.m.join())).size < 3) out.push(`the state ${state} stands perfectly still. Give a part move=y,3,.4, or play a looping clip.`);
  }
  for (const x of jumps(d, p)) out.push(x);
  for (const [i, [px, when]] of short) { const q = d.parts[i], to = d.parts[(q.ik ?? q.hose)![0]].id; out.push(`${q.id} is ${px}px too short to reach ${to} (${when}). ${q.ik ? 'Make its bones longer' : 'Give it more length'}, or bring ${to} nearer.`); }
  for (const [i, fits] of slack) out.push(`${d.parts[i].id} is ${d.parts[i].hose![3]} long, and at rest its hand is never more than ${Math.round(fits * 0.9)} away: it looks endless once it stretches out. length=${fits} fits. If the hand does not get where it should, bring that nearer.`);
  if (outside.size) out.push(`cut off by the edge of the ${d.w}x${d.h} canvas: ${[...outside].sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([i, [px, when]]) => `${d.parts[i].id} by ${px}px (${when})`).join(', ')}.`);
  const never = d.parts.map((q, i) => ({ q, i })).filter(({ q, i }) => (q.d !== undefined || q.v) && !seen.has(i) && !q.show && !(q.p >= 0 && d.parts[q.p].show) && !q.drive?.some((x) => x[1] === 7));
  if (never.length) out.push(`never seen in any state: ${never.map(({ q }) => q.id).join(', ')}. A pose can show them: part.o=1.`);
  // a coin or a loader has no eyes to blink
  const alive = d.parts.some((q) => /eye|pupil|face|head/i.test(q.id));
  if (alive && !d.parts.some((q) => q.blink)) out.push('nothing blinks. Use eyes or dots, or give the eye a shape /shut and blink=shut.');
  if (alive && !d.parts.some((q) => q.look)) out.push('nothing follows the gaze. Put look=6,4 on the face and look=12,9 on the pupils.');
  // a line "// fine: cut off" at the top of the file says that is how it is meant to be
  const fine = [...(p.about ?? '').matchAll(/^fine:\s*(.+)$/gm)].map((m) => m[1].trim().toLowerCase());
  return out.filter((x) => !fine.some((f) => x.toLowerCase().includes(f)));
}

/** Numbers instead of pictures: where parts are, moment by moment. */
export function values(d: Doc, st: St, ids: string[]): string {
  return targets(d.parts, ids.join('+')).map((id) => {
    const i = d.parts.findIndex((q) => q.id === id), P = st.P[i], b = boxOf(d, st, i), names = NUMERIC.filter((n) => n !== 'blink'), rest = (n: string) => (['x', 'y', 'rot', 'dash', 'o'].includes(n) ? 0 : 1);
    const slot = ['x', 'y', 'rot', 's', 'sx', 'sy', 'q', 'o', 'dash', 'trim'], own = names.flatMap((n) => { const v = P[slot.indexOf(n)]; return Math.abs(v - rest(n)) > 0.004 ? [`${n} ${Math.round(v * 100) / 100}`] : []; });
    return `${id}: ${b ? `box ${b.map(Math.round).join(' ')}` : `at ${Math.round(st.m[i][4])} ${Math.round(st.m[i][5])}`}${own.length ? `; ${own.join(', ')}` : ''}${st.o[i] <= 0 ? '; hidden' : ''}`;
  }).join('\n');
}
