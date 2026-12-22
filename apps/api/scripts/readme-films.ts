/**
 * The README's films: short loops, every character in them drawn by the engine itself.
 *
 *   pnpm --filter @blooby/api readme:films              all of them (needs img2webp, from `brew install webp`)
 *   pnpm --filter @blooby/api readme:films hero making  only those
 *   … hero --sheet /tmp/hero.png                        twenty moments in one picture instead of a film
 *   … hero --mp4 /tmp                                   an MP4 there too, to watch full screen (needs ffmpeg)
 *
 * A film is a function of time that returns a picture. Nothing here is a recording: change a character and run it again.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { builtinPresets, cast, CHARACTERS, defaultProject, downloadFont, ensureFonts, frameSvg, markup, mascotKitPresets, missingFonts, parsePuppet, presetPreviewProject, readCues, setFontSource, watch } from '@blooby/studio/engine';
import type { Project, Puppet, PuppetDoc } from '@blooby/studio/engine';

const OUT = join(import.meta.dirname, '../../../docs/readme');
const W = 1200, H = 675, FPS = 30;
// five seconds, unless a film says otherwise: set before each is made
let MS = 5000, N = (MS / 1000) * FPS;
const at = (i: number) => (i * MS) / N;

// the Studio's own colours (DESIGN.md)
const C = { paper: '#131216', stage: '#0F0E12', panel: '#1D1C21', raised: '#2A292F', high: '#333138', line: '#37353D', ink: '#ECE7E1', soft: '#C2BAB1', muted: '#A49C94', brand: '#FBBF79', onBrand: '#472A00', box: '#4B3A26', olive: '#C5D06F', green: '#7BD3A0' };
const TILES = ['#FF7A5C', '#FFC94D', '#5B8DEF', '#FF9EC2', '#3FA37A', '#8E7CF0', '#F2E3CC', '#4FC3D9', '#E8574F', '#B7D96B'];

// --- time ---------------------------------------------------------------------------------

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 → 1 between two moments, smooth at both ends */
const ramp = (t: number, a: number, b: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const out = (t: number, a: number, b: number) => 1 - (1 - clamp((t - a) / (b - a))) ** 3;
const into = (t: number, a: number, b: number) => clamp((t - a) / (b - a)) ** 2.2;
/** 0 → past 1 → 1: a spring let go at `a`. `soft` is how far it overshoots, `ms` when it first arrives. */
const spring = (t: number, a: number, ms = 190, soft = 0.55) => { const s = (t - a) / ms; return s <= 0 ? 0 : 1 - Math.exp(-s * (1 - soft) * 2.4) * Math.cos(s * 1.5708); };
/** there from `a`, gone by `b`: springs in, and leaves with a small swell */
const visit = (t: number, a: number, b = Infinity, ms = 190) => (t < b ? spring(t, a, ms, 0.2) : clamp(1 + 0.5 * ((t - b) / 60) - 1.6 * (Math.max(0, t - b - 40) / 110) ** 2, 0, 1.1));

// --- drawing ------------------------------------------------------------------------------

type Draw = (ms: number) => string;
interface Actor { at: Draw; box: number[] }
let ids = 0;
const inner = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const n = (v: number) => Math.round(v * 100) / 100;
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, more = '') => (w <= 0 || h <= 0 ? '' : `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(r, w / 2, h / 2))}" fill="${fill}"${more}/>`);
const dot = (x: number, y: number, r: number, fill: string, more = '') => (r <= 0 ? '' : `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${more}/>`);
const g = (what: string, x = 0, y = 0, s = 1, more = '') => (s <= 0.002 ? '' : `<g transform="translate(${n(x)} ${n(y)}) scale(${Math.round(s * 1e4) / 1e4})"${more}>${what}</g>`);
/** about a point of its own */
const about = (what: string, x: number, y: number, s: number, more = '') => g(g(what, -x, -y), x, y, s, more);
const fade = (what: string, o: number) => (o <= 0.004 ? '' : o >= 0.996 ? what : `<g opacity="${n(o)}">${what}</g>`);
const clip = (what: string, shape: string) => { const id = `k${ids++}`; return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${what}</g>`; };

/** Words as outlines, by the engine's own fonts: the picture is the same on any computer. */
const FACES = { ui: ['Google Sans Flex', 400], bold: ['Google Sans Flex', 700], code: ['Google Sans Code', 500] } as const;
type Face = keyof typeof FACES;
const words = new Map<string, { d: string; box: number[] }>();
function word(s: string, size: number, face: Face) {
  const key = `${face}${size}${s}`, had = words.get(key);
  if (had) return had;
  const { puppet } = parsePuppet(`puppet W 10\nt text "x" ${size} font="${FACES[face][0]}" weight=${FACES[face][1]}\n`);
  puppet.parts[0].shape!.words = s;
  const q = cast(puppet, {}).parts[0], made = { d: q.d ?? '', box: q.box ?? [0, 0, 0, 0] };
  words.set(key, made);
  return made;
}
interface Say { size?: number; fill?: string; face?: Face; align?: 'left' | 'middle' | 'right' }
const say = (s: string, x: number, y: number, { size = 18, fill = C.ink, face = 'ui', align = 'left' }: Say = {}) => {
  if (!s.trim()) return '';
  const w = word(s, size, face), dx = align === 'left' ? -w.box[0] : align === 'right' ? -w.box[2] : -(w.box[0] + w.box[2]) / 2;
  return `<path d="${w.d}" transform="translate(${n(x + dx)} ${n(y)})" fill="${fill}"/>`;
};
const wide = (s: string, size: number, face: Face = 'ui') => { const b = word(s, size, face).box; return b[2] - b[0]; };

/** What of each character is worth framing, on its own canvas. */
const FRAME: Record<string, number[]> = { bram: [30, 30, 420, 450], juno: [30, 30, 420, 450], otis: [30, 30, 420, 450], pip: [10, 10, 460, 460], lotl: [10, 20, 460, 490], volt: [30, 165, 420, 540], hoot: [40, 110, 480, 480], streak: [125, 135, 390, 390] };
/** one of Blooby's own, or a file */
const text = (id: string) => CHARACTERS.find((c) => c.id === id)?.text ?? readFileSync(id, 'utf8');
const read = (id: string, colors: Record<string, string> = {}, more = '') => { const { puppet, problems } = parsePuppet(`${text(id)}\n${more}`); if (problems.length) throw new Error(`${id}: ${problems[0].message}`); Object.assign(puppet.colors, colors); return puppet; };

/** Every loop a whole number of turns in five seconds, and a blink on a beat, so the last frame meets the first. */
function evenly(p: Puppet, blink = MS / Math.round(MS / 2500)): Puppet {
  for (const c of p.clips) if (c.loop) { const k = MS / Math.max(1, Math.round(MS / c.ms + 0.2)) / c.ms; c.ms *= k; for (const t of c.tracks) for (const q of t.keys) q.t *= k; }
  for (const x of p.parts) for (const m of x.move ?? []) m.hz = Math.max(1, Math.round((m.hz * MS) / 1000)) / (MS / 1000) * Math.sign(m.hz || 1);
  p.blink = { every: [(blink - 230) / 1000, (blink - 230) / 1000], close: 70, open: 130, double: 0 };
  return p;
}
interface Part { colors?: Record<string, string>; box?: number[]; from?: number; to?: number; /** ms it has already been going */ warm?: number; more?: string; even?: boolean; see?: (d: PuppetDoc, st: Parameters<typeof markup>[1], ms: number) => string }
/** A puppet and what is done to it. Cues repeat every loop when it has been going for some already. */
function puppet(id: string, does = '', { colors, box, from = 0, to = MS, warm = 0, more, even, see }: Part = {}): Actor {
  const p = read(id, colors, more), cues = readCues(does), shot = { cues: warm ? Array.from({ length: Math.ceil(warm / MS) + 1 }, (_, k) => cues.map((c) => ({ ...c, at: c.at + k * MS }))).flat() : cues };
  if (even) evenly(p);
  const d = cast(p, shot), name = `a${ids++}`, first = Math.max(0, Math.floor((from / MS) * N)), last = Math.min(N, Math.ceil((to / MS) * N) + 1), times = Array.from({ length: last - first }, (_, i) => at(first + i) + warm);
  const film = watch(d, shot, times, (st, ms) => (see ? see(d, st, ms - warm) : inner(markup(d, st, { id: name, bg: null }))));
  return { at: (ms) => film[Math.round((ms / MS) * N) - first] ?? '', box: box ?? FRAME[id] ?? [0, 0, d.w, d.h] };
}

const PRESETS = new Map([...builtinPresets(), ...mascotKitPresets()].map((p) => [p.id, p]));
/** A Classic mascot playing a preset: `turns` times in five seconds, starting `ahead` of the beat. */
function classic(id: string, color: string, { box = [170, 170, 380, 380], turns = 0, ahead = 0 }: { box?: number[]; turns?: number; ahead?: number } = {}): Actor {
  const preset = PRESETS.get(id);
  if (!preset) throw new Error(`no preset ${id}`);
  const rgb = { r: parseInt(color.slice(1, 3), 16), g: parseInt(color.slice(3, 5), 16), b: parseInt(color.slice(5, 7), 16), a: 1 }, start = defaultProject();
  for (const rig of [start.rig, ...start.timelines.map((t) => t.rig)]) if (rig?.nodes.body) rig.nodes.body.color = rgb;
  const p = presetPreviewProject(start, preset), name = `c${ids++}`, round = MS / (turns || Math.max(1, Math.round(MS / preset.durationMs)));
  return { box, at: (ms) => inner(frameSvg(p, ((((ms + ahead) % round) + round) % round) / round * preset.durationMs, null)).replace(/id="/g, `id="${name}`).replace(/url\(#/g, `url(#${name}`).replace(/href="#/g, `href="#${name}`) };
}

