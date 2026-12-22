import { Spring, Strip, clamp, mix, smoothstep, track } from './motion';

/*
 * One clock moves everything. Three layers are added up each frame, so any of them
 * can start, stop or overlap another without a jump:
 *   rest   breathing, sway, blinks and the look at the pointer
 *   greet  a fixed timeline that begins and ends exactly in the rest pose
 *   sleep  a spring from 0 (awake) to 1 (asleep) that the other two fade against
 * Ears, scarf end and tail are pendulums, pushed by the acceleration of what carries them.
 *
 * Units are px, degrees and seconds. The origin is on the ground between his feet, y down.
 */

export type Rig = { greet(): void; setAsleep(asleep: boolean): void; destroy(): void };

const RAD = Math.PI / 180;
const HIP = -62; // height of the hips at rest
const NECK = -156; // from the hips
const SHOULDER = { x: 66, y: -128 }; // from the hips

// ---- The greeting ----------------------------------------------------------

const JUMP = 0.3, LAND = 0.7, HEIGHT = 46, REACH = -7;
const LAUNCH = (4 * HEIGHT) / (LAND - JUMP);
const GREET = 2.25;
const WAVE_FROM = 1.02, WAVE = 0.27; // three of them

const crouch = track([0, 0], [0.19, 21], [JUMP, REACH, -LAUNCH]);
const landing = track([LAND, REACH, LAUNCH], [0.8, 15], [1.02, -2], [1.2, 0]);
/** How far the hips are below rest: down into the crouch, a true arc, down again on landing. */
const hipTrack = (t: number) => {
  if (t < JUMP) return crouch(t);
  if (t >= LAND) return landing(t);
  const u = (t - JUMP) / (LAND - JUMP);
  return REACH - 4 * HEIGHT * u * (1 - u);
};
const stretch = track([0, 0], [0.19, -0.075], [0.32, 0.055], [0.5, 0], [0.68, 0.035], [0.81, -0.08], [1.03, 0.015], [1.2, 0]);
const flare = track([0, 0], [0.18, -7], [0.42, 34], [0.62, 26], [0.84, -3], [1.05, 0]);
const tuck = track([JUMP, 0], [0.5, 1], [LAND, 0]);
const shoulderUp = track([0.7, 0], [1.02, 1.04], [1.16, 1], [1.8, 1], [2.2, 0]);
const elbowUp = track([0.76, 0], [1.08, 1], [1.8, 1], [2.25, 0]);
const joy = track([0.24, 0], [0.42, 1], [1.88, 1], [2.1, 0]);
const waveSize = track([WAVE_FROM - 0.06, 0], [WAVE_FROM + 0.08, 1], [WAVE_FROM + 3 * WAVE - 0.1, 1], [WAVE_FROM + 3 * WAVE + 0.06, 0]);
const waveAt = (t: number, lag = 0) => waveSize(t) * Math.sin(((t - WAVE_FROM - lag) / WAVE) * 2 * Math.PI);

// ---- Tail, arms and scarf end ----------------------------------------------

const TAIL_JOINTS = 7;
const tailShape = track([0, 98], [0.16, 82], [0.45, 12], [0.72, -8], [1, 30]);
const tail = new Strip(280, (s) => {
  const fluff = 1 + 0.03 * Math.cos((s - 0.09) * 2 * Math.PI * 6);
  const tip = s < 0.84 ? 1 : Math.sqrt(Math.max(0, 1 - ((s - 0.84) / 0.16) ** 2));
  return mix(25, 41, smoothstep(0, 0.6, s)) * fluff * tip;
}, 64);
const STRIPES = [0.26, 0.42, 0.58, 0.74];
const stripeBow = (u: number) => 0.035 * (1 - u * u);

const arm = new Strip(82, (s) => mix(15, 13, s), 28);

const SCARF_JOINTS = 4, SCARF_SEGMENT = 21;
const scarf = new Strip(SCARF_JOINTS * SCARF_SEGMENT, (s) => mix(11, 16, s), 24);

