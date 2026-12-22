export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** A damped spring: its value and speed stay continuous, whatever its target does. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, freq: number, damping: number, h: number, push = 0) {
    this.v += (freq * freq * (target - this.x) - 2 * damping * freq * this.v + push) * h;
    this.x += this.v * h;
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
}

/** Without a speed, a key is passed smoothly, and is flat at a peak or an end. */
type Key = [time: number, value: number, speed?: number];

/** A curve through keys with continuous speed (cubic Hermite). */
export function track(...keys: Key[]) {
  const speed = keys.map(([t, x, v], i) => {
    const p = keys[i - 1], n = keys[i + 1];
    if (v !== undefined) return v;
    if (!p || !n || (x - p[1]) * (n[1] - x) <= 0) return 0;
    return (n[1] - p[1]) / (n[0] - p[0]);
  });
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    const i = keys.findIndex((k) => t < k[0]);
    if (i < 0) return keys[keys.length - 1][1];
    const [t0, a] = keys[i - 1], [t1, b] = keys[i];
    const d = t1 - t0, u = (t - t0) / d, w = 1 - u;
    return a * (1 + 2 * u) * w * w + b * (3 - 2 * u) * u * u + d * u * w * (speed[i - 1] * w - speed[i] * u);
  };
}

/** A bendy strip: a line of fixed length laid out from its angle at each point (0 is up, clockwise, radians). */
export class Strip {
  private pts: { x: number; y: number; nx: number; ny: number }[] = [];
  constructor(private length: number, private width: (s: number) => number, private n: number) {}

  lay(x: number, y: number, angle: (s: number) => number) {
    this.pts.length = 0;
    const step = this.length / this.n;
    for (let i = 0; i <= this.n; i++) {
      const a = angle(i / this.n);
      this.pts.push({ x, y, nx: Math.cos(a), ny: Math.sin(a) });
      const m = angle(Math.min(1, (i + 0.5) / this.n));
      x += Math.sin(m) * step;
      y -= Math.cos(m) * step;
    }
  }

  /** Where the strip ends. */
  get end() {
    return this.pts[this.n];
  }

  /** The point at s along (0 to 1) and u across (-1 to 1). */
  private at(s: number, u: number) {
    const f = clamp(s, 0, 1) * this.n, i = Math.min(this.n - 1, Math.floor(f)), k = f - i;
    const a = this.pts[i], b = this.pts[i + 1], w = this.width(clamp(s, 0, 1)) * u;
    const x = mix(a.x, b.x, k) + mix(a.nx, b.nx, k) * w;
    const y = mix(a.y, b.y, k) + mix(a.ny, b.ny, k) * w;
    return x.toFixed(2) + ' ' + y.toFixed(2);
  }

  /** The closed piece from s0 to s1; `bow` shifts both cut edges along the strip, by how far across they are. */
  piece(s0: number, s1: number, bow: (u: number) => number = () => 0) {
    const out: string[] = [], n = Math.max(4, Math.ceil((s1 - s0) * this.n * 1.5));
    const s = (i: number) => mix(s0, s1, (i / n) * (2 - i / n)); // closer together at the end, for a round tip
    for (let i = 0; i <= n; i++) out.push(this.at(s(i), -1));
    for (let u = -0.75; u < 1; u += 0.25) out.push(this.at(s1 + bow(u), u));
    for (let i = n; i >= 0; i--) out.push(this.at(s(i), 1));
    for (let u = 0.75; u > -1; u -= 0.25) out.push(this.at(s0 + bow(u), u));
    return 'M' + out.join('L') + 'Z';
  }
}
