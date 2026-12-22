import { Chain, Spring, clamp, hold, lerp, ramp } from './motion';
import { SCARF_END, SCARF_JOINTS, SCARF_STRIPE, TAIL, TAIL_BANDS, TAIL_JOINTS, face } from './shapes';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const n = (v: number) => v.toFixed(2);

// The greeting, in seconds.
const GREET_END = 2;
const HOP = { from: 0.2, to: 0.54, height: 32 };
const WAVE = { from: 0.7, to: 1.54, count: 3 };
/** The moment of the greeting that stands for it when motion is reduced. */
const GREET_STILL = 1.12;

export const Z_COUNT = 4;
const Z_EVERY = 1.05;
const Z_LIFE = 3.6;

/**
 * Moves the drawing. Everything on screen is worked out in `draw` from a few smooth quantities:
 * springs that chase a target, phases that only run forward, and the greeting's own clock.
 * Nothing is ever set outright, so any action may interrupt any other without a jump.
 */
export class Rig {
  private parts = new Map<string, Element>();
  private frame = 0;
  private last = 0;
  private asleep = false;
  private still = false;
  private pointer = { x: 0, y: 0 };

  private breath = 0;
  private sway = 0;
  private blinkIn = 1.8;
  private blinkAt = 9;
  private greetAt: number | null = null;
  private stillTimer = 0;

  private zNext = 0;
  private zAge: number[] = Array(Z_COUNT).fill(Infinity);

  private sleep = new Spring(4.2, 1);
  private lids = new Spring(8, 1);
  private greeting = new Spring(10, 1, 1);
  private turnX = new Spring(10, 0.85);
  private turnY = new Spring(10, 0.85);
  private eyeX = new Spring(22, 0.9);
  private eyeY = new Spring(22, 0.9);
  private leanX = new Spring(6, 0.9);
  // Loose parts chase the thing they hang from, too slowly, and swing past it.
  private neckY = new Spring(24, 0.45);
  private earX = new Spring(15, 0.28);
  private earY = new Spring(17, 0.28);
  private endX = [new Spring(11, 0.3), new Spring(10, 0.4)];
  private endY = new Spring(12, 0.32);
  private tailX = [new Spring(9, 0.5), new Spring(8, 0.5), new Spring(7.5, 0.5)];
  private tailY = new Spring(10, 0.38);

  private tail = new Chain([...TAIL_JOINTS], 24);
  private tailSkins = [TAIL, ...TAIL_BANDS.map((b) => b.d)].map((d) => this.tail.skin(d));
  private end = new Chain([...SCARF_JOINTS], 11);
  private endSkins = [SCARF_END, SCARF_STRIPE].map((d) => this.end.skin(d));

  constructor(private svg: SVGSVGElement) {
    svg.querySelectorAll('[data-part]').forEach((el) => this.parts.set(el.getAttribute('data-part')!, el));
  }

