import { fontData, glyphOutline, metricsFor } from '../core/fonts';
import { placeGlyphs } from '../core/text';
import type { FontRef } from '../core/types';
import { mapPath, pathBounds, pathToBezier, splitSubpaths } from '../core/path';
import { limb, pathOf } from './runtime';

/**
 * Shapes as numbers you can tune, in px, centred on the layer's own origin.
 *
 * Everything with corners is a list of nodes first — a rectangle is four, a star is 2n, a pen
 * path is whatever was drawn — and one function turns nodes into an outline. So a corner radius
 * means the same thing on all of them, any shape can be opened up and edited by its points,
 * and `taper`, `bend` and `lean` work on every one.
 */

export interface Node {
  x: number; y: number;
  /** corner radius, px. Only where both sides are straight. */
  r?: number;
  /** a point the curve flows through; `in`/`out` are its handles, or it finds its own */
  smooth?: boolean;
  in?: [number, number]; out?: [number, number];
}

export type ShapeKind =
  | 'ellipse' | 'rect' | 'poly' | 'star' | 'flower' | 'squircle' | 'blob' | 'drop' | 'heart'
  | 'arc' | 'wave' | 'line' | 'text' | 'pen' | 'path' | 'hose';

export interface Shape {
  kind: ShapeKind;
  w: number; h: number;
  /** corner radius: one, or one per corner (a rect: from top left, clockwise; a star: tips, dips) */
  r?: number[];
  /** 0–1: how gradually a corner starts to turn, as in an app icon */
  smooth?: number;
  /** points, petals, sides, waves */
  n?: number;
  /** how far in the dips go, 0–1 */
  depth?: number;
  /** an ellipse: the part of it drawn, in degrees from the top, and the hole in it, 0–1 */
  from?: number; to?: number; hole?: number;
  /** a blob's: how uneven, and which one */
  wobble?: number; seed?: number;
  // on any shape
  taper?: number; bend?: number; lean?: number; flip?: boolean;
  nodes?: Node[]; open?: boolean;
  d?: string;
  /** text: what it says (\n is a new line), in which typeface. Its h is the size of the letters, w/h how wide they are drawn */
  words?: string; font?: string; weight?: number; gap?: number;
  /** a hose: the part it reaches to, the point on it, how long it is, and which way it bends */
  target?: string; tx?: number; ty?: number; length?: number; side?: number;
  /** how thick it is where it starts and where it ends (then it has a fill, not a line), and 0–1 how much it turns at the elbow */
  thick?: [number, number]; elbow?: number;
}

/** What each shape can be tuned by — the inspector's rows, the parser's keys and the docs. */
export const SHAPES: Record<ShapeKind, { label: string; params: (keyof Shape)[]; help: string; w?: number; h?: number; init?: Partial<Shape> }> = {
  ellipse: { label: 'Ellipse', params: ['from', 'to', 'hole'], help: 'a circle or oval; from/to draw part of it, hole opens the middle' },
  rect: { label: 'Rectangle', params: ['r', 'smooth'], help: 'r=12, or r=12,12,40,40 for each corner from top left' },
  poly: { label: 'Polygon', params: ['n', 'r', 'smooth'], help: 'n sides', init: { n: 6, r: [10] } },
  star: { label: 'Star', params: ['n', 'depth', 'r'], help: 'n points, depth of the dips, r=tips,dips', init: { n: 5, depth: 0.45, r: [6, 4] } },
  flower: { label: 'Flower', params: ['n', 'depth'], help: 'a circle with n soft petals', init: { n: 8, depth: 0.16 } },
  squircle: { label: 'Squircle', params: ['n'], help: 'between a circle (n=2) and a square (n=8)', init: { n: 4 } },
  blob: { label: 'Blob', params: ['n', 'wobble', 'seed'], help: 'an uneven circle; seed picks which', init: { n: 7, wobble: 0.12, seed: 1 } },
  drop: { label: 'Drop', params: ['r', 'depth'], help: 'a teardrop, point up; r rounds the point', init: { r: [8], depth: 0.5 } },
  heart: { label: 'Heart', params: ['depth'], help: 'depth of the notch', init: { depth: 0.28 } },
  arc: { label: 'Arc', params: [], help: 'an open curve WxH: H is how far it sags (a smile), negative arches. thick=7 makes it an outline with a fill, which another shape can turn into (an eye that shuts)', w: 60, h: 18 },
  wave: { label: 'Wave', params: ['n'], help: 'an open wavy line with n humps', w: 90, h: 16, init: { n: 3 } },
  line: { label: 'Line', params: [], help: 'from top left to bottom right of WxH', w: 80, h: 0 },
  text: { label: 'Words', params: ['weight', 'gap'], help: '"Hi!" 48 font="Baloo 2" weight=700 gap=px: words 48px tall in any Google font, drawn as outlines, so no app needs the font. \\n is a new line', init: { words: 'Hi!', weight: 600 } },
  pen: { label: 'Pen', params: ['nodes', 'open'], help: 'your own points: x,y a corner · x,y:12 a corner of radius 12 · x,y~ a smooth point · x,y~hx,hy its handle' },
  path: { label: 'Path', params: ['d'], help: 'SVG path data in px from the middle' },
  hose: { label: 'Hose', params: ['target', 'length', 'side', 'elbow'], help: 'a soft arm or leg from here to another part, always the same length. thick=34,24 is how thick at each end, with a fill; elbow=0..1 how much it turns in the middle; side=-1 bends the other way, side=2 like a left arm (elbow out while it hangs, down when the hand is up), -2 a right one', init: { length: 90, side: 1 } },
};

