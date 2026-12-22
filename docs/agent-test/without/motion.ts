// How the panda moves. Knows nothing about SVG: step() advances time, `pose` says where everything is.
// Distances are drawing units (about 1 px), angles are degrees, times are seconds.

export const WAVE_SECONDS = 2.1;
export const Z_COUNT = 4;
const Z_LIFE = 3.2;
const Z_EVERY = 0.95;

export type Pose = {
  hop: number; // height above the ground
  squash: number; // > 0 is shorter and wider
  lean: number;
  breath: number; // -1..1, scaled by how deep the breath is
  lookX: number; // -1..1, where the head is turned
  lookY: number;
  eyeX: number; // -1..1, the eyes get there before the head does
  eyeY: number;
  headRot: number;
  headDrop: number;
  earL: number;
  earR: number;
  scarf: number;
  tailBase: number;
  tailTip: number;
  armL: number;
  armUp: number; // 0 hangs, 1 is raised
  armSwing: number;
  eyeOpen: number;
  eyeHappy: number; // 0 closes as a sleepy curve, 1 as a happy arch
  mouth: number;
  zs: { p: number; alpha: number }[]; // p is how far along its way each z is
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const soft = (x: number, max: number) => max * Math.tanh(x / max);

/** Eased path through [time, value] keys. */
const keys = (t: number, k: readonly (readonly [number, number])[]) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t < k[i][0]) return lerp(k[i - 1][1], k[i][1], smooth(k[i - 1][0], k[i][0], t));
  return k[k.length - 1][1];
};

class Spring {
  v = 0;
  constructor(public hz: number, public damping: number, public x = 0) {}
  step(target: number, h: number) {
    const w = this.hz * 2 * Math.PI;
    this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h;
    this.x += this.v * h;
    return this.x;
  }
}

const HOP_UP = 0.24;
const HOP_DOWN = 0.6;
const HOP_HEIGHT = 36;
const SQUASH = [[0, 0], [0.18, 0.105], [0.31, -0.055], [0.44, -0.01], [0.59, -0.035], [0.69, 0.08], [0.84, -0.014], [0.98, 0]] as const;
const ARM = [[0.48, 0], [0.82, 1.04], [0.9, 1], [1.72, 1], [2.08, 0]] as const;
const SMILE = [[0.3, 0], [0.5, 1], [1.74, 1], [1.96, 0]] as const;

/** Everything the wave adds; all of it is zero at the start and at the end. */
const wave = (t: number) => {
  const air = (t - HOP_UP) / (HOP_DOWN - HOP_UP);
  const swingT = (t - 0.82) / 0.92;
  const swinging = swingT > 0 && swingT < 1 ? Math.sin(swingT * Math.PI * 6) * smooth(0, 0.12, swingT) * (1 - smooth(0.88, 1, swingT)) : 0;
  return {
    hop: air > 0 && air < 1 ? 4 * HOP_HEIGHT * air * (1 - air) : 0,
    squash: keys(t, SQUASH),
    arm: keys(t, ARM),
    swing: swinging,
    smile: keys(t, SMILE),
  };
};

export class PandaMotion {
  asleep = false;
  still = false;
  private aim = { x: 0, y: 0 };
  private time = 0;
  private waveT = -1;
  private waveGain = new Spring(1.5, 1, 1);
  private again = false;
  private sleep = new Spring(0.62, 1);
  private eyeX = new Spring(3.6, 1);
  private eyeY = new Spring(3.6, 1);
  private headX = new Spring(1.7, 0.85);
  private headY = new Spring(1.7, 0.85);
  // These chase the head and the hop, late and with some overshoot; the lag is what we draw.
  private earL = new Spring(3.1, 0.24);
  private earR = new Spring(3.5, 0.24);
  private scarf = new Spring(1.75, 0.2);
  private tailBase = new Spring(1.35, 0.32);
  private tailTip = new Spring(0.95, 0.28);
  private armL = new Spring(2.6, 0.35);
  private twitch = new Spring(5, 0.22);
  private breathPhase = 0;
  private swayPhase = 0;
  private blinkIn = 1.8;
  private blinkT = -1;
  private zs = Array.from({ length: Z_COUNT }, () => -1);
  private zIn = 0;
  pose: Pose;

  constructor() {
    this.pose = this.read();
  }

  lookAt(x: number, y: number) {
    this.aim = { x, y };
  }

  setAsleep(asleep: boolean) {
    if (asleep === this.asleep) return;
    this.asleep = asleep;
    this.again = false;
    this.zIn = 0;
    this.sleep.hz = asleep ? 0.62 : 1.1;
    if (this.still) this.settle();
  }

  /** Returns true if he will wave. Asleep, he only twitches an ear. */
  greet() {
    if (this.asleep) {
      if (!this.still) this.twitch.v += 260;
      return false;
    }
    if (this.waveT < 0) {
      this.waveT = 0;
      this.waveGain = new Spring(1.5, 1, 1);
      if (this.still) this.settle();
    } else if (this.waveT > WAVE_SECONDS / 2) this.again = true;
    return true;
  }

  /** For reduced motion: no in-between, only the finished pose. */
  hold(still: boolean) {
    this.still = still;
    this.waveT = -1;
    this.again = false;
    this.settle();
  }

  endStillWave() {
    this.waveT = -1;
    this.settle();
  }

