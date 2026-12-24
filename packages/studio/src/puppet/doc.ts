import { KITS, MOTIONS } from './kits';
import { cubics, shapePath, SHAPES, type Node, type Shape, type ShapeKind } from './shape';

/**
 * A puppet: a character made of layers, each with its own rule.
 *
 * The document is a list of parts, back to front, every one attached to another and turning about
 * a joint of its own (`at`, `pivot`) the way bones are. What makes it alive sits on the part itself: how far it goes
 * with the gaze, what it trails behind on a spring, how it swings, where it must stop, what it
 * does by itself. Poses, clips and a state machine then only say what is different.
 *
 * It is written as text, one short line a part. That text is the file people keep, what an agent
 * edits, and what the Studio saves; `parse` and `print` are the two ways across.
 */

export type XY = [number, number];
export interface Paint { color?: string; linear?: { angle: number; stops: string[] }; radial?: string[]; /** the colour, shaded as if it were round */ soft?: { color: string; amount?: number } }
export interface Part {
  id: string; parent?: string;
  /** none for a group: a joint with nothing drawn on it */
  shape?: Shape;
  /** other outlines it can turn into, by name */
  variants?: Record<string, Shape>;
  at: XY; pivot?: XY; rot?: number; s?: XY; o?: number; z?: number; lift?: number; hidden?: boolean;
  fill?: Paint; line?: { color: string; width: number }; dash?: number[]; cap?: 'butt' | 'square'; blend?: string;
  /** a line round everything drawn on it, at any depth */ outline?: { color: string; width: number };
  mask?: string; cut?: string; sticker?: { width: number; color: string; edge?: string };
  // the rules
  look?: [number, number, number?]; lag?: [number, number, number?]; swing?: [number, number, number?, number?];
  move?: Move[]; limit?: Limit[]; drive?: Drive[]; blink?: { prop: string; value: number; /** and the colour it is while shut */ fill?: string }; aim?: { part: string; amount: number };
  /** this bone and those before it reach for that part. A bone bends the way it was drawn, and `side` -1 the other way; two plain parts bend by `side` alone */
  ik?: { part: string; side: 1 | -1; /** how many reach, itself included. 2 when not said */ bones?: number; /** 0 turns as it is keyed, 1 reaches */ mix?: number; /** px before its full length it starts to slow down */ soft?: number; stretch?: boolean };
  /** a bone: how long it is. Draws nothing, turns about where it starts and points right at rot 0. On another bone it starts at the tip of that */
  bone?: number;
  /** the bones its outline bends with, every point by its own share of each. `blend` is how far that share runs over from one to the next */
  skin?: { bones: string[]; blend?: number };
  /** shares set by hand, by the number of the point: one for each bone of the skin */
  weights?: Record<number, number[]>;
  /** goes along with what another part does */
  copy?: { part: string; prop: string; amount: number }[];
  tap?: string; grab?: number; twin?: string; show?: Test;
  /** not drawn: a point of the outline it is on, which goes where this goes. `on` holds it to another part instead */
  pin?: true; on?: string;
}
/** a wobble of its own: how much, how many times a second, and where in the beat it starts (0–1) */
export interface Move { prop: string; amp: number; hz: number; phase?: number }
export interface Limit { prop: string; min: number; max: number }
/** an input moves a property: from its lowest to its highest, through these values evenly spaced */
export interface Drive { input: string; prop: string; values: number[] }

export type Input = { name: string; spring?: XY } & (
  | { type: 'number'; min: number; max: number; value: number }
  | { type: 'boolean'; value: boolean }
  | { type: 'choice'; options: string[]; value: string }
  | { type: 'trigger' } | { type: 'xy'; value: XY });
export type Value = number | string;
export interface Key { t: number; v: Value; ease?: string }
export interface Track { target: string; prop: string; keys: Key[] }
export interface Clip { name: string; ms: number; loop?: boolean; tracks: Track[] }
export interface Pose { name: string; set: { target: string; prop: string; value: Value }[] }
export interface State { name: string; pose?: string[]; play?: string[]; for?: number; then?: string; mix?: Mix; emit?: string; /** where the Studio draws it */ pos?: XY }
export interface Mix { ms: number; ease?: string; /** ms before it starts */ after?: number; /** parts that take their own time over it */ parts?: { target: string; ms: number; ease?: string; after?: number }[] }
export interface Test { input: string; op: '=' | '!=' | '>' | '<' | '>=' | '<='; value: number | string | boolean }
export interface Move2 { from?: string[]; to: string; when: Test[]; mix?: Mix }
export interface Layer { name: string; states: State[]; moves: Move2[] }
export interface Puppet {
  /** the // lines at the top of the file */
  about?: string; name: string; size: XY; bg?: string; colors: Record<string, string>;
  parts: Part[]; inputs: Input[]; poses: Pose[]; clips: Clip[]; layers: Layer[];
  blink?: { every: XY; close: number; open: number; double: number };
  pointer?: Partial<Pointer>;
}
/** How it minds the mouse or a finger. Every player takes the same names, to change them from code. */
export interface Pointer {
  /** looks at it */ follow: boolean; /** can be tapped and dragged, where its parts say so */ touch: boolean;
  /** how little it must move: 2 looks all the way round at half the distance */ sensitivity: number;
  /** how far it looks at most, 0 to 1 */ amount: number;
  /** how lazily it follows, 0 to 1. Its own spring when not given */ smooth?: number;
  /** minds it only this near, in its own widths. 0: from anywhere */ near: number;
}
export const POINTER: Pointer = { follow: true, touch: true, sensitivity: 1, amount: 1, near: 0 };
const POINTER_MAX: Record<string, number> = { sensitivity: 5, amount: 1, smooth: 1, near: 20 };

export const emptyPuppet = (name = 'Puppet'): Puppet => ({ name, size: [400, 400], colors: {}, parts: [], inputs: [], poses: [], clips: [], layers: [] });

/** What can be animated, on any part. Everything is relative to how the part was drawn, except `o`. */
export const PROPS: Record<string, { label: string; rest: number; step: number; help: string }> = {
  x: { label: 'Move X', rest: 0, step: 1, help: 'px from where it sits' }, y: { label: 'Move Y', rest: 0, step: 1, help: 'px, down is positive' },
  rot: { label: 'Rotate', rest: 0, step: 1, help: 'degrees, about its pivot' },
  s: { label: 'Scale', rest: 1, step: 0.01, help: 'times its size' }, sx: { label: 'Scale X', rest: 1, step: 0.01, help: 'times its width' }, sy: { label: 'Scale Y', rest: 1, step: 0.01, help: 'times its height' },
  q: { label: 'Squash', rest: 1, step: 0.01, help: 'height that gives back in width: .9 is squashed, 1.1 stretched' },
  o: { label: 'Opacity', rest: 1, step: 0.05, help: '0–1' },
  blink: { label: 'Blink', rest: 1, step: 0.05, help: '0 stops its blink' },
  dash: { label: 'Dash offset', rest: 0, step: 1, help: 'px the dashes have travelled' }, trim: { label: 'Draw', rest: 1, step: 0.01, help: '0–1: how much of its line is drawn' },
  sticker: { label: 'Border', rest: 1, step: 0.05, help: '0–1: how much of its sticker border there is' },
  ik: { label: 'IK', rest: 1, step: 0.05, help: '0–1, on the part with ik=: 1 reaches, 0 lets go and turns as rot is keyed. Both in one clip' },
  z: { label: 'Order', rest: 0, step: 1, help: 'added to its z, at once: below 0 it goes behind its parent, higher is in front of its siblings' },
  shape: { label: 'Shape', rest: 0, step: 0, help: 'the name of one of its other shapes, or rest. big:.4 is part of the way there' },
  fill: { label: 'Fill', rest: 0, step: 0, help: 'a colour or a gradient, or red:.4 for some of it' }, line: { label: 'Line colour', rest: 0, step: 0, help: 'the same for its line' },
};
export const NUMERIC = Object.keys(PROPS).filter((p) => PROPS[p].step > 0);