const f = (v: number) => String(Math.round(v * 100) / 100 || 0);
const P = (x: number, y: number) => `${f(x)} ${f(y)}`;
const sub = (a: Node, b: Node): [number, number] => [a.x - b.x, a.y - b.y];

/** A node's two handles. A smooth one with none of its own takes a sixth of the way between its neighbours. */
export function handles(nodes: Node[], i: number, closed = true): { in: [number, number]; out: [number, number] } {
  const n = nodes.length, p = nodes[i], one = (way: 1 | -1): [number, number] => {
    const own = way > 0 ? p.out : p.in, other = way > 0 ? p.in : p.out;
    if (own) return own;
    if (other && p.smooth) return [-other[0], -other[1]];
    if (!p.smooth || (!closed && (i === 0 || i === n - 1))) return [0, 0];
    const [dx, dy] = sub(nodes[(i + 1) % n], nodes[(i - 1 + n) % n]);
    return [(way * dx) / 6, (way * dy) / 6];
  };
  return { in: one(-1), out: one(1) };
}

type Cubic = number[];
const point = (c: Cubic, t: number): [number, number] => { const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map((a) => k[0] * c[a] + k[1] * c[2 + a] + k[2] * c[4 + a] + k[3] * c[6 + a]) as [number, number]; };
/** what is left of a curve from one place on it to another */
function between(c: Cubic, t0: number, t1: number): Cubic {
  const slope = (t: number) => { const u = 1 - t; return [0, 1].map((a) => u * u * (c[2 + a] - c[a]) + 2 * u * t * (c[4 + a] - c[2 + a]) + t * t * (c[6 + a] - c[4 + a])); };
  const a = point(c, t0), b = point(c, t1), k = t1 - t0, da = slope(t0), db = slope(t1);
  return [...a, a[0] + da[0] * k, a[1] + da[1] * k, b[0] - db[0] * k, b[1] - db[1] * k, ...b];
}
const STEPS = 32;
const lengthOf = (c: Cubic) => { let l = 0, [px, py] = c; for (let i = 1; i <= STEPS; i++) { const [x, y] = point(c, i / STEPS); l += Math.hypot(x - px, y - py); px = x; py = y; } return l; };
/** where on a curve it is so far along */
const along = (c: Cubic, far: number) => { let l = 0, [px, py] = c; for (let i = 1; i <= STEPS; i++) { const [x, y] = point(c, i / STEPS), s = Math.hypot(x - px, y - py); if (l + s >= far) return (i - 1 + (far - l) / (s || 1)) / STEPS; l += s; px = x; py = y; } return 1; };