  start(still: boolean) {
    this.stop();
    this.still = still;
    this.greetAt = null;
    if (still) {
      this.settle();
      return;
    }
    this.last = 0;
    const tick = (now: number) => {
      // A long gap (a hidden tab, say) counts as one short frame, not as time to catch up on.
      const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.05) : 0;
      this.last = now;
      const steps = Math.max(1, Math.ceil(dt / 0.004));
      for (let i = 0; i < steps; i++) this.step(dt / steps);
      this.draw();
      this.frame = requestAnimationFrame(tick);
    };
    this.draw();
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.stillTimer);
  }

  setAsleep(asleep: boolean) {
    if (asleep === this.asleep) return;
    this.asleep = asleep;
    this.zNext = 0.9;
    if (this.still) {
      if (asleep) this.greetAt = null;
      this.settle();
    }
  }

  /** `after` leaves time to wake up first. */
  greet(after = 0) {
    if (this.greetAt !== null) return;
    if (this.still) {
      this.greetAt = GREET_STILL;
      this.settle();
      clearTimeout(this.stillTimer);
      this.stillTimer = window.setTimeout(() => {
        this.greetAt = null;
        this.settle();
      }, 1800);
      return;
    }
    this.greetAt = -after;
  }

  lookAt(clientX: number, clientY: number) {
    const box = this.svg.getBoundingClientRect();
    const dx = clientX - (box.left + box.width / 2), dy = clientY - (box.top + box.height * 0.29);
    this.pointer = { x: dx / Math.hypot(dx, 190), y: dy / Math.hypot(dy, 190) };
  }

  lookAhead() {
    this.pointer = { x: 0, y: 0 };
  }

  /** No motion: go straight to where everything would come to rest, and draw that once. */
  private settle() {
    const s = this.asleep ? 1 : 0;
    this.sleep.snap(s);
    this.lids.snap(s);
    this.greeting.snap(1);
    this.breath = this.sway = 0;
    this.blinkAt = 9;
    const rest = [this.turnX, this.turnY, this.eyeX, this.eyeY, this.leanX, this.neckY, this.earX, this.earY, ...this.endX, this.endY, ...this.tailX, this.tailY];
    rest.forEach((r) => r.snap(0));
    const at = this.body(), head = this.head(at.y);
    this.earX.snap(head.pull);
    this.earY.snap(head.y);
    this.zAge = Array.from({ length: Z_COUNT }, (_, i) => (s && i < 3 ? Z_LIFE * [0.15, 0.45, 0.75][i] : Infinity));
    this.draw();
  }

  // How far into the greeting he is, already faded out if sleep interrupts it.
  private act() {
    const t = this.greetAt ?? -1, on = this.greeting.x;
    const air = clamp((t - HOP.from) / (HOP.to - HOP.from));
    const beat = clamp((t - WAVE.from) / (WAVE.to - WAVE.from));
    return {
      hop: on * HOP.height * 4 * air * (1 - air),
      crouch: on * (hold(t, 0, 0.13, 0.13, 0.25) - 0.35 * hold(t, 0.2, 0.3, 0.34, 0.54) + 0.8 * hold(t, 0.52, 0.62, 0.62, 0.86)),
      raise: on * (hold(t, 0.36, 0.68, 1.52, 1.94) + 0.07 * hold(t, 0.5, 0.66, 0.66, 0.82)),
      wave: on * Math.sin(beat * TAU * WAVE.count) * hold(beat, 0, 0.07, 0.93, 1),
      follow: on * Math.sin((beat - 0.07) * TAU * WAVE.count) * hold(beat, 0.05, 0.2, 0.85, 1),
      happy: on * hold(t, 0.2, 0.36, 1.62, 1.86),
      laugh: on * hold(t, 0.24, 0.44, 1.5, 1.82),
      tilt: on * hold(t, 0.4, 0.75, 1.5, 1.95),
    };
  }

  private body() {
    const a = this.act();
    return { a, drop: 14 * a.crouch, y: 14 * a.crouch - a.hop, x: 3 * this.leanX.x };
  }

  private head(bodyY: number) {
    const s = this.sleep.x, a = this.act();
    const lift = Math.sin(this.breath - 0.5) * lerp(1.5, 2.4, s);
    const x = 5 * this.turnX.x, roll = 3 * this.turnX.x - 4 * a.tilt - 0.9 * a.follow + 8 * s;
    const y = -lift + 14 * s + 4 * this.turnY.x + 0.4 * (this.neckY.x - bodyY);
    return { x, y, roll, pull: x + 9 * this.turnX.x + 1.1 * roll };
  }

  private step(dt: number) {
    const awake = !this.asleep;
    this.sleep.step(awake ? 0 : 1, dt);
    this.lids.step(awake ? 0 : 1, dt);
    this.greeting.step(awake ? 1 : 0, dt);
    const s = this.sleep.x;
    this.breath += (dt * TAU) / lerp(3.2, 5.6, s);
    this.sway += (dt * TAU) / lerp(3.6, 6.5, s);

    if (this.greetAt !== null) {
      this.greetAt += dt;
      if (this.greetAt > GREET_END || (this.asleep && this.greeting.x < 0.004)) this.greetAt = null;
    }

    this.blinkAt += dt;
    if (awake && s < 0.1 && this.greetAt === null) this.blinkIn -= dt;
    if (this.blinkIn < 0) {
      this.blinkAt = 0;
      this.blinkIn = Math.random() < 0.2 ? 0.32 : 2.2 + Math.random() * 3.2;
    }

    const heed = (1 - s) * (this.greetAt === null ? 1 : 1 - 0.6 * hold(this.greetAt, 0, 0.3, 1.6, 2));
    const gx = this.pointer.x * heed, gy = this.pointer.y * heed;
    this.turnX.step(gx, dt);
    this.turnY.step(gy, dt);
    this.eyeX.step(gx, dt);
    this.eyeY.step(gy, dt);
    this.leanX.step(gx, dt);

    const b = this.body();
    this.neckY.step(b.y, dt);
    const h = this.head(b.y);
    this.earX.step(h.pull, dt);
    this.earY.step(b.y + h.y, dt);
    const chest = b.x + 6 * this.turnX.x;
    this.endX[1].step(this.endX[0].step(chest, dt), dt);
    this.endY.step(b.y, dt);
    const rump = b.x + 7 * this.turnX.x;
    this.tailX[2].step(this.tailX[1].step(this.tailX[0].step(rump, dt), dt), dt);
    this.tailY.step(b.y, dt);

    // Each z starts a little after the one before; when he wakes no more come.
    for (let i = 0; i < Z_COUNT; i++) this.zAge[i] += dt;
    if (this.asleep && s > 0.6) {
      this.zNext -= dt;
      if (this.zNext <= 0) {
        const free = this.zAge.findIndex((age) => age > Z_LIFE);
        if (free >= 0) this.zAge[free] = 0;
        this.zNext = Z_EVERY;
      }
    }
  }

  private set(part: string, attrs: Record<string, string | number>) {
    const el = this.parts.get(part);
    if (el) for (const k in attrs) el.setAttribute(k, typeof attrs[k] === 'number' ? n(attrs[k]) : (attrs[k] as string));
  }

  private draw() {
    const s = this.sleep.x;
    const { a, ...b } = this.body();
    const h = this.head(b.y);
    const breath = Math.sin(this.breath) * lerp(1, 1.5, s);
    const tx = this.turnX.x, ty = this.turnY.x;

    // Body: the feet stay put while the rest sinks over them; in the air they trail a little.
    const high = a.hop / HOP.height;
    this.set('shadow', { transform: `translate(280 529) scale(${n(1 - 0.24 * high)} 1)`, 'fill-opacity': 0.12 - 0.04 * high });
    this.set('legs', { transform: `translate(0 ${n(-a.hop + 3 * high)})` });
    const trunk = `translate(280 ${n(498 + b.y)}) rotate(${n(1.2 * this.leanX.x)}) scale(${(1 + 0.035 * a.crouch).toFixed(4)} ${(1 - 0.05 * a.crouch).toFixed(4)}) translate(-280 -498)`;
    this.set('rump', { transform: trunk });
    this.set('upper', { transform: trunk });
    this.set('torso', { transform: `translate(280 498) scale(${(1 + 0.008 * breath).toFixed(4)} ${(1 + 0.011 * breath).toFixed(4)}) translate(-280 -498)` });
    const chestY = -1.5 * breath;

    // Tail
    const wag = lerp(1, 0.5, s);
    const fall = clamp(this.tailY.x - b.y, -30, 30);
    const pulls = [this.tailX[0].x - (b.x + 7 * tx), this.tailX[1].x - this.tailX[0].x, this.tailX[2].x - this.tailX[1].x];
    this.tail.pose((i) => {
      const swing = i < 2 ? 0 : i < 4 ? pulls[0] : i < 6 ? pulls[1] : pulls[2];
      return wag * 0.95 * Math.sin(this.sway - i * 0.5) * (i ? 1 : 0.4) + 0.42 * swing - 0.09 * fall * (i ? 1 : 0.5);
    });
    this.tailSkins.forEach((skin, i) => this.set(i ? `band${i - 1}` : 'tail', { d: skin() }));

    // Scarf
    this.set('scarf', { transform: `translate(${n(1.2 * tx)} ${n(chestY)}) rotate(${n(0.25 * h.roll)} 280 332)` });
    const s0 = this.endX[0].x - (b.x + 6 * tx), s1 = this.endX[1].x - this.endX[0].x;
    const flap = clamp(this.endY.x - b.y, -30, 30);
    this.end.pose((i) => (i === 0 ? -1.5 * s0 + 0.5 * flap : i === 1 ? -1.1 * s0 - 0.6 * s1 + 0.35 * flap : -2.1 * s1 + 0.4 * flap) + 0.45 * Math.sin(this.breath - 0.8 * i));
    this.set('end', { d: this.endSkins[0]() });
    this.set('endStripe', { d: this.endSkins[1]() });

    // Arms: a shoulder, an elbow and a hand, drawn as one soft curve.
    const flail = clamp(-(this.endY.x - b.y), -12, 26);
    this.arm('L', 227, 350 + chestY, 180 - 38 + 0.9 * flail, 42, 88 + 1.2 * flail + 0.8 * breath, 50);
    const r = a.raise;
    this.arm(
      'R',
      lerp(333, 336, r),
      lerp(350, 356, r) + chestY,
      38 - 0.9 * flail * (1 - r) + 7 * r - 22 * 4 * r * (1 - r) - 5 * a.wave * r,
      lerp(42, 84, r),
      lerp(92 -1.2 * flail * (1 - r) - 0.8 * breath, -70, r) - 17 * a.wave * r,
      lerp(50, 97, r),
      r,
      a.follow,
    );

    // Head
    this.set('head', { transform: `translate(${n(h.x + 1.2 * this.leanX.x)} ${n(h.y)}) rotate(${n(h.roll)} 280 310)` });
    const drag = clamp(this.earX.x - h.pull, -16, 16), sink = clamp(this.earY.x - (b.y + h.y), -26, 26);
    const ears = `translate(${n(-2.5 * tx)} ${n(-1.5 * ty)})`;
    this.set('earL', { transform: `${ears} rotate(${n(1.5 * drag - 0.8 * sink - 3 * s)} 208 178)` });
    this.set('earR', { transform: `${ears} rotate(${n(1.5 * drag + 0.8 * sink + 3 * s)} 352 178)` });

    const fx = 9 * tx, fy = ty * (ty > 0 ? 4.5 : 8);
    this.set('face', { d: face(fx * 0.8) });
    this.set('brows', { transform: `translate(${n(fx * 0.8)} ${n(fy * 0.8 - 3 * a.happy + 1.5 * s)})` });
    this.set('muzzle', { transform: `translate(${n(fx * 1.25)} ${n(fy)})` });
    this.set('snout', { transform: `translate(${n(fx * 0.4)} ${n(fy * 0.35)})` });
    this.eyes(fx, fy, a.happy);
    this.mouth(a.laugh);
    this.zs();
  }

  private arm(side: string, sx: number, sy: number, a1: number, l1: number, a2: number, l2: number, raised = 0, flick = 0) {
    // Keep the drawn curve the same length however far the elbow is bent, or a straight arm would look stretched.
    const chord = Math.hypot(l1 * Math.cos(a1 * RAD) + l2 * Math.cos(a2 * RAD), l1 * Math.sin(a1 * RAD) + l2 * Math.sin(a2 * RAD));
    const fit = lerp(85, 125, raised) / ((2 * chord + l1 + l2) / 3);
    l1 *= fit;
    l2 *= fit;
    const ex = sx + l1 * Math.cos(a1 * RAD), ey = sy + l1 * Math.sin(a1 * RAD);
    const hx = ex + l2 * Math.cos(a2 * RAD), hy = ey + l2 * Math.sin(a2 * RAD);
    this.set(`arm${side}`, { d: `M${n(sx)} ${n(sy)}Q${n(ex)} ${n(ey)} ${n(hx)} ${n(hy)}` });
    // The palm turns to us as the arm comes up.
    const palm = ramp(raised, 0.5, 0.95);
    this.set(`hand${side}`, { transform: `translate(${n(hx)} ${n(hy)}) rotate(${n(a2 + 72 - 7 * flick)})` });
    this.set(`palm${side}`, { transform: `scale(${n(lerp(0.4, 1, palm))} ${n(lerp(0.7, 1, palm))})`, opacity: ramp(palm, 0.05, 0.6) });
  }

  private eyes(fx: number, fy: number, happy: number) {
    const lids = ramp(this.lids.x, 0, 0.95);
    const t = this.blinkAt;
    const blink = hold(t, 0, 0.075, 0.105, 0.25);
    const open = (1 - lids) * (1 - happy) * (1 - blink), shut = 1 - open;
    // Closed eyes sag when he sleeps or blinks and arch when he is happy.
    const down = lids + 0.75 * blink, share = happy / (happy + down || 1);
    const endY = lerp(-4.5, 3.5, share) * shut, bend = lerp(12.2, -11.8, share);
    const half = lerp(9.5, 18 - 3 * blink * (1 - lids), shut), cx = lerp(half, 14, shut);
    const top = lerp(-16.7, bend, shut), low = lerp(16.7, bend, shut);
    const d = `M${n(-half)} ${n(endY)}C${n(-cx)} ${n(top)} ${n(cx)} ${n(top)} ${n(half)} ${n(endY)}C${n(cx)} ${n(low)} ${n(-cx)} ${n(low)} ${n(-half)} ${n(endY)}Z`;
    const ex = fx + 3.5 * this.eyeX.x, ey = fy + 3 * this.eyeY.x;
    const shine = ramp(open, 0.45, 0.95);
    const glint = `translate(${n(-4 + 2.4 * this.eyeX.x)} ${n(-6 + 2.4 * this.eyeY.x)}) scale(${n(shine)})`;
    for (const [side, x] of [['L', 231], ['R', 329]] as const) {
      this.set(`eye${side}`, { transform: `translate(${n(x + ex)} ${n(229 + ey)})` });
      this.set(`lid${side}`, { d });
      this.set(`glint${side}`, { transform: glint });
    }
  }

  private mouth(o: number) {
    // The two curls of the closed mouth first straighten into one smile, then the jaw drops from it.
    const smile = ramp(o, 0, 0.5), jaw = ramp(o, 0.25, 1);
    const m = (shut: number, wide: number, dropped = wide) => n(lerp(lerp(shut, wide, smile), dropped, jaw));
    const mir = (shut: number, wide: number, dropped = wide) => n(560 - lerp(lerp(shut, wide, smile), dropped, jaw));
    const left = `${m(260, 264.5)} ${m(277, 281.5)}`, right = `${mir(260, 264.5)} ${m(277, 281.5)}`;
    const upper = `C${m(263, 269)} ${m(283, 283.5)} ${m(279, 275)} ${m(284, 284.5)} 280 ${m(272, 284.5)}C${mir(279, 275)} ${m(284, 284.5)} ${mir(263, 269)} ${m(283, 283.5)} ${right}`;
    const lower = `C${mir(263, 269, 264)} ${m(283, 283.5, 297)} ${mir(279, 275, 270)} ${m(284, 284.5, 306)} 280 ${m(272, 284.5, 306)}C${m(279, 275, 270)} ${m(284, 284.5, 306)} ${m(263, 269, 264)} ${m(283, 283.5, 297)} ${left}`;
    const d = `M${left}${upper}${lower}Z`;
    this.set('mouth', { d, 'stroke-width': lerp(4.6, 2.4, o) });
    this.set('mouthClip', { d });
    this.set('tongue', { cy: lerp(290, 304.5, o), ry: 8.5 * ramp(o, 0.2, 1) });
  }

  private zs() {
    const calm = ramp(this.sleep.x, 0.15, 0.8);
    this.zAge.forEach((age, i) => {
      const p = clamp(age / Z_LIFE), alive = age < Z_LIFE;
      const x = lerp(368, 460, p) + 5 * Math.sin(p * 7) * p, y = lerp(131, 30, p);
      this.set(`z${i}`, {
        transform: `translate(${n(x)} ${n(y)}) rotate(${n(7 * Math.sin(p * 6))}) scale(${n(lerp(0.42, 1.12, p))})`,
        opacity: alive ? ramp(p, 0, 0.14) * (1 - ramp(p, 0.78, 1)) * calm : 0,
      });
    });
  }
}
