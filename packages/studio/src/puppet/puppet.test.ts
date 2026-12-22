import { describe, expect, it } from 'vitest';
import { compile } from './compile';
import { getKey, parse, print, setKey } from './doc';
import { frames, readCues, watch } from './frames';
import { CHARACTERS } from './characters';
import { KITS } from './kits';
import { review } from './review';
import { hit, markup, recolor, set, start, tick } from './runtime';
import { cubics, matched, nodesToPath, SHAPES, shapePath, type ShapeKind } from './shape';
import { pathBounds } from '../core/path';

const check = (ok: unknown, detail?: unknown) => expect(!!ok, JSON.stringify(detail)).toBe(true);
const read = (text: string) => { const r = parse(text); if (r.problems.length) throw new Error(JSON.stringify(r.problems)); return r.puppet; };

const SAMPLE = `
puppet "Test one" 400x500 bg=#fff
colors skin=#ffcc99 ink=#222

body group at=0,20 look=4,2
  head rect 200x180 r=80,80,40,40 smooth=.6 fill=skin sticker=10,#fff,#0002
    // a comment, and a kit
    use eyes size=40
    use smile
    use shut
    armL hose reach=handL length=120 side=-1 line=skin,20 twin=armR
  hat star 90 n=6 depth=.3 r=8,4 at=0,-90 pivot=0,30 fill=linear(90,#f00,#00f) lag=160,12,20 show=hat=cap
  handL ellipse 40 at=-140,90 fill=skin swing=120,8 grab=40 twin=handR
badge flower 300 n=12 line=ink,4 dash=12,8 z=-1 tap=poke drive=progress,trim,0,1;progress,fill/#0f0,0,1 fill=#ccc

input poke trigger
input progress 0..100 start=20
input hat none|cap start=cap
input awake on
blink every=2..3 close=60 open=100 double=0

pose shy smile.shape=flat eye*.y=4 hand*.x=10
clip wave 600 loop
  handL.rot=0@0,-30@300/back,0@600
  smile.shape=rest@0,big@300,rest@600/b(.2,0,.4,1)

state idle play=wave
state shy pose=shy mix=300,out
state hop play=wave for=500 then=idle emit=hopped
on poke -> hop mix=80
on progress>=100 & !awake in idle|shy -> shy
`;