type Rect = [number, number, number, number];
const between = (a: Rect, b: Rect, k: number) => a.map((v, i) => mix(v, b[i], k)) as Rect;
/** A character as large as its place allows, standing on the bottom of it. */
const put = (who: Actor, ms: number, [x, y, w, h]: Rect, { fill = 1, stand = 0.5 } = {}) => { const [bx, by, bw, bh] = who.box, s = Math.min(w / bw, h / bh) * fill; return `<g transform="translate(${n(x + (w - bw * s) / 2 - bx * s)} ${n(y + (h - bh * s) * stand - by * s)}) scale(${Math.round(s * 1e4) / 1e4})">${who.at(ms)}</g>`; };
/** One on a coloured tile: the tile springs in, and who is on it a moment later. */
function tile(who: Actor, ms: number, r: Rect, color: string, k: number, k2 = k, o: { fill?: number; stand?: number; r?: number } = {}) {
  if (k <= 0.01) return '';
  const [x, y, w, h] = r, cx = x + w / 2, cy = y + h / 2, shape = rect(x, y, w, h, color, o.r ?? Math.min(w, h) * 0.17);
  return about(shape + clip(about(put(who, ms, r, { fill: o.fill ?? 0.94, stand: o.stand }), cx, y + h, k2), shape), cx, cy, k);
}
const ARROW = 'M0 0L0 20L5.2 15.6L8.6 23.4L12.2 21.8L8.9 14.2L15.6 13.8Z';
const cursor = (x: number, y: number, press = 0) => (press > 0 ? dot(x, y, 8 + 22 * press, 'none', ` stroke="#fff" stroke-width="3" opacity="${n(1 - press)}"`) : '') + g(`<path d="${ARROW}" fill="#fff" stroke="#131216" stroke-width="2.2" stroke-linejoin="round"/>`, x, y, 1.5);

// --- the films ----------------------------------------------------------------------------

interface Film { alt: string; w?: number; h?: number; ms?: number; make: () => Draw }
const FILMS: Record<string, Film> = {};

/** The grid, from its middle outwards round and round: right, down, left, up. */
function spiral(cols: number, rows: number) {
  const cells: [number, number][] = [];
  let x = (cols - 1) / 2, y = (rows - 1) / 2, leg = 1, way = 0;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], add = () => { if (x >= 0 && y >= 0 && x < cols && y < rows) cells.push([x, y]); };
  add();
  while (cells.length < cols * rows) { for (let twice = 0; twice < 2; twice++) { for (let i = 0; i < leg; i++) { x += DX[way]; y += DY[way]; add(); } way = (way + 1) % 4; } leg++; }
  return cells;
}

FILMS.hero = {
  alt: 'Bram, a bearded character, fills the frame and laughs. He shrinks into a wall of nine as four round Blooby Classic mascots and four Blooby Puppet characters pop up round him, and then a grid of forty-five spirals out from the middle, each doing something different.',
  make: () => {
    // by turns: a Classic mascot, then a puppet, all the way out along the spiral
    const P = (id: string, does = '', o: Part = {}) => puppet(id, does, { from: 1300, ...o }), bigP = (...a: Parameters<typeof P>) => P(...a), late = { from: 2500 };
    const legs = [130, 170, 460, 460], round = [160, 160, 400, 400];
    const classics = [
      classic('p_dance', '#FFF7EA', { box: legs }), classic('p_kit_excited', '#FFE27A', { box: [130, 150, 460, 420] }), classic('p_shapeshift', '#C9F08F'), classic('p_excited', '#FFD3E2', { box: [170, 150, 380, 400] }),
      ...['p_cartoon', 'p_cr_giggle', 'p_cr_dreamy', 'p_surprised', 'p_cr_dizzy', 'p_sailors_celebrate', 'p_cr_love', 'p_cr_think', 'p_singing', 'p_angry', 'p_cr_melt', 'p_sleepy', 'p_dance', 'p_crying', 'p_cr_sneeze', 'p_happy', 'p_cr_shy', 'p_app_vibe'].map((id, i) =>
        classic(id, ['#FFF7EA', '#FFB3A1', '#FFE27A', '#BFE3FF', '#C9F08F', '#FFF7EA', '#FFD3E2', '#D9CCFF', '#FFF7EA', '#FF9E8A'][i % 10], { box: /dance|vibe|celebrate/.test(id) ? legs : /dreamy|melt/.test(id) ? [120, 120, 480, 480] : round, ahead: i * 270 })),
    ];
    const puppets = [
      bigP('juno', 'cheer@1700ms wink@3300ms'), bigP('hoot', 'joy@1750ms cover@3600ms'), bigP('lotl', 'poke@1800ms poke@3900ms'), bigP('volt', 'progress=60 progress=100@1000ms'),
      P('streak', 'front! flip@2900ms flip@3900ms', late), P('pip', 'poke@3000ms', late), P('otis', 'mood=10@2600ms poke@3300ms', late), P('bram', 'cross!', { ...late, colors: {} }), P('juno', 'glasses=true wow@3400ms', { ...late, colors: { band: '#5fd0c0', top: '#5b8def' } }),
      P('hoot', 'cover@2700ms cover=false@4000ms', { ...late, colors: { fur: '#7f93b8', dark: '#4f6288', wing: '#64789f' } }), P('volt', 'progress=70', { ...late, colors: { shell: '#ffd08a', shade: '#f0b15c', leaf: '#d9703c', deep: '#a84c24' } }), P('lotl', 'poke@3200ms', { ...late, colors: {} }),
      P('streak', 'giggle!', { ...late, colors: { fur: '#9a86ff', dark: '#4b3a9c', leaf: '#ff9ec2', deep: '#e07ba4' } }), P('bram', 'sleepy!', late), P('pip', 'locked!', late), P('juno', 'hat=beret cheer@3100ms', { ...late, colors: { skin: '#f3c39b', shade: '#dba277', hair: '#a4452c', curl: '#bf5a3c', band: '#5b8def' } }),
      P('hoot', 'nope@3200ms', late), P('volt', 'cheering! progress=100', { ...late, colors: { shell: '#a9c9ff', shade: '#7fa6ea', leaf: '#3f5fa8', deep: '#2c4583' } }), P('otis', 'mood=1@2600ms', late), P('bram', 'mood=happy@2600ms', late), P('streak', 'intro!@3000ms', late), P('lotl', 'kiss!@3000ms', late),
    ];
    const bram = puppet('bram', 'poke@430ms look=-.7,.2@1450ms look=.7,.3@1800ms look=0,0@2300ms mood=happy@2600ms poke@3500ms mood=calm@4300ms', { warm: MS, even: true });
    const cells = spiral(9, 5), S = 123, GAP = 8, X0 = (W - 9 * S - 8 * GAP) / 2, Y0 = (H - 5 * S - 4 * GAP) / 2;
    const small = ([c, r]: [number, number]): Rect => [X0 + c * (S + GAP), Y0 + r * (S + GAP), S, S];
    const bw = (W - 28 - 24) / 3, bh = (H - 28 - 24) / 3, big = ([c, r]: [number, number]): Rect => [14 + (c - 3) * (bw + 12), 14 + (r - 1) * (bh + 12), bw, bh];
    const who = cells.map((_, i) => (i === 0 ? bram : i % 2 ? classics[(i - 1) / 2] : puppets[i / 2 - 1])), near = [TILES[0], '#8E7CF0', '#4FC3D9', '#FF9EC2', '#5B8DEF', '#3FA37A', '#FFC94D', '#B7D96B', '#F2E3CC'], color = cells.map(([c, r], i) => near[i] ?? TILES[(c * 3 + r * 7) % TILES.length]);
    return (ms) => {
      const all: string[] = [];
      const toGrid = (i: number) => clamp(spring(ms, 2500 + i * 14, 210, 0.42), 0, 1.06);
      for (let i = cells.length - 1; i > 0; i--) {
        const ring = i < 9, a = ring ? 1420 + (i - 1) * 48 : 2640 + (i - 9) * 19, b = 4560 + (44 - i) * 7, k = visit(ms, a, b), k2 = ms < b ? spring(ms, a + 70, 190, 0.62) : 1;
        if (k > 0.01) all.push(tile(who[i], ms, ring ? between(big(cells[i]), small(cells[i]), toGrid(i)) : small(cells[i]), color[i], k, k2, { r: ring ? mix(26, 20, clamp(toGrid(i))) : 20, stand: 0.6 }));
      }
      // the one in the middle: up to the whole frame, back into the wall, and on into the grid
      const full: Rect = [-30, -30, W + 60, H + 60], grow = spring(ms, 0, 230, 0.4), back = spring(ms, 1300, 220, 0.42);
      const r = ms < 1300 ? between(small(cells[0]), full, clamp(grow, 0, 1.05)) : between(between(full, big(cells[0]), back), small(cells[0]), toGrid(0));
      const room = clamp((r[2] - 380) / 700), hop = 1 + 0.1 * (spring(ms, 60, 240, 0.7) - clamp(spring(ms, 60, 240, 0.01))) * room;
      all.push(tile(bram, ms, r, color[0], 1, hop, { r: mix(mix(20, 26, clamp((r[2] - 123) / 260)), 0, room), stand: 1, fill: mix(0.98, 1.06, room) }));
      return rect(0, 0, W, H, C.paper) + all.join('');
    };
  },
};