/** Nodes → an outline. Radii are true circles, and give way to each other on a short side as they do in Figma. A corner may have a curve on either side. */
export function nodesToPath(nodes: Node[], closed = true, smoothing = 0): string {
  const n = nodes.length;
  if (n < 2) return '';
  const at = (i: number) => nodes[((i % n) + n) % n];
  const curved = (p: Node) => !!(p.smooth || p.in || p.out);
  const handle = (i: number, way: 1 | -1) => handles(nodes, i, closed)[way > 0 ? 'out' : 'in'];
  /** the side that leaves point i, when it is a curve */
  const side = (i: number): Cubic | null => { const a = at(i), b = at(i + 1); if (!curved(a) && !curved(b)) return null; const o = handle(((i % n) + n) % n, 1), h = handle((((i + 1) % n) + n) % n, -1); return [a.x, a.y, a.x + o[0], a.y + o[1], b.x + h[0], b.y + h[1], b.x, b.y]; };
  // how far along each side a corner starts to turn
  const cut = nodes.map((p, i) => {
    if (!p.r || curved(p) || (!closed && (i === 0 || i === n - 1))) return null;
    // towards the points on either side: straight there, or the way a curve sets off
    const from = side(i - 1), on = side(i), way = (c: Cubic | null, q: Node, k: number[]): [number, number] => { if (c) for (const j of k) { const v: [number, number] = [c[j] - p.x, c[j + 1] - p.y]; if (Math.hypot(...v) > 0.01) return v; } return sub(q, p); };
    const [ax, ay] = way(from, at(i - 1), [4, 2]), [bx, by] = way(on, at(i + 1), [2, 4]), na = Math.hypot(ax, ay), nb = Math.hypot(bx, by), la = from ? lengthOf(from) : na, lb = on ? lengthOf(on) : nb;
    if (!na || !nb) return null;
    const turn = Math.acos(Math.min(1, Math.max(-1, (ax * bx + ay * by) / (na * nb))));
    if (turn < 0.02 || turn > Math.PI - 0.02) return null;
    return { t: (p.r / Math.tan(turn / 2)) * (1 + 0.6 * smoothing), turn, la, lb, a: [ax / na, ay / na], b: [bx / nb, by / nb] };
  });
  const fit = cut.map((c, i) => {
    if (!c) return 0;
    const prev = cut[(i - 1 + n) % n]?.t ?? 0, next = cut[(i + 1) % n]?.t ?? 0;
    return Math.min(c.t, (c.la * c.t) / (c.t + prev), (c.lb * c.t) / (c.t + next));
  });
  let d = '';
  const go = (x: number, y: number) => { d += d ? ` L ${P(x, y)}` : `M ${P(x, y)}`; };
  // the curved sides, each as much of it as its corners leave
  const left = nodes.map((_, i) => { const c = side(i); return c && between(c, fit[i] ? along(c, fit[i]) : 0, fit[(i + 1) % n] ? 1 - along([...c.slice(6), ...c.slice(4, 6), ...c.slice(2, 4), ...c.slice(0, 2)], fit[(i + 1) % n]) : 1); });
  const curve = (c: Cubic) => { d += ` C ${P(c[2], c[3])} ${P(c[4], c[5])} ${P(c[6], c[7])}`; };
  for (let i = 0; i < n; i++) {
    const p = at(i), c = cut[i], t = fit[i];
    const come = left[(i - 1 + n) % n], on = left[i];
    // the side coming in
    if (i > 0 && come) curve(come);
    if (!c || t < 0.01) { if (!(i > 0 && come)) go(p.x, p.y); continue; }
    // the arc: a circle's own handles, reaching a little further along the side when smoothed
    const round = t / (1 + 0.6 * smoothing), h = round * Math.tan(c.turn / 2) * (4 / 3) * Math.tan((Math.PI - c.turn) / 4), k = t - (round - h) * (1 - 0.35 * smoothing);
    // on a curve it leaves the way the curve was going there
    const end = (q: Cubic | null, first: boolean, w: number[]) => { if (!q) return [p.x + w[0] * t, p.y + w[1] * t, p.x + w[0] * (t - k), p.y + w[1] * (t - k)]; const [x, y, hx, hy] = first ? [q[0], q[1], q[2], q[3]] : [q[6], q[7], q[4], q[5]], l = Math.hypot(hx - x, hy - y); return l < 0.01 ? [x, y, p.x, p.y] : [x, y, x + ((x - hx) / l) * k, y + ((y - hy) / l) * k]; };
    const A = end(come, false, c.a), B = end(on, true, c.b);
    if (!(i > 0 && come)) go(A[0], A[1]);
    d += ` C ${P(A[2], A[3])} ${P(B[2], B[3])} ${P(B[0], B[1])}`;
  }
  if (closed) { const last = left[n - 1]; if (last) curve(last); d += ' Z'; }
  return d;
}

