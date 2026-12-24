/**
 * What every film here is made with: time, words, characters on the film's clock, a pointer, scenes. A film is a page whose
 * picture is a function of time: `seek(seconds)` draws that moment, render.mjs photographs it.
 * 120 beats a minute, so a beat is half a second and a bar is two. sound.py plays CUES.
 */
import { compile } from 'studio/puppet/compile';
import { parse } from 'studio/puppet/doc';
import { markup, point, set, start, tick } from 'studio/puppet/runtime.js';
import { CHARACTERS } from 'studio/puppet/characters';
import { loadFont, puppetFonts, setFontSource } from 'studio/core/fonts';
import regular from 'fonts/google-sans-flexlatest-latin-400-normal.woff';
import bold from 'fonts/google-sans-flexlatest-latin-700-normal.woff';
import code from 'fonts/google-sans-codelatest-latin-500-normal.woff';
import baloo from 'fonts/baloo-2latest-latin-700-normal.woff';

export const W = 1920, H = 1080;
export const INK = '#1d1d1f', GREY = '#86868b', PALE = '#f5f5f7', BRAND = '#fbbf79';
export const TILES = ['#ff7a5c', '#ffc94d', '#5b8def', '#ff9ec2', '#3fa37a', '#8e7cf0', '#f2e3cc', '#4fc3d9', '#b7d96b'];

// --- what is heard, and when: [second, what, how loud, where −1..1] -----------------------
export const CUES: [number, string, number?, number?][] = [];
export let shifted = 0;
export const cue = (t: number, what: string, gain = 1, pan = 0) => { CUES.push([Math.round((t + shifted) * 1000) / 1000, what, gain, pan]); };

