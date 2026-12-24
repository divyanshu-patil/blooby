export type Pt = [number, number];
/** SVG matrix(a b c d e f) */
export type Mat = [number, number, number, number, number, number];

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const f = (n: number) => n.toFixed(2);

/** Eased keyframes: [time, value] pairs in order, at rest on every key. */
export function keys(t: number, k: Pt[]): number {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    const [t1, v1] = k[i], [t0, v0] = k[i - 1];
    if (t < t1) return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
  }
  return k[k.length - 1][1];
}

export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m: Mat, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert([a, b, c, d, e, g]: Mat): Mat {
  const k = 1 / (a * d - b * c);
  return [d * k, -b * k, -c * k, a * k, (c * g - d * e) * k, (b * e - a * g) * k];
}
/** Rotate (degrees) and scale about a pivot, then move. */
export function place(x: number, y: number, deg = 0, sx = 1, sy = 1, px = 0, py = 0): Mat {
  const co = Math.cos(deg * RAD), si = Math.sin(deg * RAD);
  const a = co * sx, b = si * sx, c = -si * sy, d = co * sy;
  return [a, b, c, d, x + px - a * px - c * py, y + py - b * px - d * py];
}
export const css = (m: Mat) => `matrix(${m.map((n) => n.toFixed(4)).join(' ')})`;

/** A damped spring: `hz` is how quick it is, `zeta` how soon it stops (1 = no overshoot). */
export class Spring {
  v = 0;
  constructor(public hz: number, public zeta: number, public x = 0) {}
  step(target: number, dt: number) {
    const w = TAU * this.hz;
    this.v += (w * w * (target - this.x) - 2 * this.zeta * w * this.v) * dt;
    this.x += this.v * dt;
  }
  snap(target: number) { this.x = target; this.v = 0; }
}

/** Smooth curve through points (Catmull-Rom as cubics). */
export function curve(p: Pt[], start = 'M'): string {
  let d = `${start}${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}

/** A limb of changing thickness round a centre line, left open at the root so it melts into the body. */
export function tube(p: Pt[], radius: (u: number) => number): { d: string; left: Pt[]; right: Pt[] } {
  const left: Pt[] = [], right: Pt[] = [];
  p.forEach(([x, y], i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, r = radius(i / (p.length - 1));
    left.push([x + (dy / n) * r, y - (dx / n) * r]);
    right.push([x - (dy / n) * r, y + (dx / n) * r]);
  });
  const r = f(radius(1)), back = [...right].reverse();
  return { d: `${curve(left)}A${r} ${r} 0 0 1 ${f(back[0][0])} ${f(back[0][1])}${curve(back, 'L')}`, left, right };
}

/** A hanging strand: beads joined by links of fixed length, with weight and air drag. */
export class Strand {
  p: Pt[];
  v: Pt[];
  constructor(root: Pt, n: number, public link: number) {
    this.p = Array.from({ length: n }, (_, i): Pt => [root[0], root[1] + i * link]);
    this.v = this.p.map((): Pt => [0, 0]);
  }
  step(root: Pt, dt: number, push: (p: Pt) => Pt) {
    const { p, v, link } = this, old = p.map((q): Pt => [q[0], q[1]]), drag = Math.exp(-4 * dt);
    p[0] = root;
    for (let i = 1; i < p.length; i++) {
      v[i][1] += 3800 * dt;
      p[i] = [p[i][0] + v[i][0] * dt, p[i][1] + v[i][1] * dt];
    }
    for (let k = 0; k < 8; k++) {
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
        const e = (len - link) / len, wa = i === 1 ? 0 : 0.5, wb = 1 - wa;
        p[i - 1] = [a[0] + dx * e * wa, a[1] + dy * e * wa];
        p[i] = push([b[0] - dx * e * wb, b[1] - dy * e * wb]);
      }
    }
    for (let i = 1; i < p.length; i++) v[i] = [((p[i][0] - old[i][0]) / dt) * drag, ((p[i][1] - old[i][1]) / dt) * drag];
  }
}