  private settle() {
    this.sleep.x = this.asleep ? 1 : 0;
    this.sleep.v = 0;
    this.zs.fill(-1);
    this.pose = this.read();
  }

  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0; i < n; i++) this.tick(dt / n);
    this.pose = this.read();
  }

  private tick(h: number) {
    this.time += h;
    if (this.waveT >= 0) {
      this.waveT += h;
      // Sent to sleep in the middle of a wave: let go of it rather than cut it.
      if (this.asleep) this.waveGain.step(0, h);
      if (this.waveT >= WAVE_SECONDS || this.waveGain.x < 0.002) {
        this.waveT = this.again && !this.asleep ? 0 : -1;
        this.waveGain = new Spring(1.5, 1, 1);
        this.again = false;
      }
    }
    const s = this.sleep.step(this.asleep ? 1 : 0, h);
    const w = this.waving();
    const attention = (1 - smooth(0, 0.6, s)) * (1 - 0.65 * w.smile);
    this.eyeX.step(this.aim.x * attention, h);
    this.eyeY.step(this.aim.y * attention, h);
    this.headX.step(this.aim.x * attention, h);
    this.headY.step(this.aim.y * attention, h);

    const { side, up } = this.pull(w.hop, w.squash);
    this.earL.step(side - up * 0.5, h);
    this.earR.step(side + up * 0.5, h);
    this.scarf.step(side + up * 0.35, h);
    this.tailBase.step(side - up * 0.4, h);
    this.tailTip.step(this.tailBase.x, h);
    this.armL.step(up, h);
    this.twitch.step(0, h);

    this.breathPhase += h * lerp(1 / 3.3, 1 / 5.6, s) * 2 * Math.PI;
    this.swayPhase += h * lerp(1 / 3.9, 1 / 7, s) * 2 * Math.PI;

    if (this.waveT >= 0 && this.blinkIn < 0.9) this.blinkIn = 0.9;
    if (this.blinkT >= 0) {
      this.blinkT += h;
      if (this.blinkT > 0.24) this.blinkT = -1;
    } else if ((this.blinkIn -= h) < 0) {
      this.blinkT = 0;
      this.blinkIn = Math.random() < 0.18 ? 0.12 : 2.2 + Math.random() * 3;
    }

    for (let i = 0; i < Z_COUNT; i++) if (this.zs[i] >= 0 && (this.zs[i] += h) > Z_LIFE) this.zs[i] = -1;
    if (this.asleep && s > 0.72 && (this.zIn -= h) <= 0) {
      const free = this.zs.indexOf(-1);
      if (free >= 0) {
        this.zs[free] = 0;
        this.zIn = Z_EVERY;
      }
    }
  }

  private waving() {
    const w = wave(this.waveT);
    const g = this.waveGain.x;
    return { hop: w.hop * g, squash: w.squash * g, arm: w.arm * g, swing: w.swing * g, smile: w.smile * g };
  }

  /** The motion that loose parts lag behind. */
  private pull(hop: number, squash: number) {
    const s = this.sleep.x;
    return { side: this.headX.x * 22 + s * 9, up: hop - squash * 130 - s * 8 - this.headY.x * 9 };
  }

  private read(): Pose {
    const s = this.sleep.x;
    const w = this.waving();
    const base = { hop: w.hop, squash: w.squash, armUp: w.arm, armSwing: w.swing, eyeHappy: w.smile, mouth: w.smile };
    const headRot = 8 * s - 4 * w.smile;
    if (this.still) {
      const waving = this.waveT >= 0;
      return {
        ...base, hop: 0, squash: 0, lean: 0, breath: 0, lookX: 0, lookY: 0, eyeX: 0, eyeY: 0, earL: 0, earR: 0, scarf: 0, tailBase: 0, tailTip: 0, armL: 0, armSwing: waving ? -0.4 : 0,
        armUp: waving ? 1 : 0, eyeHappy: waving ? 1 : 0, mouth: waving ? 1 : 0, headRot: waving ? -4 : 8 * s, headDrop: 14 * s, eyeOpen: waving || s ? 0 : 1,
        zs: this.zs.map((_, i) => ({ p: 0.1 + i * 0.36, alpha: s && i < 3 ? 1 : 0 })),
      };
    }
    const { side, up } = this.pull(w.hop, w.squash);
    const blink = this.blinkT < 0 ? 0 : smooth(0, 0.08, this.blinkT) * (1 - smooth(0.12, 0.24, this.blinkT));
    const breath = Math.sin(this.breathPhase) * lerp(1, 1.7, s);
    const sway = lerp(1, 0.4, s);
    return {
      ...base,
      lean: this.headX.x * 0.8,
      breath,
      lookX: this.headX.x,
      lookY: this.headY.x,
      eyeX: this.eyeX.x,
      eyeY: this.eyeY.x,
      headRot: headRot + this.headX.x * 3.5 + w.swing * 1.3,
      headDrop: 14 * s,
      earL: soft((this.earL.x - (side - up * 0.5)) * 0.95 + this.twitch.x * 0.4, 20),
      earR: soft((this.earR.x - (side + up * 0.5)) * 0.95 + this.twitch.x, 20),
      scarf: soft((side + up * 0.35 - this.scarf.x) * 1.1, 26) + Math.sin(this.breathPhase - 0.9) * 0.9,
      tailBase: soft((this.tailBase.x - (side - up * 0.4)) * 0.35, 9) + Math.sin(this.swayPhase) * 1.6 * sway,
      tailTip: soft((this.tailTip.x - (side - up * 0.4)) * 0.4, 12) + Math.sin(this.swayPhase - 0.9) * 3.2 * sway,
      armL: soft((up - this.armL.x) * -0.55, 16) + breath * 0.5,
      eyeOpen: Math.min(1 - blink, 1 - smooth(0.1, 0.75, s), 1 - w.smile),
      zs: this.zs.map((age) => {
        const p = age / Z_LIFE;
        return { p: Math.max(0, p), alpha: age < 0 ? 0 : smooth(0, 0.14, p) * (1 - smooth(0.74, 1, p)) * smooth(0.3, 0.72, s) };
      }),
    };
  }
}