// --- time ---------------------------------------------------------------------------------
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const inv = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const io = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const io5 = (k: number) => (k < 0.5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2);
export const outQ = (k: number) => 1 - (1 - k) ** 4;
/** 0 → 1 on a spring let go at `a`: `f` turns a second, `z` how soon it is still (1 never overshoots) */
export const sp = (t: number, a: number, f = 2, z = 0.72) => { const x = t - a; if (x <= 0) return 0; const w = 2 * Math.PI * f, q = Math.min(z, 0.999), d = w * Math.sqrt(1 - q * q); return 1 - Math.exp(-q * w * x) * (Math.cos(d * x) + ((q * w) / d) * Math.sin(d * x)); };
export const hex = (c: string) => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g)!.map(Number));
export const tint = (a: string, b: string, k: number) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], clamp(k)))).join(',')})`; };
export type Rect = [number, number, number, number];
export const between = (a: Rect, b: Rect, k: number) => a.map((v, i) => mix(v, b[i], k)) as Rect;

// --- elements -----------------------------------------------------------------------------
export const el = (p: Element, css = '', html = '') => { const e = document.createElement('div'); e.style.cssText = `position:absolute;${css}`; e.innerHTML = html; p.append(e); return e; };
export const px = (v: number) => `${Math.round(v * 100) / 100}px`;
export const place = (e: HTMLElement, [x, y, w, h]: Rect, r = 0) => { e.style.left = px(x); e.style.top = px(y); e.style.width = px(Math.max(0, w)); e.style.height = px(Math.max(0, h)); e.style.borderRadius = px(r); };
export const show = (e: HTMLElement, on: boolean) => { const v = on ? '' : 'none'; if (e.style.display !== v) e.style.display = v; };
export const tf = (e: HTMLElement, v: string) => { e.style.transform = v; };
export const see = (e: HTMLElement, o: number) => { e.style.opacity = o >= 0.999 ? '' : String(clamp(o)); show(e, o > 0.002); };

export interface Words { el: HTMLElement; bits: HTMLElement[] }
/** `*grey*`, and a new line at \n. Split into words, or into letters. */
export function words(p: Element, s: string, o: { x: number; y: number; size: number; color?: string; left?: boolean; by?: 'word' | 'letter'; weight?: number; mono?: boolean; lead?: number }): Words {
  const e = el(p, `left:${o.x}px;top:${o.y}px;font:${o.weight ?? (o.mono ? 500 : 700)} ${o.size}px/${o.lead ?? 1.06} ${o.mono ? 'Code' : 'Flex'};letter-spacing:${o.mono ? -0.01 : o.size > 60 ? -0.042 : -0.02}em;color:${o.color ?? INK};white-space:pre;text-align:${o.left ? 'left' : 'center'};transform:translate(${o.left ? '0' : '-50%'},-50%);display:none`);
  const bits: HTMLElement[] = [];
  let grey = false;
  for (const w of s.split(/(\*|\n| )/)) {
    if (w === '*') { grey = !grey; continue; }
    if (w === '\n') { e.append(document.createElement('br')); continue; }
    if (!w.trim()) { e.append(w); continue; }
    const one = document.createElement('span'); one.style.display = 'inline-block'; if (grey) one.style.color = GREY;
    if (o.by === 'letter') for (const c of w) { const l = document.createElement('span'); l.style.display = 'inline-block'; l.textContent = c; one.append(l); bits.push(l); }
    else { one.textContent = w; bits.push(one); }
    e.append(one);
  }
  return { el: e, bits };
}
export type How = 'blur' | 'rise' | 'pop' | 'side' | 'drop';
/** in at `a`, gone from `b`: one bit after another */
export function say(w: Words, t: number, a: number, b = 1e9, how: How = 'blur', gap = 0.05, out: How = 'blur') {
  const last = b + 0.3 + gap * 0.5 * w.bits.length, on = t >= a && t < last;
  show(w.el, on);
  if (!on) return;
  w.bits.forEach((e, i) => {
    const k = sp(t, a + i * gap, how === 'pop' ? 2.4 : 1.7, how === 'pop' ? 0.66 : 0.86), q = b > 1e8 ? 0 : inv(t, b + i * gap * 0.5, b + 0.26 + i * gap * 0.5), g = q * q, l = 1 - k;
    const y = (how === 'blur' ? l * 0.42 : how === 'rise' ? l * 1.5 : how === 'drop' ? -l * 1.6 : 0) + (out === 'rise' ? -g * 1.4 : out === 'blur' ? -g * 0.3 : 0), x = (how === 'side' ? l * 2.4 : 0) + (out === 'side' ? -g * 3 : 0);
    const s = (how === 'pop' ? mix(0.2, 1, k) : how === 'blur' ? mix(0.94, 1, k) : 1) * (out === 'pop' ? 1 - g : 1), blur = (how === 'blur' ? l * 16 : how === 'side' || how === 'rise' ? l * 5 : 0) + g * 14;
    e.style.opacity = String(clamp(k * 1.5) * (1 - g)); tf(e, `translate(${x.toFixed(4)}em,${y.toFixed(4)}em) scale(${s.toFixed(4)})${how === 'rise' ? ` rotate(${(l * 7).toFixed(2)}deg)` : ''}`); e.style.filter = Math.abs(blur) > 0.15 ? `blur(${Math.abs(blur).toFixed(2)}px)` : '';
  });
}

// --- characters, on the film's clock ------------------------------------------------------
export const RATE = 240, docs = new Map<string, ReturnType<typeof compile>>();
export const BOX: Record<string, number[]> = { bram: [30, 30, 420, 450], dex: [20, 90, 600, 550], hoot: [100, 150, 360, 446], juno: [30, 30, 420, 450], lotl: [10, 20, 460, 490], mika: [40, 60, 480, 620], otis: [30, 30, 420, 450], pip: [10, 10, 460, 460], streak: [125, 135, 390, 390], suki: [8, 90, 584, 570], volt: [30, 165, 420, 540] };
export const SKIN: Record<string, string> = { bram: '#4fc3d9', dex: '#3a2f6b', hoot: '#5b8def', juno: '#ffc94d', lotl: '#ffe0b8', mika: '#ffc94d', otis: '#3fa37a', pip: '#ff9ec2', streak: '#8e7cf0', suki: '#8fd3e8', volt: '#f2e3cc' };
export type Does = [number, string, (number | boolean | string | [number, number])?];
export class Actor {
  d; st; n = 0; private left: Does[] = [];
  /** `at`: the second of the film its own clock starts */
  constructor(id: string, public at: number, public cues: Does[] = [], public each?: (T: number, me: Actor) => void, public from?: Record<string, number | string | boolean>) {
    if (!docs.has(id)) docs.set(id, compile(parse(CHARACTERS.find((c) => c.id === id)!.text).puppet));
    this.d = docs.get(id)!; this.st = this.fresh();
  }
  fresh() { this.n = 0; this.left = [...this.cues].sort((a, b) => a[0] - b[0]); return start(this.d, { inputs: this.from, seed: 7 }); }
  to(T: number) {
    const n = Math.max(0, Math.floor((T - this.at) * RATE + 1e-6));
    if (n < this.n) this.st = this.fresh();
    while (this.n < n) {
      const now = this.at + this.n / RATE;
      while (this.left.length && this.left[0][0] <= now) { const [, k, v] = this.left.shift()!; if (!set(this.d, this.st, k, v ?? true)) throw new Error(`${this.d.n} has no ${k}`); }
      this.each?.(now, this); tick(this.d, this.st, 1000 / RATE); this.n++;
    }
  }
  /** looks at a point of the picture, as it would at a pointer there */
  eye(x: number, y: number, cx: number, cy: number, w: number) { point(this.d, this.st, x - cx, y - cy, w, Math.max(260, w * 1.2)); }
}
export let ids = 0;
export class View {
  e: HTMLElement; id = `v${ids++}`; was = -1; svg = '';
  constructor(p: Element, public a: Actor, public box: number[], css = '', public also?: (e: HTMLElement) => void) { this.e = el(p, css); }
  html(T: number) { this.a.to(T); if (this.a.n !== this.was) { this.was = this.a.n; this.svg = markup(this.a.d, this.a.st, { id: this.id, bg: null as unknown as string, box: this.box }).replace(/width="[^"]*" height="[^"]*"/, 'width="100%" height="100%" preserveAspectRatio="xMidYMax meet" style="overflow:visible;display:block"'); } return this.svg; }
  draw(T: number) { const was = this.was, s = this.html(T); if (this.was !== was || !this.e.firstChild) { this.e.innerHTML = s; this.also?.(this.e); } }
}
export const actorView = (p: Element, id: string, a: Actor, css: string) => new View(p, a, BOX[id], css);

/** Blooby's own face on a tile or a ball: two eyes. `mark` 0 looking ahead, 1 as in the logo. */
export class Face {
  l; r; e;
  constructor(p: Element) { this.e = el(p); this.l = el(this.e); this.r = el(this.e); }
  draw(rect: Rect, r: number, color: string, { look = [0, 0], open = 1, mark = 0, eye = '#1d1d1f', wink = 1 }: { look?: number[]; open?: number; mark?: number; eye?: string; wink?: number } = {}) {
    place(this.e, rect, r); this.e.style.background = color;
    const h = Math.min(rect[2], rect[3]) / 2, cx = rect[2] / 2, cy = rect[3] / 2;
    const one = (e: HTMLElement, x: number, y: number, w: number, t: number, X: number, Y: number, Q: number, T: number, k: number) => {
      const w2 = mix(w, Q, mark) * h, h2 = mix(t, T, mark) * h, a = cx + mix(x + look[0] * 0.3, X, mark) * h, b = cy + mix(y + look[1] * 0.26, Y, mark) * h;
      place(e, [a - w2 / 2, b - h2 / 2, w2, h2], w2); e.style.background = eye; tf(e, `rotate(${21.05 * mark}deg) scaleY(${Math.max(0.09, open * k)})`); e.style.opacity = open < 0.02 ? '0' : '';
    };
    one(this.l, -0.27, -0.04, 0.2, 0.48, 0.0336, -0.2105, 0.3458, 0.7117, 1);
    one(this.r, 0.27, -0.04, 0.2, 0.48, 0.6392, 0.0308, 0.275, 0.6447, wink);
  }
}
export const blinkAt = (t: number, ...at: number[]) => at.reduce((k, a) => k * (1 - Math.max(0, 1 - Math.abs(t - a - 0.07) / 0.07)), 1);

/** a pointer through [second, x, y]…, slow at both ends of each stretch */
export const along = (path: number[][], t: number) => { const i = clamp(path.findIndex((p) => p[0] > t) - 1, 0, path.length - 2), a = path[i], b = path[i + 1], k = t >= path[path.length - 1][0] ? 1 : io(inv(t, a[0], b[0])); return [mix(a[1], b[1], k), mix(a[2], b[2], k)]; };
export class Pointer {
  e; ring; presses: number[] = [];
  constructor(p: Element) { this.ring = el(p, `z-index:9;width:180px;height:180px;margin:-90px;border-radius:50%;border:7px solid ${INK};box-sizing:border-box;box-shadow:0 0 0 4px #fff,inset 0 0 0 4px #fff`); this.e = el(p, 'z-index:9;width:96px;height:122px;margin:-9px;transform-origin:9px 9px;filter:drop-shadow(0 8px 14px rgba(0,0,0,.32))', '<svg viewBox="-2 -2 22 28" width="96" height="122"><path d="M0 0L0 20L5.2 15.6L8.6 23.4L12.2 21.8L8.9 14.2L15.6 13.8Z" fill="#111" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/></svg>'); }
  draw(t: number, a: number, b: number, [x, y]: number[]) {
    const on = t >= a && t < b, last = this.presses.filter((p) => p <= t).pop() ?? -9, k = inv(t, last, last + 0.45), next = this.presses.some((p) => t > p - 0.07 && t < p + 0.09);
    show(this.e, on); show(this.ring, on && k < 1 && k > 0);
    if (!on) return;
    this.e.style.left = px(x); this.e.style.top = px(y); tf(this.e, `scale(${next ? 0.84 : 1})`);
    if (k < 1) { this.ring.style.left = px(x); this.ring.style.top = px(y); tf(this.ring, `scale(${mix(0.2, 1, outQ(k))})`); this.ring.style.opacity = String(0.55 * (1 - k)); }
  }
}