/** The rules a part can have: what each says, how it is written, and what a first one looks like. */
export const RULES: Record<string, { label: string; usage: string; help: string; first: string }> = {
  look: { label: 'Look', usage: 'x,y[,rot]', help: 'how far it goes with the gaze, in px, and how far it leans. Nearer things go further: head 9,6,5, pupils 12, nose 8, hair 3, ears -3. What blinks goes first, the rest follows', first: '8,6' },
  lag: { label: 'Lag', usage: 'stiffness,damping[,max]', help: 'trails behind what it is attached to, and catches up on a spring', first: '120,10,24' },
  swing: { label: 'Swing', usage: 'stiffness,damping[,max][,gain]', help: 'hangs from its pivot: turns as that is moved, like an earring or an antenna', first: '120,7,35' },
  move: { label: 'Move', usage: 'prop,amount,hz[,phase];…', help: 'what it does by itself, all the time', first: 'y,3,.4' },
  limit: { label: 'Limit', usage: 'prop,min,max;…', help: 'where it must stop, whatever else moves it', first: 'rot,-20,20' },
  drive: { label: 'Drive', usage: 'input,prop,from,to…;…', help: 'an input moves it: from its lowest to its highest, through these values', first: 'look.x,rot,-4,4' },
  blink: { label: 'Blink', usage: 'shape  or  shape,colour  or  value  or  prop,value', help: 'what a blink does to it: shut turns it into its own shape /shut (shut,ink into that colour too), .06 squashes it, y,40 drops a lid', first: '.06' },
  aim: { label: 'Aim', usage: 'part[,amount]', help: 'turns to point at another part', first: '' },
  ik: { label: 'IK', usage: 'part[,-1][,bones:3][,stretch][,soft:12][,mix:.5]', help: 'on the last bone of a limb: its tip reaches for that part and the bones before it follow, two in all or as many as bones: says. They bend the way they are drawn; -1 the other way. stretch: longer when it is out of reach. soft: px it slows down over before it is straight. mix: how much of it, and the property ik to change that. Works on two plain parts too: the pivot of the second is the joint', first: '' },
  copy: { label: 'Copy', usage: 'part,prop[,amount];…', help: 'does some of what another part does: copy=shin,rot,-.5 on a kneecap that sits on the shin turns it back half way. A wheel, a gear, the far arm of a scale', first: '' },
  show: { label: 'Show', usage: 'condition', help: 'only there while this is true: show=hat=cap, show=awake', first: 'awake' },
  tap: { label: 'Tap', usage: 'trigger', help: 'pressing it fires this trigger', first: 'poke' },
  grab: { label: 'Grab', usage: 'px', help: 'can be dragged this far, and springs back', first: '40' },
};
const PLACE: Record<string, string> = {
  at: 'x,y: where its middle goes, from its parent\'s middle', pivot: 'x,y from its own middle: the joint it turns, scales and swings about. Does not move it', rot: 'degrees', s: 'scale, or sx,sy', o: '0–1', z: 'below 0 goes behind its parent; otherwise order among its siblings',
  skin: 'bone,bone…[,blend:1]: the outline bends with these bones, each point with the ones nearest to it. blend:0 is a clean cut at the joint, 2 a very soft one. Draw the bones inside it first', weights: '3:1/0;4:.5/.5: points of the outline, counted from 1, and how much each bone of the skin has of them, where the nearest is not the right one',
  lift: 'px it stands out from the card when the whole thing turns', fill: 'a colour, soft(colour) shaded as if round, linear(deg,a,b) or radial(a,b). radial(#0004,#0000) is a soft shadow', line: 'colour,width. none: no line, whatever outline it is under', outline: 'colour,width: inks every filled part on it, at any depth, thinner on the small ones. Not what is masked, nor what has a line of its own', dash: 'on,off', cap: 'butt or square; round otherwise', blend: 'multiply, screen, overlay…',
  mask: 'a part: only shows inside it (^ is its parent). What is attached to it is masked too', cut: 'a part: shows only outside it', sticker: 'width,colour[,edge]: a border round it and everything on it', twin: 'a name: the same again on the other side, with everything on it', on: 'for a pin: the part it stays put on, so the outline stretches from there', hidden: 'not drawn',
};
export const PART_KEYS = { ...PLACE, ...Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, `${r.usage}: ${r.help}`])) } as Record<string, string>;
const SHAPE_KEYS = ['r', 'n', 'depth', 'smooth', 'from', 'to', 'hole', 'wobble', 'seed', 'taper', 'bend', 'lean', 'flip', 'open', 'reach', 'length', 'side', 'thick', 'elbow', 'font', 'weight', 'gap'];
export const EASES = ['linear', 'in', 'out', 'io', 'back', 'hold', 'bounce', 'elastic'];
export const BLENDS = ['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
const WORDS = ['puppet', 'colors', 'input', 'blink', 'pointer', 'pose', 'clip', 'layer', 'state', 'on', 'use'];

export interface Problem { line: number; message: string; hint?: string }

// ---------------------------------------------------------------------------
// reading

class Bad extends Error { hint?: string; constructor(message: string, hint?: string) { super(message); this.hint = hint; } }
const near = (word: string, from: string[]) => {
  const d = (a: string, b: string) => { const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) { m[0][j] = j; for (let i = 1; i <= a.length; i++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); } return m[a.length][b.length]; };
  const best = [...from].sort((a, b) => d(word, a) - d(word, b))[0];
  return best && d(word, best) <= Math.max(2, word.length / 3) ? `Did you mean ${best}?` : `One of: ${from.join(', ')}.`;
};
const num = (v: string | undefined, what: string): number => { const n = Number(v); if (v === undefined || v === '' || !Number.isFinite(n)) throw new Bad(`${what} needs a number${v ? `, not "${v}"` : ''}`); return n; };
const nums = (v: string, what: string) => v.split(',').map((x) => num(x, what));
const xy = (v: string, what: string): XY => { const [a, b = a] = nums(v, what); return [a, b]; };

