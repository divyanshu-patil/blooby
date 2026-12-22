// Small building blocks for the panda's movement: easing, springs and bendable shapes.

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, and level at both ends. */
export const ramp = (t: number, a: number, b: number) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** Rises over a..b, holds, falls over c..d. */
export const hold = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) - ramp(t, c, d);

/** A damped spring. `speed` is in rad/s; `damping` 1 settles without overshoot, less swings. */
export class Spring {
  v = 0;
  constructor(public speed: number, public damping: number, public x = 0) {}
  step(target: number, dt: number) {
    this.v += (this.speed * this.speed * (target - this.x) - 2 * this.damping * this.speed * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
  snap(x: number) {
    this.x = x;
    this.v = 0;
  }
}

type Pt = readonly [number, number];

/** A row of joints. Bending one carries every joint after it, as in a tail. */
export class Chain {
  private posed: { x: number; y: number; cos: number; sin: number }[];
  constructor(readonly joints: Pt[], readonly softness: number) {
    this.posed = joints.map(([x, y]) => ({ x, y, cos: 1, sin: 0 }));
  }
  /** `bend(i)` is the extra turn, in degrees, that joint i adds. */
  pose(bend: (i: number) => number) {
    let angle = 0;
    let [x, y] = this.joints[0];
    this.joints.forEach((j, i) => {
      if (i > 0) {
        const p = this.posed[i - 1], q = this.joints[i - 1];
        const dx = j[0] - q[0], dy = j[1] - q[1];
        x = p.x + dx * p.cos - dy * p.sin;
        y = p.y + dx * p.sin + dy * p.cos;
      }
      angle += (bend(i) * Math.PI) / 180;
      this.posed[i] = { x, y, cos: Math.cos(angle), sin: Math.sin(angle) };
    });
  }
  /** Attaches a path (absolute M, L, C, Z only) and returns a function giving its bent outline. */
  skin(d: string) {
    const parts = d.match(/[MLCZ]|-?[\d.]+/g) ?? [];
    const out: (string | { px: number; py: number; w: number[] })[] = [];
    for (let i = 0; i < parts.length; i++) {
      if (/[MLCZ]/.test(parts[i])) {
        out.push(parts[i]);
        continue;
      }
      const px = Number(parts[i]), py = Number(parts[++i]);
      const raw = this.joints.map(([x, y]) => Math.exp(-((px - x) ** 2 + (py - y) ** 2) / (2 * this.softness ** 2)));
      const sum = raw.reduce((a, b) => a + b, 0);
      out.push({ px, py, w: raw.map((r) => r / sum) });
    }
    return () => {
      let s = '';
      for (const o of out) {
        if (typeof o === 'string') {
          s += o;
          continue;
        }
        let x = 0, y = 0;
        for (let k = 0; k < o.w.length; k++) {
          const j = this.joints[k], p = this.posed[k];
          const dx = o.px - j[0], dy = o.py - j[1];
          x += o.w[k] * (p.x + dx * p.cos - dy * p.sin);
          y += o.w[k] * (p.y + dx * p.sin + dy * p.cos);
        }
        s += `${x.toFixed(2)} ${y.toFixed(2)} `;
      }
      return s;
    };
  }
}