const TAU = Math.PI * 2;
/** n points round an oval, from the top; `k` scales each one's distance out. */
const round = (n: number, w: number, h: number, k: (i: number, angle: number) => number = () => 1): Node[] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, m = k(i, a) / 2; return { x: Math.sin(a) * w * m, y: -Math.cos(a) * h * m }; });
const smooth = (nodes: Node[]) => nodes.map((p) => ({ ...p, smooth: true }));
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** An oval, or a slice or ring of one, as true elliptical curves. */
function oval(s: Shape): string {
  const from = s.from ?? 0, to = s.to ?? 360, sweep = Math.max(-360, Math.min(360, to - from)), hole = Math.min(0.98, Math.max(0, s.hole ?? 0));
  const arc = (a0: number, a1: number, k: number, first: string) => {
    const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90)), da = (((a1 - a0) / steps) * Math.PI) / 180, m = (4 / 3) * Math.tan(da / 4), rx = (s.w / 2) * k, ry = (s.h / 2) * k;
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const a = (a0 * Math.PI) / 180 + da * i, x = Math.sin(a), y = -Math.cos(a);
      if (!i) { d = `${first} ${P(x * rx, y * ry)}`; continue; }
      const b = a - da, bx = Math.sin(b), by = -Math.cos(b);
      d += ` C ${P((bx - m * by) * rx, (by + m * bx) * ry)} ${P((x + m * y) * rx, (y - m * x) * ry)} ${P(x * rx, y * ry)}`;
    }
    return d;
  };
  if (Math.abs(sweep) >= 360) return `${arc(0, 360, 1, 'M')} Z${hole ? ` ${arc(360, 0, hole, 'M')} Z` : ''}`;
  return hole ? `${arc(from, to, 1, 'M')} ${arc(to, from, hole, 'L')} Z` : `${arc(from, to, 1, 'M')} L 0 0 Z`;
}

/** The points a shape is made of, for the ones that are made of points — what "edit points" opens. */
export function shapeNodes(s: Shape): Node[] | null {
  const { w, h } = s, n = Math.max(2, Math.min(60, Math.round(s.n ?? 5))), depth = Math.min(0.95, Math.max(0, s.depth ?? 0.3)), r = s.r ?? [0];
  switch (s.kind) {
    case 'rect': return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y], i) => ({ x, y, r: r[i] ?? r[0] }));
    case 'poly': return round(Math.max(3, n), w, h).map((p) => ({ ...p, r: r[0] }));
    case 'star': return round(n * 2, w, h, (i) => (i % 2 ? 1 - depth : 1)).map((p, i) => ({ ...p, r: r[i % 2] ?? r[0] }));
    case 'flower': return smooth(round(n * 8, w, h, (_, a) => { const u = Math.cos(n * a); return 1 - depth * (0.5 - 0.5 * (u + 0.12 * (1 - u * u))); }));
    case 'squircle': { const e = 2 / Math.max(1, s.n ?? 4), at = (v: number) => Math.sign(v) * Math.abs(v) ** e; return smooth(round(24, 2, 2).map((p) => ({ x: (at(p.x) * w) / 2, y: (at(p.y) * h) / 2 }))); }
    case 'blob': return smooth(round(Math.max(3, n), w, h, (i) => 1 - (s.wobble ?? 0.12) * 2 * hash(i + (s.seed ?? 1) * 17.3)));
    case 'drop': {
      // round below, two sides leaning in to the point; depth is how low the round part sits
      const cy = h * (-0.5 + 0.35 + 0.35 * depth), ry = h / 2 - cy, k = 0.5523;
      const tip = { x: 0, y: -h / 2 }, up = h * 0.26 * (0.6 + depth), side = [tip, { x: w * 0.09, y: tip.y + h * 0.14 }, { x: w / 2, y: cy - up }, { x: w / 2, y: cy }];
      let u = 0;
      const mix = (a: Node, b: Node) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }), cut = () => { const a = mix(side[0], side[1]), b = mix(side[1], side[2]), c = mix(side[2], side[3]), d = mix(a, b), e = mix(b, c); return { at: mix(d, e), next: e, last: c }; };
      // walk down the side until the round part fits, and turn there instead of at the point
      while (r[0] > 0 && u < 0.6 && Math.hypot(cut().at.x, cut().at.y - tip.y) < r[0] * 1.8) u += 0.01;
      const { at, next, last } = cut(), into: [number, number] = [-at.x * 0.62, (tip.y - at.y) * 0.62], on: [number, number] = [next.x - at.x, next.y - at.y];
      const top: Node[] = u ? [{ ...at, x: -at.x, in: [-on[0], on[1]], out: [-into[0], into[1]] }, { ...at, in: into, out: on }] : [{ ...tip, in: [-side[1].x, h * 0.14], out: [side[1].x, h * 0.14] }];
      return [...top,
        { x: w / 2, y: cy, in: sub(last, side[3]), out: [0, ry * k] }, { x: 0, y: h / 2, in: [(w / 2) * k, 0], out: [(-w / 2) * k, 0] }, { x: -w / 2, y: cy, in: [0, ry * k], out: [side[3].x - last.x, last.y - cy] }];
    }
    case 'heart': {
      const top = -h / 2, notch = top + h * depth;
      return [{ x: 0, y: notch, in: [-w * 0.05, -h * 0.17], out: [w * 0.05, -h * 0.17] }, { x: w * 0.27, y: top, in: [-w * 0.13, 0], out: [w * 0.14, 0] }, { x: w / 2, y: top + h * 0.3, in: [0, -h * 0.17], out: [0, h * 0.24] },
        { x: 0, y: h / 2, in: [w * 0.1, -h * 0.05], out: [-w * 0.1, -h * 0.05] }, { x: -w / 2, y: top + h * 0.3, in: [0, h * 0.24], out: [0, -h * 0.17] }, { x: -w * 0.27, y: top, in: [-w * 0.14, 0], out: [w * 0.13, 0] }];
    }
    case 'arc': return [{ x: -w / 2, y: -h / 2, out: [w * 0.2, h * 0.95] }, { x: 0, y: h / 2, in: [-w * 0.22, 0], out: [w * 0.22, 0] }, { x: w / 2, y: -h / 2, in: [-w * 0.2, h * 0.95] }];
    case 'wave': { const m = n * 2; return smooth(Array.from({ length: m + 1 }, (_, i) => ({ x: -w / 2 + (w * i) / m, y: (i % 2 ? (i % 4 === 1 ? -1 : 1) : 0) * (h / 2) }))); }
    case 'line': return [{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }];
    case 'pen': return s.nodes ?? [];
    default: return null;
  }
}