// --- scenes -------------------------------------------------------------------------------
export type Draw = (t: number) => void | Promise<void>;
export const scenes: { a: number; b: number; root: HTMLElement; draw: Draw }[] = [];
export const later: (() => void)[] = [];   // once the typefaces are here: characters with words on them, and widths, need those
/** `by`: everything in it is that much later than it is written */
export const scene = (a: number, b: number, z: number, build: (root: HTMLElement) => Draw, by = 0) => { later.push(() => { const root = el(document.body, `inset:0;overflow:hidden;z-index:${z};display:none`); shifted = by; const draw = build(root); shifted = 0; scenes.push({ a: a + by, b: b + by, root, draw: (t) => draw(t - by) }); }); };

/** A grid whose middle cell can fill the screen: k 1, and the others are pushed off it. */
export const cell = (c: number, r: number, k: number, size: number, gap: number): Rect => { const w = mix(size, W + 60, k), h = mix(size, H + 60, k), off = (i: number, big: number) => (i ? Math.sign(i) * (big / 2 + gap + size / 2 + (Math.abs(i) - 1) * (size + gap)) : 0); return c || r ? [W / 2 + off(c, w) - size / 2, H / 2 + off(r, h) - size / 2, size, size] : [W / 2 - w / 2, H / 2 - h / 2, w, h]; };