/** The value at s (0 to 1) along a chain of joints. */
const along = (joints: Spring[], s: number) => {
  const f = s * (joints.length - 1), i = Math.min(joints.length - 2, Math.floor(f)), k = f - i;
  return mix(joints[i].x, joints[i + 1].x, mix(k, smoothstep(0, 1, k), 0.5));
};

/** Speed and acceleration of something known only by where it is. */
class Follow {
  v = 0;
  a = 0;
  private x: number | undefined;
  see(x: number, dt: number) {
    const v = this.x === undefined ? 0 : (x - this.x) / dt;
    this.a = this.x === undefined ? 0 : clamp((v - this.v) / dt, -9000, 9000);
    this.v = v;
    this.x = x;
  }
  forget() {
    this.x = undefined;
    this.v = this.a = 0;
  }
}

const Z_EVERY = 1.15, Z_LIFE = 3.4;
const SIDES = [['L', -1], ['R', 1]] as const;

export function createRig(svg: SVGSVGElement): Rig {
  const parts: Record<string, SVGElement> = {};
  for (const el of svg.querySelectorAll<SVGElement>('[data-p]')) parts[el.dataset.p!] = el;
  const put = (part: string, x: number, y: number, turn = 0, sx = 1, sy = sx) =>
    parts[part].setAttribute(
      'transform',
      `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`,
    );
  const draw = (part: string, d: string) => parts[part].setAttribute('d', d);
  const fade = (part: string, opacity: number) => parts[part].setAttribute('opacity', opacity.toFixed(3));
  /** Path data from numbers and letters. */
  const path = (...bits: (string | number)[]) => bits.map((b) => (typeof b === 'number' ? b.toFixed(2) : b)).join(' ');

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, stillTimer = 0;

  let asleep = false;
  let greetT = -1; // seconds into the greeting, or -1
  let again = false;

  const look = { x: 0, y: 0 }; // where the pointer is, -1 to 1 each way
  const sleep = new Spring();
  const headX = new Spring(), headY = new Spring();
  const eyeX = new Spring(), eyeY = new Spring();
  const bob = new Spring(); // the head's weight on the neck
  const earL = new Spring(), earR = new Spring();
  const tailJoints = Array.from({ length: TAIL_JOINTS }, () => new Spring());
  const scarfJoints = Array.from({ length: SCARF_JOINTS }, () => new Spring());
  const carryX = new Follow(), carryY = new Follow();

  let breath = 0, sway = 0; // phases, so that a change of pace never jumps
  let blinkT = -1, nextBlink = 1.6;
  let nextZ = 0, zTurn = 0;
  const zs = Array.from({ length: 4 }, () => ({ age: Z_LIFE }));
  const zShow = new Spring();

  const hips = () => (greetT < 0 ? 0 : hipTrack(greetT)) + 4 * sleep.x;

  function advance(dt: number) {
    if (greetT >= 0) {
      greetT += dt;
      if (greetT >= GREET) {
        greetT = again ? greetT - GREET : -1;
        again = false;
      }
    }
    const s = sleep.x, awake = asleep ? 0 : 1;
    breath += dt * 2 * Math.PI * mix(0.3, 0.17, s);
    sway += dt * 2 * Math.PI * mix(0.24, 0.1, s);

    carryX.see(headX.x * 30, dt);
    carryY.see(hips() + 12 * s + headY.x * 10, dt);
    const { a: ax, v: vx } = carryX, { a: ay, v: vy } = carryY;

    const steps = Math.ceil(dt * 240), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      sleep.step(1 - awake, awake ? 6.5 : 4.2, 1, h);
      zShow.step(1 - awake, awake ? 9 : 5, 1, h);
      headX.step(look.x * awake, 8.5, 0.86, h);
      headY.step(look.y * awake, 8.5, 0.86, h);
      eyeX.step(look.x * awake, 20, 1, h);
      eyeY.step(look.y * awake, 20, 1, h);
      bob.step(0, 19, 0.5, h, -0.32 * ay);

      // Upright ears: they lean back from a turn, and spread or lift as he goes up or down.
      const droop = 15 * s;
      earL.step(-droop, 15, 0.27, h, -7 * ax + 0.75 * ay);
      earR.step(droop, 14, 0.27, h, -7 * ax - 0.75 * ay);

      // Each tail joint chases the one before it, more loosely towards the tip.
      tailJoints.forEach((j, n) => {
        const k = n / (TAIL_JOINTS - 1);
        const before = n ? tailJoints[n - 1].x : 0;
        const wag = Math.sin(sway - k * 1.7) * mix(1.2, 3.4, k) * mix(1, 0.55, s);
        j.step(before + wag, mix(15, 9, k), 0.42, h, -1.9 * k * ax + 0.5 * mix(0.4, 1, k) * ay);
      });

      // The scarf end hangs: gravity, the push of what carries it, and the air it is dragged through.
      const fx = -1.9 * ax - 5 * vx + 26 * Math.sin(sway * 1.3) + 2.5 * Math.max(0, vy);
      const fy = 2100 - 0.9 * ay - 3.6 * vy;
      scarfJoints.forEach((j, n) => {
        const a = (j.x + 3) * RAD;
        const turn = (-fx * Math.cos(a) - fy * Math.sin(a)) / (SCARF_SEGMENT * (1 + n * 0.35));
        j.step(n ? scarfJoints[n - 1].x : 0, 7, 0.55, h, clamp(turn, -160, 160) / RAD);
      });
    }

    if (blinkT >= 0) {
      blinkT += dt;
      if (blinkT > 0.24) blinkT = -1;
    } else if ((nextBlink -= dt) < 0) {
      if (!asleep && s < 0.05 && greetT < 0) blinkT = 0;
      nextBlink = Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 3.2;
    }

    for (const z of zs) z.age = Math.min(Z_LIFE, z.age + dt);
    if (!asleep || s < 0.8) nextZ = 0;
    else if ((nextZ -= dt) < 0) {
      zs[zTurn].age = 0;
      zTurn = (zTurn + 1) % zs.length;
      nextZ = Z_EVERY;
    }
  }

  function render() {
    const t = greetT, on = t >= 0, s = sleep.x;
    const g = (f: (t: number) => number) => (on ? f(t) : 0);
    const inhale = still.matches ? 0 : Math.sin(breath) * mix(1, 1.7, s);
    const hx = headX.x, hy = headY.x;

    // Hips, legs, feet
    const drop = hips();
    const lift = on && t > JUMP && t < LAND ? hipTrack(t) - REACH : 0; // the feet leave the ground with the hips
    const tucked = g(tuck);
    const hipX = hx * 3, hipY = HIP + drop;
    for (const [side, dir] of SIDES) {
      const footX = dir * 42, footY = -20 + lift - tucked * 7;
      const knee = 5 + (drop - lift) * 0.6 + tucked * 4;
      const topX = hipX + dir * 40, midX = (topX + footX) / 2 + dir * knee * 0.5, midY = (hipY + footY) / 2;
      draw(`leg${side}`, path('M', topX - 24, hipY, 'Q', midX - 23, midY, footX - 22, footY + 4, 'H', footX + 22, 'Q', midX + 23, midY, topX + 24, hipY, 'Z'));
      put(`foot${side}`, footX, footY + 6, -dir * tucked * 14);
    }
    const near = 1 + lift / 130;
    put('shadow', 14 * near, 0, 0, near);

    // Everything above the hips leans a little into the look
    const lean = hx * 1.6 - s * 1.2;
    put('upper', hipX, hipY, lean);
    const sy = 1 + g(stretch) + inhale * 0.008 - 0.012 * s;
    const sx = 1 - g(stretch) * 0.75 + inhale * 0.011 + 0.01 * s;
    put('torso', 0, 0, 0, sx, sy);

    // Arms: 0 hangs down, positive swings out to the side he waves on
    const wake = 1 - smoothstep(0, 0.9, s);
    const up = g(shoulderUp) * wake, bend = g(elbowUp) * wake;
    const wave = g(waveAt) * wake, out = g(flare);
    const armX = SHOULDER.x * sx, armY = SHOULDER.y * sy;
    const reach = (side: 'L' | 'R', x: number, shoulder: number, elbow: number, wrist: number) => {
      arm.lay(x, armY, (k) => Math.PI + (shoulder + elbow * smoothstep(0.36, 0.72, k)) * RAD);
      draw(`arm${side}`, arm.piece(0, 1));
      put(`shoulder${side}`, x, armY);
      put(`paw${side}`, arm.end.x, arm.end.y, shoulder + elbow + wrist);
    };
    reach(
      'L',
      -armX,
      mix(13 + out - inhale * 0.7 - s * 5, 105 + wave * 5, up),
      mix(-11 + out * 0.3, 44 + wave * 26, bend),
      g((t) => waveAt(t, 0.045)) * wake * 13,
    );
    reach('R', armX, -13 - out + inhale * 0.7 + s * 5 - up * 5, 11 - out * 0.3, 0);
    fade('pads', smoothstep(0.35, 0.9, bend));

    // Scarf
    const neckY = NECK * sy;
    put('neck', hx * 2, neckY, hx * 1.5 - s * 2, sx, 1);
    scarf.lay(36, 26, (k) => Math.PI + along(scarfJoints, k) * RAD);
    draw('scarf', scarf.piece(0, 1));
    draw('scarfBand', scarf.piece(0.7, 0.82));

    // Head. Features slide over it by how near they are to the viewer, which reads as a turn.
    put('head', hx * 9 - s * 5, neckY + 4 + hy * 4 + s * 13 - inhale * 1.1 + bob.x, hx * 4 - s * 11 + up * 5 + wave * 1.2);
    const down = hy + s * 0.75;
    put('ears', -hx * 6, -down * 5);
    put('earL', -66, -132, earL.x);
    put('earR', 66, -132, earR.x);
    put('cheeks', hx * 7, down * 5);
    put('brows', hx * 9, down * 8 - g(joy) * 3 * wake);
    put('muzzle', hx * 13, down * 9);
    put('nose', hx * 17, down * 11);

    // Eyes: an upper and a lower lid. They meet low for a blink or sleep, high for joy.
    const blink = blinkT < 0 ? 0 : smoothstep(0, 0.08, blinkT) * (1 - smoothstep(0.11, 0.24, blinkT));
    const shut = 1 - (1 - blink) * (1 - smoothstep(0.05, 0.8, s));
    const happy = g(joy) * wake;
    const upper = mix(mix(-15, 6, shut), -10, happy), lower = mix(mix(14, 6, shut), -10, happy);
    const wide = mix(mix(11, 13, shut), 14.5, happy);
    // A cubic with level handles peaks at 3/4 of their height.
    const u = (upper * 4) / 3, l = (lower * 4) / 3;
    const lids = path('M', -wide, 0, 'C', -wide, u, wide, u, wide, 0, 'C', wide, l, -wide, l, -wide, 0, 'Z');
    const open = (lower - upper) / 29;
    for (const [side, dir] of SIDES) {
      put(`eye${side}`, dir * 47 + hx * 10 + eyeX.x * 6, -84 + down * 8 + eyeY.x * 5 + happy * 4);
      draw(`lid${side}`, lids);
      put(`glint${side}`, eyeX.x * 3, eyeY.x * 3 + (upper + lower) / 2, 0, smoothstep(0.35, 0.9, open));
    }

    // Mouth: a small smile that opens when he is happy
    const lip = -32 + 4 * mix(1, 0.6, s), corner = -34 - 2 * happy, chin = -29 + happy * 13;
    draw('mouth', path('M', 0, -44, 'V', -36, 'C', -3, lip, -11, lip, -14, corner, 'C', -10, chin, 10, chin, 14, corner, 'C', 11, lip, 3, lip, 0, -36, 'Z'));

    // Tail
    tail.lay(hipX + 32, hipY - 6, (k) => (tailShape(k) + along(tailJoints, k) + lean + s * 10 * k) * RAD);
    draw('tail', tail.piece(0, 1));
    draw('stripes', STRIPES.map((k) => tail.piece(k, k + 0.075, stripeBow)).join('') + tail.piece(0.9, 1, stripeBow));

    // z's
    zs.forEach((z, i) => {
      const k = z.age / Z_LIFE;
      put(`z${i}`, 78 + 46 * k + Math.sin(k * 7) * 8, -345 - 105 * k, Math.sin(k * 6) * 10 + 4, mix(0.55, 1.35, k));
      fade(`z${i}`, 0.8 * smoothstep(0, 0.15, k) * (1 - smoothstep(0.65, 1, k)) * clamp(zShow.x, 0, 1));
    });
  }

  function tick(now: number) {
    // The change event is not always delivered to a page that is busy animating, so look here too.
    if (still.matches) return start();
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    if (dt <= 0) return;
    last = now;
    advance(dt);
    render();
  }

  /** Reduced motion: no clock at all, only a change from one still picture to another. */
  function pose() {
    for (const j of [headX, headY, eyeX, eyeY, bob, ...tailJoints, ...scarfJoints]) j.set(0);
    const s = asleep ? 1 : 0;
    sleep.set(s);
    zShow.set(s);
    earL.set(-15 * s);
    earR.set(15 * s);
    blinkT = -1;
    zs.forEach((z, i) => (z.age = asleep && i < 3 ? Z_LIFE * (0.12 + i * 0.27) : Z_LIFE));
    render();
  }

  function start() {
    cancelAnimationFrame(frame);
    clearTimeout(stillTimer);
    greetT = -1;
    again = false;
    carryX.forget();
    carryY.forget();
    if (still.matches) return pose();
    render();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const onPointer = (e: PointerEvent) => {
    const box = svg.getBoundingClientRect();
    const dx = e.clientX - (box.left + 180), dy = e.clientY - (box.top + 125);
    const far = Math.hypot(dx, dy, 130);
    look.x = dx / far;
    look.y = dy / far;
  };
  const onLeave = () => {
    look.x = look.y = 0;
  };
  const onLift = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') onLeave();
  };

  const listening = new AbortController(), { signal } = listening;
  addEventListener('pointermove', onPointer, { passive: true, signal });
  addEventListener('pointerdown', onPointer, { passive: true, signal });
  addEventListener('pointerup', onLift, { signal });
  addEventListener('pointercancel', onLift, { signal });
  document.documentElement.addEventListener('pointerleave', onLeave, { signal });
  still.addEventListener('change', start, { signal });
  start();

  return {
    greet() {
      if (asleep) {
        // He sleeps on until the button wakes him, but an ear twitches.
        if (!still.matches) earR.v += 190;
      } else if (still.matches) {
        clearTimeout(stillTimer);
        greetT = WAVE_FROM + WAVE * 2.25;
        pose();
        stillTimer = window.setTimeout(() => {
          greetT = -1;
          pose();
        }, 2000);
      } else if (greetT < 0) greetT = 0;
      else if (greetT > 1.5) again = true; // too late to belong to the same click: greet once more after this
    },
    setAsleep(next) {
      if (next === asleep) return;
      asleep = next;
      again = false;
      if (still.matches) {
        clearTimeout(stillTimer);
        greetT = -1;
        pose();
      }
    },
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(stillTimer);
      listening.abort();
    },
  };
}
