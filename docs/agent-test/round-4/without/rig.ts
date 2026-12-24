import { apply, clamp, css, curve, invert, keys, lerp, mul, place, RAD, smooth, Spring, Strand, TAU, tube, type Mat, type Pt } from './math';

/** Beads in each vine; Juniper.tsx hangs a leaf on each but the first, and berries on the last. */
export const BEADS = 7;
export const TAIL_SPINES = [6, 8, 10, 12];
export const Z_COUNT = 4;

const GREET = 2.05; // seconds, the whole hop and wave
const AIR = [0.32, 0.76]; // when her feet are off the ground
const HOP = 46;
const Z_LIFE = 3.6, Z_EVERY = 1.15;
const FLOOR = 408, NECK = 232, HEAD_Y = 150;
const VINE_ROOT: Pt = [91, -42];

/** The hop and wave as a function of time. Everything starts and ends at rest. */
function greeting(t: number) {
  const u = clamp((t - AIR[0]) / (AIR[1] - AIR[0]));
  const waving = keys(t, [[0.95, 0], [1.1, 1], [1.55, 1], [1.8, 0]]);
  return {
    crouch: keys(t, [[0, 0], [0.2, 1], [0.35, -0.42], [0.56, -0.12], [0.74, -0.25], [0.86, 0.72], [1.06, -0.1], [1.24, 0]]),
    hop: 4 * HOP * u * (1 - u),
    air: keys(t, [[0.3, 0], [0.44, 1], [0.64, 1], [0.78, 0]]),
    arm: keys(t, [[0.66, 0], [0.98, 1.06], [1.1, 1], [1.62, 1], [2.02, 0]]),
    wave: Math.sin((t - 0.98) * TAU * 2.9) * waving,
    happy: keys(t, [[0.6, 0], [0.76, 1], [1.7, 1], [1.88, 0]]),
    mouth: keys(t, [[0.2, 0], [0.42, 0.8], [0.8, 0.7], [1, 1], [1.6, 1], [1.95, 0]]),
  };
}

/** Poses the drawing in Juniper.tsx, one frame at a time, by the names in its data-p attributes. */
export class Rig {
  private parts = new Map<string, SVGElement>();
  private asleep = false;
  private greet = -1;
  private again = false;
  private aim: Pt = [0, 0];

  private headX = new Spring(1.5, 0.72);
  private headY = new Spring(1.5, 0.72);
  private eyeX = new Spring(4, 0.95);
  private eyeY = new Spring(4, 0.95);
  // Lids drop first, then the body lets go, then the head nods down.
  private lids = new Spring(1, 1);
  private rest = new Spring(0.55, 1);
  private nod = new Spring(0.62, 0.72);
  private zFade = new Spring(1.6, 1);
  // Loose things.
  private crest = new Spring(2.4, 0.22);
  private potted = new Spring(2.8, 0.24);
  private tail = new Spring(1.7, 0.35);
  private wing = new Spring(2.6, 0.4);
  private stir = new Spring(1.6, 0.3);

  private breath = 0;
  private sway = 0;
  private nextBlink = 1.8;
  private blink = -1;
  private zClock = 0;
  private zSeed = 0;
  private zs: { age: number; seed: number }[] = [];
  private roots: Pt[];
  private vines: Strand[];
  private was: { top: Pt; hop: number } | null = null;

  constructor(svg: SVGSVGElement) {
    svg.querySelectorAll<SVGElement>('[data-p]').forEach((e) => this.parts.set(e.dataset.p!, e));
    this.roots = [-1, 1].map((s): Pt => [s * VINE_ROOT[0], HEAD_Y + VINE_ROOT[1]]);
    this.vines = this.roots.map((r) => new Strand(r, BEADS, 18));
  }

  lookAt(x: number, y: number) { this.aim = [x, y]; }
  setAsleep(on: boolean) { this.asleep = on; if (on) this.again = false; }
  poke() {
    if (this.asleep) this.stir.v += 16; // she stirs, and sleeps on
    else if (this.greet < 0) this.greet = 0;
    else if (this.greet > 1.2) this.again = true; // once more when this one is done
  }

  /** Move on by dt seconds and draw. */
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, asleep = this.asleep ? 1 : 0;
    if (this.greet >= 0 && (this.greet += dt) >= GREET) {
      this.greet = this.again ? this.greet - GREET : -1;
      this.again = false;
    }
    if (this.blink >= 0 && (this.blink += dt) > 0.22) this.blink = -1;
    if ((this.nextBlink -= dt) <= 0) {
      this.blink = 0;
      this.nextBlink = Math.random() < 0.2 ? 0.32 : 2.2 + Math.random() * 3;
    }