// --- the clock ----------------------------------------------------------------------------
document.documentElement.style.cssText = document.body.style.cssText = `margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#fff;-webkit-font-smoothing:antialiased;color:${INK}`;
const bytes = (url: string) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)).buffer;
const ready = (async () => {
  for (const [n, u, weight] of [['Flex', regular, '400'], ['Flex', bold, '700'], ['Code', code, '500']] as const) document.fonts.add(await new FontFace(n, bytes(u), { weight }).load());
  setFontSource(async () => bytes(baloo));
  await Promise.all(CHARACTERS.flatMap((c) => puppetFonts(c.text)).map(loadFont)); for (const make of later) make();
})();
let rects: number[][] = [];
/** `score`: what the music does in each bar of two seconds, see sound.py. `more`: what else render.mjs can ask of this film */
export const film = (END: number, score: string, more: object = {}) => Object.assign(window, { ...more,
  /** how many pictures this frame is made of: more, the further anything went since the last */
  speed() {
    const now: number[][] = [];
    let far = 0;
    for (const s of scenes) if (s.root.style.display !== 'none') for (const e of s.root.querySelectorAll('div, span, canvas')) { const b = e.getBoundingClientRect(); now.push(b.width && b.right > 0 && b.left < W && b.bottom > 0 && b.top < H ? [b.left, b.top, b.right, b.bottom] : []); }
    if (now.length === rects.length) now.forEach((q, i) => { if (q.length && rects[i].length) for (let j = 0; j < 4; j++) far = Math.max(far, Math.abs(q[j] - rects[i][j])); }); else far = 60;
    rects = now;
    return far < 1.5 ? 1 : far < 6 ? 2 : far < 20 ? 4 : far < 150 ? 8 : 16;
  },
  END, cues: async () => { await ready; return { end: END, score, cues: CUES.sort((a, b) => a[0] - b[0]) }; },
  async seek(t: number) { await ready; for (const s of scenes) { const on = t >= s.a && t < s.b; show(s.root, on); if (on) await s.draw(t); } return true; },
});
