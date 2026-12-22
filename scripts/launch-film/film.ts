/**
 * The launch film. A page whose picture is a function of time: `seek(seconds)` draws that moment, render.mjs
 * photographs it. Characters are the engine's own, run on the film's clock; the Studio pages are recordings of the real one.
 * 120 beats a minute, so a beat is half a second and a bar is two. sound.py plays CUES.
 */
import { compile } from 'studio/puppet/compile';
import { parse } from 'studio/puppet/doc';
import { markup, point, set, start, tick } from 'studio/puppet/runtime.js';
import { CHARACTERS } from 'studio/puppet/characters';
import { defaultProject, builtinPresets, presetPreviewProject } from 'studio/core/defaults';
import { mascotKitPresets } from 'studio/core/mascotKit';
import { frameSvg } from 'studio/export/frame';
import { loadFont, puppetFonts, setFontSource } from 'studio/core/fonts';
import regular from 'fonts/google-sans-flexlatest-latin-400-normal.woff';
import bold from 'fonts/google-sans-flexlatest-latin-700-normal.woff';
import code from 'fonts/google-sans-codelatest-latin-500-normal.woff';
import baloo from 'fonts/baloo-2latest-latin-700-normal.woff';

const W = 1920, H = 1080, END = 66;
const INK = '#1d1d1f', GREY = '#86868b', PALE = '#f5f5f7', BRAND = '#fbbf79';
const TILES = ['#ff7a5c', '#ffc94d', '#5b8def', '#ff9ec2', '#3fa37a', '#8e7cf0', '#f2e3cc', '#4fc3d9', '#b7d96b'];

// --- what is heard, and when: [second, what, how loud, where −1..1] -----------------------
const CUES: [number, string, number?, number?][] = [];
let shifted = 0;
const cue = (t: number, what: string, gain = 1, pan = 0) => { CUES.push([Math.round((t + shifted) * 1000) / 1000, what, gain, pan]); };