    const [ax, ay] = this.asleep ? [0, 0] : this.aim;
    for (let i = 0; i < n; i++) {
      this.headX.step(ax, h); this.headY.step(ay, h);
      this.eyeX.step(ax, h); this.eyeY.step(ay, h);
      this.lids.step(asleep, h); this.rest.step(asleep, h); this.nod.step(asleep, h);
      this.zFade.step(asleep, h); this.stir.step(0, h);
    }
    this.breath += (dt * TAU) / lerp(3.3, 5.6, this.rest.x);
    this.sway += (dt * TAU) / lerp(3.6, 7.5, this.rest.x);

    if (!this.asleep) this.zClock = 0.35;
    else if ((this.zClock += dt) >= Z_EVERY) {
      this.zClock -= Z_EVERY;
      this.zs.push({ age: 0, seed: this.zSeed++ });
    }
    for (const z of this.zs) z.age += dt;
    this.zs = this.zs.filter((z) => z.age < Z_LIFE && (this.asleep || this.zFade.x > 0.01));

    this.draw(dt, n);
  }

  /** One still picture: no breath, no sway, everything hanging at rest. */
  still(waving: boolean) {
    const s = this.asleep ? 1 : 0, loose = [this.crest, this.potted, this.tail, this.wing];
    for (const k of [this.headX, this.headY, this.eyeX, this.eyeY, this.stir]) k.snap(0);
    for (const k of [this.lids, this.rest, this.nod, this.zFade]) k.snap(s);
    this.breath = this.sway = 0;
    this.blink = -1;
    this.again = false;
    this.greet = waving && !this.asleep ? 1.33 : -1;
    this.zs = s ? [0.7, 1.7, 2.7].map((age, seed) => ({ age, seed })) : [];
    this.zSeed = 3;
    this.was = null;
    for (let i = 0; i < 6; i++) this.draw(1, 120); // let the vines come to rest
    for (const k of loose) k.snap(0);
    this.draw(1e-3, 1);
    this.greet = -1;
  }

  private set(name: string, attr: string, value: string) { this.parts.get(name)?.setAttribute(attr, value); }
  private at(name: string, m: Mat) { this.set(name, 'transform', css(m)); }

  private draw(dt: number, n: number) {
    const sleep = this.rest.x, awake = 1 - clamp(sleep), nod = this.nod.x, stir = this.stir.x;
    const g = greeting(Math.max(0, this.greet));
    const crouch = g.crouch * awake, hop = g.hop * awake, air = g.air * awake, arm = g.arm * awake, wave = g.wave * awake;
    const happy = clamp(g.happy * (1 - this.lids.x)), mouth = clamp(g.mouth * awake);
    const br = Math.sin(this.breath) * lerp(1, 1.7, sleep);
    const hx = this.headX.x, hy = this.headY.x;

    // Body: squashes against the floor and keeps its volume.
    const sx = 1 + 0.1 * crouch + 0.007 * br + 0.02 * sleep, sy = 1 - 0.17 * crouch + 0.011 * br - 0.035 * sleep;
    const body = place(hx * 1.5, -hop, hx * 0.6 + stir * 0.5, sx, sy, 0, FLOOR);
    for (const p of ['bodyBack', 'body', 'potArm', 'waveArm']) this.at(p, body);
    for (const s of [-1, 1]) {
      this.at(s < 0 ? 'footL' : 'footR', place(s * (50 + crouch * 3 - air * 5), 396 - hop + air * 7, -s * air * 16, 1 + 0.05 * Math.max(0, crouch), 1));
    }
    const lift = hop / HOP;
    this.at('shadow', place(0, 411, 0, 1 - 0.24 * lift + 0.05 * crouch, 1 - 0.24 * lift));

    // Head: sits on the neck, turns with the pointer, nods off sideways.
    const neck = apply(body, [0, NECK]);
    const tilt = hx * 3.2 - nod * 11 + arm * 5 + wave * 1.4 + stir * 2.4;
    const head = mul(
      place(neck[0] + hx * 6 - nod * 5 + arm * 7, neck[1] - NECK + hy * 5 + nod * 13 + crouch * 3 - br * 0.7, tilt, 1 + 0.03 * crouch, 1 - 0.04 * crouch, 0, NECK),
      place(0, HEAD_Y),
    );
    this.at('head', head);
    this.at('headTop', head);
    // Near things slide further than far ones, so the head seems to turn.
    const fy = hy + nod * 0.45;
    this.at('horns', place(-hx * 6, -hy * 5 + nod * 3));
    this.at('face', place(hx * 11, fy * 8));
    this.at('muzzle', place(hx * 6, fy * 5));
    this.at('nose', place(hx * 4, fy * 3));

    // Eyes: two curves, the upper and lower lid. Closed, they meet: low for sleep, high for joy.
    const b = this.blink < 0 ? 0 : this.blink < 0.08 ? smooth(this.blink / 0.08) : 1 - smooth((this.blink - 0.08) / 0.14);
    const shut = clamp(Math.max(b, this.lids.x)), lid = Math.max(shut, happy);
    const up = lerp(lerp(-35, 15, shut), -27, happy), lo = lerp(lerp(32, 15, shut), -27, happy);
    const w = lerp(21.5, 19, lid), cx = w * lerp(1.03, 0.72, lid), ey = 9 * happy + 3 * shut * (1 - happy);
    const upper = `M${-w} ${ey}C${-cx} ${ey + up} ${cx} ${ey + up} ${w} ${ey}`;
    const whole = `${upper}C${cx} ${ey + lo} ${-cx} ${ey + lo} ${-w} ${ey}Z`;
    for (const s of [-1, 1]) {
      const k = s < 0 ? 'L' : 'R';
      this.at(`eye${k}`, place(s * 49, 0, 0, 1 - 0.09 * s * hx, 1));
      for (const p of ['clip', 'white', 'rim']) this.set(p + k, 'd', whole);
      this.set(`lid${k}`, 'd', upper);
      this.at(`iris${k}`, place(-s * 2.5 + this.eyeX.x * 7, 1 + this.eyeY.x * 7.5));
      this.at(`brow${k}`, place(s * 50, -41 - happy * 5 + hy * 2 + sleep * 5, s * (happy * 4 + sleep * 8)));
    }

    // Mouth: a smile whose lower lip drops. Shut, the two lips are one line and the fill has faded out.
    const mw = lerp(20, 13, sleep) + mouth * 2, my = 41, dip = 17 - 6 * sleep - mouth * 9, jaw = my + dip + mouth * 32;
    const smile = `M${-mw} ${my}Q0 ${my + dip} ${mw} ${my}`;
    const open = `${smile}C${mw * 0.9} ${jaw} ${-mw * 0.9} ${jaw} ${-mw} ${my}Z`;
    this.set('mouth', 'd', open);
    this.set('mouth', 'opacity', smooth(mouth * 8).toFixed(3));
    this.set('mouthClip', 'd', open);
    this.set('smile', 'd', smile);
    this.at('fang', place(-mw * 0.5, my + dip * 0.38));

    // The arm that waves.
    const a1 = lerp(114, 188, arm) * RAD, a2 = (lerp(76, 246, arm) + wave * 24) * RAD, len = lerp(39, 54, clamp(arm));
    const S: Pt = [-62 + 7 * arm, 252 + 4 * arm + 15 * sleep];
    const E: Pt = [S[0] + Math.cos(a1) * len, S[1] + Math.sin(a1) * len];
    const W: Pt = [E[0] + Math.cos(a2) * len * 0.85, E[1] + Math.sin(a2) * len * 0.85];
    const C: Pt = [E[0] + (E[0] - (S[0] + W[0]) / 2) * 0.35, E[1] + (E[1] - (S[1] + W[1]) / 2) * 0.35];
    const bone = Array.from({ length: 9 }, (_, i): Pt => {
      const t = i / 8, q = 1 - t;
      return [q * q * S[0] + 2 * q * t * C[0] + t * t * W[0], q * q * S[1] + 2 * q * t * C[1] + t * t * W[1]];
    });
    this.set('arm', 'd', tube(bone, (u) => lerp(17 + 5 * arm, 13.5, u) - 8 * (1 - arm) * (1 - smooth(u / 0.4))).d);
    this.at('hand', place(W[0], W[1], Math.atan2(W[1] - C[1], W[0] - C[0]) / RAD - 90 + wave * 8, 1 + 0.15 * arm, 1 + 0.15 * arm));
    this.set('palm', 'opacity', smooth(arm).toFixed(3));

    // What is loose is thrown about by how the head and body move.
    const crown = apply(head, [0, -80]), was = this.was ?? { top: crown, hop }, h = dt / n;
    const vx = (crown[0] - was.top[0]) / dt, vy = (crown[1] - was.top[1]) / dt, vb = (hop - was.hop) / dt;
    this.was = { top: crown, hop };
    for (let i = 0; i < n; i++) {
      this.crest.step(clamp(-vx * 0.13 + vy * 0.05, -30, 30), h);
      this.potted.step(clamp(-vx * 0.05 + vb * 0.05, -20, 20), h);
      this.tail.step(clamp(vb * 0.09, -26, 26), h);
      this.wing.step(clamp(vb * 0.12, -34, 34), h);
    }
    this.at('crest', place(-hx * 3, -80 - hy * 3, this.crest.x + Math.sin(this.sway + 1) * 2 - nod * 5));
    const flop = clamp(this.crest.x * 0.3, -10, 10) + sleep * 13; // leaves droop when she sleeps
    this.at('crestL', place(0, -20, -158 - flop));
    this.at('crestR', place(0, -20, -22 + flop));
    this.at('sprout', place(0, -20, this.potted.x + Math.sin(this.sway + 2) * 2.5));
    for (const s of [-1, 1]) {
      this.at(s < 0 ? 'wingL' : 'wingR', mul(place(s * 58, 258, 0, s * 0.9, 0.9), place(0, 0, this.wing.x + br * 1.3 + sleep * 15 - arm * 6)));
    }

    // Tail: a slow wave runs down it.
    const spine: Pt[] = [[52, 368]];
    for (let i = 1; i <= 14; i++) {
      const u = i / 14, swing = Math.sin(this.sway - u * 2.3) * lerp(13, 7, sleep) + this.tail.x;
      const a = (10 - 88 * u ** 1.2 + swing * u ** 0.8) * RAD;
      spine.push([spine[i - 1][0] + Math.cos(a) * 13.5, spine[i - 1][1] + Math.sin(a) * 13.5]);
    }
    const t = tube(spine, (u) => lerp(26, 8, u ** 0.8));
    this.set('tail', 'd', t.d);
    this.set('tailLine', 'd', t.d);
    const inner = spine.map((p, i): Pt => [lerp(p[0], t.right[i][0], 0.35), lerp(p[1], t.right[i][1], 0.35)]).reverse();
    this.set('tailShade', 'd', `${curve(t.right)}${curve(inner, 'L')}Z`);
    const dir = (i: number) => Math.atan2(spine[i][1] - spine[i - 1][1], spine[i][0] - spine[i - 1][0]) / RAD;
    TAIL_SPINES.forEach((i, k) => this.at(`spine${k}`, place(t.right[i][0], t.right[i][1], dir(i), 1 - k * 0.1, k * 0.1 - 1)));
    this.at('tailLeaf', place(spine[14][0], spine[14][1], dir(14) + Math.sin(this.sway - 3) * 5));

    // Vines hang in the page, not on the head, so they swing by their own weight.
    const inv = invert(head);
    this.vines.forEach((vine, k) => {
      const s = k ? 1 : -1, to = apply(head, [s * VINE_ROOT[0], VINE_ROOT[1]]), from = this.roots[k];
      const push = (p: Pt): Pt => { // keep off her face
        const q = apply(inv, p), edge = 91 + 12 * smooth((q[1] + 42) / 60);
        return q[1] < 95 && s * q[0] < edge ? apply(head, [lerp(q[0], s * edge, 0.35), q[1]]) : p;
      };
      for (let i = 1; i <= n; i++) vine.step([lerp(from[0], to[0], i / n), lerp(from[1], to[1], i / n)], h, push);
      this.roots[k] = to;
      this.set(`vine${k}`, 'd', curve(vine.p));
      for (let i = 1; i < BEADS; i++) {
        const a = vine.p[i - 1], c = vine.p[i], deg = Math.atan2(c[1] - a[1], c[0] - a[0]) / RAD;
        this.at(`leaf${k}-${i}`, place(c[0], c[1], i === BEADS - 1 ? deg - 90 : deg + ((i + k) % 2 ? 48 : -48)));
      }
    });

    // Z's leave from beside her brow, one after another, and grow as they rise.
    for (let i = 0; i < Z_COUNT; i++) {
      const z = this.zs.find((q) => q.seed % Z_COUNT === i);
      if (!z) { this.set(`z${i}`, 'opacity', '0'); continue; }
      const u = z.age / Z_LIFE, size = lerp(0.55, 1.45, u);
      this.set(`z${i}`, 'opacity', (smooth(u * 7) * smooth((1 - u) * 3) * clamp(this.zFade.x * 1.6)).toFixed(3));
      this.at(`z${i}`, place(98 + u * 52 + Math.sin(u * 7 + z.seed) * 7, 82 - u * 122, Math.sin(u * 6 + z.seed) * 10, size, size));
    }
  }
}