/** Words of a line, with "quoted text" and (brackets) kept whole. */
function words(line: string): string[] {
  const out: string[] = [];
  let cur = '', quote = false, depth = 0;
  for (const c of line) {
    if (c === '"') { quote = !quote; continue; }
    if (!quote) { if (c === '(') depth++; if (c === ')') depth--; }
    if (/\s/.test(c) && !quote && depth <= 0) { if (cur) out.push(cur); cur = ''; } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

export function readPaint(v: string): Paint {
  const g = /^(linear|radial|soft)\((.*)\)$/.exec(v);
  if (!g) return { color: v };
  const bits = g[2].split(',').map((x) => x.trim());
  if (g[1] === 'soft') return { soft: { color: bits[0], ...(bits[1] ? { amount: num(bits[1], 'soft(colour,amount)') } : {}) } };
  return g[1] === 'linear' ? { linear: { angle: num(bits[0], 'linear(angle,…)'), stops: bits.slice(1) } } : { radial: bits };
}
const oneMix = (v: string) => { const [ms, ease, after] = splitTop(v); return { ms: num(ms, 'mix'), ...(ease ? { ease: easeName(ease) } : {}), ...(after ? { after: num(after, 'mix=ms,ease,after') } : {}) }; };
/** `mix=300,back mix.ear*=600,out,80`: how long it takes, and what takes its own time. Anything else is not for here. */
function readMix(pairs: [string, string][]): { mix?: Mix; rest: [string, string][] } {
  const all = pairs.find(([k]) => k === 'mix'), own = pairs.filter(([k]) => k.startsWith('mix.'));
  const mix: Mix | undefined = all || own.length ? { ...(all ? oneMix(all[1]) : { ms: 220 }), ...(own.length ? { parts: own.map(([k, v]) => ({ target: k.slice(4), ...oneMix(v) })) } : {}) } : undefined;
  return { ...(mix ? { mix } : {}), rest: pairs.filter(([k]) => k !== 'mix' && !k.startsWith('mix.')) };
}
const only = (what: string, pairs: [string, string][], allowed: string[]) => { for (const [k] of pairs) if (!allowed.includes(k)) throw new Bad(`${what} has no "${k}"`, near(k, allowed)); };
const easeName = (v: string) => { if (!EASES.includes(v) && !/^b\(/.test(v)) throw new Bad(`there is no easing "${v}"`, near(v, EASES)); return v; };
/** `shape/big` is how much of that shape it is, 0–1; `fill/#f00` the same for a colour */
const isWeight = (v: string) => /^(shape|fill|line)\/./.test(v);
export const numeric = (prop: string) => isWeight(prop) || !!PROPS[prop]?.step;
const propName = (v: string) => { if (!PROPS[v] && !isWeight(v)) throw new Bad(`"${v}" is not something that moves`, near(v, Object.keys(PROPS))); return v; };
const readValue = (prop: string, v: string): Value => (numeric(prop) ? num(v, prop) : v);

function readNode(v: string): Node {
  const m = /^(-?[\d.]+),(-?[\d.]+)(?::([\d.]+))?(~)?(?:(-?[\d.]+),(-?[\d.]+)(?:,(-?[\d.]+),(-?[\d.]+))?)?$/.exec(v);
  if (!m) throw new Bad(`"${v}" is not a point`, 'x,y · x,y:radius · x,y~ · x,y~hx,hy');
  const node: Node = { x: +m[1], y: +m[2] };
  if (m[3]) node.r = +m[3];
  if (m[4]) node.smooth = true;
  if (m[5]) { const h: XY = [+m[5], +m[6]]; if (m[7]) { node.in = h; node.out = [+m[7], +m[8]]; } else { node.out = h; node.in = [-h[0], -h[1]]; } }
  return node;
}

/** `ellipse 40x60 n=3 …` → the shape, and the keys that were not about it. */
function readShape(w: string[]): { shape?: Shape; pin?: true; bone?: number; rest: [string, string][] } {
  const [kind, ...more] = w, rest: [string, string][] = [];
  if (kind === 'pin') return { pin: true, rest: more.map((k) => pair(k)) };
  if (kind === 'group') return { rest: more.map((k) => pair(k)) };
  if (kind === 'bone') { const long = num(more[0], 'a bone is written name bone length, and its length'); if (!(long > 0)) throw new Bad('a bone needs a length', 'arm bone 80 at=-40,0 rot=90'); return { bone: long, rest: more.slice(1).map((k) => pair(k)) }; }
  const info = SHAPES[kind as ShapeKind];
  if (!info) throw new Bad(`there is no shape "${kind}"`, near(kind, [...Object.keys(SHAPES), 'group', 'bone', 'pin']));
  const s: Shape = { kind: kind as ShapeKind, w: info.w ?? 40, h: info.h ?? 40, ...structuredClone(info.init ?? {}) };
  if (kind === 'text') { const said = more.shift(); if (!said) throw new Bad('text needs its words', 'hi text "Hi!" 48 fill=ink'); s.words = said; }
  for (const word of more) {
    const size = /^(-?[\d.]+)(?:x(-?[\d.]+))?$/.exec(word);
    if (size && !word.includes(',')) { s.w = +size[1]; s.h = size[2] === undefined ? (info.h === undefined ? s.w : info.h) : +size[2]; continue; }
    if (kind === 'path' && !/^\w+=/.test(word)) { if (!/^[\sMLHVCSQTAZe\d.,+-]*$/i.test(word)) throw new Bad('a path is only letters like M L C Z and numbers'); s.d = word; continue; }
    if (kind === 'pen' && /^-?[\d.]/.test(word)) { (s.nodes ??= []).push(readNode(word)); continue; }
    const [k, v] = pair(word);
    if (!SHAPE_KEYS.includes(k)) { rest.push([k, v]); continue; }
    if (k === 'r') s.r = nums(v, 'r');
    else if (k === 'font') s.font = v;
    else if (k === 'flip' || k === 'open') s[k] = v !== '0' && v !== 'false';
    else if (k === 'thick') { const n = v.split(',').map((x) => num(x, k)); s.thick = [n[0], n[1] ?? n[0]]; }
    else if (k === 'reach') { const [t, x, y] = v.split(','); s.target = t; if (x) { s.tx = num(x, 'reach'); s.ty = num(y ?? '0', 'reach'); } }
    else s[k as 'n'] = num(v, k);
  }
  if (kind === 'pen' && (s.nodes?.length ?? 0) < 2) throw new Bad('a pen shape needs at least two points');
  return { shape: s, rest };
}
function pair(word: string): [string, string] {
  const i = word.indexOf('=');
  return i < 0 ? [word, 'true'] : [word.slice(0, i), word.slice(i + 1)];
}
const each = <T>(v: string, f: (bits: string[]) => T): T[] => v.split(';').filter(Boolean).map((x) => f(x.split(',')));

/** One `key=value` onto a part. The same reader serves the file, the inspector and an edit from an agent. */
export function setKey(p: Part, k: string, v: string | null): void {
  if (!(k in PART_KEYS)) throw new Bad(`a part has no "${k}"`, near(k, [...Object.keys(PART_KEYS), ...SHAPE_KEYS]));
  if (v === null || v === '') { if (k === 'at') p.at = [0, 0]; else delete (p as unknown as Record<string, unknown>)[k]; return; }
  switch (k) {
    case 'at': p.at = xy(v, k); break;
    case 'pivot': case 's': p[k] = xy(v, k); break;
    case 'rot': case 'o': case 'z': case 'lift': case 'grab': p[k] = num(v, k); break;
    case 'hidden': p.hidden = v !== '0' && v !== 'false'; break;
    case 'fill': p.fill = readPaint(v); break;
    case 'line': case 'outline': { const i = v.lastIndexOf(','); p[k] = v === 'none' ? { color: v, width: 0 } : i < 0 ? { color: v, width: 4 } : { color: v.slice(0, i), width: num(v.slice(i + 1), `${k}=colour,width`) }; break; }
    case 'dash': p.dash = nums(v, k); break;
    case 'cap': if (v === 'round') delete p.cap; else p.cap = v === 'square' ? 'square' : 'butt'; break;
    case 'blend': if (!BLENDS.includes(v)) throw new Bad(`there is no blend "${v}"`, near(v, BLENDS)); p.blend = v; break;
    case 'sticker': { const [w, color = '#fff', edge] = v.split(','); p.sticker = { width: num(w, k), color, ...(edge ? { edge } : {}) }; break; }
    case 'look': case 'lag': case 'swing': { const n = nums(v, k); if (n.length < 2) throw new Bad(`${k} needs ${RULES[k].usage}`); p[k] = n as XY; break; }
    case 'move': p.move = each(v, ([prop, amp, hz, phase]) => ({ prop: propName(prop), amp: num(amp, k), hz: num(hz, k), ...(phase ? { phase: num(phase, k) } : {}) })); break;
    case 'limit': p.limit = each(v, ([prop, min, max]) => ({ prop: propName(prop), min: num(min, k), max: num(max, k) })); break;
    case 'drive': p.drive = each(v, ([input, prop, ...vals]) => { if (vals.length < 2) throw new Bad('drive needs input,prop,from,to'); return { input, prop: propName(prop), values: vals.map((x) => num(x, k)) }; }); break;
    case 'blink': { const b = v.split(','); p.blink = /^[a-z]/i.test(b[0]) && !PROPS[b[0]] && !isWeight(b[0]) ? { prop: `shape/${b[0]}`, value: 1, ...(b[1] ? { fill: b[1] } : {}) } : b.length > 1 ? { prop: propName(b[0]), value: num(b[1], k) } : { prop: 'sy', value: num(b[0], k) }; break; }
    case 'aim': { const [part, amount] = v.split(','); p.aim = { part, amount: amount ? num(amount, k) : 1 }; break; }
    case 'ik': {
      const [part, ...more] = v.split(',');
      p.ik = { part, side: 1 };
      for (const x of more) {
        const [word, n] = x.split(':'), at = () => num(n, `ik ${word}:`);
        if (word === 'flip' || Number(word) < 0) p.ik.side = -1; else if (Number(word) > 0) p.ik.side = 1; else if (word === 'stretch') p.ik.stretch = true; else if (word === 'soft') p.ik.soft = Math.max(0, at()); else if (word === 'bones') p.ik.bones = Math.max(1, Math.round(at())); else if (word === 'mix') p.ik.mix = Math.min(1, Math.max(0, at()));
        else throw new Bad(`ik has no "${word}"`, near(word, ['-1', 'bones:3', 'stretch', 'soft:12', 'mix:.5']));
      }
      break;
    }
    case 'skin': { const all = v.split(','), blend = all.find((x) => x.startsWith('blend:')), bones = all.filter((x) => x && x !== blend); if (!bones.length) throw new Bad('skin needs its bones', 'skin=upper,fore'); p.skin = { bones, ...(blend ? { blend: Math.min(4, Math.max(0, num(blend.slice(6), 'blend:'))) } : {}) }; break; }
    case 'weights': p.weights = Object.fromEntries(v.split(';').filter(Boolean).map((x) => { const [n, w] = x.split(':'), list = (w ?? '').split('/').map((q) => num(q, 'weights=3:1/0')); if (!(+n >= 1)) throw new Bad('weights counts the points from 1', 'weights=3:1/0;4:.5/.5'); return [+n, list]; })); break;
    case 'copy': p.copy = each(v, ([part, prop, amount]) => { if (!prop) throw new Bad('copy needs part,prop', 'copy=shin,rot,-.5'); return { part, prop: propName(prop), amount: amount ? num(amount, k) : 1 }; }); break;
    case 'show': p.show = readTest(v); break;
    case 'mask': case 'cut': case 'tap': case 'twin': case 'on': p[k] = v; break;
  }
}

/** The tracks or the settings on a line: `head.rot=0@0,-6@200/back`, `eye*.shape=closed`. */
function readTargets(list: string[]): [string, string, string][] {
  return list.map((w) => {
    const [k, v] = pair(w), i = k.lastIndexOf('.');
    if (i < 1) throw new Bad(`"${w}" should be part.property=value`);
    return [k.slice(0, i), propName(k.slice(i + 1)), v];
  });
}
const readTrack = ([target, prop, v]: [string, string, string]): Track => ({
  target, prop,
  keys: splitTop(v).map((one) => {
    const m = /^(.*)@(\d+(?:\.\d+)?)(?:\/(.+))?$/.exec(one);
    if (!m) throw new Bad(`"${one}" should be value@milliseconds`);
    return { t: +m[2], v: readValue(prop, m[1]), ...(m[3] ? { ease: easeName(m[3]) } : {}) };
  }).sort((a, b) => a.t - b.t),
});
/** commas that are not inside brackets */
const splitTop = (v: string) => { const out: string[] = []; let d = 0, cur = ''; for (const c of v) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { out.push(cur); cur = ''; } else cur += c; } return [...out, cur].filter(Boolean); };

export function readTest(v: string): Test {
  const m = /^!?([\p{L}\p{N}_.-]+)(?:(!=|>=|<=|=|>|<)(.+))?$/u.exec(v);
  if (!m) throw new Bad(`"${v}" is not a condition`, 'poke · happy>.5 · mood=sad · awake · !awake · done · after>800');
  if (!m[2]) return { input: m[1], op: '=', value: !v.startsWith('!') };
  const n = Number(m[3]);
  return { input: m[1], op: m[2] as Test['op'], value: m[3] === 'true' ? true : m[3] === 'false' ? false : Number.isFinite(n) ? n : m[3] };
}

/** `{size*.5+4}` in a kit: numbers, names and arithmetic, nothing else. */
function sum(text: string, env: Record<string, string>): string {
  const t = text.replace(/[a-z]\w*/gi, (n) => { if (!(n in env)) throw new Bad(`{${text}}: there is no ${n}`); return `(${env[n]})`; }).replace(/\s/g, '');
  let i = 0;
  const atom = (): number => { if (t[i] === '-') { i++; return -atom(); } if (t[i] === '(') { i++; const v = add(); i++; return v; } const m = /^[\d.]+/.exec(t.slice(i)); if (!m) throw new Bad(`{${text}} is not a sum`); i += m[0].length; return +m[0]; };
  const mul = (): number => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const add = (): number => { let v = mul(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + mul() : v - mul(); return v; };
  return String(Math.round(add() * 100) / 100);
}

/** `use eyes size=60` → the lines it stands for. */
export function expandKit(w: string[]): string[] {
  const kit = KITS[w[1]] ?? MOTIONS[w[1]];
  if (!kit) throw new Bad(`there is no kit "${w[1] ?? ''}"`, near(w[1] ?? '', [...Object.keys(KITS), ...Object.keys(MOTIONS)]));
  const env: Record<string, string> = { ...kit.with };
  for (const word of w.slice(2)) { const [k, v] = pair(word); if (!(k in env)) throw new Bad(`${w[1]} has no "${k}"`, near(k, Object.keys(env))); env[k] = v; }
  return kit.text.trim().split('\n').map((l) => l.replace(/\{([^}]+)\}/g, (_, e: string) => (e.trim() in env ? env[e.trim()] : sum(e, env))));
}

export function parse(text: string): { puppet: Puppet; problems: Problem[] } {
  const p = emptyPuppet(), problems: Problem[] = [];
  // `use` lines opened up in place, remembering the line that was written
  const lines: { text: string; line: number; said?: string[] }[] = [];
  const about = /^(?:\s*\/\/.*\n)+/.exec(text)?.[0].split('\n').map((l) => l.replace(/^\s*\/\/ ?/, '')).join('\n').trim();
  if (about) p.about = about;
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.replace(/(^|\s)(\/\/|#\s).*$/, '').replace(/\t/g, '  ').trimEnd();
    if (!t.trim()) return;
    if (!/^\s*use\s/.test(t)) { lines.push({ text: t, line: i + 1 }); return; }
    const pad = /^\s*/.exec(t)![0];
    try { const said = words(t).slice(2).map((x) => pair(x)[1]); for (const l of expandKit(words(t))) lines.push({ text: pad + l, line: i + 1, said }); } catch (e) { problems.push({ line: i + 1, message: (e as Error).message, hint: (e as Bad).hint }); }
  });
  const byId = new Map<string, Part>();
  /** the parts a more indented line would be attached to */
  let open: { indent: number; id: string }[] = [], clip: { indent: number; add(w: string[], said?: string[]): void } | null = null, layer: Layer | null = null;
  const where = new Map<string, number>();
  /** a ready-made motion moves the shadow and the hands too, if there are any. What was asked for by name has to be there */
  const spare = new Set<Track>();
  for (const { text: t, line, said } of lines) {
    const indent = t.length - t.trimStart().length, w = words(t.trim());
    try {
      if (clip && indent > clip.indent) { clip.add(w, said); continue; }
      clip = null;
      switch (WORDS.includes(w[0]) ? w[0] : '') {
        case 'puppet': {
          for (const x of w.slice(1)) { const size = /^(\d+)(?:x(\d+))?$/.exec(x); if (size) p.size = [+size[1], +(size[2] ?? size[1])]; else if (x.startsWith('bg=')) p.bg = x.slice(3); else if (x.includes('=')) only('the puppet line', [pair(x)], ['bg']); else p.name = x; }
          break;
        }
        case 'colors': for (const x of w.slice(1)) { const [k, v] = pair(x); p.colors[need(k, 'a colour needs a name')] = v; } break;
        case 'input': p.inputs.push(readInput(w)); break;
        case 'blink': {
          only('blink', w.slice(1).map(pair), ['every', 'close', 'open', 'double']);
          const o = Object.fromEntries(w.slice(1).map(pair)), every = (o.every ?? '2.6..5').split('..').map((x) => num(x, 'every'));
          p.blink = { every: [every[0], every[1] ?? every[0]], close: Number(o.close ?? 70), open: Number(o.open ?? 120), double: Number(o.double ?? 0.15) };
          break;
        }
        case 'pointer': {
          const o: Record<string, number | boolean> = { ...p.pointer };
          for (const x of w.slice(1)) {
            if (x === 'on' || x === 'off') { o.follow = o.touch = x === 'on'; continue; }
            const [k, v] = pair(x), yes = k === 'follow' || k === 'touch', n = Number(v);
            if (yes ? v !== 'on' && v !== 'off' : !(k in POINTER_MAX) || !(n >= 0 && n <= POINTER_MAX[k]) || (k === 'sensitivity' && !n)) throw new Error(yes || !(k in POINTER_MAX) ? 'pointer takes on or off, follow=on|off touch=on|off sensitivity=0.1..5 amount=0..1 smooth=0..1 near=0..20' : `pointer ${k} goes from 0 to ${POINTER_MAX[k]}`);
            o[k] = yes ? v === 'on' : n;
          }
          p.pointer = o as Puppet['pointer'];
          break;
        }
        case 'pose': {
          const pose: Pose = { name: need(w[1], 'pose needs a name'), set: [] }, add = (x: string[]) => { for (const [target, prop, v] of readTargets(x)) pose.set.push({ target, prop, value: readValue(prop, v) }); };
          p.poses.push(pose); add(w.slice(2)); clip = { indent, add };
          break;
        }
        case 'clip': {
          const c: Clip = { name: need(w[1], 'clip needs a name'), ms: num(w[2], 'clip name milliseconds'), tracks: [] };
          const add = (x: string[], said?: string[]) => { for (const y of readTargets(x)) { const t = readTrack(y); c.tracks.push(t); if (said && !said.includes(t.target)) spare.add(t); } };
          p.clips.push(c); if (w.includes('loop')) c.loop = true;
          add(w.slice(3).filter((x) => x !== 'loop')); clip = { indent, add };
          break;
        }
        case 'layer': layer = { name: need(w[1], 'layer needs a name'), states: [], moves: [] }; p.layers.push(layer); break;
        case 'state': {
          if (!layer) p.layers.push(layer = { name: 'main', states: [], moves: [] });
          const s: State = { name: need(w[1], 'state needs a name') };
          const { mix, rest } = readMix(w.slice(2).map(pair));
          if (mix) s.mix = mix;
          for (const [k, v] of rest) {
            if (k === 'pose' || k === 'play') s[k] = v.split(','); else if (k === 'for') s.for = num(v, k); else if (k === 'then' || k === 'emit') s[k] = need(v, `${k} needs a name`); else if (k === 'pos') s.pos = xy(v, k);
            else throw new Bad(`a state has no "${k}"`, near(k, ['pose', 'play', 'for', 'then', 'mix', 'emit']));
          }
          layer.states.push(s);
          break;
        }
        case 'on': {
          if (!layer) throw new Bad('on comes after the states it moves between');
          const arrow = w.indexOf('->'), to = w[arrow + 1];
          if (arrow < 0 || !to) throw new Bad('on needs a state to go to', 'on poke -> laugh');
          const loose = /[\w.]+ +(?!in )[\w!]+/.exec(w.slice(1, arrow).join(' ').replace(/(^| )in .*/, ''))?.[0].split(/ +/);
          if (loose) throw new Bad(`on ${loose.join(' ')}: a word is missing between the two`, `on ${loose[0]} in ${loose[1]} -> ${to} to say from which state, on ${loose[0]} & ${loose[1]} -> ${to} for both at once`);
          const head = w.slice(1, arrow), inAt = head.indexOf('in'), { mix, rest } = readMix(w.slice(arrow + 2).map(pair));
          only('on … ->', rest, ['mix']);
          layer.moves.push({ ...(inAt >= 0 ? { from: head[inAt + 1].split('|') } : {}), to, when: (inAt >= 0 ? head.slice(0, inAt) : head).join('').split('&').map(readTest), ...(mix ? { mix } : {}) });
          break;
        }
        default: {
          const [id, variant] = w[0].split('/');
          if (!/^[A-Za-z_][\w-]*$/.test(id)) throw new Bad(`"${w[0]}" is not a name for a part`);
          if (w.length < 2) throw new Bad(`"${id}" needs a shape`, `One of: ${Object.keys(SHAPES).join(', ')}, group, bone.`);
          const { shape, pin, bone, rest } = readShape(w.slice(1));
          if (variant) {
            const of = byId.get(id);
            if (!of) throw new Bad(`${w[0]} is another shape for "${id}", which is not above it`);
            if (rest.length) throw new Bad(`another shape has no "${rest[0][0]}"`, 'Placement and rules stay on the part itself.');
            (of.variants ??= {})[variant] = shape!;
            break;
          }
          if (byId.has(id)) throw new Bad(`there is already a part called "${id}"`, `Line ${where.get(id)}.`);
          open = open.filter((o) => o.indent < indent);
          const part: Part = { id, ...(open.length ? { parent: open.at(-1)!.id } : {}), ...(shape ? { shape } : {}), ...(pin ? { pin } : {}), ...(bone ? { bone } : {}), at: [0, 0] };
          for (const [k, v] of rest) {
            // `in=head`: attached there, wherever the line stands. How something goes onto a part a kit made
            if (k === 'in') { if (!byId.has(v)) throw new Bad(`in=${v}: there is no part "${v}" above it`, near(v, [...byId.keys()])); part.parent = v; } else setKey(part, k, v);
          }
          open.push({ indent, id });
          byId.set(id, part); where.set(id, line); p.parts.push(part);
        }
      }
    } catch (e) {
      if (!(e instanceof Bad)) throw e;
      problems.push({ line, message: e.message, hint: e.hint });
    }
  }
  if (spare.size) { const ids = names(p); for (const c of p.clips) c.tracks = c.tracks.filter((t) => !spare.has(t) || targets(ids, t.target).length || isGaze(t.target, t.prop)); }
  return { puppet: p, problems: [...problems, ...check(p, where)].sort((a, b) => a.line - b.line) };
}
/** what was typed, as a name the format takes */
export const asName = (v: string) => v.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
/** a name, which goes into the code this exports to: letters, numbers, _ and - */
const need = (v: string | undefined, message: string) => { if (!v) throw new Bad(message); if (!/^[\p{L}\p{N}_][\p{L}\p{N}_-]*$/u.test(v)) throw new Bad(`"${v}" is not a name`, 'Letters, numbers, _ and -.'); return v; };

function readInput(w: string[]): Input {
  const name = need(w[1], 'input needs a name'), what = w[2] ?? 'trigger', more = w.slice(3).map(pair), o = Object.fromEntries(more);
  only(what === 'trigger' ? 'a trigger, which only happens,' : `input ${what}`, more, what === 'trigger' ? [] : what === 'on' || what === 'off' || what === 'xy' ? ['spring'] : ['start', 'spring']);
  const spring = o.spring ? { spring: xy(o.spring, 'spring') } : {}, range = /^(-?[\d.]+)\.\.(-?[\d.]+)$/.exec(what);
  if (range) return { name, type: 'number', min: +range[1], max: +range[2], value: o.start !== undefined ? num(o.start, 'start') : +range[1], ...spring };
  if (what === 'trigger') return { name, type: 'trigger' };
  if (what === 'on' || what === 'off') return { name, type: 'boolean', value: what === 'on', ...spring };
  if (what === 'xy') return { name, type: 'xy', value: [0, 0], ...spring };
  if (what.includes('|')) { const options = what.split('|').map((q) => need(q, 'a choice needs a name for each')); if (o.start && !options.includes(o.start)) throw new Bad(`start=${o.start} is not one of its choices`, near(o.start, options)); return { name, type: 'choice', options, value: o.start ?? options[0], ...spring }; }
  throw new Bad(`"${what}" is not a kind of input`, '0..1 · on · off · idle|happy|sad · trigger · xy');
}

const brought = (p: { id: string }[], id: string) => id.includes('-') && p.some((a) => id.startsWith(`${a.id}-`) && p.some((b) => id === `${a.id}-${b.id}`));
/**
 * Every part a target means: a name, several joined with +, or a pattern with *. What a twin brings along
 * is not meant by a pattern for the twin: wing* is both wings, not wingR-feather as well, which hangs from one.
 */
export function targets(p: { id: string }[], target: string): string[] {
  return target.split('+').flatMap((t) => (t.includes('*') ? p.map((x) => x.id).filter((id) => new RegExp(`^${t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(id) && (t.includes('-') || !brought(p, id))) : p.some((x) => x.id === t) ? [t] : []));
}
/** look.x, look.y, turn.x and turn.y are moved by poses and clips as if they were a part */
export const isGaze = (target: string, prop: string) => /^(look|turn)$/.test(target) && /^[xy]$/.test(prop);
/** the parts, and the ones `twin` makes */
export const names = (p: Puppet) => { const out = p.parts.map((x) => ({ id: x.id })); for (const x of p.parts) if (x.twin) for (const y of p.parts) if (y.id === x.id || isUnder(p, y, x.id)) out.push({ id: twinId(x, y.id) }); return out; };
const isUnder = (p: Puppet, y: Part, id: string): boolean => { let q: Part | undefined = y; while (q?.parent) { if (q.parent === id) return true; const up: string = q.parent; q = p.parts.find((x) => x.id === up); } return false; };
/** eyeL's twin eyeR makes pupilL's pupilR; anything not ending the way the first did gets the twin's name in front */
export function twinId(root: Part, id: string): string {
  if (id === root.id) return root.twin!;
  const a = root.id.slice(-1), b = root.twin!.slice(-1);
  return root.id.slice(0, -1) === root.twin!.slice(0, -1) && id.endsWith(a) ? id.slice(0, -1) + b : `${root.twin}-${id}`;
}

/** what reaches when this part has ik=, the first of them first: bones, or a part and the one it is on */
export function reaching<T extends Part>(parts: T[], x: T): T[] {
  const up = (y: T) => parts.find((q) => q.id === y.parent), out = [x], much = x.bone === undefined ? 2 : x.ik?.bones ?? 2;
  while (out.length < much) { const y = up(out[0]); if (!y || (x.bone !== undefined && y.bone === undefined)) break; out.unshift(y); }
  return out;
}
/** an arm told to reach for something that hangs from it */
export const ownHand = (p: Puppet, x: Part) => { const hand = p.parts.find((y) => y.id === x.ik?.part), [first] = reaching(p.parts, x); return !!hand && (hand.id === first.id || isUnder(p, hand, first.id)); };
/** The points of an outline, as `weights` counts them: where one curve ends and the next begins. */
export const pointsOf = (s: Shape): XY[] => cubics(shapePath(s)).flatMap((c) => { const all = Array.from({ length: (c.length - 3) / 6 + 1 }, (_, i): XY => [c[1 + i * 6], c[2 + i * 6]]); return c[0] ? all.slice(0, -1) : all; });

/** What is written properly but means nothing: names that are not there. */
function check(p: Puppet, where: Map<string, number>): Problem[] {
  const out: Problem[] = [], ids = names(p), all = ids.map((x) => x.id), at = (id: string) => where.get(id) ?? 0;
  const inputs = [...p.inputs.map((i) => i.name), 'look.x', 'look.y', 'turn.x', 'turn.y', 'blink', 'hover', 'press'], states = (l: Layer) => l.states.map((s) => s.name);
  const say = (line: number, message: string, hint?: string) => out.push({ line, message, hint });
  for (const x of p.parts) {
    for (const k of ['mask', 'cut'] as const) if (x[k] && x[k] !== '^' && !all.includes(x[k]!)) say(at(x.id), `${x.id}: ${k}=${x[k]} is not a part`, near(x[k]!, all));
    if (x.pin && !p.parts.some((y) => y.id === x.parent && y.shape && y.shape.kind !== 'hose')) say(at(x.id), `${x.id}: a pin goes on a part with a shape`, 'Put it two spaces deeper, under that part.');
    if (x.on && !x.pin) say(at(x.id), `${x.id}: on= is for a pin`, `${x.id} pin at=x,y on=${x.on}`);
    if (x.on && (!all.includes(x.on) || x.on === x.parent || x.on === x.id)) say(at(x.id), `${x.id}: on=${x.on} is not another part`, x.on === x.parent ? 'Leave on= out and it goes with the part it is on.' : near(x.on, all));
    if (x.aim && !all.includes(x.aim.part)) say(at(x.id), `${x.id}: aim=${x.aim.part} is not a part`, near(x.aim.part, all));
    if (x.ik) {
      const up = p.parts.find((y) => y.id === x.parent);
      if (!all.includes(x.ik.part)) say(at(x.id), `${x.id}: ik=${x.ik.part} is not a part`, near(x.ik.part, all));
      else if (x.bone === undefined && (!up || up.pin || x.pin)) say(at(x.id), `${x.id}: ik needs two bones`, 'Put it two spaces deeper, under the upper arm or the thigh.');
      else if (x.bone !== undefined && x.ik.bones && reaching(p.parts, x).length < x.ik.bones) say(at(x.id), `${x.id}: ik asks for ${x.ik.bones} bones and there are ${reaching(p.parts, x).length} in a row`, 'Each has to be on the one before it.');
      else if (x.bone === undefined && !x.pivot) say(at(x.id), `${x.id}: ik needs to know where the elbow or knee is`, `Give ${x.id} a pivot near the end where it meets ${up!.id}: pivot=0,-${Math.round((x.shape?.h ?? 80) / 2 - 10)}`);
      else if (ownHand(p, x)) say(at(x.id), `${x.id}: ${x.ik.part} hangs from this arm, so it cannot lead it`, `Put ${x.ik.part} beside ${reaching(p.parts, x)[0].id}, not under it.`);
    }
    if (x.bone !== undefined && x.pivot) say(at(x.id), `${x.id}: a bone turns about where it starts, so it has no pivot`, 'Move it with at=.');
    if (x.bone !== undefined && (x.fill || x.line)) say(at(x.id), `${x.id}: a bone draws nothing`, `Put its drawing on it, two spaces deeper, or bend one shape with it: skin=${x.id}`);
    if (x.skin) {
      const lost = x.skin.bones.find((b) => !all.includes(b)), plain = x.skin.bones.find((b) => !lost && p.parts.some((y) => y.id === b && y.bone === undefined)), own = x.skin.bones.find((b) => p.parts.some((y) => y.id === b && isUnder(p, y, x.id)));
      if (lost) say(at(x.id), `${x.id}: skin=${lost} is not a part`, near(lost, all));
      else if (plain) say(at(x.id), `${x.id}: skin=${plain} is not a bone`, `A bone is written ${plain} bone 80 at=x,y rot=90.`);
      else if (own) say(at(x.id), `${x.id}: the bone ${own} hangs from it, so it cannot bend it`, `Put ${own} beside ${x.id}.`);
      else if (!x.shape || x.shape.kind === 'hose') say(at(x.id), `${x.id}: skin goes on a part with an outline`);
      else if (p.parts.some((y) => y.pin && y.parent === x.id)) say(at(x.id), `${x.id}: pins and a skin both bend its outline`, 'Keep one of them.');
      else if (x.weights && x.variants) say(at(x.id), `${x.id}: weights are for a shape that stays that shape`, 'Take them out, and every point goes by the bone nearest to it.');
      else if (x.weights) { const n = pointsOf(x.shape).length, far = Object.keys(x.weights).find((k) => +k > n); if (far) say(at(x.id), `${x.id}: there is no point ${far}`, `Its outline has ${n}.`); else if (Object.values(x.weights).some((w) => w.length !== x.skin!.bones.length)) say(at(x.id), `${x.id}: weights has a share for each bone of its skin`, `weights=1:${x.skin.bones.map((_, i) => (i ? 0 : 1)).join('/')}`); }
    } else if (x.weights) say(at(x.id), `${x.id}: weights go with skin=`, 'skin=upper,fore weights=3:1/0');
    for (const c of x.copy ?? []) { const y = p.parts.find((q) => q.id === c.part); if (!all.includes(c.part) || c.part === x.id) say(at(x.id), `${x.id}: copy=${c.part} is not another part`, near(c.part, all)); else if (y && isUnder(p, y, x.id)) say(at(x.id), `${x.id}: ${c.part} hangs from it, so it cannot copy that`); }
    if (x.shape?.kind === 'hose' && !all.includes(x.shape.target ?? '')) say(at(x.id), `${x.id}: a hose needs reach=part`, near(x.shape.target ?? '', all));
    if (x.show && !inputs.includes(x.show.input)) say(at(x.id), `${x.id}: there is no input "${x.show.input}"`, near(x.show.input, inputs));
    if (x.tap && !inputs.includes(x.tap)) say(at(x.id), `${x.id}: there is no input "${x.tap}"`, `Add a line: input ${x.tap} trigger`);
    for (const d of x.drive ?? []) if (!inputs.includes(d.input) && !p.inputs.some((i) => i.type === 'xy' && d.input.startsWith(`${i.name}.`))) say(at(x.id), `${x.id}: there is no input "${d.input}"`, near(d.input, inputs));
  }
  const target = (t: string, prop: string, v: Value | undefined, on: string) => {
    const hit = targets(ids, t);
    if (!hit.length && isGaze(t, prop)) return;
    if (!hit.length) say(0, `${on}: there is no part "${t}"`, near(t, all));
    if (prop === 'shape' && v !== undefined) v = String(v).replace(/:\d*\.?\d+$/, '');
    if (prop === 'shape' && v !== undefined && v !== 'rest') for (const id of hit) { const base = p.parts.find((x) => x.id === id) ?? p.parts.find((x) => p.parts.some((r) => r.twin && twinId(r, x.id) === id)); if (!base?.variants?.[String(v)]) say(0, `${on}: ${id} has no shape called "${v}"`, `Add a line: ${base?.id ?? id}/${v} ellipse 40x10`); }
  };
  // the second of two with one name is never reached, and nothing else would say so
  for (const [what, list] of [['pose', p.poses], ['clip', p.clips], ['input', p.inputs], ...p.layers.map((l) => ['state', l.states] as const)] as const) list.forEach((x, i) => { if (list.findIndex((y) => y.name === x.name) < i) say(0, `there are two ${what}s called ${x.name}: only the first is used`); });
  for (const pose of p.poses) for (const s of pose.set) target(s.target, s.prop, s.value, `pose ${pose.name}`);
  for (const c of p.clips) for (const t of c.tracks) for (const k of t.keys) { target(t.target, t.prop, k.v, `clip ${c.name}`); break; }
  for (const l of p.layers) {
    for (const s of l.states) {
      for (const n of s.pose ?? []) if (!p.poses.some((x) => x.name === n)) say(0, `state ${s.name}: there is no pose "${n}"`, near(n, p.poses.map((x) => x.name)));
      for (const m of s.mix?.parts ?? []) if (!targets(ids, m.target).length) say(0, `state ${s.name}: mix.${m.target} is not a part`, near(m.target, all));
      for (const n of s.play ?? []) if (!p.clips.some((x) => x.name === n)) say(0, `state ${s.name}: there is no clip "${n}"`, near(n, p.clips.map((x) => x.name)));
      if (s.then && !states(l).includes(s.then)) say(0, `state ${s.name}: then=${s.then} is not a state`, near(s.then, states(l)));
    }
    for (const m of l.moves) {
      for (const n of [m.to, ...(m.from ?? [])]) if (!states(l).includes(n)) say(0, `on … -> ${m.to}: there is no state "${n}" in ${l.name}`, near(n, states(l)));
      for (const t of m.when) if (!['done', 'after'].includes(t.input) && !inputs.includes(t.input)) say(0, `on ${t.input}: there is no input "${t.input}"`, `Add a line: input ${t.input} trigger`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// writing

const n2 = (v: number) => String(Math.round(v * 1000) / 1000 || 0).replace(/^(-?)0\./, '$1.');
const list = (v: (number | string | undefined)[]) => v.filter((x) => x !== undefined).map((x) => (typeof x === 'number' ? n2(x) : x)).join(',');
export const writePaint = (p: Paint) => (p.soft ? `soft(${list([p.soft.color, p.soft.amount])})` : p.linear ? `linear(${list([p.linear.angle, ...p.linear.stops])})` : p.radial ? `radial(${p.radial.join(',')})` : p.color ?? '');
const oneMixText = (m: { ms: number; ease?: string; after?: number }) => list([m.ms, m.ease ?? (m.after ? 'io' : undefined), m.after || undefined]);
/** the way back from readMix */
export const writeMix = (m: Mix) => [`mix=${oneMixText(m)}`, ...(m.parts ?? []).map((x) => `mix.${x.target}=${oneMixText(x)}`)].join(' ');
const quoted = (v: string) => (/\s/.test(v) ? `"${v}"` : v);
const writeNode = (n: Node) => `${n2(n.x)},${n2(n.y)}${n.r ? `:${n2(n.r)}` : ''}${n.smooth || n.in || n.out ? '~' : ''}${n.out || n.in ? (n.in && n.out && (n.in[0] !== -n.out[0] || n.in[1] !== -n.out[1]) ? list([...n.in, ...n.out]) : list(n.out ?? [-n.in![0], -n.in![1]])) : ''}`;

export function writeShape(s: Shape): string {
  const info = SHAPES[s.kind], out: string[] = [s.kind];
  if (s.kind === 'text') out.push(`"${(s.words ?? '').replace(/"/g, '”')}"`);
  if (s.kind !== 'pen' && s.kind !== 'path' && s.kind !== 'hose') out.push(s.w === s.h && info.h === undefined ? n2(s.w) : `${n2(s.w)}x${n2(s.h)}`);
  if (s.kind === 'path') out.push(quoted(s.d ?? ''));
  for (const n of s.kind === 'pen' ? s.nodes ?? [] : []) out.push(writeNode(n));
  if (s.kind === 'hose') out.push(`reach=${list([s.target, ...(s.tx || s.ty ? [s.tx ?? 0, s.ty ?? 0] : [])])}`);
  for (const k of ['r', 'n', 'depth', 'smooth', 'from', 'to', 'hole', 'wobble', 'seed', 'taper', 'bend', 'lean', 'length', 'side', 'thick', 'elbow', 'weight', 'gap'] as const) {
    const v = s[k], d = info.init?.[k] as number | number[] | undefined;
    if (v === undefined || JSON.stringify(v) === JSON.stringify(d) || (v === 0 && d === undefined)) continue;
    if (Array.isArray(v) && v.every((x) => x === 0) && !d) continue;
    out.push(`${k}=${Array.isArray(v) ? list(v.every((x) => x === v[0]) ? [v[0]] : v) : n2(v)}`);
  }
  if (s.font) out.push(`font=${quoted(s.font)}`);
  for (const k of ['flip', 'open'] as const) if (s[k]) out.push(k);
  return out.join(' ');
}

/** One of a part's keys as it is written, or null when it has none. */
export function getKey(p: Part, k: string): string | null {
  const v = (p as unknown as Record<string, unknown>)[k];
  if (v === undefined || v === null) return null;
  switch (k) {
    case 'fill': return writePaint(p.fill!);
    case 'line': case 'outline': return p[k]!.color === 'none' ? 'none' : `${p[k]!.color},${n2(p[k]!.width)}`;
    case 'sticker': return list([p.sticker!.width, p.sticker!.color, p.sticker!.edge]);
    case 's': return p.s![0] === p.s![1] ? n2(p.s![0]) : list(p.s!);
    case 'move': return p.move!.map((m) => list([m.prop, m.amp, m.hz, m.phase])).join(';');
    case 'limit': return p.limit!.map((m) => list([m.prop, m.min, m.max])).join(';');
    case 'drive': return p.drive!.map((m) => list([m.input, m.prop, ...m.values])).join(';');
    case 'blink': return p.blink!.prop.startsWith('shape/') && p.blink!.value === 1 ? list([p.blink!.prop.slice(6), ...(p.blink!.fill ? [p.blink!.fill] : [])]) : p.blink!.prop === 'sy' ? n2(p.blink!.value) : list([p.blink!.prop, p.blink!.value]);
    case 'aim': return list([p.aim!.part, p.aim!.amount === 1 ? undefined : p.aim!.amount]);
    case 'ik': { const q = p.ik!; return list([q.part, q.side < 0 ? -1 : undefined, q.bones && `bones:${q.bones}`, q.stretch ? 'stretch' : undefined, q.soft ? `soft:${n2(q.soft)}` : undefined, q.mix === undefined || q.mix === 1 ? undefined : `mix:${n2(q.mix)}`]); }
    case 'skin': return list([...p.skin!.bones, p.skin!.blend === undefined || p.skin!.blend === 1 ? undefined : `blend:${n2(p.skin!.blend)}`]);
    case 'weights': return Object.entries(p.weights!).map(([n, w]) => `${n}:${w.map(n2).join('/')}`).join(';') || null;
    case 'copy': return p.copy!.map((c) => list([c.part, c.prop, c.amount === 1 ? undefined : c.amount])).join(';');
    case 'show': return writeTestText(p.show!);
    case 'hidden': return v ? 'true' : null;
    default: return Array.isArray(v) ? list(v as number[]) : typeof v === 'number' ? n2(v) : String(v);
  }
}

export function writePart(p: Part): string {
  const keys = Object.keys(PART_KEYS).flatMap((k) => { const v = getKey(p, k); return v === null || (k === 'at' && !p.at[0] && !p.at[1]) ? [] : [k === 'hidden' ? k : `${k}=${v}`]; });
  return [p.id, p.shape ? writeShape(p.shape) : p.pin ? 'pin' : p.bone !== undefined ? `bone ${n2(p.bone)}` : 'group', ...keys].join(' ');
}
export const writeTestText = (t: Test) => (t.op === '=' && typeof t.value === 'boolean' ? `${t.value ? '' : '!'}${t.input}` : `${t.input}${t.op}${t.value}`);
const writeKey = (k: Key) => `${typeof k.v === 'number' ? n2(k.v) : k.v}@${n2(k.t)}${k.ease ? `/${k.ease}` : ''}`;
export const writeTrack = (t: Track) => `${t.target}.${t.prop}=${t.keys.map(writeKey).join(',')}`;

export function print(p: Puppet): string {
  const out: string[] = [...(p.about ? p.about.split('\n').map((l) => `// ${l}`) : []), `puppet ${quoted(p.name)} ${p.size[0]}x${p.size[1]}${p.bg ? ` bg=${p.bg}` : ''}`];
  const colors = Object.entries(p.colors);
  if (colors.length) out.push(`colors ${colors.map(([k, v]) => `${k}=${v}`).join(' ')}`);
  out.push('');
  const walk = (parent: string | undefined, pad: string) => {
    for (const x of p.parts.filter((y) => y.parent === parent)) {
      out.push(pad + writePart(x));
      for (const [name, s] of Object.entries(x.variants ?? {})) out.push(`${pad}${x.id}/${name} ${writeShape(s)}`);
      walk(x.id, `${pad}  `);
    }
  };
  walk(undefined, '');
  if (p.inputs.length || p.blink || p.pointer) out.push('');
  for (const i of p.inputs) {
    const what = i.type === 'number' ? `${n2(i.min)}..${n2(i.max)}${i.value !== i.min ? ` start=${n2(i.value)}` : ''}` : i.type === 'boolean' ? (i.value ? 'on' : 'off') : i.type === 'choice' ? `${i.options.join('|')}${i.value !== i.options[0] ? ` start=${i.value}` : ''}` : i.type;
    out.push(`input ${i.name} ${what}${i.spring ? ` spring=${list(i.spring)}` : ''}`);
  }
  const mind = Object.entries(p.pointer ?? {}).filter(([k, v]) => v !== undefined && v !== POINTER[k as keyof Pointer]).map(([k, v]) => `${k}=${typeof v === 'boolean' ? (v ? 'on' : 'off') : n2(v)}`);
  if (mind.length) out.push(`pointer ${mind.join(' ')}`);
  if (p.blink) out.push(`blink every=${n2(p.blink.every[0])}..${n2(p.blink.every[1])} close=${p.blink.close} open=${p.blink.open} double=${n2(p.blink.double)}`);
  if (p.poses.length) out.push('');
  for (const x of p.poses) out.push(`pose ${x.name} ${x.set.map((s) => `${s.target}.${s.prop}=${typeof s.value === 'number' ? n2(s.value) : s.value}`).join(' ')}`.trimEnd());
  for (const c of p.clips) out.push('', `clip ${c.name} ${n2(c.ms)}${c.loop ? ' loop' : ''}`, ...c.tracks.map((t) => `  ${writeTrack(t)}`));
  for (const l of p.layers) {
    out.push('');
    if (p.layers.length > 1 || l.name !== 'main') out.push(`layer ${l.name}`);
    for (const s of l.states) out.push([`state ${s.name}`, s.pose?.length && `pose=${s.pose.join(',')}`, s.play?.length && `play=${s.play.join(',')}`, s.for && `for=${n2(s.for)}`, s.then && `then=${s.then}`, s.mix && writeMix(s.mix), s.emit && `emit=${s.emit}`, s.pos && `pos=${list(s.pos)}`].filter(Boolean).join(' '));
    for (const m of l.moves) out.push(`on ${m.when.map(writeTestText).join(' & ')}${m.from ? ` in ${m.from.join('|')}` : ''} -> ${m.to}${m.mix ? ` ${writeMix(m.mix)}` : ''}`);
  }
  return `${out.join('\n')}\n`;
}