// --- time ---------------------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const inv = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const io = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const io5 = (k: number) => (k < 0.5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2);
const outQ = (k: number) => 1 - (1 - k) ** 4;
/** 0 → 1 on a spring let go at `a`: `f` turns a second, `z` how soon it is still (1 never overshoots) */
const sp = (t: number, a: number, f = 2, z = 0.72) => { const x = t - a; if (x <= 0) return 0; const w = 2 * Math.PI * f, q = Math.min(z, 0.999), d = w * Math.sqrt(1 - q * q); return 1 - Math.exp(-q * w * x) * (Math.cos(d * x) + ((q * w) / d) * Math.sin(d * x)); };
const hex = (c: string) => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g)!.map(Number));
const tint = (a: string, b: string, k: number) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], clamp(k)))).join(',')})`; };
type Rect = [number, number, number, number];
const between = (a: Rect, b: Rect, k: number) => a.map((v, i) => mix(v, b[i], k)) as Rect;

// --- elements -----------------------------------------------------------------------------
const el = (p: Element, css = '', html = '') => { const e = document.createElement('div'); e.style.cssText = `position:absolute;${css}`; e.innerHTML = html; p.append(e); return e; };
const px = (v: number) => `${Math.round(v * 100) / 100}px`;
const place = (e: HTMLElement, [x, y, w, h]: Rect, r = 0) => { e.style.left = px(x); e.style.top = px(y); e.style.width = px(Math.max(0, w)); e.style.height = px(Math.max(0, h)); e.style.borderRadius = px(r); };
const show = (e: HTMLElement, on: boolean) => { const v = on ? '' : 'none'; if (e.style.display !== v) e.style.display = v; };
const tf = (e: HTMLElement, v: string) => { e.style.transform = v; };
const see = (e: HTMLElement, o: number) => { e.style.opacity = o >= 0.999 ? '' : String(clamp(o)); show(e, o > 0.002); };

interface Words { el: HTMLElement; bits: HTMLElement[] }
/** `*grey*`, and a new line at \n. Split into words, or into letters. */
function words(p: Element, s: string, o: { x: number; y: number; size: number; color?: string; left?: boolean; by?: 'word' | 'letter'; weight?: number; mono?: boolean; lead?: number }): Words {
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
type How = 'blur' | 'rise' | 'pop' | 'side' | 'drop';
/** in at `a`, gone from `b`: one bit after another */
function say(w: Words, t: number, a: number, b = 1e9, how: How = 'blur', gap = 0.05, out: How = 'blur') {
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
const RATE = 240, docs = new Map<string, ReturnType<typeof compile>>();
const BOX: Record<string, number[]> = { bram: [30, 30, 420, 450], dex: [20, 90, 600, 550], hoot: [100, 150, 360, 446], juno: [30, 30, 420, 450], lotl: [10, 20, 460, 490], mika: [40, 60, 480, 620], otis: [30, 30, 420, 450], pip: [10, 10, 460, 460], streak: [125, 135, 390, 390], suki: [8, 90, 584, 570], volt: [30, 165, 420, 540] };
const SKIN: Record<string, string> = { bram: '#4fc3d9', dex: '#3a2f6b', hoot: '#5b8def', juno: '#ffc94d', lotl: '#ffe0b8', mika: '#ffc94d', otis: '#3fa37a', pip: '#ff9ec2', streak: '#8e7cf0', suki: '#8fd3e8', volt: '#f2e3cc' };
type Does = [number, string, (number | boolean | string | [number, number])?];
class Actor {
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
let ids = 0;
class View {
  e: HTMLElement; id = `v${ids++}`; was = -1; svg = '';
  constructor(p: Element, public a: Actor, public box: number[], css = '', public also?: (e: HTMLElement) => void) { this.e = el(p, css); }
  html(T: number) { this.a.to(T); if (this.a.n !== this.was) { this.was = this.a.n; this.svg = markup(this.a.d, this.a.st, { id: this.id, bg: null as unknown as string, box: this.box }).replace(/width="[^"]*" height="[^"]*"/, 'width="100%" height="100%" preserveAspectRatio="xMidYMax meet" style="overflow:visible;display:block"'); } return this.svg; }
  draw(T: number) { const was = this.was, s = this.html(T); if (this.was !== was || !this.e.firstChild) { this.e.innerHTML = s; this.also?.(this.e); } }
}
const actorView = (p: Element, id: string, a: Actor, css: string) => new View(p, a, BOX[id], css);

/** Blooby's own face on a tile or a ball: two eyes. `mark` 0 looking ahead, 1 as in the logo. */
class Face {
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
const blinkAt = (t: number, ...at: number[]) => at.reduce((k, a) => k * (1 - Math.max(0, 1 - Math.abs(t - a - 0.07) / 0.07)), 1);

/** a pointer through [second, x, y]…, slow at both ends of each stretch */
const along = (path: number[][], t: number) => { const i = clamp(path.findIndex((p) => p[0] > t) - 1, 0, path.length - 2), a = path[i], b = path[i + 1], k = t >= path[path.length - 1][0] ? 1 : io(inv(t, a[0], b[0])); return [mix(a[1], b[1], k), mix(a[2], b[2], k)]; };
class Pointer {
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
type Draw = (t: number) => void | Promise<void>;
const scenes: { a: number; b: number; root: HTMLElement; draw: Draw }[] = [];
const later: (() => void)[] = [];   // once the typefaces are here: characters with words on them, and widths, need those
/** `by`: everything in it is that much later than it is written */
const scene = (a: number, b: number, z: number, build: (root: HTMLElement) => Draw, by = 0) => { later.push(() => { const root = el(document.body, `inset:0;overflow:hidden;z-index:${z};display:none`); shifted = by; const draw = build(root); shifted = 0; scenes.push({ a: a + by, b: b + by, root, draw: (t) => draw(t - by) }); }); };

/** A grid whose middle cell can fill the screen: k 1, and the others are pushed off it. */
const cell = (c: number, r: number, k: number, size: number, gap: number): Rect => { const w = mix(size, W + 60, k), h = mix(size, H + 60, k), off = (i: number, big: number) => (i ? Math.sign(i) * (big / 2 + gap + size / 2 + (Math.abs(i) - 1) * (size + gap)) : 0); return c || r ? [W / 2 + off(c, w) - size / 2, H / 2 + off(r, h) - size / 2, size, size] : [W / 2 - w / 2, H / 2 - h / 2, w, h]; };

// 0 – 13  an icon, a face, everybody, the name, and Juno
scene(0, 13.7, 1, (root) => {
  const grid = el(root, 'inset:0'), one = words(root, 'Your app has an icon.', { x: 960, y: 760, size: 92 }), two = words(root, 'It could have a face.', { x: 960, y: 760, size: 92 });
  cue(0.3, 'pop', 0.7); cue(1.98, 'swish', 0.5); cue(2.75, 'blip', 1); cue(3.3, 'blink', 0.6); cue(3.62, 'riser', 0.6); cue(4, 'boom', 1); cue(4, 'whoosh', 0.9);
  // where the pointer is while everyone watches it
  const hand = (t: number) => { const k = io(inv(t, 4.7, 6.05)), a = k * Math.PI * 2.1 - 2.6, come = 1 - outQ(inv(t, 4.3, 4.78)); return [960 + Math.cos(a) * 760 * (1 - 0.25 * k) - 460 * come - 3000 * inv(t, 6.02, 6.62) ** 3, 540 + Math.sin(a * 1.02) * 380 * (1 - 0.2 * k) + 300 * come]; };
  const gaze = (t: number) => { const k = io(inv(t, 4.42, 4.7)), [x, y] = hand(Math.min(t, 6.02)); return [mix(960, x, k), mix(540, y, k)]; };
  const cast = ['juno', 'otis', 'hoot', 'volt', 'pip', 'bram', 'lotl', 'suki', 'streak', 'mika', 'dex'], S = 264, G = 26;
  const tiles: { c: number; r: number; e: HTMLElement; face?: Face; view?: View; color: string; d: number }[] = [];
  let n = 0;
  for (let r = -2; r <= 2; r++) for (let c = -4; c <= 4; c++) {
    if (!c && !r) continue;
    const who = (c + r) % 2 ? cast[n++ % cast.length] : null, d = Math.hypot(c, r * 1.3), at = cell(c, r, 0, S, G), cx = at[0] + S / 2, cy = at[1] + S / 2;
    if (who) {
      const color = SKIN[who], e = el(grid, `overflow:hidden;background:${color}`), a = new Actor(who, 2, [], (T, me) => { const [x, y] = gaze(T); me.eye(x, y, cx, cy, S); }, who === 'dex' ? { volume: 8 } : who === 'volt' ? { progress: 40 } : who === 'otis' ? { mood: 8 } : undefined);
      tiles.push({ c, r, e, color, d, view: actorView(e, who, a, 'left:5%;top:7%;width:90%;height:93%') });
    } else { const face = new Face(grid); tiles.push({ c, r, e: face.e, face, d, color: TILES[(c * 3 + r * 5 + 40) % TILES.length] }); }
  }
  const card = el(root, 'overflow:hidden'), juno = new Actor('juno', 7, [[11.25, 'wow'], [12.2, 'cheer']], (T, me) => { const [x, y] = T < 8.7 ? [500, 700] : ring(T); me.eye(x, y, 1390, 520, 760); }), her = actorView(card, 'juno', juno, 'left:4%;top:7%;width:92%;height:93%');
  const middle = new Face(root), name = words(root, 'blooby', { x: 0, y: 536, size: 230, left: true, by: 'letter' }), line = words(root, 'Characters that live in your app.', { x: 960, y: 760, size: 62, color: GREY, weight: 400 });
  const look = words(root, 'They look\nat you.', { x: 150, y: 540, size: 164, left: true }), tap = words(root, 'Tap one.\nIt reacts.', { x: 150, y: 540, size: 164, left: true }), p = new Pointer(root);
  p.presses = [11.25, 12.2];
  cue(5, 'swish', 0.35, -0.5); cue(6.02, 'whoosh', 1); cue(6.45, 'pop', 0.9); cue(6.7, 'tick', 0.4); cue(7.0, 'swish', 0.3); cue(8.0, 'whoosh', 0.8, 0.3); cue(8.35, 'pop', 0.8, 0.4); cue(10.92, 'swish', 0.45, -0.4); cue(11.25, 'click', 1, 0.4); cue(11.27, 'boing', 0.7, 0.4); cue(12.2, 'click', 1, 0.4); cue(12.24, 'sparkle', 0.7, 0.4);
  const ring = (t: number) => { const k = inv(t, 9.1, 10.95), a = -2.6 + io(k) * Math.PI * 3.2, r = mix(560, 250, k); if (t < 9.1) { const q = io(inv(t, 8.7, 9.1)); return [mix(300, 1390 + Math.cos(-2.6) * 560, q), mix(1250, 520 + Math.sin(-2.6) * 440, q)]; } if (t > 10.95) return along([[10.95, 1390 + Math.cos(-2.6 + Math.PI * 3.2) * 250, 520 + Math.sin(-2.6 + Math.PI * 3.2) * 196], [11.2, 1545, 640], [12.4, 1550, 630], [13, 1300, 1250]], t); return [1390 + Math.cos(a) * r, 520 + Math.sin(a) * r * 0.785]; };
  let wide = 0;
  return (t) => {
    say(one, t, 0.45, 1.95, 'blur', 0.07); say(two, t, 2.12, 3.86, 'blur', 0.07);
    // everybody else
    const out = (r: number) => (r % 2 ? -1 : 1) * 3000 * inv(t, 6 + Math.abs(r) * 0.045, 6.62 + Math.abs(r) * 0.045) ** 3;
    show(grid, t > 3.9 && t < 6.8);
    if (t > 3.9 && t < 6.8) for (const q of tiles) {
      const k = Math.max(-0.006, 1 - sp(t, 3.9 + q.d * 0.02, 1.75, 0.86)), [x, y] = cell(q.c, q.r, k, S, G), X = x + out(q.r), zoom = 1 + 0.05 * (1 - outQ(inv(t, 4, 6)));
      const seen = X > -S * 1.2 && X < W + S * 0.2 && y > -S * 1.2 && y < H + S * 0.2; show(q.e, seen);
      if (!seen) continue;
      const cx = (X + S / 2 - 960) * zoom + 960, cy = (y + S / 2 - 540) * zoom + 540, s = S * zoom, box: Rect = [cx - s / 2, cy - s / 2, s, s];
      if (q.view) { place(q.e, box, 62); q.view.draw(t); } else { const [hx, hy] = gaze(t), l = Math.hypot(hx - cx, hy - cy), f = Math.hypot(l, 150); q.face!.draw(box, 62, q.color, { look: [(hx - cx) / f, (hy - cy) / f], open: blinkAt(t, 5.1 + (q.d % 1) * 0.6) }); }
    }
    // the one in the middle: grey, awake, the name, and then Juno's card
    const born = sp(t, 0.25, 2.1, 0.55), wake = sp(t, 4, 2, 0.5), up = sp(t, 3.98, 1.8, 0.7), ball = sp(t, 6.35, 1.9, 0.78), part = sp(t, 6.62, 1.7, 0.86), big = sp(t, 8, 1.35, 0.8);
    wide ||= (name.el.style.display = '', name.el.offsetWidth);
    const total = 200 + 40 + wide, x0 = 960 - total / 2 + 100, squash = t < 4 ? 0.06 * inv(t, 3.7, 3.98) : 0;
    let s = S * born * (1 + 0.12 * Math.sin(Math.min(1, wake) * Math.PI)) * (1 - squash); s = mix(s, 200, ball);
    const cx = mix(960, x0, part), cy = mix(mix(470, 540, up), 536, ball) + squash * 60, small: Rect = [cx - s / 2, cy - (s * (1 - squash)) / 2, s, s * (1 - squash)], full: Rect = [1000, 110, 780, 860], at = between(small, full, big);
    if (t > 12.75) at[0] -= 2200 * inv(t, 12.78, 13.5) ** 2.6;
    const open = t < 2.75 ? 0 : clamp(sp(t, 2.75, 3, 0.6)) * blinkAt(t, 3.3, 5.4, 7.5), gone = inv(t, 8.02, 8.16);
    const l = t < 4.42 ? [-0.8 * (sp(t, 3.4, 4, 0.8) - sp(t, 3.58, 4, 0.8)) + 0.9 * (sp(t, 3.05, 4, 0.8) - sp(t, 3.4, 4, 0.8)), 0] : (() => { const [hx, hy] = gaze(t), f = Math.hypot(hx - cx, hy - cy, 150); return [((hx - cx) / f) * (1 - ball), ((hy - cy) / f) * (1 - ball)]; })();
    const color = tint(tint('#e8e8ed', BRAND, inv(t, 3.98, 4.12)), SKIN.juno, big);
    middle.draw(at, mix(mix(62, s / 2, clamp(ball)), 92, clamp(big)), color, { look: l, open: open * (1 - gone), mark: clamp(ball) });
    show(middle.e, t < 8.3); show(card, t >= 8.0);
    if (t >= 8) { place(card, at, mix(100, 92, clamp(big))); card.style.background = color; card.style.zIndex = '1'; her.draw(t); tf(her.e, `translateY(${((1 - sp(t, 8.22, 1.7, 0.66)) * 115).toFixed(2)}%)`); }
    name.el.style.left = px(cx + 100 + 40); say(name, t, 6.66, 7.86, 'side', 0.035); say(line, t, 7.0, 7.82, 'blur', 0.05);
    say(look, t, 8.45, 10.8, 'rise', 0.07); say(tap, t, 10.98, 12.75, 'rise', 0.07, 'side');
    if (t < 7) p.draw(t, 4.3, 6.62, hand(t)); else p.draw(t, 8.7, 13, ring(t));
  };
});

// 13 – 21  an app sets an input, they do the rest; 21 – 26.4 the last card turns over: it is a text file, and layers
const bramText = CHARACTERS.find((c) => c.id === 'bram')!.text;
const toField = [[13.35, 1560, 1180], [13.9, 1342, 452], [14.38, 1342, 452], [14.95, 1600, 1180]], toStar = [[18, 1700, 1200], [18.9, 1380, 470], [19.3, 1092, 410], [20.3, 1100, 420], [20.95, 1500, 1200]];
const bramAt = (T: number, me: Actor) => { if (T < 21) me.eye(...(along(toStar, T) as [number, number]), 700, 420, 520); else if (T < 26) set(me.d, me.st, 'look', [0, 0]); };
scene(12.9, 26.75, 2, (root) => {
  const CW = 1120, CH = 640, CY = 420, stars = `<svg viewBox="0 0 24 24" width="78" height="78"><path d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7L12 17.7 5.7 21.1l1.3-7L1.8 9.2l7.1-.9z"/></svg>`;
  const card = (color: string) => { const e = el(root, 'transform-style:preserve-3d'), front = el(e, `inset:0;border-radius:76px;overflow:hidden;background:${color};backface-visibility:hidden`); return { e, front }; };
  const a = card(SKIN.hoot), b = card(SKIN.volt), c = card(SKIN.bram);
  root.style.perspective = '2600px';
  const hoot = new Actor('hoot', 11, [[14.02, 'cover', true], [15.36, 'cover', false]], (T, me) => { if (T < 14) me.eye(...(along(toField, T) as [number, number]), 620, 470, 460); }), owl = actorView(a.front, 'hoot', hoot, 'left:50px;top:70px;width:500px;height:580px');
  const form = el(a.front, 'left:590px;top:110px;width:440px;height:420px;border-radius:44px;background:#fff;box-shadow:0 30px 60px rgba(20,40,90,.22)', `<div style="position:absolute;left:40px;top:34px;font:700 38px Flex;letter-spacing:-.03em">Sign in</div><div style="position:absolute;left:40px;top:104px;width:360px;height:76px;border-radius:22px;background:${PALE};font:400 28px/76px Flex;padding-left:24px;box-sizing:border-box">you@app.com</div>`);
  const pass = el(form, `left:40px;top:198px;width:360px;height:76px;border-radius:22px;background:${PALE};box-sizing:border-box`), dots = Array.from({ length: 10 }, (_, i) => el(pass, `left:${26 + i * 26}px;top:30px;width:16px;height:16px;border-radius:50%;background:${INK}`)), caret = el(pass, `top:20px;width:3px;height:36px;background:#5b8def`);
  el(form, `left:40px;top:300px;width:360px;height:82px;border-radius:26px;background:${INK};color:#fff;font:700 30px/82px Flex;text-align:center`, 'Continue');
  const typed = Array.from({ length: 10 }, (_, i) => 14.12 + i * 0.11);
  typed.forEach((q, i) => cue(q, 'key', 0.7 + (i % 3) * 0.12, 0.25)); cue(14.02, 'flap', 0.9, -0.2);
  const volt = new Actor('volt', 13.4, [], (T, me) => { set(me.d, me.st, 'progress', pct(T)); }, { progress: 0 }), pct = (T: number) => 100 * io(inv(T, 15.7, 16.95)), robot = actorView(b.front, 'volt', volt, 'left:40px;top:40px;width:520px;height:600px');
  const num = el(b.front, `right:64px;top:190px;font:700 196px/1 Flex;letter-spacing:-.06em;color:${INK};font-variant-numeric:tabular-nums`), rail = el(b.front, 'right:80px;top:428px;width:420px;height:26px;border-radius:13px;background:rgba(0,0,0,.1);overflow:hidden'), fill = el(rail, `left:0;top:0;bottom:0;border-radius:13px;background:${INK}`);
  for (let i = 0; i < 12; i++) cue(15.8 + i * 0.095, 'tick', 0.25 + i * 0.03, 0.2); cue(16.98, 'ding', 0.9, 0.1); cue(17.2, 'whip', 0.4, -0.2);
  const bram = new Actor('bram', 15, [[15.1, 'mood', 'happy'], [19.35, 'mood', 'cross'], [21.2, 'mood', 'calm'], [26.18, 'poke']], bramAt), man = actorView(c.front, 'bram', bram, 'left:50px;top:36px;width:560px;height:604px');
  const row = el(c.front, 'right:60px;top:236px;width:450px;height:130px;border-radius:65px;background:#fff;box-shadow:0 30px 60px rgba(10,70,90,.2)'), five = Array.from({ length: 5 }, (_, i) => el(row, `left:${30 + i * 78}px;top:24px`, stars));
  cue(19.35, 'click', 1, 0.2); cue(19.4, 'womp', 0.8, -0.1);
  const field = new Pointer(root), star = new Pointer(root); field.presses = [14]; star.presses = [19.35]; cue(14, 'click', 1, 0.2);
  const back = el(c.e, `inset:0;border-radius:76px;overflow:hidden;background:${PALE};transform:rotateY(180deg);backface-visibility:hidden`), paper = el(back, `left:56px;top:0;font:500 25px/38px Code;white-space:pre;color:${INK}`);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  paper.innerHTML = bramText.split('\n').map((l) => esc(l.length > 92 ? `${l.slice(0, 90)}…` : l).replace(/ ([a-zA-Z]+)=/g, ' <i style="font-style:normal;color:#1f6feb">$1</i>=').replace(/^(\s*)(\w+)( )(group|rect|ellipse|flower|pen|pin)\b/, '$1<b style="color:#1d1d1f">$2</b>$3<span style="color:#7a5cf0">$4</span>').replace(/^(\s*)(puppet|colors|use|input|blink|pose|clip|state|on)\b/, '$1<span style="color:#d6336c">$2</span>').replace(/(>=|=)(#[0-9a-f]{6,8})\b(?!")/g, (_, e, h) => `${e}<span style="display:inline-block;width:20px;height:20px;border-radius:6px;background:${h};vertical-align:-3px;margin:0 4px"></span><span style="color:#0a7d55">${h}</span>`).replace(/^(\/\/.*)$/, '<span style="color:#86868b">$1</span>')).join('\n');
  const caps = [['Typing a password? *He won’t look.*', '<Hoot cover={typing} />', 13.35, 15.3], ['Uploading? *He’ll carry it.*', '<Volt progress={percent} />', 15.62, 17.8], ['One star? *He takes it personally.*', '<Bram mood="cross" />', 18.12, 20.72]].map(([s, k, x, y]) => ({ s: words(root, s as string, { x: 960, y: 846, size: 76 }), k: words(root, k as string, { x: 960, y: 950, size: 34, mono: true, color: GREY }), x: x as number, y: y as number }));
  caps.forEach((q) => cue(q.x, 'swish', 0.3));
  const file = words(root, 'Each one is\n*a text file.*', { x: 1130, y: 540, size: 136, left: true }), layers = words(root, 'Every part is a layer.', { x: 960, y: 92, size: 96 });
  // the same man, a sheet of glass per layer
  const LAYERS: [string, RegExp][] = [['Outline', /^$/], ['Shirt', /^(shirt|collar|neck)$/], ['Hair', /^hairBack$/], ['Ears', /^ear/], ['Head', /^(head|temple)$/], ['Beard', /^(beard|curl|burn|jaw|chin|lip)/], ['Cheeks', /^cheek/], ['Mouth', /^(mouth|tongue|teeth)/], ['Eyes', /^(eye|pupil|glint)/], ['Nose', /^nose$/], ['Moustache', /^stache$/], ['Brows', /^brow/], ['Pom-pom', /^pom$/], ['Hat', /^(dome|rib)/], ['Brim', /^brim$/]];
  const lost = bram.d.parts.filter((q) => (q.d || q.v) && !LAYERS.some(([, re], i) => i && re.test(q.id))).map((q) => q.id); if (lost.length) console.log('parts on no layer:', lost.join(' '));
  const BIG = 860, stage = el(root, `left:${960 - BIG / 2}px;top:${570 - BIG / 2}px;width:${BIG}px;height:${BIG}px;transform-origin:50% 50%;transform-style:preserve-3d;display:none`);
  const sheets = LAYERS.map(([, re], i) => { const e = el(stage, 'inset:0'), glass = el(e, 'inset:3%;border-radius:60px;border:2px solid rgba(29,29,31,.12);box-sizing:border-box'); return { e, glass, spot: el(e, `left:50%;${i % 2 ? 'bottom' : 'top'}:3%;width:1px;height:1px`), v: new View(e, bram, [0, 0, 480, 480], 'inset:0', (d) => { for (const q of d.querySelectorAll('path[data-r]')) { const r = (q as HTMLElement).dataset.r, id = bram.d.parts[+(q as HTMLElement).dataset.p!].id; if (r === 'h' ? i : r === 's' && (!i || !re.test(id))) q.setAttribute('visibility', 'hidden'); } }) }; });
  const flat = el(root, 'inset:0'), tags = LAYERS.map(([s]) => ({ w: el(flat, `font:700 27px/1 Flex;letter-spacing:-.02em;color:${INK};transform:translate(-50%,-50%);white-space:pre`, s), l: el(flat, 'width:2px;background:rgba(29,29,31,.22)') }));
  cue(13.02, 'whoosh', 0.7, 0.3); cue(15.42, 'whoosh', 0.7); cue(17.92, 'whoosh', 0.7); cue(20.95, 'flip', 0.9, -0.1); cue(21.9, 'type', 0.8, -0.3); cue(23.15, 'flip', 0.8); cue(23.55, 'explode', 1); cue(26.0, 'boom', 0.9); cue(26.2, 'boing', 0.8);
  for (let i = 0; i < 15; i++) cue(23.7 + i * 0.045, 'plink', 0.4, -0.7 + i * 0.1);
  const slide = (t: number) => sp(t, 13.0, 1.5, 0.84) + sp(t, 15.4, 1.6, 0.84) + sp(t, 17.9, 1.6, 0.84) - 1;
  return (t) => {
    const pos = slide(t);
    [a, b, c].forEach((q, i) => {
      const d = i - pos, x = 960 + d * 1230 - (i < 2 ? 900 * io(inv(t, 20.9, 21.45)) : 0), near = clamp(1 - Math.abs(d)), on = x > -700 && x < W + 700 && t < 23.6; show(q.e, on);
      if (!on) return;
      let r: Rect = [x - CW / 2, CY - CH / 2, CW, CH], turn = 0;
      if (i === 2 && t > 20.9) { const k = sp(t, 20.95, 1.05, 0.84), m = io(inv(t, 23.05, 23.55)); r = between(between(r, [70, 90, 960, 900], k), [530, 140, 860, 860], m); turn = 180 * k + 90 * inv(t, 23.05, 23.55) ** 2; show(back, true); } else if (i === 2) show(back, false);
      place(q.e, r); q.e.style.perspective = ''; tf(q.e, `scale(${mix(0.88, 1, near).toFixed(4)}) rotateY(${turn.toFixed(3)}deg)`); q.front.style.opacity = String(mix(0.45, 1, near)); show(q.front, turn < 100);
    });
    if (t < 16) { owl.draw(t); const n = typed.filter((q) => q <= t).length; dots.forEach((e, i) => { const k = sp(t, typed[i], 4, 0.55); show(e, i < n); tf(e, `scale(${k})`); }); caret.style.left = px(26 + n * 26); show(caret, t > 13.9 && (n > 0 && n < 10 ? true : (t * 2) % 1 < 0.55)); pass.style.boxShadow = t > 13.95 ? '0 0 0 4px #5b8def' : ''; }
    if (t > 14.9 && t < 18.6) { robot.draw(t); const v = pct(t); num.textContent = `${Math.round(v)}%`; fill.style.width = `${Math.max(6, v)}%`; tf(num, `scale(${1 + 0.1 * Math.sin(clamp((t - 16.95) / 0.3) * Math.PI)})`); }
    if (t > 17.4 && t < 23.6) { man.draw(t); five.forEach((e, i) => { const k = i ? 1 - inv(t, 19.35 + (5 - i) * 0.03, 19.45 + (5 - i) * 0.03) : 1; (e.firstElementChild as SVGElement).style.fill = tint('#e3e3e8', '#ffb020', k); tf(e, `scale(${1 + 0.3 * (i ? 0 : Math.sin(inv(t, 19.35, 19.65) * Math.PI))})`); }); }
    if (t > 20.9 && t < 23.6) tf(paper, `translateY(${(40 - 38 * (3 * inv(t, 21.4, 22) ** 2 + 46 * io5(inv(t, 21.9, 23.0)))).toFixed(2)}px)`);
    for (const q of caps) { say(q.s, t, q.x, q.y, 'blur', 0.05); say(q.k, t, q.x + 0.22, q.y, 'blur', 0.05); }
    field.draw(t, 13.35, 14.95, along(toField, t)); star.draw(t, 18, 20.95, along(toStar, t));
    say(file, t, 21.35, 22.9, 'side', 0.06); say(layers, t, 23.75, 25.75, 'blur', 0.06);
    // apart, round, and together again
    const on = t >= 23.55; show(stage, on); show(flat, on && t < 26.1);
    if (on) {
      const far = sp(t, 23.6, 0.95, 0.78) * (1 - inv(t, 25.72, 26.0) ** 3), spin = -90 + 32 * sp(t, 23.55, 0.9, 0.86) + 18 * inv(t, 23.9, 25.7), home = inv(t, 25.72, 26.02) ** 2.4, gap = 128 * far, hit = t > 26 ? Math.exp(-(t - 26) * 9) * Math.sin((t - 26) * 34) * 0.05 : 0;
      tf(stage, `translate3d(0,${(26 * far).toFixed(1)}px,${(-1040 * far).toFixed(1)}px) rotateX(${(-9 * (1 - home) * clamp(far)).toFixed(3)}deg) rotateY(${mix(spin, 0, home).toFixed(3)}deg) scale(${(1 + hit).toFixed(4)},${(1 - hit).toFixed(4)})`);
      sheets.forEach((q, i) => { tf(q.e, `translateZ(${((i - 7) * gap).toFixed(2)}px)`); q.glass.style.opacity = String(clamp(far * 1.2)); q.v.draw(t); });
      if (t < 26.1) sheets.forEach((q, i) => { const s = q.spot.getBoundingClientRect(), up = i % 2 === 0, k = sp(t, 24.1 + i * 0.035, 2.4, 0.7) * (1 - inv(t, 25.6, 25.8)), len = (up ? 34 + ((i >> 1) % 2) * 34 : 26) * k, y = up ? s.y - len : s.y, o = /Outline|Cheeks|Pom|Ears|Shirt/.test(LAYERS[i][0]) ? 0 : clamp(k); see(tags[i].w, o); see(tags[i].l, o); tags[i].l.style.left = px(s.x - 1); tags[i].l.style.top = px(y); tags[i].l.style.height = px(len); tags[i].w.style.left = px(s.x); tags[i].w.style.top = px(up ? y - 22 : s.y + len + 22); });
    }
  };
});

// 26.7 – 31  springs and pins
scene(26.7, 31.4, 3, (root) => {
  const drag = (T: number) => (T > 27.45 && T < 28.4 ? along([[27.45, 0, 0], [27.95, -46, -170], [28.2, 40, -200], [28.4, 60, -230]], T) : null);
  const bram = new Actor('bram', 15, [[15.1, 'mood', 'happy'], [19.35, 'mood', 'cross'], [21.2, 'mood', 'calm'], [26.18, 'poke'], [29.75, 'poke'], [30.45, 'poke']], (T, me) => {
    bramAt(T, me); const q = drag(T), hat = me.d.parts.findIndex((x) => x.id === 'hat');
    me.st.drag = q ? { p: hat, x: q[0], y: q[1] } : null; if (T > 26.85 && T < 29.7) { const [x, y] = hand(T); me.eye(x, y, 1350, 560, 860); }
  });
  const v = new View(root, bram, [0, 0, 480, 480], 'width:860px;height:860px;top:140px'), S = 860 / 480;
  const hand = (T: number) => { const g = drag(T) ?? [0, 0], k = Math.hypot(g[0], g[1]) || 1, s = (70 * (1 - Math.exp(-k / 70))) / k, free = along([[26.85, 700, 1240], [27.35, 1360, 330], [27.45, 1360, 330], [28.4, 1360, 330], [28.7, 1560, 190], [29.3, 1580, 200], [29.7, 1385, 640], [30.5, 1390, 650], [31.1, 1700, 1250]], T); return drag(T) ? [1360 + g[0] * s * S, 330 + g[1] * s * S] : T >= 28.4 && T < 28.7 ? [mix(1360 + 60 * 0.28 * S, 1560, io(inv(T, 28.4, 28.7))), mix(330 - 68 * S, 190, io(inv(T, 28.4, 28.7)))] : free; };
  const pull = words(root, 'Pull his hat.', { x: 120, y: 540, size: 132, left: true }), back = words(root, 'It springs\nback.', { x: 120, y: 540, size: 150, left: true }), pins = words(root, 'Pin his beard.\n*It jiggles.*', { x: 120, y: 540, size: 122, left: true }), p = new Pointer(root), over = el(root, 'inset:0');
  p.presses = [27.42, 29.75, 30.45];
  const which = bram.d.parts.map((q, i) => (q.pin ? i : -1)).filter((i) => i >= 0), marks = which.map(() => el(over, `width:26px;height:26px;margin:-13px;border-radius:50%;background:${BRAND};border:5px solid #fff;box-sizing:border-box;box-shadow:0 4px 12px rgba(0,0,0,.35)`));
  cue(26.85, 'swish', 0.4); cue(27.42, 'click', 0.8, 0.3); cue(27.5, 'stretch', 0.9, 0.3); cue(28.4, 'boing', 1.2, 0.3); cue(29.75, 'click', 1, 0.3); cue(29.77, 'giggle', 0.8, 0.3); cue(30.45, 'click', 1, 0.3); cue(30.47, 'giggle', 0.8, 0.3); which.forEach((_, i) => cue(29.8 + i * 0.05, 'plink', 0.5, 0.3)); cue(30.95, 'whoosh', 0.8);
  return (t) => {
    const k = sp(t, 26.72, 1.5, 0.82), away = inv(t, 30.95, 31.35) ** 2.4, x = mix(530, 920, k), y = 140 + 1300 * away;
    v.e.style.left = px(x); v.e.style.top = px(y); v.draw(t);
    which.forEach((i, j) => { const m = bram.st.m[i], q = sp(t, 29.8 + j * 0.05, 3, 0.5); show(marks[j], q > 0.01); marks[j].style.left = px(x + m[4] * S); marks[j].style.top = px(y + m[5] * S); tf(marks[j], `scale(${q})`); });
    say(pull, t, 26.95, 28.18, 'rise', 0.07); say(back, t, 28.44, 29.36, 'pop', 0.05); say(pins, t, 29.68, 30.85, 'rise', 0.05, 'side'); p.draw(t, 26.85, 31.1, hand(t));
  };
});

// 31 – 42  the Studio, the prompt, and Dex
const frames = new Map<string, Promise<ImageBitmap>>();
const picture = (page: string, i: number) => { const key = `${page}/${String(i).padStart(2, '0')}`; if (!frames.has(key)) { if (frames.size > 12) frames.delete(frames.keys().next().value!); frames.set(key, new Promise((ok, no) => { const m = new Image(); m.onload = () => createImageBitmap(m).then(ok, no); m.onerror = () => no(new Error(key)); m.src = `ui/${key}.jpg`; })); } return frames.get(key)!; };
const DROP = 40, PLAY = DROP - 2.64;
const dexShow = (T: number, me: Actor) => { if (T < PLAY) set(me.d, me.st, 'look', [0, 0.2]); };
scene(30.8, 42.3, 4, (root) => {
  root.style.perspective = '2200px';
  const win: Rect = [240, 214, 1440, 860], box = el(root, 'overflow:hidden;transform-origin:50% 60%'), strips = Array.from({ length: 6 }, () => { const e = el(box, 'overflow:hidden;top:0;height:100%'), a = document.createElement('canvas'), b = document.createElement('canvas'); for (const q of [a, b]) { q.style.cssText = 'position:absolute;top:0;left:0'; q.width = 240; q.height = 860; e.append(q); } return { e, a, b }; });
  const pages: [string, number, number, (t: number) => number][] = [['draw', 30.8, 32, (t) => 49 * io(inv(t, 31.35, 31.95))], ['rig', 32, 33, (t) => 49 * inv(t, 32.1, 33.2)], ['animate', 33, 34, (t) => 49 * inv(t, 33.15, 34.2)], ['states', 34, 35.4, (t) => 69 * inv(t, 34.05, 35.2)]];
  const says = ['Draw it.', 'Rig it.', 'Animate it.', 'Give it moods.'].map((s) => words(root, s, { x: 960, y: 112, size: 124, by: 'letter' })), ask = words(root, 'Or just ask.', { x: 960, y: 330, size: 150 });
  cue(31, 'whoosh', 0.9); [32, 33, 34].forEach((q) => cue(q - 0.04, 'slats', 0.9)); cue(35, 'whoosh', 0.7); cue(35.3, 'pop', 0.7);
  const PROMPT = 'a DJ who builds it up, then drops the beat', t0 = 35.7, per = 0.029, wish = el(root, `font:400 44px/1 Flex;letter-spacing:-.02em;color:${INK};white-space:pre`), mark = el(root, `width:4px;height:54px;border-radius:2px;background:${BRAND}`), send = el(root, `width:92px;height:92px;border-radius:50%;background:${INK}`, '<svg viewBox="0 0 24 24" width="92" height="92"><path d="M12 17V7M7.6 11.2L12 6.8l4.4 4.4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  for (let i = 0; i < PROMPT.length; i += 2) cue(t0 + i * per, 'key', 0.6 + (i % 5) * 0.07, -0.3 + (i / PROMPT.length) * 0.6);
  cue(37.08, 'click', 1.1, 0.4); cue(37.12, 'whoosh', 0.9);
  const dex = new Actor('dex', 30, [[PLAY, 'drop']], dexShow), rings = Array.from({ length: 4 }, () => el(root, 'border-radius:50%')), panel = el(root, 'inset:0'), man = new View(panel, dex, BOX.dex, 'left:360px;top:110px;width:1200px;height:970px;transform-origin:50% 38%');
  const HUES = ['#ff7a5c', '#ffc94d', '#5b8def', '#ff9ec2', '#8e7cf0'];
  const p = new Pointer(root); p.presses = [37.08];
  let was = '';
  return async (t) => {
    // the window
    const inn = sp(t, 31, 1.15, 0.82), shrink = sp(t, 35, 1.7, 0.84), burst = io5(inv(t, 37.14, 37.72)), pill: Rect = [400, 520, 1120, 132], open: Rect = [-10, -10, W + 20, H + 20];
    const r = between(between(win, pill, shrink), open, burst), lean = 1 - inn;
    place(box, r, mix(mix(26, 66, clamp(shrink)), 0, burst)); box.style.background = tint(tint('#131216', '#ffffff', inv(t, 35.02, 35.25)), '#3a2f6b', inv(t, 37.14, 37.4)); box.style.boxShadow = t < 37.7 ? `0 ${mix(50, 24, shrink)}px ${mix(110, 70, shrink)}px rgba(20,16,40,${0.28 - 0.13 * clamp(shrink)}), 0 0 0 1.5px rgba(0,0,0,.06)` : '';
    tf(box, t < 34.9 ? `translateY(${(lean * 1050).toFixed(2)}px) rotateX(${(lean * 46 + 5 * (1 - inv(t, 31.4, 34.9))).toFixed(3)}deg) scale(${(1 + 0.03 * inv(t, 31.6, 34.9)).toFixed(4)})` : 'none');
    const ui = 1 - inv(t, 35, 35.14);
    if (ui > 0 && t < 35.2) {
      const now = pages.findIndex((q) => t < q[2] + 0.36) , i = now < 0 ? 3 : now, cut = pages[i][2], next = pages[i + 1];
      const [A, B] = await Promise.all([picture(pages[i][0], Math.round(pages[i][3](t))), next && t > cut - 0.34 ? picture(next[0], Math.round(next[3](t))) : null]), key = `${i}${pages[i][3](t).toFixed(1)}${B ? next[3](t).toFixed(1) : ''}`;
      strips.forEach((s, j) => {
        const w = r[2] / 6, k = B ? io5(inv(t, cut - 0.33 + j * 0.028, cut + 0.17 + j * 0.028)) : 0, dir = j % 2 ? 1 : -1;
        s.e.style.left = px(j * w); s.e.style.width = px(w + 1); see(s.e, ui);
        for (const [c, m, at] of [[s.a, A, -k * dir], [s.b, B, (1 - k) * dir]] as const) { show(c, !!m); if (!m) continue; if (key !== was) c.getContext('2d')!.drawImage(m, j * 240, 0, 240, 860, 0, 0, 240, 860); c.style.width = px(w + 1); c.style.height = px(r[3]); tf(c, `translateY(${(at * 101).toFixed(3)}%)`); }
      });
      was = key;
    } else strips.forEach((s) => show(s.e, false));
    says.forEach((w, i) => say(w, t, [31.35, 32.02, 33.02, 34.02][i], [31.78, 32.8, 33.8, 34.86][i], 'rise', 0.018, 'rise'));
    // the wish
    say(ask, t, 35.22, 37.05, 'blur', 0.07);
    const n = clamp(Math.floor((t - t0) / per), 0, PROMPT.length), there = t > 35.32 && t < 37.3, o = inv(t, 35.32, 35.5) * (1 - inv(t, 37.12, 37.22)); see(wish, there ? o : 0); see(mark, there ? o * (n < PROMPT.length || (t * 2) % 1 < 0.6 ? 1 : 0) : 0); see(send, there ? o : 0);
    if (there) { wish.textContent = PROMPT.slice(0, n); wish.style.left = '456px'; wish.style.top = px(564); mark.style.left = px(456 + (n ? wish.offsetWidth : 0) + 5); mark.style.top = '559px'; send.style.left = '1408px'; send.style.top = '540px'; tf(send, `scale(${(0.86 + 0.14 * sp(t, 36.92, 3, 0.4)) * (t > 37.05 && t < 37.14 ? 0.86 : 1)})`); }
    p.draw(t, 36.4, 37.25, along([[36.4, 1750, 1200], [36.98, 1456, 590], [37.3, 1462, 596]], t));
    // Dex: closer and closer, a breath, and it drops
    const on = t > 37.2; show(panel, on);
    panel.style.clipPath = t < 37.75 ? `inset(${px(Math.max(0, r[1]))} ${px(Math.max(0, W - r[0] - r[2]))} ${px(Math.max(0, H - r[1] - r[3]))} ${px(Math.max(0, r[0]))} round ${px(mix(66, 0, burst))})` : '';
    if (on) {
      const up = sp(t, 37.3, 1.5, 0.8), near = io(inv(t, 37.7, 39.85)) * 0.4, hit = t >= DROP ? sp(t, DROP, 2.6, 0.5) : 0, shake = t >= DROP ? Math.exp(-(t - DROP) * 5) : 0, zoom = mix(1 + near, 1.02, hit) + (t > DROP ? 0.035 * Math.exp(-((t - DROP) % 0.5) * 9) : 0);
      man.draw(t); tf(man.e, `translate(${(shake * 26 * Math.sin(t * 91)).toFixed(2)}px,${((1 - up) * 1100 + shake * 30 * Math.sin(t * 77)).toFixed(2)}px) rotate(${(shake * 2.2 * Math.sin(t * 60)).toFixed(3)}deg) scale(${zoom.toFixed(4)})`);
    }
    rings.forEach((e, i) => { const a = DROP + i * 0.5, k = outQ(inv(t, a, a + (i === 3 ? 0.44 : 0.75))), d = 2560 * k; show(e, t >= a); place(e, [960 - d / 2, 700 - d / 2, d, d], d); e.style.background = HUES[i]; });
  };
});

// 42 – 46  whole scenes, cut by grids; 46 – 50 the last becomes one of a hundred
interface Full { bg: string; v: View; css: string; words: string; ink: string }
const joined = (f: Full, t: number, a: number) => { const [l, r] = f.words.split('|'), side = (s: string, x: number, d: number) => { const k = sp(t, a + d, 2, 0.62); return `<div style="position:absolute;left:${x}px;top:470px;font:700 212px/1 Flex;letter-spacing:-.05em;color:${f.ink};white-space:pre;transform:translate(-50%,-50%) scale(${(0.5 + 0.5 * k).toFixed(3)});opacity:${clamp(k * 1.4) * (a > 44.5 ? 1 - inv(t, 45.8, 45.97) : 1)}">${s}</div>`; }; return side(l, 330, 0) + side(r, 1590, 0.22); };
scene(41.6, 56.2, 5, (root) => {
  const full = (id: string, a: Actor, bg: string, css: string, w: string, ink = INK): Full => ({ bg, v: new View(document.createElement('div'), a, BOX[id]), css, words: w, ink });
  const dex: Full = { bg: '#ff9ec2', v: new View(document.createElement('div'), new Actor('dex', 30, [[PLAY, 'drop']], dexShow), BOX.dex), css: 'left:360px;top:110px;width:1200px;height:970px;transform-origin:50% 38%;transform:scale(1.02)', words: '|', ink: INK };
  const list = [dex, full('mika', new Actor('mika', 36, [[38.55, 'trick']]), '#ffc94d', 'left:560px;top:96px;width:800px;height:984px', 'If you|can'), full('suki', new Actor('suki', 38, [[40.45, 'slurp']]), '#8fd3e8', 'left:480px;top:120px;width:960px;height:960px', 'think|it,'), full('streak', new Actor('streak', 40, [[43.9, 'flip'], [44.55, 'flip']]), '#5b8def', 'left:560px;top:130px;width:800px;height:800px', 'it|can', '#fff'), full('lotl', new Actor('lotl', 42, [[44.95, 'poke'], [52.2, 'poke']]), '#ff7a5c', 'left:560px;top:110px;width:800px;height:900px', 'be|alive.')];
  const html = (i: number, t: number) => `<div style="position:absolute;inset:0;background:${list[i].bg}"></div>${i ? joined(list[i], t, 41 + i - 0.06) : ''}<div style="position:absolute;${list[i].css}">${list[i].v.html(t)}</div>`;
  const main = el(root, 'inset:0'), cuts: Rect[][] = [Array.from({ length: 6 }, (_, i) => [i * 320, 0, 320, H]), Array.from({ length: 5 }, (_, i) => [0, i * 216, W, 216]), Array.from({ length: 12 }, (_, i) => [(i % 4) * 480, Math.floor(i / 4) * 360, 480, 360]), Array.from({ length: 8 }, (_, i) => [i * 240, 0, 240, H])];
  const dirs: ((i: number) => number[])[] = [(i) => [0, i % 2 ? 1 : -1], (i) => [i % 2 ? 1 : -1, 0], (i) => [[0, 1], [1, 0], [0, -1], [-1, 0]][(i + Math.floor(i / 4)) % 4], () => [0, 1]];
  const late: ((i: number) => number)[] = [(i) => i * 0.02, (i) => i * 0.022, (i) => ((i % 4) + Math.floor(i / 4)) * 0.022, (i) => i * 0.03];
  const cells = cuts.map((c) => { const g = el(root, 'inset:0;display:none'); return { g, each: c.map(([x, y, w, h]) => { const e = el(g, `left:${x}px;top:${y}px;width:${w + 0.6}px;height:${h + 0.6}px;overflow:hidden`), inner = () => el(e, `left:${-x}px;top:${-y}px;width:${W}px;height:${H}px`); return { a: inner(), b: inner(), w, h }; }) }; });
  [42, 43, 44, 45].forEach((q) => { cue(q - 0.1, 'slats', 1); cue(q, 'hit', 0.8); }); cue(42.35, 'sparkle', 0.8); cue(43.2, 'slurp', 0.9); cue(43.92, 'whip', 0.6); cue(44.2, 'coin', 0.9); cue(44.56, 'whip', 0.5); cue(45.2, 'bubble', 0.9);
  // the wall
  const wall = el(root, 'inset:0;transform-style:preserve-3d;display:none'), S = 250, G = 26, lotl = el(wall, 'overflow:hidden'), pets: { e: HTMLElement; c: number; r: number; p: number; ahead: number }[] = [];
  root.style.perspective = '1900px';
  const all = new Map([...builtinPresets(), ...mascotKitPresets()].map((q) => [q.id, q])), WANT = ['p_dance', 'p_cr_love', 'p_cr_melt', 'p_hii', 'p_shapeshift', 'p_crying', 'p_cr_think', 'p_kit_excited', 'p_sleepy', 'p_sailors_celebrate', 'p_cr_dizzy', 'p_singing', 'p_kit_completed', 'p_kit_hello', 'p_kit_celebrate', 'p_kit_thumbsup', 'p_kit_fan', 'p_kit_jumpin', 'p_app_search'].filter((q) => all.has(q) || void console.log('no preset', q)), BODY = ['#fff7ea', '#c9f2d8', '#ffe27a', '#bfe3ff', '#ff8a73', '#ffffff', '#d9c8ff'], cache = new Map<string, string>();
  const looks = WANT.map((q, i) => { const c = hex(BODY[i % BODY.length]), rgb = { r: c[0], g: c[1], b: c[2], a: 1 }, s = defaultProject(); for (const rig of [s.rig, ...s.timelines.map((x) => x.rig)]) if (rig?.nodes.body) rig.nodes.body.color = rgb; const d = all.get(q)!; return { p: presetPreviewProject(s, d), ms: d.durationMs, box: /dance|celebrate|excited|completed|melt|kit|app/.test(q) ? '60 60 600 600' : /hii|portal|doodle/.test(q) ? '110 100 500 500' : '150 150 420 420' }; });
  const pet = (i: number, t: number, id = 0) => { const l = looks[i], f = Math.floor(((((t * 1000) % l.ms) + l.ms) % l.ms / l.ms) * Math.round(l.ms / 16.667)), key = `${i}/${f}`; let s = cache.get(key); if (!s) { s = frameSvg(l.p, (f / Math.round(l.ms / 16.667)) * l.ms, null).replace(/id="/g, 'id="§').replace(/url\(#/g, 'url(#§').replace(/href="#/g, 'href="#§').replace(/<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${l.box}" width="100%" height="100%">`); if (cache.size > 900) cache.clear(); cache.set(key, s); } return s.replaceAll('§', `c${id}-`); };
  // the second of each preset that plays as its tile arrives
  const BEST: Record<string, number> = { p_shapeshift: 1.72, p_cr_melt: 0.62, p_sailors_celebrate: 0.1 };
  // where the camera stops: a tile grows to fill the screen, on `in`, and is one of many again on `out`
  const STOPS = [{ c: 0, r: 0, in: 0, out: 46, id: '', color: '' }, { c: 2, r: 0, in: 47, out: 48, id: 'p_shapeshift', color: '#5b8def' }, { c: 3, r: -2, in: 48.5, out: 49.5, id: 'p_cr_melt', color: '#8e7cf0' }, { c: 1, r: -3, in: 50, out: 52, id: 'p_sailors_celebrate', color: '#3fa37a' }];
  const titles = STOPS.map((q) => q.id && words(root, `${all.get(q.id)!.name}.`.replace(/ (\S+)$/, '\n$1').replace(/\n(.)/, (_, c) => `\n${c.toLowerCase()}`), { x: 140, y: 540, size: 200, left: true }));
  STOPS.forEach((q, i) => { if (i) { cue(q.in, 'grow', 1); cue(q.in, 'hit', 0.6); } cue(q.out, 'shrink', 1); });
  const fill = (i: number, t: number) => io5(inv(t, STOPS[i].in - 0.27, STOPS[i].in + 0.23)) * (i === 0 ? 1 - sp(t, 45.94, 1.35, 0.9) : i === 3 ? 1 - sp(t, 51.92, 1.15, 0.9) : 1 - io5(inv(t, STOPS[i].out - 0.22, STOPS[i].out + 0.28)));
  for (let r = -6; r <= 4; r++) for (let c = -7; c <= 8; c++) if (c || r) { const stop = STOPS.find((q) => q.c === c && q.r === r), p = stop ? WANT.indexOf(stop.id) : (c * 5 + r * 3 + 120) % WANT.length; pets.push({ e: el(wall, `overflow:hidden;border-radius:58px;background:${stop?.color ?? TILES[(c * 2 + r * 5 + 63) % TILES.length]}`), c, r, p, ahead: stop ? BEST[stop.id] - stop.in : ((c * 7 + r * 13 + 300) % 10) / 10 }); }
  const lv = list[4].v, count = words(root, '128 animations,\n*ready to play.*', { x: 960, y: 540, size: 178 });
  cue(52.3, 'pull', 0.8); cue(54.1, 'whoosh', 1.1); cue(54.5, 'swish', 0.4);
  return (t) => {
    const n = [42, 43, 44, 45].findIndex((q, i) => t < q + 0.24 + Math.max(...cuts[i].map((_, j) => late[i](j)))), cut = n < 0 ? 9e9 : 42 + n, moving = n >= 0 && t > cut - 0.26, now = n < 0 ? 4 : n;
    if (t >= 46 || moving) main.innerHTML = ''; show(main, t < 46 && !moving && t >= 41.74); if (t < 46 && !moving && t >= 41.74) main.innerHTML = html(now, t);
    cells.forEach((q, i) => { const on = moving && i === n; if (!on && q.g.style.display !== 'none') for (const e of q.each) { e.a.innerHTML = e.b.innerHTML = ''; e.a.dataset.t = e.b.dataset.t = ''; } show(q.g, on); });
    if (moving) { const A = html(n, t), B = html(n + 1, t); cells[n].each.forEach((q, i) => { const k = io5(inv(t, cut - 0.26 + late[n](i), cut + 0.22 + late[n](i))), [dx, dy] = dirs[n](i), at = (e: HTMLElement, s: string, o: number) => { const on = Math.abs(o) < 0.9995; show(e, on); if (!on) { e.innerHTML = ''; e.dataset.t = ''; } else { if (e.innerHTML.length !== s.length || e.dataset.t !== String(t)) { e.innerHTML = s; e.dataset.t = String(t); } tf(e, `translate(${(dx * o * (q.w + 1)).toFixed(2)}px,${(dy * o * (q.h + 1)).toFixed(2)}px)`); } }; at(q.a, A, -k); at(q.b, B, 1 - k); }); }
    const on = t >= 46 && t < 54.9; show(wall, on);
    if (on) {
      const tilt = io(inv(t, 52.3, 53.45)), go = t - 52;
      tf(wall, `translateZ(${(-120 * tilt).toFixed(1)}px) rotateX(${(34 * tilt).toFixed(3)}deg) rotateZ(${(-15 * tilt).toFixed(3)}deg) scale(${mix(1, 1.16, tilt).toFixed(4)})`);
      const ks = STOPS.map((_, i) => fill(i, t)), at = ks.indexOf(Math.max(...ks)), k = Math.max(0, ks[at]), f = STOPS[at];
      const cam = STOPS.slice(1).reduce(([x, y], q, i) => { const p = STOPS[i], m = io(inv(t, p.out + 0.08, q.in + 0.06)); return [x + (q.c - p.c) * m, y + (q.r - p.r) * m]; }, [0, 0]);
      const shift = (r: number) => (r % 2 ? 1 : -1) * (tilt * 60 + 150 * Math.max(0, go - 0.5) + 4200 * inv(t, 54.05 + Math.abs(r - f.r) * 0.03, 54.75 + Math.abs(r - f.r) * 0.03) ** 3);
      const lay = (e: HTMLElement, c: number, r: number) => {
        const q = cell(c - f.c, r - f.r, k, S, G), mid = c === f.c && r === f.r; q[0] += (f.c - cam[0]) * (S + G) + shift(r); q[1] += (f.r - cam[1]) * (S + G);
        const far = tilt * 1100, seen = q[0] > -S - far && q[0] < W + far && q[1] > -S - far && q[1] < H + far; show(e, seen); if (seen) { place(e, q, 58 * (1 - (mid ? clamp(k * 1.05) : 0))); e.style.zIndex = mid ? '2' : ''; } return seen ? (mid ? k : 0) : -1;
      };
      const l = lay(lotl, 0, 0); lotl.style.background = list[4].bg;
      if (l >= 0) { const v = between([12, 14, 226, 236], [570, 120, 800, 900], l); lotl.innerHTML = `<div style="position:absolute;left:${v[0]}px;top:${v[1]}px;width:${v[2]}px;height:${v[3]}px">${lv.html(t)}</div>`; }
      pets.forEach((q, i) => { const m = lay(q.e, q.c, q.r); if (m >= 0) q.e.innerHTML = `<div style="position:absolute;inset:0;transform:translateX(${(m * 440).toFixed(1)}px)">${pet(q.p, t + q.ahead, i)}</div>`; });
    }
    titles.forEach((w, i) => { if (w) say(w, t, STOPS[i].in - 0.06, STOPS[i].out - 0.24, 'rise', 0.06, 'side'); });
    say(count, t, 54.42, 55.66, 'blur', 0.07);
  };
});

// 50 – 60  anywhere, and the name. `card`: the picture a link to the site shows, with one line in place of the two
let card = false;
scene(49.9, 60.1, 6, (root) => {
  const KINDS = [['React', 'Pip.jsx'], ['React Native', 'Pip.tsx'], ['Web', 'pip.js'], ['HTML', 'pip.html'], ['Lottie', 'pip.json'], ['dotLottie', 'pip.lottie'], ['Video', 'pip.mp4'], ['GIF', 'pip.gif']], w = 408, h = 372, G = 24, x0 = (W - 4 * w - 3 * G) / 2, y0 = 262;
  const pip = new Actor('pip', 47, [[51, 'poke'], [52.5, 'poke']], (T, me) => { const [x, y] = [960 + Math.cos(T * 3.1) * 900, 600 + Math.sin(T * 3.1) * 400]; if (T > 50.8) me.eye(x, y, 960, 600, 500); }), title = words(root, 'Ship it *anywhere.*', { x: 960, y: 138, size: 132 });
  const tiles = KINDS.map(([a, b], i) => { const e = el(root, `overflow:hidden;background:${PALE}`), v = actorView(e, 'pip', pip, 'left:16%;top:5%;width:68%;height:70%'); const t = el(e, 'left:30px;right:30px;bottom:24px;height:36px;font:700 31px/36px Flex;letter-spacing:-.025em;white-space:pre', `${a}<span style="position:absolute;right:0;font:500 22px/38px Code;color:${GREY};letter-spacing:-.01em">${b}</span>`); return { e, v, t, i }; });
  cue(50, 'whoosh', 0.9); tiles.forEach((_, i) => cue(50.12 + i * 0.04, 'plink', 0.45, -0.6 + (i % 4) * 0.4)); cue(51, 'chirp', 0.8); cue(52.5, 'chirp', 0.8); cue(53.6, 'suck', 1); cue(54.02, 'boom', 0.8); cue(54.3, 'swish', 0.5); cue(56, 'cheer', 0.9); cue(58, 'blink', 0.7);
  const ball = new Face(root), name = words(root, 'blooby', { x: 0, y: 330, size: 240, left: true, by: 'letter' }), url = words(root, 'blooby-editor.vercel.app', { x: 960, y: 524, size: 74, color: INK, weight: 400 }), line = words(root, 'Characters that live *in your app.*', { x: 960, y: 566, size: 116 }), npm = words(root, 'npm i -g @divyanshu-patil/blooby', { x: 960, y: 612, size: 31, mono: true, color: GREY });
  // everybody, along the bottom: who, where, how tall, and what they do when it is time
  const crowd: [string, number, number, Does[]][] = [['hoot', 120, 300, [[56, 'joy']]], ['otis', 318, 330, [[56, 'poke']]], ['volt', 500, 380, [[55.4, 'progress', 100]]], ['juno', 690, 340, [[56, 'cheer']]], ['dex', 905, 330, []], ['lotl', 1105, 300, [[56, 'poke']]], ['mika', 1290, 390, [[56, 'wink']]], ['bram', 1480, 340, [[56, 'poke']]], ['suki', 1662, 310, []], ['pip', 1838, 250, [[56, 'poke']]]];
  const people = crowd.map(([id, x, tall, does], i) => { const b = BOX[id], wide = (tall * b[2]) / b[3], a = new Actor(id, 52, does, (T, me) => me.eye(960, T < 58.6 ? 330 : 1400, x, 1080 - tall * 0.6, wide), id === 'dex' ? { volume: 8 } : id === 'volt' ? { progress: 30 } : id === 'otis' ? { mood: 8 } : undefined); cue(54.95 + Math.abs(i - 4.5) * 0.07, 'pop', 0.35, -0.9 + i * 0.2); return { v: actorView(root, id, a, `left:${x - wide / 2}px;top:${1082 - tall}px;width:${wide}px;height:${tall}px;z-index:${id === 'dex' ? 0 : 1 + (i % 2)}`), i }; });
  let wide = 0;
  return (t) => {
    say(title, t, 50.02, 53.4, 'blur', 0.07);
    for (const q of tiles) {
      const c = q.i % 4, r = Math.floor(q.i / 4), dir = r ? 1 : -1, k = sp(t, 50.0 + (r ? c : 3 - c) * 0.05, 1.25, 0.82), far = Math.hypot(c - 1.5, r - 0.5), g = inv(t, 53.5 + (2 - far) * 0.03, 53.98 + (2 - far) * 0.02) ** 2.6, home: Rect = [x0 + c * (w + G) + dir * (1 - k) * 2300, y0 + r * (h + G), w, h], hop = 1 + 0.045 * Math.exp(-Math.max(0, t - 51) * 6) * (t > 51 ? Math.cos((t - 51) * 22) : 0) * (t > 51 ? 1 : 0);
      const at = between(home, [960 - 40, 330 - 40, 80, 80], g), on = t < 54.02 && at[0] < W + 20 && at[0] > -w - 20; show(q.e, on);
      if (!on) continue;
      place(q.e, at, mix(54, 40, g)); tf(q.e, `scale(${hop.toFixed(4)})`); q.e.style.background = tint(PALE, BRAND, g * 1.6); q.v.draw(t); see(q.t, 1 - g * 6);
    }
    const b = sp(t, 53.93, 2, 0.5), part = sp(t, 54.25, 1.6, 0.86), s = mix(80, 212, b);
    wide ||= (name.el.style.display = '', name.el.offsetWidth);
    const total = 212 + 42 + wide, cx = mix(960, 960 - total / 2 + 106, part); show(ball.e, t > 53.93);
    if (t > 53.93) ball.draw([cx - s / 2, 330 - s / 2, s, s], s / 2, BRAND, { mark: 1, open: clamp(sp(t, 54.15, 3, 0.6)) * blinkAt(t, 55.4), wink: 1 - (sp(t, 58, 5, 0.9) - sp(t, 58.32, 5, 0.9)) });
    name.el.style.left = px(cx + 106 + 42); say(name, t, 54.28, 1e9, 'side', 0.035); say(url, t, card ? 1e9 : 55, 1e9, 'blur', 0.05); say(npm, t, card ? 1e9 : 55.5, 1e9, 'blur', 0.05); say(line, t, card ? 55 : 1e9, 1e9, 'blur', 0.01);
    for (const { v, i } of people) { const a = 54.9 + Math.abs(i - 4.5) * 0.07, k = sp(t, a, 1.7, 0.6); show(v.e, k > 0); if (k > 0) { v.draw(t); tf(v.e, `translateY(${((1 - k) * 108).toFixed(2)}%)`); } }
  };
}, 6);

// --- the clock ----------------------------------------------------------------------------
document.documentElement.style.cssText = document.body.style.cssText = `margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#fff;-webkit-font-smoothing:antialiased;color:${INK}`;
const bytes = (url: string) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)).buffer;
const ready = (async () => {
  for (const [n, u, weight] of [['Flex', regular, '400'], ['Flex', bold, '700'], ['Code', code, '500']] as const) document.fonts.add(await new FontFace(n, bytes(u), { weight }).load());
  setFontSource(async () => bytes(baloo));
  await Promise.all(CHARACTERS.flatMap((c) => puppetFonts(c.text)).map(loadFont)); for (const make of later) make();
})();
let rects: number[][] = [];
Object.assign(window, { asCard: () => { card = true; },
  /** how many pictures this frame is made of: more, the further anything went since the last */
  speed() {
    const now: number[][] = [];
    let far = 0;
    for (const s of scenes) if (s.root.style.display !== 'none') for (const e of s.root.querySelectorAll('div, span, canvas')) { const b = e.getBoundingClientRect(); now.push(b.width && b.right > 0 && b.left < W && b.bottom > 0 && b.top < H ? [b.left, b.top, b.right, b.bottom] : []); }
    if (now.length === rects.length) now.forEach((q, i) => { if (q.length && rects[i].length) for (let j = 0; j < 4; j++) far = Math.max(far, Math.abs(q[j] - rects[i][j])); }); else far = 60;
    rects = now;
    return far < 1.5 ? 1 : far < 6 ? 2 : far < 20 ? 4 : far < 150 ? 8 : 16;
  },
  END, cues: async () => { await ready; return CUES.sort((a, b) => a[0] - b[0]); },
  async seek(t: number) { await ready; for (const s of scenes) { const on = t >= s.a && t < s.b; show(s.root, on); if (on) await s.draw(t); } return true; },
});