describe('puppet', () => {
  it('reads and writes the same thing', () => {
    const p = read(SAMPLE), text = print(p), again = print(read(text));
    check(text === again, text);
    check(p.parts.length === 11 && p.parts.find((x) => x.id === 'hat')?.parent === 'body', p.parts.map((x) => x.id));
    check(p.layers[0].moves[1].from?.join() === 'idle,shy' && p.layers[0].moves[1].when.length === 2, p.layers[0].moves);
    // every key a part can have goes out and comes back as it went
    for (const x of p.parts) for (const k of ['fill', 'line', 'sticker', 'drive', 'show', 'lag', 'swing', 'blink']) { const v = getKey(x, k); if (v) { const y = structuredClone(x); setKey(y, k, v); check(getKey(y, k) === v, [k, v]); } }
  });

  it('says what is wrong, where, and what would be right', () => {
    const { problems } = parse('puppet x 100\nhead elipse 20\nhat rect 10 fil=red mask=face\nstate idle play=dance\non pok -> idle');
    check(problems.some((q) => q.line === 2 && q.hint?.includes('ellipse')), problems);
    check(problems.some((q) => q.line === 3 && q.hint?.includes('fill')), problems);
    check(problems.some((q) => q.message.includes('no clip "dance"')) && problems.some((q) => q.message.includes('no input "pok"')), problems);
  });

  it('draws every shape inside its box, and turns any one into any other', () => {
    for (const kind of Object.keys(SHAPES) as ShapeKind[]) {
      if (['pen', 'path', 'hose', 'line'].includes(kind)) continue;
      const s = SHAPES[kind], b = pathBounds(shapePath({ kind, w: 100, h: 60, ...s.init }))!;
      check(b.x0 > -54 && b.x1 < 54 && b.y0 > -38 && b.y1 < 38 && b.x1 - b.x0 > 60, [kind, b]);
    }
    const all = matched([shapePath({ kind: 'ellipse', w: 40, h: 60 }), shapePath({ kind: 'star', w: 80, h: 80, n: 5, depth: 0.4, r: [4] }), shapePath({ kind: 'ellipse', w: 40, h: 40, hole: 0.5 })]);
    check(all.every((a) => a.length === 2 && a.every((s, k) => s.length === all[0][k].length && s.every(Number.isFinite))), all.map((a) => a.map((s) => s.length)));
  });

  it('rounds a corner by its true radius, and shares a short side', () => {
    const sq = (r: number) => [[-50, -50], [50, -50], [50, 50], [-50, 50]].map(([x, y]) => ({ x, y, r }));
    // the point of a rounded corner nearest it is r(√2 − 1) away
    const d = nodesToPath(sq(20)), seg = /L ([\d.-]+) ([\d.-]+) C ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/.exec(d)!.slice(1).map(Number), at = (i: number) => (seg[i] + 3 * seg[i + 2] + 3 * seg[i + 4] + seg[i + 6]) / 8;
    check(Math.abs(Math.hypot(50 - at(0), -50 - at(1)) - 20 * (Math.SQRT2 - 1)) < 0.1, [d, at(0), at(1)]);
    const pill = pathBounds(nodesToPath(sq(400)))!;
    check(Math.abs(pill.x1 - 50) < 0.1, pill);
  });

  it('follows its rules', () => {
    const d = compile(read(SAMPLE)), i = (id: string) => d.parts.findIndex((q) => q.id === id), st = start(d);
    const run = (ms: number) => { for (let t = 0; t < ms; t += 16) tick(d, st, 16); };
    check(i('eyeR') > 0 && i('pupilR') > 0 && i('armR') > 0 && d.parts[i('armR')].hose![0] === i('handR'), d.parts.map((q) => q.id));
    const x0 = st.m[i('pupilL')][4]; set(d, st, 'look', [1, 0]); run(900);
    check(st.m[i('pupilL')][4] > x0 + 8, [x0, st.m[i('pupilL')][4]]);
    set(d, st, 'hat', 'none'); tick(d, st, 16);
    check(st.o[i('hat')] === 0 && set(d, st, 'hat', 'crown') === false && set(d, st, 'nothing', 1) === false, st.o);
    // a hose stays its length however far its hand is
    const len = cubics(st.d[i('armL')])[0]; check(len.length === 9 && len.every(Number.isFinite), len);
    // progress draws the line and colours it, on a spring
    const before = st.k[i('badge')]![0].length; set(d, st, 'progress', 100); run(1200);
    check(st.f[i('badge')] === 'rgb(0,255,0)', st.f[i('badge')]); check(st.k[i('badge')]![0].length !== before, st.k[i('badge')]);
    // it blinks, by itself
    let shut = 1; for (let t = 0; t < 4000; t += 16) { tick(d, st, 16); shut = Math.min(shut, Math.hypot(st.m[i('eyeL')][2], st.m[i('eyeL')][3])); }
    check(shut < 0.2, shut);
    check(recolor(d, st, 'skin', '#00ff00') && !recolor(d, st, 'nope', '#fff'), st.cols);
    tick(d, st, 0); check(st.f[i('head')] === 'rgb(0,255,0)', st.f[i('head')]);
  });

  it('turns about a pivot without moving, and a pose can show what was drawn hidden', () => {
    const d = compile(read('puppet a 100\nx rect 20 pivot=0,10 o=0\npose up x.rot=90 x.o=1\nstate off\nstate on pose=up')), a = start(d), b = start(d, { state: 'on' });
    check(a.o[0] === 0 && a.m[0][4] === 50 && a.m[0][5] === 50, a.m); check(b.o[0] === 1 && Math.abs(b.m[0][4] - 60) < 0.1 && Math.abs(b.m[0][5] - 60) < 0.1, b.m);
  });

  it('moves between states, waits, and says so', () => {
    const d = compile(read(SAMPLE)), names = (cues: string, at: number[]) => watch(d, { cues: readCues(cues) }, at, (st) => d.layers[0].states[st.L[0].s].n);
    check(names('poke@100', [50, 150, 550, 700]).join() === 'idle,hop,hop,idle', names('poke@100', [50, 150, 550, 700]));
    check(names('progress=100@100 awake=false@200', [150, 300]).join() === 'idle,shy', '');
    const said = watch(d, { cues: readCues('poke@10') }, [100], (st) => st.events.map((e) => e.join(' ')))[0];
    check(said.includes('emit hopped'), said);
    // the same however it is stepped
    const at = (steps: number[]) => watch(d, { cues: readCues('poke@100') }, steps, (st) => st.m.flat().map((v) => Math.round(v * 10)).join())[steps.length - 1];
    check(at([400]) === at([400]), 'the same twice');
  });

  it('can be touched', () => {
    const d = compile(read(SAMPLE)), st = start(d);
    check(d.parts[hit(d, st, 200, 130, 'tap')]?.id === 'badge', 'a part that takes no taps lets them through');
    check(d.parts[hit(d, st, 90, 250, 'tap')]?.id === 'badge', hit(d, st, 90, 250, 'tap'));
    const p = hit(d, st, 60, 360, 'grab'); check(d.parts[p]?.id === 'handL', p);
    const x = st.m[p][4]; st.drag = { p, x: -200, y: 0 }; for (let t = 0; t < 500; t += 16) tick(d, st, 16);
    check(st.m[p][4] < x - 25 && st.m[p][4] > x - 45, [x, st.m[p][4]]);
  });

  it.each(CHARACTERS.map((c) => [c.id, c.text]))('%s reads cleanly, comes back the same, and has nothing to fix', (_, text) => {
    const p = read(text); check(print(read(print(p))) === print(p), 'print and parse disagree');
    check(!review(p).filter((n) => !n.startsWith('cut off')).length, review(p));
  });

  it('draws the whole thing as SVG, and every kit alone', () => {
    const svg = frames(read(SAMPLE), {}, [0, 300]);
    check(svg[0].startsWith('<svg') && svg[0] !== svg[1] && !/NaN|undefined/.test(svg.join('')), svg[0].match(/.{40}(NaN|undefined).{20}/)?.[0]);
    for (const k of Object.keys(KITS)) { const d = compile(read(`puppet k 300\nuse ${k}`)); const s = markup(d, start(d)); check(!/NaN|undefined/.test(s) && s.includes('<path'), [k, s.slice(0, 200)]); }
  });
});