export const isOpen = (s: Shape) => (s.kind === 'arc' && !s.thick) || s.kind === 'wave' || s.kind === 'line' || s.kind === 'hose' || !!s.open;

export const FONT = 'Fredoka';
export const fontOf = (s: Shape): FontRef => ({ family: s.font ?? FONT, weight: s.weight ?? 600, style: 'normal' });
/** Words as outlines. Until their typeface is here each letter is a plain block as wide as it will be. */
function lettering(s: Shape): string {
  const font = fontOf(s), size = Math.max(1, s.h), k = s.w / size, content = (s.words ?? '').replace(/\\n/g, '\n');
  return placeGlyphs({ content, font, size, lineHeight: 1.1, letterSpacing: s.gap ?? 0, align: 'center', valign: 'middle' }, metricsFor(font, size)).glyphs.map((g) => {
    const d = glyphOutline(font, g.ch);
    return mapPath(d ?? (fontData(font) ? '' : 'M-.2 0L-.2 -.6L.2 -.6L.2 0Z'), (p) => ({ x: (p.x * size + g.x) * k, y: p.y * size + g.y }));
  }).join('');
}

/** A shape's outline, in px about its own middle. A hose has none until it knows where it reaches. */
export function shapePath(s: Shape): string {
  if (s.kind === 'hose') return '';
  const x = s.w / 2, y = s.h / 2;
  const nodes = shapeNodes(s);
  // as many pieces as a circle has when it is matched to it, so the lids of an eye come together evenly
  let d = s.kind === 'arc' && s.thick ? pathOf(limb([0, -x, -y, -x * 0.62, y * 1.67, x * 0.62, y * 1.67, x, -y], s.thick[0], s.thick[1], 6)) : s.kind === 'ellipse' ? oval(s) : s.kind === 'path' ? s.d ?? '' : s.kind === 'text' ? lettering(s) : nodesToPath(nodes ?? [], !isOpen(s), s.smooth ?? 0);
  const w = warp(s, d);
  if (w) d = mapPath(d, w);
  return d;
}

/** What `taper`, `bend`, `lean` and `flip` do to a point of an outline, or null when it has none of them. */
export function warp(s: Shape, d: string): ((p: { x: number; y: number }) => { x: number; y: number }) | null {
  const { taper = 0, bend = 0, lean = 0 } = s, b = taper || bend || lean || s.flip ? pathBounds(d) : null;
  if (!b) return null;
  const hw = Math.max(1, (b.x1 - b.x0) / 2), hh = Math.max(1, (b.y1 - b.y0) / 2);
  return (p) => ({ x: (p.x * (1 + (taper * p.y) / hh) + (lean * -p.y) / hh) * (s.flip ? -1 : 1), y: p.y + bend * (p.x / hw) ** 2 });
}