// making one: drawn, rigged, animated, and there he is

/** where a part's joint is, on its character's canvas */
const joint = (d: PuppetDoc, st: Parameters<typeof markup>[1], id: string) => { const i = d.parts.findIndex((q) => q.id === id), m = st.m[i], [x, y] = d.parts[i].pv ?? [0, 0]; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
/** the parts, back to front, each springing to where it goes */
function assembling(d: PuppetDoc, st: Parameters<typeof markup>[1], ms: number, from: number, step: number) {
  const kept = st.m.slice(), seen = d.order.filter((i) => d.parts[i].box && st.a[i] > 0.05);
  seen.forEach((i, k) => {
    const s = Math.max(0.001, spring(ms, from + k * step, 130, 0.45)), m = kept[i], b = d.parts[i].box!, x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
    st.m[i] = [m[0] * s, m[1] * s, m[2] * s, m[3] * s, m[4] + (1 - s) * (m[0] * x + m[2] * y), m[5] + (1 - s) * (m[1] * x + m[3] * y) - 60 * Math.max(0, 1 - s)];
  });
  return () => { st.m = kept; };
}
const bone = (a: number[], b: number[], k: number) => { const x = mix(a[0], b[0], k), y = mix(a[1], b[1], k), dx = x - a[0], dy = y - a[1], l = Math.hypot(dx, dy); if (l < 3) return ''; const nx = (-dy / l) * 9, ny = (dx / l) * 9, mx = a[0] + dx * 0.16, my = a[1] + dy * 0.16; return `<path d="M${n(a[0])} ${n(a[1])}L${n(mx + nx)} ${n(my + ny)}L${n(x)} ${n(y)}L${n(mx - nx)} ${n(my - ny)}Z" fill="${C.brand}" fill-opacity=".85" stroke="#131216" stroke-width="2.5" stroke-linejoin="round"/>`; };
const BONES = [['torso', 'head'], ['torso', 'padL'], ['torso', 'padR'], ['armL', 'foreL'], ['foreL', 'handL'], ['armR', 'foreR'], ['foreR', 'handR'], ['torso', 'thighB'], ['thighB', 'shinB'], ['shinB', 'footB'], ['torso', 'thighF'], ['thighF', 'shinF'], ['shinF', 'footF']];

FILMS.making = {
  alt: 'Volt the robot being made in Blooby. His parts drop into place one by one, bones appear and a cursor lifts his hand while the elbow follows by itself, keyframes appear and he walks. Then the editor falls away and he cheers beside an owl, a flipping coin and a girl with curly hair, each doing something else.',
  make: () => {
    const RIG = 1420, MOVE = 2480, SHOW = 3560, SHUT = 4720;
    const hand: number[][] = [], more = `clip rest 1000 loop\n  torso.y=0@0,3@500,0@1000\nclip lift 900\n  handR.x=0@0,64@260,60@560/back,60@900\n  handR.y=0@0,-34@180,-140@560/back,-140@900\n  handR.rot=0@0,70@560/back,70@900\nstate rest play=rest\nstate lift play=lift,rest mix=60\n`;
    const volt = puppet('volt', `rest!@0ms progress=30@0ms lift!@1780ms walking!@${MOVE + 60}ms progress=99@${MOVE + 200}ms`, {
      more, to: SHOW + 400, box: [0, 0, 480, 720],
      see: (d, st, ms) => {
        const back = assembling(d, st, ms, 60, 13), dim = ramp(ms, RIG, RIG + 160) - ramp(ms, MOVE - 60, MOVE + 120), drawn = fade(inner(markup(d, st, { id: 'making', bg: null })), 1 - 0.55 * dim);
        back();
        hand.push(joint(d, st, 'handR'));
        const grow = (k: number) => out(ms, RIG + 60 + k * 26, RIG + 330 + k * 26), on = 1 - ramp(ms, MOVE - 60, MOVE + 120);
        const bones = dim > 0 ? BONES.map(([a, b], k) => bone(joint(d, st, a), joint(d, st, b), grow(k))).join('') + BONES.map(([, b], k) => { const [x, y] = joint(d, st, b); return dot(x, y, 8 * spring(ms, RIG + 200 + k * 26, 120), b === 'handR' ? C.brand : '#fff', ` stroke="#131216" stroke-width="3"`); }).join('') : '';
        return drawn + fade(bones, on);
      },
    });
    const cheer = puppet('volt', `progress=99 cheering!@0ms`, { from: SHOW, warm: 0 }), friends = [
      puppet('hoot', `joy@${SHOW + 330}ms`, { from: SHOW }), puppet('streak', `front!@0ms flip@${SHOW + 620}ms`, { from: SHOW }), puppet('juno', `wow@${SHOW + 520}ms`, { from: SHOW }),
    ];
    const p = read('volt'), walk = p.clips.find((c) => c.name === 'walk')!, tracks = ['footF.x', 'footF.y', 'footB.x', 'torso.y', 'carry.y'].map((t) => walk.tracks.find((x) => `${x.target}.${x.prop}` === t)!);
    const rows = ['antennaL', 'head', 'visor', 'eyes', 'battery', 'handR', 'foreR', 'armR', 'body', 'hips', 'thighF', 'shinF', 'footF'], tint = ['#ffb92e', '#a5dbb9', '#3b5a4b', '#b9f5c8', '#4fc47a', '#3f7d58', '#a5dbb9', '#7fc09a', '#a5dbb9', '#2b5a3f', '#a5dbb9', '#a5dbb9', '#3f7d58'];
    const L = [16, 16, 214, 470], Q = [970, 16, 214, 470], ST = [242, 16, 716, 470], B = [16, 498, 1168, 161], s = 0.8, ox = ST[0] + ST[2] / 2 - 240 * s, oy = ST[1] + ST[3] - 8 - 700 * s, onStage = ([x, y]: number[]) => [ox + x * s, oy + y * s];
    const X0 = 180, X1 = 1150;
    return (ms) => {
      const page = ms < RIG ? 0 : ms < MOVE ? 1 : 2, all: string[] = [rect(0, 0, W, H, C.paper)];
      if (ms < SHOW + 420 || ms > SHUT) {
        const t = ms > SHUT ? 0 : ms, a = [ramp(t, 0, 90), ramp(t, RIG, RIG + 120), ramp(t, MOVE, MOVE + 120)];
        for (const [x, y, w, h] of [L, Q, B]) all.push(rect(x, y, w, h, C.panel, 12, ` stroke="${C.line}"`));
        all.push(rect(ST[0], ST[1], ST[2], ST[3], C.stage, 14, ` stroke="${C.line}"`));
        for (let x = ST[0] + 36; x < ST[0] + ST[2] - 10; x += 36) for (let y = ST[1] + 30; y < ST[1] + ST[3] - 10; y += 36) all.push(dot(x, y, 1, '#2a292f'));
        all.push(say('Layers', 32, 42, { size: 17, face: 'bold' }), ...rows.map((r, i) => { const k = spring(t, 90 + (rows.length - i) * 78, 120, 0.3), y = 72 + i * 31, on = page === 1 && r === 'handR'; return k ? about((on ? rect(24, y - 14, 198, 28, C.box, 7) : '') + rect(34, y - 8, 16, 16, tint[i], 5) + say(r, 60, y, { size: 16, fill: on ? '#FFDDB9' : C.soft }), 34, y, k) : ''; }));
        // the inspector says what is being done
        const [qx] = Q, field = (label: string, value: string, y: number, k: number) => { const v = clamp(k); return say(label, qx + 16, y, { size: 15, fill: C.muted }) + say(value, qx + 198, y, { size: 15, face: 'code', align: 'right' }) + rect(qx + 16, y + 17, 182, 5, C.high, 3) + rect(qx + 16, y + 17, 182 * v, 5, C.brand, 3) + dot(qx + 16 + 182 * v, y + 19.5, 7, C.brand); };
        const r = 6 + 56 * ramp(t, 200, 900);
        const first = say('head', qx + 16, 42, { size: 17, face: 'bold' }) + field('Corner radius', String(Math.round(r)), 78, r / 76) + field('Width', '220', 128, 0.62) + field('Height', '152', 178, 0.44) + g(`<path d="M-70 0V-${n(46 - r * 0.5)}Q-70 -46 -${n(70 - r * 0.6)} -46H${n(70 - r * 0.6)}Q70 -46 70 -${n(46 - r * 0.5)}V0" fill="none" stroke="${C.brand}" stroke-width="3"/>${dot(-70 + r * 0.6, -46, 5, '#fff')}${dot(70 - r * 0.6, -46, 5, '#fff')}`, qx + 107, 290);
        const lift = ramp(t, 1840, 2340), second = say('foreR', qx + 16, 42, { size: 17, face: 'bold' }) + rect(qx + 14, 62, 186, 92, C.raised, 9) + rect(qx + 26, 76, 10, 10, '#ffd166', 3) + say('IK', qx + 44, 81, { size: 16, face: 'bold' }) + say('reaches', qx + 26, 110, { size: 15, fill: C.muted }) + say('handR', qx + 188, 110, { size: 15, face: 'code', align: 'right' }) + say('elbow', qx + 26, 136, { size: 15, fill: C.muted }) + say(`${Math.round(142 - 62 * lift)}°`, qx + 188, 136, { size: 15, face: 'code', align: 'right' });
        const track = tracks[1].keys, gx = (k: number) => qx + 18 + (k / walk.ms) * 178, gy = (v: number) => 130 + v * 1.2, third = say('footF.y', qx + 16, 42, { size: 17, face: 'bold' }) + rect(qx + 14, 62, 186, 92, C.raised, 9) + `<path d="M${gx(0)} ${gy(0)}L${gx(400)} ${gy(0)}C${gx(470)} ${gy(0)} ${gx(520)} ${gy(-40)} ${gx(590)} ${gy(-40)}C${gx(690)} ${gy(-40)} ${gx(760)} ${gy(-10)} ${gx(800)} ${gy(0)}" fill="none" stroke="${C.brand}" stroke-width="3"/>` + track.map((k) => dot(gx(k.t), gy(Number(k.v)), 4.5, '#fff')).join('');
        all.push([first, second, third].map((f, i) => fade(f, (i === 0 ? 1 : a[i]) - (a[i + 1] ?? 0))).join(''));
        // the clip, its real keys
        const time = ((t - MOVE - 60) % walk.ms + walk.ms) % walk.ms, px = X0 + (time / walk.ms) * (X1 - X0);
        all.push(['Draw', 'Rig', 'Animate'].map((name, i) => { const x = 100 + i * 100, on = page === i; return (on ? rect(x - 46, 508, 92, 30, C.brand, 8) : '') + say(name, x, 523, { size: 16, face: 'bold', fill: on ? C.onBrand : C.muted, align: 'middle' }); }).join(''), say('walk · 0.8 s · loop', 1164, 523, { size: 15, fill: C.muted, align: 'right' }));
        all.push(...tracks.map((q, i) => { const y = 556 + i * 21, k = ramp(t, MOVE + i * 40, MOVE + 160 + i * 40); return rect(X0, y - 8, X1 - X0, 16, '#232228', 4) + fade(say(`${q.target}.${q.prop}`, 32, y, { size: 14, face: 'code', fill: C.soft }), k) + q.keys.map((key, j) => { const z = spring(t, MOVE + 40 + i * 34 + j * 26, 110), x = X0 + (key.t / walk.ms) * (X1 - X0); return about(`<path d="M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z" fill="${time >= key.t ? C.brand : '#8d6a45'}"/>`, x, y, z); }).join(''); }));
        if (page === 2) all.push(rect(px - 1.25, 542, 2.5, 108, '#fff'), `<path d="M${n(px - 7)} 540h14v6l-7 7l-7 -7z" fill="#fff"/>`);
        if (ms < SHOW + 420) {
          all.push(clip(g(volt.at(ms), ox, oy, s), rect(ST[0], ST[1], ST[2], ST[3], '#000', 14)));
          const h = hand[Math.round((ms / MS) * N)] ?? hand.at(-1)!, start = [820, 420], [hx, hy] = onStage(h), k = ramp(ms, 1480, 1790) - ramp(ms, 2440, 2640);
          if (k > 0) all.push(cursor(mix(start[0], hx, k), mix(start[1], hy, k), ms > 1780 && ms < 2080 ? (ms - 1780) / 300 : 0));
        }
      }
      // the editor falls away: colour from behind him out to the edges, and in again
      const cx = ST[0] + ST[2] / 2, cy = 285, big = 760, R = ms < SHUT ? big * into(ms, SHOW, SHOW + 300) ** 0.8 : big * (1 - into(ms, SHUT, MS - 20));
      if (ms >= SHOW && R > 0) {
        const at2 = (i: number) => spring(ms, SHOW + 260 + i * 90, 170, 0.5), k = clamp(spring(ms, SHOW + 60, 240, 0.4), 0, 1.2), place = [[60, 215, 290, 330], [800, 60, 260, 260], [880, 330, 280, 300]] as Rect[];
        const discs = place.map(([x, y, w, h], i) => dot(x + w / 2, y + h / 2, (Math.max(w, h) / 2 + 6) * clamp(at2(i), 0, 1.1), ['#5B8DEF', '#FFF1DC', '#FF9EC2'][i])).join('');
        all.push(clip(rect(0, 0, W, H, '#FFC94D') + dot(cx - 20, 380, 420, '#FFD777') + discs
          + friends.map((f, i) => { const [x, y, w, h] = place[i]; return about(put(f, ms, place[i]), x + w / 2, y + h, at2(i)); }).join('')
          + g(cheer.at(ms), mix(ox, 366, k), mix(oy, -70, k), mix(s, 0.98, k)), dot(cx, cy, R, '#000')));
      }
      return all.join('');
    };
  },
};

// an agent makes four of them

FILMS.agent = {
  alt: 'A terminal on the left: someone asks a coding agent for a sign-in owl, a charging robot, a streak coin and a badge. It runs blooby new, look, critique and export, and on the right the four characters are put together piece by piece. Then all four play: the owl hides its eyes while a password is typed, the robot charges, the coin flips and the penguin wakes up.',
  make: () => {
    const NEW = [760, 1000, 1240, 1480], PLAY = 2650, GONE = 4640;
    const built = (id: string, i: number, does: string) => puppet(id, does, { see: (d, st, ms) => { const back = assembling(d, st, ms, NEW[i] + 120, 13), s = inner(markup(d, st, { id: `ag${i}`, bg: null })); back(); return s; } });
    const who = [
      built('hoot', 0, `look=-.5,.9@${PLAY}ms look=.6,.9@${PLAY + 300}ms cover@${PLAY + 380}ms cover=false@${PLAY + 1400}ms look=0,0@${PLAY + 1400}ms joy@${PLAY + 1450}ms`),
      built('volt', 1, `walking!@0ms progress=20@0ms progress=60@${PLAY}ms progress=99@${PLAY + 450}ms cheering!@${PLAY + 1000}ms`),
      built('streak', 2, `front!@0ms giggle!@${PLAY - 100}ms toBack!@${PLAY + 520}ms toFront!@${PLAY + 1500}ms`),
      built('pip', 3, `locked@0ms locked=false@${PLAY + 700}ms`),
    ];
    const cards = [0, 1, 2, 3].map((i): Rect => [520 + (i % 2) * 338, 16 + Math.floor(i / 2) * 327, 326, 315]), colors = ['#5B8DEF', '#F2E3CC', '#8E7CF0', '#FF9EC2'];
    const ask = ['Make a sign-in owl that hides its', 'eyes, a robot that charges, a', 'streak coin and a badge.'], size = 19;
    const lines: [number, string, string?][] = [[NEW[0], 'new hoot.bloobypuppet'], [NEW[1], 'new volt.bloobypuppet'], [NEW[2], 'new streak.bloobypuppet'], [NEW[3], 'new pip.bloobypuppet'], [1900, 'look hoot.bloobypuppet'], [2130, 'critique hoot.bloobypuppet', 'Nothing to fix.'], [2400, 'export hoot.bloobypuppet', 'Hoot.tsx']];
    return (ms) => {
      const gone = ramp(ms, GONE, GONE + 200), all = [rect(0, 0, W, H, C.paper), rect(16, 16, 492, H - 32, C.panel, 18, ` stroke="${C.line}"`), ...['#E8574F', '#FFC94D', '#3FA37A'].map((c, i) => dot(42 + i * 22, 42, 6, c))], words: string[] = [];
      let left = Math.floor(ramp(ms, 60, 640) * ask.join('').length);
      ask.forEach((l, i) => { const part = l.slice(0, Math.max(0, left)); left -= l.length; words.push(say(part, 62, 92 + i * 29, { size, face: 'code' })); });
      words.push(say('>', 36, 92, { size, face: 'code', fill: C.brand }));
      let y = 206;
      for (const [t, cmd, back] of lines) {
        const k = ramp(ms, t, t + 90);
        if (k) words.push(fade(dot(42, y, 5, C.brand) + say('blooby', 62, y, { size, face: 'code', fill: C.muted }) + say(cmd, 62 + 7 * (wide('mm', size, 'code') - wide('m', size, 'code')), y, { size, face: 'code' }), k));
        if (back) { const k2 = ramp(ms, t + 120, t + 210); if (k2) words.push(fade(say(back, 62, y + 29, { size, face: 'code', fill: C.green }), k2)); y += 29; }
        y += 37;
      }
      const code = spring(ms, 2650, 130, 0.4);
      if (code) words.push(about(rect(34, 586, 456, 54, C.box, 12) + say('<Hoot cover={typing} />', 262, 613, { size: 24, face: 'code', fill: C.brand, align: 'middle' }), 262, 613, code));
      all.push(fade(words.join(''), 1 - gone));
      cards.forEach((c, i) => {
        const [x, y0, w, h] = c, k = ms < GONE ? spring(ms, NEW[i], 140, 0.4) : 1 - into(ms, GONE + (3 - i) * 40, GONE + 200 + (3 - i) * 40);
        if (k <= 0.01) return;
        const at2 = PLAY + 200, form = i === 0 ? rect(x + 26, y0 + h - 82, w - 52, 56, '#fff', 16) + Array.from({ length: Math.floor(ramp(ms, at2 + 200, at2 + 1150) * 9) }, (_, j) => dot(x + 54 + j * 21, y0 + h - 54, 6, '#22252e')).join('') : '';
        const shape = rect(...c, colors[i], 34), look = ramp(ms, 1900 + i * 45, 1960 + i * 45) - ramp(ms, 2060 + i * 45, 2200 + i * 45);
        all.push(about(shape + clip(put(who[i], ms, i === 0 ? [x, y0 + 14, w, h - 74] : [x, y0 + 14, w, h - 28], { stand: i === 0 ? 1 : 0.5 }) + form, shape) + (look > 0 ? fade(rect(x + 5, y0 + 5, w - 10, h - 10, 'none', 30, ` stroke="#fff" stroke-width="6"`), look) : ''), x + w / 2, y0 + h / 2, k));
      });
      return all.join('');
    };
  },
};

// one pointer, four characters

FILMS.pointer = {
  h: 420,
  alt: 'Four characters watch one cursor cross the frame. It clicks each of them: Bram laughs, Juno winks, the axolotl waves and the fox coin flips over.',
  make: () => {
    const ids4 = ['bram', 'juno', 'lotl', 'streak'], place = [0, 1, 2, 3].map((i): Rect => [16 + i * 296, 16, 280, 388]), colors = ['#4FC3D9', '#FFC94D', '#F2E3CC', '#8E7CF0'];
    // where the pointer goes: a stop on each, and back round underneath
    const stops: [number, number, number][] = [[0, 600, 385], [420, 175, 150], [760, 175, 150], [1300, 470, 130], [1620, 470, 130], [2180, 765, 215], [2500, 765, 215], [3080, 1060, 200], [3440, 1060, 200], [4300, 860, 395], [5000, 600, 385]], taps = [600, 1480, 2360, 3260];
    const where = (t: number) => { const i = Math.max(0, stops.findIndex((q) => q[0] > t) - 1), a = stops[i], b = stops[i + 1] ?? a, k = ramp(t, a[0], b[0]); return [mix(a[1], b[1], k), mix(a[2], b[2], k) - Math.sin(k * Math.PI) * 40 * (a[1] === b[1] ? 0 : 1)]; };
    const does = ['poke', 'wink', 'poke', 'flip'], who = ids4.map((id, i) => {
      const [x, y, w, h] = place[i], looks = Array.from({ length: 50 }, (_, k) => { const t = k * 100, [px, py] = where(t); return `look=${clamp((px - x - w / 2) / 330, -1, 1).toFixed(2)},${clamp((py - y - h / 2) / 300, -1, 1).toFixed(2)}@${t}ms`; });
      return puppet(id, `${i === 3 ? 'front!@0ms ' : ''}${looks.join(' ')} ${does[i]}@${taps[i]}ms${i === 3 ? ' toBack!@3260ms toFront!@4200ms' : ''}`.replace(i === 3 ? ' flip@3260ms' : '#', ''), { warm: MS, even: true });
    });
    return (ms) => {
      const [x, y] = where(ms), H = 420, hit = taps.findIndex((t) => ms >= t && ms < t + 420);
      return rect(0, 0, W, H, C.paper) + who.map((a, i) => { const press = ms - taps[i], k = press < 0 ? 1 : 1 - 0.05 * Math.exp(-press / 130) * Math.cos(press / 70); return tile(a, ms, place[i], colors[i], k, 1, { stand: i === 0 || i === 1 ? 1 : 0.5, fill: i < 2 ? 1.06 : 0.96, r: 34 }); }).join('') + cursor(x, y, hit < 0 ? 0 : (ms - taps[hit]) / 420);
    };
  },
};

// states

FILMS.states = {
  alt: 'Bram beside a state machine with four moods: calm, happy, cross and sleepy. A dot runs along the arrows from one to the next, his face changes with it, and so does the line of code underneath.',
  make: () => {
    const moods = ['calm', 'happy', 'cross', 'sleepy'], colors = ['#5B8DEF', '#FFC94D', '#E8574F', '#8E7CF0'], each = MS / 4, cues = moods.map((m, i) => `mood=${m}@${i * each}ms`).join(' ');
    const main = puppet('bram', cues, { warm: MS, even: true }), small = moods.map((m) => puppet('bram', `mood=${m}`, { warm: MS, even: true })), at4 = [[720, 170], [1040, 170], [1040, 420], [720, 420]];
    return (ms) => {
      const now = Math.floor(ms / each), k = ramp(ms - now * each, 0, 260), was = (now + 3) % 4, tint = (i: number) => colors[i], go = ramp(ms - now * each, each - 330, each), next = (now + 1) % 4;
      const wash = clip(rect(16, 16, 540, H - 32, tint(was)) + dot(286, 420, 520 * k, tint(now)) + put(main, ms, [16, 70, 540, H - 86], { stand: 1, fill: 1.12 }), rect(16, 16, 540, H - 32, '#000', 34));
      const arrows = at4.map(([x, y], i) => { const [x2, y2] = at4[(i + 1) % 4], dx = Math.sign(x2 - x), dy = Math.sign(y2 - y), a = [x + dx * 92, y + dy * 92], b = [x2 - dx * 98, y2 - dy * 98], on = i === now ? go : 0; return `<path d="M${a}L${b}" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/><path d="M${b[0] - dx * 12 - dy * 9} ${b[1] - dy * 12 - dx * 9}L${b}L${b[0] - dx * 12 + dy * 9} ${b[1] - dy * 12 + dx * 9}" fill="none" stroke="${C.line}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` + (on > 0.02 ? `<path d="M${a}L${[mix(a[0], b[0], on), mix(a[1], b[1], on)]}" stroke="${C.brand}" stroke-width="4" stroke-linecap="round"/>` + dot(mix(a[0], b[0], on), mix(a[1], b[1], on), 9, C.brand) : ''); }).join('');
      const nodes = at4.map(([x, y], i) => { const on = i === now ? 1 : 0, z = on ? 1 + 0.09 * (spring(ms, now * each, 130, 0.5)) : i === was ? 1.09 - 0.09 * k : 1; return about(rect(x - 80, y - 80, 160, 160, tint(i), 30) + clip(put(small[i], ms, [x - 80, y - 80, 160, 160], { stand: 1, fill: 0.98 }), rect(x - 80, y - 80, 160, 160, '#000', 30)) + (on ? rect(x - 87, y - 87, 174, 174, 'none', 36, ` stroke="${C.brand}" stroke-width="5"`) : ''), x, y, z) + say(moods[i], x, y + (i < 2 ? -116 : 116), { size: 22, face: 'bold', fill: on ? C.brand : C.muted, align: 'middle' }); }).join('');
      const code = ['<Bram', ' mood=', `"${moods[now]}"`, ' />'], size = 25, x0 = 620, step = wide('mm', size, 'code') - wide('m', size, 'code');
      let col = 0; const line = code.map((c, i) => { const x = x0 + 24 + (col + (c.length - c.trimStart().length)) * step; col += c.length; return say(c.trim(), x, 611, { size, face: 'code', fill: [C.green, C.ink, C.brand, C.green][i] }); }).join('');
      return rect(0, 0, W, H, C.paper) + wash + arrows + nodes + rect(x0, 580, 520, 62, C.panel, 14, ` stroke="${C.line}"`) + line;
    };
  },
};

// shapes

FILMS.shapes = {
  h: 520,
  alt: 'Three characters change shape at once: circle, flower, star, heart, drop and more, each with its handles and its numbers, while their eyes keep looking about.',
  make: () => {
    const kinds: Record<string, [string, string]> = { round: ['ellipse 250x250', 'ellipse 250 x 250'], flower: ['flower 280x280 n=8 depth=.13', 'flower n=8 depth=.13'], star: ['star 300x300 n=6 depth=.26 r=34,30', 'star n=6 r=34,30'], heart: ['heart 280x260 depth=.3', 'heart depth=.3'], drop: ['drop 250x290 r=26', 'drop r=26'], tile: ['rect 240x240 r=96,24,96,24', 'rect r=96,24,96,24'], squircle: ['squircle 240x240 n=4', 'squircle n=4'], pill: ['rect 170x280 r=85', 'rect 170x280 r=85'], blob: ['blob 270x260 n=5 wobble=.3 seed=4', 'blob seed=4'], bean: ['rect 270x190 r=95 bend=34', 'rect bend=34'], bell: ['rect 230x250 r=100,100,40,40 taper=.16', 'rect taper=.16'], poly: ['poly 280x270 n=6 r=46', 'poly n=6 r=46'] };
    const three = [['round', 'flower', 'tile', 'heart'], ['star', 'pill', 'blob', 'drop'], ['squircle', 'bean', 'poly', 'bell']], colors = [['#FF7A5C', '#FF9EC2', '#5B8DEF', '#E8574F'], ['#FFC94D', '#8E7CF0', '#3FA37A', '#4FC3D9'], ['#B7D96B', '#F2E3CC', '#FFC94D', '#8E7CF0']], each = MS / 4, late = [0, 160, 320];
    const who = three.map((list, w) => {
      const file = `puppet S 420\nbody ${kinds[list[0]][0]} fill=${colors[w][0]} look=5,4 lag=200,14,10\n${list.map((k) => `body/${k} ${kinds[k][0]}`).join('\n')}\n  use dots y=-4 gap=84 size=34\nblink every=2..3\n${list.map((k, i) => `pose ${k} body.shape=${k} body.fill=${colors[w][i]}`).join('\n')}\nclip breathe 2500 loop\n  body.q=1@0,1.025@1250,1@2500\n${list.map((k) => `state ${k} pose=${k} play=breathe mix=360,back`).join('\n')}\n`;
      const { puppet: p, problems } = parsePuppet(file); if (problems.length) throw new Error(JSON.stringify(problems[0]));
      const looks = [[-0.9, 0.2], [0.8, -0.4], [0, 0.8], [0.9, 0.3]], cues = [0, 1, 2].flatMap((r) => list.map((k, i) => `${k}!@${r * MS + i * each + late[w]}ms look=${looks[(i + w) % 4]}@${r * MS + i * each + late[w] + 80}ms`)).join(' ');
      const shot = { cues: readCues(cues) }, d = cast(evenly(p), shot), i = d.parts.findIndex((q) => q.id === 'body'), film = watch(d, shot, Array.from({ length: N + 1 }, (_, k) => at(k) + MS), (st) => { const xy = [...st.d[i].matchAll(/-?\d+(?:\.\d+)?/g)].map(Number), xs = xy.filter((_, j) => !(j % 2)), ys = xy.filter((_, j) => j % 2), m = st.m[i]; return { svg: inner(markup(d, st, { id: `sh${w}`, bg: null })), d: st.d[i], m, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
      return film;
    });
    return (ms) => rect(0, 0, W, H, C.stage) + who.map((film, w) => {
      const f = film[Math.round((ms / MS) * N)], cx = 200 + w * 400, s = 0.94, [m0, m1, m2, m3, m4, m5] = f.m, P = (x: number, y: number) => [cx + (m0 * x + m2 * y + m4 - 210) * s, 218 + (m1 * x + m3 * y + m5 - 210) * s], [x0, y0, x1, y1] = f.box, a = P(x0, y0), b = P(x1, y1), now = Math.floor((((ms - late[w]) % MS) + MS) % MS / each), since = (((ms - late[w]) % MS) + MS) % each;
      const knobs = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]].map(([u, v]) => rect(mix(a[0], b[0], u) - 6, mix(a[1], b[1], v) - 6, 12, 12, '#fff', 2.5, ` stroke="${C.brand}" stroke-width="2.5"`)).join('');
      const label = kinds[three[w][now]][1], lw = wide(label, 19, 'code') + 36;
      return g(f.svg, cx - 210 * s, 218 - 210 * s, s) + rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'none', 0, ` stroke="${C.brand}" stroke-width="2.5"`) + knobs + about(rect(cx - lw / 2, 438, lw, 44, C.panel, 11, ` stroke="${C.line}"`) + say(label, cx, 460, { size: 19, face: 'code', fill: C.brand, align: 'middle' }), cx, 460, 0.9 + 0.1 * spring(since, 0, 130, 0.5));
    }).join('');
  },
};

// the flat ones, playing what they come with

FILMS.classic = {
  alt: 'Four Blooby Classic mascots, round bodies with two eyes, each playing one ready-made animation after another: a dance, a wave, falling in love, melting, thinking.',
  make: () => {
    const sets = [['p_dance', 'p_cr_love', 'p_cr_melt'], ['p_hii', 'p_shapeshift', 'p_crying'], ['p_cr_think', 'p_kit_excited', 'p_sleepy'], ['p_sailors_celebrate', 'p_cr_dizzy', 'p_singing']], body = ['#FFF7EA', '#FF8A73', '#FFE27A', '#BFE3FF'], back = ['#FF7A5C', '#F2E3CC', '#5B8DEF', '#8E7CF0'], late = [0, 210, 420, 630], each = MS / 3;
    const who = sets.map((ps, i) => ps.map((id) => classic(id, body[i], { box: /dance|celebrate|excited/.test(id) ? [60, 60, 600, 600] : /hii/.test(id) ? [120, 90, 500, 500] : [150, 150, 420, 420], turns: Math.max(1, Math.round(MS / PRESETS.get(id)!.durationMs)) })));
    return (ms) => rect(0, 0, W, H, C.paper) + who.map((acts, i) => {
      const t = (((ms - late[i]) % MS) + MS) % MS, now = Math.floor(t / each), since = t % each, k = since < each - 110 ? spring(since, 0, 150, 0.5) : 1 - ramp(since, each - 110, each), r: Rect = [16 + (i % 2) * 592, 16 + Math.floor(i / 2) * 326, 576, 310], a = acts[now], name = PRESETS.get(sets[i][now])!.name;
      const shape = rect(...r, back[i], 34), lw = wide(name, 21, 'bold') + 36;
      return shape + clip(about(put(a, (since + 300) % MS, [r[0], r[1] + 4, r[2], r[3] - 8], { fill: 1.12 }), r[0] + r[2] / 2, r[1] + r[3] * 0.62, k), shape) + about(rect(r[0] + 18, r[1] + 18, lw, 40, C.paper, 12) + say(name, r[0] + 18 + lw / 2, r[1] + 38, { size: 21, face: 'bold', align: 'middle' }), r[0] + 18, r[1] + 38, 0.88 + 0.12 * k);
    }).join('');
  },
};

// one each, for a table

// the two agents of docs/agent-test: what each wrote in every round, one round after another

FILMS.tokens = {
  alt: 'Two bars race through three rounds of the same task: how many tokens an agent writes to make the same animated character. After three rounds it is 174,189 without Blooby and 137,830 with it. The gap is marked: 36,359 fewer, 21% less to write. Below, the whole bill: 6.68 dollars without, 7.16 with. A red panda rides the end of the Blooby bar, and hops and waves when it is over.',
  make: () => {
    const at0 = join(import.meta.dirname, '../../../docs/agent-test'), log = JSON.parse(readFileSync(join(at0, 'tokens.json'), 'utf8')) as Record<'without' | 'with', { tokens: number; cost: number }>[], sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
    const rows = ([['Without Blooby', '#3565c4', 'without', 118], ['With Blooby', '#c2620e', 'with', 398]] as const).map(([name, color, who, y]) => { const each = log.map((q) => q[who].tokens); return { name, color, y, each, all: sum(each), cost: sum(log.map((q) => q[who].cost)) }; });
    const page = '#d8e7ef', ink = '#1d1c21', soft = '#4a5660', line = '#b9cdd8', X = 60, TALL = 36, RUN = 2900, END = 4680, most = Math.max(...rows.map((r) => r.all)), px = (W - 2 * X) / most;
    const less = rows[0].all < rows[1].all ? 0 : 1, few = rows[less], many = rows[1 - less], gap = many.all - few.all, dear = rows[1].cost - rows[0].cost;
    const figure = (v: number) => Math.round(v).toLocaleString('en-US'), money = (v: number) => `$${v.toFixed(2)}`;
    /** how much of each round is written by now: they take turns, a third of the time each */
    const step = RUN / log.length, part = (i: number, ms: number) => ramp(ms, i * step + (i ? 90 : 0), (i + 1) * step - 60), soFar = (r: (typeof rows)[number], ms: number) => sum(r.each.map((v, i) => v * part(i, ms)));
    const panda = puppet(join(at0, 'with/panda.bloobypuppet'), 'look=.8,.1 poke@2950ms look=0,0@3300ms', { warm: MS, even: true, box: [70, 80, 400, 455] });
    const hatch = Array.from({ length: 60 }, (_, i) => `M${X + few.all * px - 40 + i * 14} ${few.y + TALL}l${TALL} ${-TALL}`).join('');
    return (ms) => {
      const back = 1 - into(ms, END, MS - 30), here = (a: number) => out(ms, a, a + 260) * (1 - ramp(ms, END - 60, END + 160));
      const ends = rows.map((r) => soFar(r, ms) * back * px), k = here(RUN + 150), open = out(ms, RUN + 150, RUN + 620);
      const bars = rows.map((r, i) => rect(X, r.y, W - 2 * X, TALL, '#c3d6e0', 6) + clip(rect(X - 6, r.y, ends[i] + 6, TALL, r.color, 6) + r.each.slice(1).map((_, j) => sum(r.each.slice(0, j + 1)) * px).filter((x) => x < ends[i]).map((x) => rect(X + x - 1.5, r.y, 3, TALL, page)).join(''), rect(X, r.y, W, TALL, '#000'))
        + dot(X + 9, r.y + 78, 9, r.color) + say(r.name, X + 30, r.y + 86, { size: 26, fill: soft }) + say(figure(soFar(r, ms) * back), X + 232, r.y + 92, { size: 46, face: 'bold', fill: ink }) + say('tokens written', X + 232 + wide('000,000', 46, 'bold') + 14, r.y + 86, { size: 22, fill: soft }));
      // what is between them
      const x0 = X + few.all * px, x1 = X + many.all * px, room = rect(x0 + 2, few.y, (x1 - x0 - 2) * open, TALL, '#000', 4);
      const margin = fade(clip(rect(x0, few.y, x1 - x0, TALL, '#f0d9c2') + `<path d="${hatch}" stroke="${few.color}" stroke-width="3" opacity=".75"/>`, room)
        + `<path d="M${n(x0 + 1)} ${rows[0].y + TALL + 6}V${rows[1].y - 6}M${n(x1 - 1)} ${rows[0].y + TALL + 6}V${rows[1].y - 6}" stroke="${few.color}" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round"/>`, k);
      const said = about(say(`${figure(gap)} fewer`, W - X, few.y + 92, { size: 46, face: 'bold', fill: few.color, align: 'right' }) + say(`${Math.round((gap / many.all) * 100)}% less to write`, W - X, few.y + 130, { size: 22, fill: soft, align: 'right' }), W - X, few.y + 80, spring(ms, RUN + 300, 200, 0.3) * k);
      const bill = fade(rect(X, 590, W - 2 * X, 2, line) + say('The whole bill, with all they read', X, 638, { size: 22, fill: soft })
        + rows.map((r, i) => dot(X + 530 + i * 150, 630, 8, r.color) + say(money(r.cost), X + 548 + i * 150, 638, { size: 26, face: 'bold', fill: ink })).join('')
        + say(Math.abs(dear) < 0.005 ? 'the same' : `${money(Math.abs(dear))} ${dear > 0 ? 'more' : 'less'} with Blooby`, W - X, 638, { size: 22, fill: soft, align: 'right' }), here(RUN + 700));
      const round = `Round ${Math.min(log.length, 1 + Math.floor(ms / step))} of ${log.length}`;
      const PW = 140, PH = 158, px0 = clamp(X + ends[1] - PW * 0.7, X - 20, W - PW);
      return rect(0, 0, W, H, page) + say('The same character, by two agents', X, 74, { size: 34, face: 'bold', fill: ink }) + fade(say(round, W - X, 74, { size: 26, fill: soft, align: 'right' }), back)
        + bars.join('') + margin + put(panda, ms, [px0, rows[1].y - PH + 4, PW, PH], { fill: 1, stand: 1 }) + said + bill;
    };
  },
};


// three who act: a scene each, one after another's best moment

FILMS.scenes = {
  alt: 'Three characters, each in a scene of their own. Dex the DJ scratches, raises a finger, goes quiet and drops the beat with both hands in the air. Mika the magician taps her hat twice, the lid pops open and a rabbit climbs out, looks round and hides again. Suki lifts noodles out of her ramen and slurps until her glasses fog up, then beams.',
  h: 480, ms: 8000,
  make: () => {
    const who = ([['dex', '#3a2f6b', 'drop@150ms', [20, 10, 600, 630]], ['mika', '#FFC94D', 'trick@1250ms', [0, 0, 560, 680]], ['suki', '#8fd3e8', 'slurp@1800ms', [8, 30, 584, 630]]] as const).map(([id, color, does, box]) => ({ color, a: puppet(id, does, { warm: MS, even: true, box: [...box] }) }));
    const PAD = 12, w = (W - 4 * PAD) / 3, h = 480 - 2 * PAD;
    return (ms) => rect(0, 0, W, 480, C.paper) + who.map(({ color, a }, i) => tile(a, ms, [PAD + i * (w + PAD), PAD, w, h], color, 1, 1, { fill: 1, stand: 1, r: 26 })).join('');
  },
};

const SOLO: [string, string, string, string][] = [
  ['bram', '#4FC3D9', 'look=-.8,.2@200ms look=.8,-.2@800ms look=0,0@1300ms poke@1500ms mood=cross@2900ms look=-.6,.3@3300ms mood=calm@4300ms look=0,0@4400ms', 'Bram looks round, laughs, and gets cross'],
  ['juno', '#FFC94D', 'look=.7,-.3@200ms look=0,0@700ms wink@900ms wow@2100ms cheer@3300ms', 'Juno winks, gasps and cheers, her hoops swinging'],
  ['volt', '#F2E3CC', 'progress=20@0ms walking!@0ms progress=60@600ms progress=99@1100ms tossing!@1600ms progress=100@1600ms cheering!@3200ms walking!@4560ms progress=20@4560ms', 'Volt walks while his battery fills, throws it, catches it and jumps'],
  ['hoot', '#5B8DEF', 'look=-.8,.8@200ms look=.8,.8@900ms cover@1300ms cover=false@2700ms joy@3000ms look=0,0@3000ms idle!@4500ms', 'Hoot reads along, hides its eyes and cheers'],
  ['lotl', '#FFF1DC', 'look=.6,.2@200ms poke@700ms poke@2700ms look=0,0@2600ms', 'Lotl waves and blows bubbles'],
  ['pip', '#FF9EC2', 'locked@200ms locked=false@2100ms', 'Pip falls asleep on a grey badge and wakes up in colour'],
  ['streak', '#8E7CF0', 'front!@0ms look=-.7,.3@200ms look=.7,-.2@800ms look=0,0@1300ms giggle!@1300ms toBack!@2500ms toFront!@3900ms', 'A fox on a coin laughs, and the coin flips over'],
  ['otis', '#3FA37A', 'mood=0@200ms mood=5@1500ms mood=10@2300ms poke@3100ms mood=5@4200ms', 'Otis the baker goes from sad to beaming with a number from 0 to 10'],
];
for (const [id, color, does, alt] of SOLO) FILMS[`char-${id}`] = { alt, w: 400, h: 400, make: () => { const a = puppet(id, does, { warm: MS, even: true }); return (ms) => rect(0, 0, 400, 400, color) + put(a, ms, [0, 0, 400, 400], { fill: id === 'bram' || id === 'otis' ? 0.93 : id === 'juno' ? 1 : id === 'volt' || id === 'hoot' ? 0.86 : 0.95, stand: id === 'bram' || id === 'juno' || id === 'otis' ? 1 : id === 'volt' || id === 'hoot' ? 0.8 : 0.5 }); } };

// --- making them --------------------------------------------------------------------------

const args = process.argv.slice(2), opt = (name: string) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const sheet = opt('sheet'), mp4 = opt('mp4');
const need = [...Object.values(FACES).map(([f, w]) => `t text "x" 10 font="${f}" weight=${w}`), text('streak')].join('\n');
// kept where the command line keeps its own
const kept = join(homedir(), '.blooby/fonts');
setFontSource(async (url, name) => { const file = join(kept, url.split('/').slice(-2).join('-').replace(/[^\w.-]/g, '')); if (existsSync(file)) return new Uint8Array(readFileSync(file)).buffer; const got = await downloadFont(url, name); mkdirSync(kept, { recursive: true }); writeFileSync(file, new Uint8Array(got)); return got; });
const faces = { puppet: need, timelines: [] } as unknown as Project;
if (!(await ensureFonts(faces))) throw new Error(`These typefaces could not be fetched: ${missingFonts(faces).join(', ')}. Go online and run this again.`);
const png = (svg: string, w: number, h: number, width = w) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false } }).render().asPng();