/** Outlines as plain cubics — `[closed, x0, y0, c1x, c1y, c2x, c2y, x, y, …]` per subpath — which is what blends. */
export function cubics(d: string): number[][] {
  return splitSubpaths(d).flatMap((one) => {
    const b = pathToBezier(one);
    if (!b) return [];
    const n = b.v.length, out = [b.c ? 1 : 0, b.v[0].x, b.v[0].y];
    for (let i = 0; i < (b.c ? n : n - 1); i++) {
      const j = (i + 1) % n;
      out.push(b.v[i].x + b.o[i].x, b.v[i].y + b.o[i].y, b.v[j].x + b.i[j].x, b.v[j].y + b.i[j].y, b.v[j].x, b.v[j].y);
    }
    return [out];
  });
}

const len = (s: number[], i: number) => { const k = 3 + i * 6, x = i ? s[k - 2] : s[1], y = i ? s[k - 1] : s[2]; return Math.hypot(s[k] - x, s[k + 1] - y) + Math.hypot(s[k + 2] - s[k], s[k + 3] - s[k + 1]) + Math.hypot(s[k + 4] - s[k + 2], s[k + 5] - s[k + 3]); };

/** The same outline with one more point on it, halfway along its longest side. */
function split(s: number[]): number[] {
  let at = 0;
  const n = (s.length - 3) / 6;
  for (let i = 1; i < n; i++) if (len(s, i) > len(s, at)) at = i;
  const k = 3 + at * 6, p = [at ? s[k - 2] : s[1], at ? s[k - 1] : s[2], ...s.slice(k, k + 6)], m = (a: number, b: number) => (p[a] + p[b]) / 2;
  const ax = m(0, 2), ay = m(1, 3), bx = m(2, 4), by = m(3, 5), cx = m(4, 6), cy = m(5, 7), dx = (ax + bx) / 2, dy = (ay + by) / 2, ex = (bx + cx) / 2, ey = (by + cy) / 2;
  return [...s.slice(0, k), ax, ay, dx, dy, (dx + ex) / 2, (dy + ey) / 2, ex, ey, cx, cy, p[6], p[7], ...s.slice(k + 6)];
}

/** Closed outlines started from another point; open ones left alone. */
const rotate = (s: number[], by: number): number[] => {
  const pts = s.slice(3), k = by * 6;
  return by ? [s[0], ...pts.slice(k - 2, k), ...pts.slice(k), ...pts.slice(0, k)] : s;
};

const area = (s: number[]) => { let a = 0, x = s[1], y = s[2]; for (let i = 7; i < s.length; i += 6) { a += x * s[i + 1] - s[i] * y; x = s[i]; y = s[i + 1]; } return a; };
const reverse = (s: number[]): number[] => {
  const xy: number[][] = [];
  for (let i = 1; i < s.length; i += 2) xy.push([s[i], s[i + 1]]);
  return [s[0], ...xy.reverse().flat()];
};

/**
 * Several outlines made of the same points, so any one can turn into any other by plain numbers.
 * The way round and the starting point follow the first one: a blend never twists.
 */
export function matched(paths: string[]): number[][][] {
  const all = paths.map(cubics), subs = Math.max(...all.map((a) => a.length), 1);
  // an outline another one lacks grows out of a point in its middle
  for (const a of all) while (a.length < subs) { const s = a[0], c = s ? [(s[1] + s[s.length - 2]) / 2, (s[2] + s[s.length - 1]) / 2] : [0, 0]; a.push([1, c[0], c[1], ...Array(3).fill(c).flat()]); }
  for (let k = 0; k < subs; k++) {
    const n = Math.max(...all.map((a) => (a[k].length - 3) / 6));
    all.forEach((a, i) => {
      let s = a[k];
      while ((s.length - 3) / 6 < n) s = split(s);
      const ref = all[0][k];
      if (i && ref[0] && s[0]) {
        if (area(ref) * area(s) < 0) s = reverse(s);
        let best = Infinity, by = 0;
        for (let j = 0; j < n; j++) { const t = rotate(s, j); let e = 0; for (let q = 1; q < t.length; q += 6) e += (t[q] - ref[q]) ** 2 + (t[q + 1] - ref[q + 1]) ** 2; if (e < best) { best = e; by = j; } }
        s = rotate(s, by);
      }
      a[k] = s.map((v) => Math.round(v * 100) / 100);
    });
  }
  return all;
}

/** a point, through a matrix */
export const apply = (m: number[], x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