mkdirSync(OUT, { recursive: true });
for (const [name, film] of Object.entries(FILMS)) {
  if (args.length && !args.includes(name)) continue;
  MS = film.ms ?? 5000; N = (MS / 1000) * FPS;
  const w = film.w ?? W, h = film.h ?? H, draw = film.make();
  if (sheet) {
    const cols = 4, k = 480 / w, count = 20, cell = [480, h * k + 22];
    const all = Array.from({ length: count }, (_, i) => { const ms = at(Math.round((i * N) / count)); return g(clip(draw(ms).replace(/(id="|url\(#|href="#)/g, `$1f${i}`), rect(0, 0, w, h, '#000')), (i % cols) * cell[0], Math.floor(i / cols) * cell[1] + 20, k) + say(`${(ms / 1000).toFixed(2)}s`, (i % cols) * cell[0] + 6, Math.floor(i / cols) * cell[1] + 11, { size: 15, fill: '#000' }); }).join('');
    writeFileSync(sheet, png(rect(0, 0, 480 * cols, cell[1] * 5, '#fff') + all, 480 * cols, cell[1] * 5));
    console.log(`wrote ${sheet}`);
    continue;
  }
  const dir = mkdtempSync(join(tmpdir(), 'readme-film-')), files = Array.from({ length: N }, (_, i) => join(dir, `${String(i).padStart(3, '0')}.png`));
  files.forEach((f, i) => writeFileSync(f, png(draw(at(i)), w, h)));
  // 33, 33, 34 ms: thirty a second, to the millisecond
  const webp = join(OUT, `film-${name}.webp`);
  execFileSync('img2webp', ['-loop', '0', '-kmax', '30', ...files.flatMap((f, i) => ['-d', String(i % 3 === 2 ? 34 : 33), '-lossy', '-q', '72', '-m', '4', f]), '-o', webp], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (mp4) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-stream_loop', '2', '-framerate', String(FPS), '-i', join(dir, '%03d.png'), '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', join(mp4, `film-${name}.mp4`)]);
  rmSync(dir, { recursive: true });
  console.log(`wrote film-${name}.webp, ${(statSync(webp).size / 1e6).toFixed(1)} MB`);
}
process.exit(0);
