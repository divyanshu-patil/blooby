import { describe, expect, it } from 'vitest';
import { compile } from './compile';
import { getKey, parse, PART_KEYS, print, setKey } from './doc';
import * as E from './edit';
import { film, frames, readCues, showing, watch } from './frames';
import { CHARACTERS } from './characters';
import { KITS } from './kits';
import { toPage, toReact, toReactNative, toScript, toWeb } from './export';
import { toDotLottie, toLottie } from './lottie';
import { unzip } from '../export/zip';
import { review } from './review';
import { go, hit, markup, recolor, set, settle, start, tick, point, pointer } from './runtime';
import { fontDataFrom, projectFonts, registerFont } from '../core/fonts';
import type { Project } from '../core/types';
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
      if (['pen', 'path', 'hose', 'line', 'text'].includes(kind)) continue;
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
    const tall = () => { const b = pathBounds(st.d[i('eyeL')])!; return b.y1 - b.y0; };
    let shut = tall(); for (let t = 0; t < 4000; t += 16) { tick(d, st, 16); shut = Math.min(shut, tall()); }
    check(shut < 25, shut);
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

  it('minds the pointer as much as it is told to, in its file and from code', () => {
    const src = 'puppet a 100\npointer sensitivity=2 amount=0.5 near=3\nx rect 20 look=10,0', p = read(src), d = compile(p), st = start(d), at = () => Math.round(st.raw[0] * 100) / 100;
    check(print(p).includes('pointer sensitivity=2 amount=.5 near=3') && print(read(print(p))) === print(p), print(p));
    point(d, st, 22.5, 0, 100, 100); check(at() === 0.35, ['most of the turn is near it, sooner at twice the sensitivity', at()]);
    point(d, st, 280, 0, 100, 100); check(at() === 0.5, ['never further than its amount', at()]);
    point(d, st, 310, 0, 100, 100); check(at() === 0, ['too far off to mind', at()]);
    pointer(d, st, { near: 0, amount: 1 }); point(d, st, 310, 0, 100, 100); check(at() === 1 && st.ptr.sensitivity === 2, st.ptr);
    pointer(d, st, false); check(at() === 0 && !st.ptr.touch, 'lets go'); point(d, st, 50, 0, 100, 100); check(at() === 0, at());
    set(d, st, 'look', [1, 0]); check(at() === 1, 'code can still say where to look');
    const slow = (smooth: number) => { const s = start(d); pointer(d, s, { smooth }); set(d, s, 'look', [1, 0]); for (let t = 0; t < 160; t += 16) tick(d, s, 16); return s.inp[0]; };
    check(slow(0) > 0.9 && slow(0) < 1.2 && slow(1) < 0.4, [slow(0), slow(1)]);
    check(read('puppet a 100\npointer off').pointer?.touch === false && !read(print(read('puppet a 100\npointer off'))).pointer!.follow, 'off');
    for (const bad of ['pointer speed=2', 'pointer amount=4', 'pointer follow=2', 'pointer sensitivity=0']) { let said = ''; try { read(`puppet a 100\n${bad}`); } catch (e) { said = String(e); } check(said.includes('pointer'), [bad, said]); }
  });

  it.each(CHARACTERS.map((c) => [c.id, c.text]))('%s reads cleanly, comes back the same, and has nothing to fix', (_, text) => {
    const p = read(text); check(print(read(print(p))) === print(p), 'print and parse disagree');
    check(!review(p).filter((n) => !n.startsWith('cut off')).length, review(p));
  });

  it('puts nothing in the page but its own drawing, whatever the file says', () => {
    const x = `"><script>alert(1)</script>`, y = `red;"onload=alert(1)`, keys = [...Object.keys(PART_KEYS), 'r', 'n', 'depth', 'd', 'taper'];
    for (const bad of [x, y, `'${x}'`]) for (const line of [`puppet ${bad} 100 bg=${bad}`, `colors a=${bad}`, `a rect 10 fill=${bad}`, `a pen ${bad} fill=#000`, `a path "${bad}" fill=#000`, ...keys.map((k) => `a rect 10 fill=#000 line=#000,2 sticker=2,#fff ${k}=${bad}`), `a rect 10 sticker=2,${bad},${bad} fill=#000`, `a rect 10 fill=#000 line=${bad},2`, `pose p a.fill=${bad} a.x=${bad}`, `clip c 100 loop\n  a.fill=#000@0,${bad}@100`]) {
      const p = parse(`puppet t 100\na rect 10 fill=#000\n${line.replace(/^a /, 'b ')}\nstate s pose=p play=c\n`).puppet;
      let svg = ''; try { const d = compile(p), st = start(d); tick(d, st, 50); svg = markup(d, st); } catch { /* refused outright is fine */ }
      check(!/<script|onload=/.test(svg), [line, svg.slice(0, 300)]);
    }
    // nor in the code it becomes
    for (const bad of ['*/alert(1)/*', "x'+alert(1)+'", '</script><script>alert(1)</script>', '`${alert(1)}`']) {
      const p = parse(`puppet "${bad}" 100 bg=#fff;${bad}\ncolors ${bad}=#fff\ninput ${bad} trigger\ninput m a|${bad}\na rect 10 fill=#000\npose ${bad} a.x=1\nstate ${bad}\nstate s emit=${bad}\nlayer ${bad}\n`).puppet;
      for (const f of [toWeb(p), toReact(p), toReactNative(p), toPage(p)]) { const code = f.text.replace(/\/\*\*[\s\S]*?\*\//, '').replace(/<title>[^<]*<\/title>/, '').replaceAll(JSON.stringify(bad), '').replaceAll(JSON.stringify(bad).replaceAll('</script', '<\\/script'), ''); check(!code.includes('alert(1)'), [bad, f.filename, code.slice(Math.max(0, code.indexOf('alert(1)') - 80), code.indexOf('alert(1)') + 30)]); }
    }
  });
  it('draws the whole thing as SVG, and every kit alone', () => {
    const svg = frames(read(SAMPLE), {}, [0, 300]);
    check(svg[0].startsWith('<svg') && svg[0] !== svg[1] && !/NaN|undefined/.test(svg.join('')), svg[0].match(/.{40}(NaN|undefined).{20}/)?.[0]);
    for (const k of Object.keys(KITS)) { const d = compile(read(`puppet k 300\nuse ${k}`)); const s = markup(d, start(d)); check(!/NaN|undefined/.test(s) && s.includes('<path'), [k, s.slice(0, 200)]); }
  });
});

describe('what the Studio does to a character', () => {
  const text = `puppet T 200\nhead rect 80 r=10\n  eyeL ellipse 20 at=-20,0 twin=eyeR\n    pupilL ellipse 8 mask=^\n  hat star 40 at=0,-50 mask=head\ninput poke trigger\npose p eye*.x=4 hat.o=0\nclip c 1000\n  hat.rot=0@0,20@1000\nstate a play=c\nstate b pose=p\non poke -> b\n`;
  const fresh = () => parse(text).puppet;
  it('names both sides of a pair, and mirrors what is said of both', () => {
    const p = fresh();
    expect(E.baseOf(p, 'pupilR')).toMatchObject({ mirrored: true, part: { id: 'pupilL' }, other: 'pupilL' });
    expect(E.bothOf(p, 'eyeL', 'eyeR')).toBe('eye*');
    const x = (target: string) => { const q = fresh(); q.poses[0].set = [{ target, prop: 'x', value: 4 }]; const d = compile(q), st = start(d, { state: 'b' }); return ['eyeL', 'eyeR'].map((n) => st.m[d.parts.findIndex((y) => y.id === n)][4]); };
    expect(x('eye*')).toEqual([84, 116]); expect(x('eyeL+eyeR')).toEqual([84, 116]); expect(x('eyeR')).toEqual([80, 124]);
  });
  it('renames, moves, copies and removes a part without leaving a loose end', () => {
    const p = fresh();
    E.renamePart(p, 'hat', 'cap'); E.renamePart(p, 'head', 'face');
    expect(E.partOf(p, 'cap')).toMatchObject({ mask: 'face', parent: 'face' });
    expect(E.duplicatePart(p, 'eyeL')).toBe('eyeL2');
    E.movePart(p, 'cap', {}, [0, 10]);
    expect(E.partOf(p, 'cap')!.parent).toBeUndefined();
    expect(parse(print(p)).problems).toEqual([]);
    E.removePart(p, 'cap');
    expect(p.clips[0].tracks).toEqual([]);
    expect(parse(print(p)).problems).toEqual([]);
    E.renameIn(p, 'state', 'b', 'back'); E.renameIn(p, 'input', 'poke', 'tap'); E.renameIn(p, 'clip', 'c', 'spin');
    expect(p.layers[0]).toMatchObject({ moves: [{ to: 'back', when: [{ input: 'tap' }] }], states: [{ play: ['spin'] }, {}] });
  });
  it('writes a key from where things were, and puts a point in without moving the line', () => {
    const p = fresh();
    E.writeKey(p, 'c', 'head', 'x', 500, 12);
    expect(p.clips[0].tracks[1].keys).toEqual([{ t: 0, v: 0 }, { t: 500, v: 12 }]);
    const nodes = parse('puppet x 9\na pen -20,0~0,-20 20,0~0,20').puppet.parts[0].shape!.nodes!, cut = E.addNode(nodes, 0, 0.5, true);
    expect(cut).toHaveLength(3);
    expect(E.nearestOn(nodes, cut[1].x, cut[1].y, true).far).toBeLessThan(0.1);
    expect(E.addLines(p, 'use eyes', 'head')).toEqual(['eyeL2', 'pupilL2', 'glintL']);
    expect(parse(print(p)).problems).toEqual([]);
  });
});

describe('pins', () => {
  // the beard drops 20: its sides are held to the head, its chin is pulled a further 30, its middle goes along
  const text = (keys = '') => `puppet T 200\nhead rect 100 r=20\n  beard rect 80x60 at=0,30\n    side pin at=-40,-30 on=head twin=sideR\n    chin pin at=0,30\n    bead ellipse 8 at=0,30\nclip pull 1000\n  beard.y=0@0,20@1000\n  chin.y=0@0,30@1000\n${keys}state a play=pull\n`;
  const at = (t: string, ms: number, state = 'a') => { const d = compile(read(t)), st = start(d, { state }); tick(d, st, 0); for (let i = 0; i < ms; i += 50) tick(d, st, 50); const i = d.parts.findIndex((q) => q.id === 'beard'), b = d.parts.findIndex((q) => q.id === 'bead'), m = st.m[i], n = st.d[i].match(/-?[\d.]+/g)!.map(Number), pts = Array.from({ length: n.length / 2 }, (_, k) => [n[k * 2] + m[4], n[k * 2 + 1] + m[5]]); return { pts, bead: st.m[b].slice(4), near: (x: number, y: number) => Math.min(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y))) }; };
  it('holds a point where it was, pulls another, and takes what sits there along', () => {
    const rest = at(text(), 0), end = at(text(), 1000);
    check(rest.near(60, 100) < 0.1 && rest.near(100, 160) < 0.1, rest.pts);
    check(end.near(60, 100) < 1.5 && end.near(140, 100) < 1.5, 'its sides left the head');
    check(end.near(100, 210) < 1.5, 'its chin did not stretch');
    expect(end.bead[1]).toBeCloseTo(210, 0);
  });
  it('one pin alone moves the whole shape, and a shape with none is left as it was', () => {
    const one = at(text().replace(/ {4}side.*\n/, ''), 1000); check(one.near(60, 150) < 0.5 && one.near(140, 210) < 0.5, one.pts);
    expect(compile(read('puppet T 200\nhead rect 100')).parts[0].v).toBeUndefined();
  });
  it('is said and mirrored like any part, and says what is wrong', () => {
    const p = read(text()); expect(print(parse(print(p)).puppet)).toBe(print(p)); check(print(p).includes('side pin at=-40,-30 twin=sideR on=head'), print(p));
    E.renamePart(p, 'head', 'face'); expect(E.partOf(p, 'side')!.on).toBe('face'); E.removePart(p, 'beard'); expect(p.parts.map((x) => x.id)).toEqual(['face']);
    expect(parse('puppet T 200\nx pin\n').problems[0].message).toContain('a pin goes on a part with a shape');
    expect(parse('puppet T 200\nh rect 40\n  x pin on=h\n').problems[0].message).toContain('is not another part');
  });
  it('is baked into Lottie', () => { const j = JSON.parse(toLottie(read(text()), { state: 'a' }).text) as { layers: { nm: string; shapes?: { it: { ty: string; ks?: { a: number } }[] }[] }[] }; expect(j.layers.find((l) => l.nm === 'beard')!.shapes![0].it.find((i) => i.ty === 'sh')!.ks!.a).toBe(1); });
});

// how it looks in a player was compared by eye and by pixel (ASSUMPTIONS.md): this holds the shape of the file
describe('as Lottie', () => {
  const text = `puppet T 200 bg=#fff\ncolors a=#ff0000\ninput poke trigger\ninput mood calm|glad\nbody rect 80 fill=a sticker=6,#fff,#0003 tap=poke\n  eye ellipse 20 fill=#fff\n    pupil ellipse 8 at=4,0 fill=#000 mask=^\n  stitch ellipse 60 line=#fff,2 dash=6,4\nclip sway 1000 loop\n  body.rot=-10@0,10@500,-10@1000\nclip hop 400\n  body.y=0@0,-30@200,0@400\nstate calm play=sway\nstate glad play=hop then=calm\non poke -> glad\non mood=glad -> glad\n`;
  type Layer = { ind: number; nm: string; ty: number; tt?: number; td?: number; parent?: number; ks: Record<string, { a: number; k: unknown }>; shapes?: { it: { ty: string; d?: { nm?: string }[] }[] }[] };
  it('keys what moves once and hangs the rest from it, and a loop meets itself', () => {
    const f = toLottie(read(text), { state: 'calm' }), j = JSON.parse(f.text) as { op: number; layers: Layer[]; assets: { layers: Layer[] }[] };
    expect(f.filename).toBe('t-calm.json'); expect(j.op).toBe(60); check(!/NaN|null|undefined/.test(f.text));
    const all = [...j.layers, ...j.assets.flatMap((a) => a.layers)], turning = all.filter((l) => l.ks.r?.a === 1), of = (l: Layer) => (j.layers.includes(l) ? j.layers : j.assets.find((a) => a.layers.includes(l))!.layers);
    check(turning.length <= 3 && turning.every((l) => l.nm === 'body'), turning.map((l) => l.nm));
    check(all.every((l) => l.parent === undefined || of(l).some((q) => q.ind === l.parent)), 'hung from nothing');
    const r = turning[0].ks.r.k as { t: number; s: number[] }[]; expect(r[0].s).toEqual(r.at(-1)!.s);
    const at = j.layers.findIndex((l) => l.tt === 1); check(j.layers[at].nm === 'pupil' && j.layers[at - 1].td === 1, j.layers.map((l) => l.nm));
    // lottie-web throws on two dashes with no name of their own
    const names = all.flatMap((l) => l.shapes ?? []).flatMap((s) => s.it).flatMap((i) => (i.ty === 'st' && i.d ? [i.d.map((x) => x.nm)] : []))[0]; expect(new Set(names).size).toBe(3);
  });
  it('is a real dotLottie state machine', async () => {
    const f = await toDotLottie(read(text)), z = await unzip(new Uint8Array(await f.blob.arrayBuffer())), json = (n: string) => JSON.parse(new TextDecoder().decode(z.get(n)!)) as Record<string, never>, m = json('s/states.json') as unknown as { initial: string; states: { name: string; loop: boolean; segment: string; transitions: { toState: string; guards: unknown[] }[] }[]; interactions: unknown[] };
    expect((json('a/character.json').markers as { cm: string }[]).map((x) => x.cm)).toEqual(m.states.map((s) => s.segment));
    expect(m.states.map((s) => [s.name, s.loop])).toEqual([['calm', true], ['glad', false]]);
    expect(m.states[0].transitions.map((t) => t.guards)).toEqual([[{ type: 'Event', inputName: 'poke' }], [{ type: 'String', inputName: 'mood', conditionType: 'Equal', compareTo: 'glad' }]]);
    expect(m.states[1].transitions).toMatchObject([{ toState: 'calm', guards: [{ type: 'Event', inputName: 'finished' }] }]);
    expect(m.interactions).toEqual([{ type: 'PointerDown', actions: [{ type: 'Fire', inputName: 'poke' }] }, { type: 'OnComplete', stateName: 'glad', actions: [{ type: 'Fire', inputName: 'finished' }] }]);
  });
});

describe('words, the pointer over it, and a gaze of its own', () => {
  it('draws words in their typeface, and as blocks until it is here', () => {
    const text = 'puppet T 200\nhi text "Hi\\nyou" 40 font="Test Face" weight=700 gap=2 fill=#000\n', p = read(text);
    expect(print(p)).toContain('hi text "Hi\\nyou" 40 weight=700 gap=2 font="Test Face"');
    expect(parse(print(p)).puppet.parts).toEqual(p.parts);
    expect(projectFonts({ puppet: text, timelines: [] } as unknown as Project)).toEqual([{ family: 'Test Face', weight: 700, style: 'normal' }]);
    const before = film(text).at(0), blocks = pathBounds(shapePath(p.parts[0].shape!))!;
    check(blocks.y1 - blocks.y0 > 40 && blocks.x0 < 0 && blocks.x1 > 0, blocks);
    const square = { advanceWidth: 500, getPath: () => ({ commands: [{ type: 'M', x: 0, y: 0 }, { type: 'L', x: 0.4, y: 0 }, { type: 'L', x: 0.4, y: -0.7 }, { type: 'Z' }] }) };
    registerFont({ family: 'Test Face', weight: 700, style: 'normal' }, fontDataFrom({ unitsPerEm: 1000, ascender: 900, descender: -200, charToGlyph: () => square, getKerningValue: () => 0 } as never));
    check(film(text).at(0) !== before, 'drawn again once the typeface is here');
    expect(parse('puppet T 200\nhi text\n').problems[0].message).toContain('text needs its words');
  });
  it('knows the pointer is over it only when something asks', () => {
    const base = 'puppet T 200\nb rect 40';
    check(!compile(read(`${base}\n`)).in.some((i) => i.n === 'hover'));
    const d = compile(read(`${base} drive=hover,s,1,2\nstate a\nstate b\non press -> b\non !press in b -> a\n`)), st = start(d);
    check(set(d, st, 'hover', true) && set(d, st, 'press', true));
    for (let i = 0; i < 120; i++) tick(d, st, 16);
    check(Math.abs(st.m[0][0] - 2) < 0.02 && st.L[0].s === 1, [st.m[0], st.L[0].s]);
  });
  it('looks about and turns round in a clip, on top of the pointer', () => {
    const p = read('puppet T 200\nfront rect 40 look=10,0 show=turn.x<1\nback rect 40 show=turn.x>1\nclip go 1000 loop\n  look.x=0@0,1@500/linear,0@1000\n  turn.x=-1@0,3@1000/linear\nstate a play=go\n'), d = compile(p);
    const [half, late] = watch(d, {}, [250, 750], (st) => ({ x: st.m[0][4], on: st.o.map(Boolean) }));
    check(half.x > 100 && half.on[0] && !half.on[1] && !late.on[0] && late.on[1], [half, late]);
    check(!review(p).some((x) => x.includes('jumps')), review(p));
    E.removePart(p, 'back'); expect(p.clips[0].tracks.map((t) => t.target)).toEqual(['look', 'turn']);
    expect(parse('puppet T 200\nb rect 40\npose a look.rot=4\n').problems).toHaveLength(1);
  });
  it('turns the wing and not once more what hangs from its mirror image', () => {
    const d = compile(read('puppet T 200\nwingL group at=-40,0 twin=wingR\n  feather rect 10x40\npose up wing*.rot=90\nstate a pose=up\n')), [st] = watch(d, {}, [0], (x) => structuredClone(x.m)), m = Object.fromEntries(d.parts.map((q, i) => [q.id, st[i]]));
    expect(m['wingR-feather'][1]).toBeCloseTo(-m.feather[1]);
  });
  it('is filmed for whole rounds, so a loop still loops', () => {
    const p = read('puppet T 200\nb rect 40\ninput go trigger\nclip walk 800 loop\n  b.y=0@0,4@400,0@800\nstate a play=walk\n');
    expect([showing(p, {}), showing(p, { cues: readCues('go@0') }), showing(p, { cues: readCues('go@300') })]).toEqual([800, 800, 1600]);
  });
});

it('ends where the story ends for someone who asked for less motion', () => {
  const d = compile(read('puppet T 200\nb rect 40\ninput poke trigger\nclip drop 1500\n  b.y=-90@0,0@1500\nclip hop 400\n  b.y=0@0,-50@200,0@400\nstate in play=drop then=wait\nstate wait pose=\nstate idle\nstate hop play=hop then=idle\non after>900 in wait -> idle\non poke -> hop\n'.replace(' pose=\n', '\n'))), st = start(d);
  settle(d, st); expect(st.L[0].s).toBe(2); expect(st.m[0][5]).toBeCloseTo(100);
  set(d, st, 'poke', true); settle(d, st); expect(st.L[0].s).toBe(2);
});

it.each(CHARACTERS.map((c) => [c.id, c.text]))('%s stands in the same still picture each time, for someone who asked for less motion', (_, text) => {
  const d = compile(read(text)), st = start(d, {}), seen: Record<string, number[][]> = {};
  settle(d, st);
  for (const q of [null, ...d.in.filter((x) => x.t === 't'), ...d.in.filter((x) => x.t === 't')]) {
    if (q) { set(d, st, q.n, true); settle(d, st); }
    const now = st.L.map((l) => l.s).join(), was = seen[now] ??= st.m.map((m) => [...m]), off = Math.max(...st.m.map((m, i) => Math.hypot(m[4] - was[i][4], m[5] - was[i][5])));
    expect(st.blink).toBe(0); expect(off, `${now} after ${q?.n}`).toBeLessThan(0.5);
  }
});

it('a pin held to a part drawn in front of it is in place from the first moment', () => {
  const d = compile(read('puppet T 200\nskin rect 80\n  tip pin at=0,-40 on=bone\nbone rect 20 at=30,-30 z=3\npose off bone.x=12\nstate a pose=off\n'));
  const st = start(d, {}), first = [...st.B[d.parts.findIndex((q) => q.id === 'skin')][0]];
  for (let i = 0; i < 5; i++) tick(d, st, 16);
  expect(st.B[d.parts.findIndex((q) => q.id === 'skin')][0]).toEqual(first);
});

it('rounds a corner that has a curve beside it, by the radius it was given', () => {
  const by = (r: number) => cubics(nodesToPath([{ x: -50, y: 50, r }, { x: 0, y: -60, smooth: true }, { x: 50, y: 50, r }]))[0];
  const near = (s: number[]) => Math.min(...Array.from({ length: (s.length - 1) / 2 }, (_, i) => Math.hypot(s[i * 2 + 1] - 50, s[i * 2 + 2] - 50)));
  expect(near(by(0))).toBeLessThan(0.01); expect(near(by(20))).toBeGreaterThan(5); expect(by(20).every(Number.isFinite)).toBe(true);
});

it('a limb is one filled outline as thick as it says, and an elbow hangs out at rest and low in a wave', () => {
  const at = (x: number, y: number, side: number) => {
    const d = compile(read(`puppet T 400\narm hose reach=hand length=100 thick=30,20 elbow=.5 side=${side} fill=#222\nhand ellipse 20 at=${x},${y} fill=#222\nstate a\n`)), st = start(d, {});
    expect(d.parts[0].f?.length).toBe(1); expect(d.parts[0].l).toBeUndefined(); expect(st.d[0]).toMatch(/Z$/);
    return pathBounds(st.d[0])!;
  };
  const straight = at(0, 100, 2); expect(straight.x1 - straight.x0).toBeCloseTo(30, 0); expect(straight.y1).toBeCloseTo(110, 0);
  expect(at(0, 80, 2).x0).toBeLessThan(-25); expect(at(0, 80, -2).x1).toBeGreaterThan(25);   // hanging: out
  expect(at(-60, -40, 2).y1).toBeGreaterThan(18); expect(at(60, -40, -2).y1).toBeGreaterThan(18);   // up: low
});

it('says when a handle doubles back or a limb is far too short', () => {
  const said = (x: string) => review(read(`puppet T 400\n${x}\nstate a\n`)).join('\n');
  expect(said('ear pen -36,52 -43,-6~2,26 -34,-60 46,24 fill=#222')).toContain('Write it as -43,-6~-2,-26');
  expect(said('ear pen -36,52 -43,-6~-2,-26 -34,-60 46,24 fill=#222')).not.toContain('spike');
  expect(said('arm hose reach=hand length=60 thick=20 fill=#222\nhand ellipse 20 at=0,120 fill=#222')).toContain('too short to reach hand');
});

it('a twin is stacked beside the part it mirrors, and a state ends with its one-shot, not with the loop under it', () => {
  const d = compile(read('puppet T 200\ncoat group\n  earL rect 20 at=-40,0 twin=earR\n  skull rect 90\nclip hop 300\n  coat.y=0@0,-20@150,0@300\nclip sway 4000 loop\n  coat.rot=0@0,3@2000,0@4000\ninput go trigger\nstate a play=sway\nstate b play=hop,sway then=a\non go in a -> b\n'));
  expect(d.parts.map((q) => q.id)).toEqual(['coat', 'earL', 'earR', 'skull']);
  const st = start(d, {}); set(d, st, 'go', true); tick(d, st, 16); expect(st.L[0].s).toBe(1);
  for (let t = 0; t < 400; t += 16) tick(d, st, 16);
  expect(st.L[0].s).toBe(0);
});

it('an eye curves shut as one shape, for a pose and for a blink, and a blink leaves a shut eye alone', () => {
  const d = compile(read('puppet T 200\nuse dots size=30\nblink every=1..1\npose glad eye*.shape=happy\ninput joy off\nstate a mix=0\nstate b pose=glad mix=0\non joy -> b\non !joy in b -> a\n')), st = start(d, {}), i = d.parts.findIndex((q) => q.id === 'eyeL');
  const size = () => { const b = pathBounds(st.d[i])!; return [b.x1 - b.x0, b.y1 - b.y0]; };
  tick(d, st, 16); const open = size(); let low = open;
  for (let t = 0; t < 1500; t += 16) { tick(d, st, 16); if (size()[1] < low[1]) low = size(); }
  expect(low[1]).toBeLessThan(open[1] * 0.7); expect(low[0]).toBeGreaterThan(open[0]);   // it gets wider, not just flat
  set(d, st, 'joy', true); for (let t = 0; t < 100; t += 16) tick(d, st, 16);
  const arch = st.d[i]; for (let t = 0; t < 3000; t += 16) { tick(d, st, 16); expect(st.d[i]).toBe(arch); }
  expect(print(read('puppet T 200\neyeL ellipse 20 blink=shut,ink fill=#fff\neyeL/shut arc 30x10 thick=6\n'))).toContain('blink=shut,ink');
});

it('says when eyes are swapped for lines, and when an arm is far longer than it needs', () => {
  const said = (x: string) => review(read(`puppet T 400\n${x}`)).join('\n');
  expect(said('eyeL ellipse 20 fill=#222\nshutL arc 20x-8 o=0\npose glad eye*.o=0 shut*.o=1\nstate a\nstate b pose=glad\n')).toContain('curve shut');
  expect(said('arm hose reach=hand length=150 thick=20 side=2 fill=#222\nhand ellipse 20 at=0,90 fill=#222\nstate a\n')).toContain('length=100 fits');
  expect(said('arm hose reach=hand length=100 thick=20 side=2 fill=#222\nhand ellipse 20 at=0,90 fill=#222\nstate a\n')).not.toContain('fits');
});

it('looks from its eyes, and the eyes go before the head', () => {
  const d = compile(read('puppet T 200x400\nhead group at=0,-100 look=10,8,4\n  eyeL ellipse 20 at=-30,0 fill=#000 blink=.1 look=6,5 twin=eyeR\n    glint ellipse 4 fill=#fff look=1,1')), st = start(d), i = (id: string) => d.parts.findIndex((q) => q.id === id);
  const gaze = () => st.raw.slice(0, 2).map((v) => Math.round(v * 100) / 100 + 0);
  point(d, st, 0, -100, 200, 260); expect(gaze()).toEqual([0, 0]);            // on its eyes: straight ahead
  point(d, st, 0, 100, 200, 260); expect(gaze()[1]).toBeGreaterThan(0.8);     // at its feet: down
  expect([i('head'), i('eyeL'), i('glint')].map((n) => d.parts[n].late)).toEqual([1, undefined, undefined]);
  set(d, st, 'look', [1, 0]); for (let t = 0; t < 96; t += 16) tick(d, st, 16);
  expect(st.now[0] - st.late![0]).toBeGreaterThan(0.25);
  for (let t = 0; t < 1200; t += 16) tick(d, st, 16);
  expect(st.late![0]).toBeCloseTo(1, 1);
});

it('watches a long scene to its end', () => {
  const said = (at: number) => review(read(`puppet T 200\nbox rect 40 fill=#222\ninput go trigger\nclip long 5000\n  box.x=0@0,0@${at},140@${at + 200},140@${at + 400},0@${at + 600}\nclip rest 1000 loop\n  box.y=0@0,3@500,0@1000\nstate a play=rest\nstate b play=long,rest then=a\non go -> b`)).join('\n');
  expect(said(3800)).toMatch(/cut off .*box/);
});

  // what an agent met on 24 December 2026, rebuilding six bunnies from a film: each was silent
  it('says and does what the help says', () => {
    const at = (text: string, state: string, ms: number, part: string) => { const p = read(text), d = compile(p), st = watch(d, { state }, [ms], (x) => x)[0], i = d.parts.findIndex((q) => q.id === part); return { o: st.o[i], P: st.P[i], svg: markup(d, st), st, d }; };
    const base = 'puppet a 200\nx rect 40 fill=#f00\nx/big rect 80\ny rect 40 fill=#00f o=0\n';

    // opacity in a clip is that much of the pose's, and what is at 0 stays there
    const fade = `${base}pose half x.o=.5\npose gone x.o=0\nclip c 1000 loop\n  x.o=.5@0,.5@1000\nclip in 1000 loop\n  y.o=.7@0,.7@1000\nstate a pose=half play=c,in\nstate b pose=gone play=c\nstate c play=c`;
    check(Math.abs(at(fade, 'a', 300, 'x').o - 0.25) < 1e-6, at(fade, 'a', 300, 'x').o);
    check(at(fade, 'b', 300, 'x').o === 0 && Math.abs(at(fade, 'c', 300, 'x').o - 0.5) < 1e-6, 'pose 0, and a clip alone');
    check(Math.abs(at(fade, 'a', 300, 'y').o - 0.7) < 1e-6, 'a clip shows what is drawn hidden');

    // part of the way to another shape, or another colour
    const part = at(`${base}pose p x.shape=big:.5 x.fill=#0f0:.5\nstate a pose=p`, 'a', 0, 'x');
    check(part.P[14] === 0.5 && part.st.f[part.d.parts.findIndex((q) => q.id === 'x')] === 'rgb(128,128,0)', part.st.f);
    check(parse(`${base}pose p x.shape=huge:.5\nstate a pose=p`).problems.length === 1, 'a shape that is not there');

    // a gradient as a key: drawn over what it was, as much as it is that already
    const g = at(`${base}clip c 1000\n  x.fill=rest@0/linear,linear(90,#0f0,#00f)@1000\nstate a play=c`, 'a', 500, 'x');
    check(/data-r="o0"[^>]*opacity="0.5" fill="url\(#p-\d+\)"/.test(g.svg) && g.svg.includes('<linearGradient'), g.svg);
    check(toLottie(read(`${base}clip c 1000\n  x.fill=rest@0,linear(90,#0f0,#00f)@1000\nstate a play=c`), { state: 'a' }).text.includes('"ty":"gf"'), 'and in a Lottie');

    // its place in the order, and its border, from a pose or a clip
    const order = `${base}hand rect 30 fill=#0f0 sticker=6,#fff\npose back hand.z=-1 hand.sticker=0\nclip swap 1000 loop\n  hand.z=0@0,-1@500,0@1000\nstate front\nstate behind pose=back\nstate swaps play=swap`;
    const lies = (state: string, ms: number) => { const s = at(order, state, ms, 'hand').svg; return s.indexOf('data-p="0" data-r="s"') < s.indexOf('data-p="2" data-r="s"'); };
    check(lies('front', 100) && !lies('behind', 100) && lies('swaps', 400) && !lies('swaps', 600), 'z holds, then changes at once');
    check(at(order, 'behind', 100, 'hand').svg.includes('data-r="h" data-o="2" data-w="6" display="none"') && !at(order, 'front', 100, 'hand').svg.includes('display="none" d='), 'a state without its border');
    const lottie = toLottie(read(order), { state: 'swaps' });
    check(lottie.warnings.some((w) => w.includes('keeps its place')), lottie.warnings);
    check(hit(compile(read(order)), at(order, 'front', 0, 'hand').st, 100, 100, 'tap') === -1, 'and a tap still finds its way');

    // parts that take their own time from one state to another
    const slow = `${base}pose p x.x=100 y.x=100\nstate a\nstate b pose=p mix=100,linear mix.y=200,linear,100\non done -> a`, d = compile(read(slow)), st = start(d); st.P = st.P.slice();
    d.layers[0].states[0].then = -1; d.layers[0].moves = [];
    const tk = (ms: number) => { for (let t = 0; t < ms; t += 10) tick(d, st, 10); return [Math.round(st.P[0][0]), Math.round(st.P[1][0])]; };
    go(d, st, 'b'); const a = tk(100), b = tk(100), c = tk(110);
    check(a.join() === '100,0' && b.join() === '100,50' && c.join() === '100,100', [a, b, c]);
    check(print(read(slow)).includes('mix=100,linear mix.y=200,linear,100'), print(read(slow)));
    check(parse(`${base}state a mix=1 mix.nose=2`).problems.length === 1, 'a part that is not there');

    // a spring is kept by everything that can glide, and refused by what cannot; nothing written is dropped without a word
    const io = read('puppet a 9\ninput on1 on spring=90,9\ninput pick a|b start=b spring=80,8');
    check(io.inputs.every((i) => i.spring) && print(io).includes('input pick a|b start=b spring=80,8'), io.inputs);
    for (const line of ['input poke trigger spring=9,9', 'input m a|b start=c', 'input n 0..1 to=3', 'blink evry=2..3', 'puppet a 9 color=#fff', 'state a\non poke -> a speed=2', 'pose p\npose p']) check(parse(`${line}\n`).problems.length > 0, line);

    // two words side by side were read as one input, and the advice was to add it
    const on = (line: string) => parse(`input next trigger\ninput n 0..9\nstate idle\nstate two\n${line}`).problems;
    check(on('on next idle -> two')[0].hint?.includes('on next in idle -> two'), on('on next idle -> two'));
    for (const line of ['on next -> two', 'on next in idle|two -> two', 'on n >= 3 & next in idle -> two mix=100', 'on next & !next -> two']) check(on(line).length === 0, [line, on(line)]);

    // critique watches a loop to its end, and leaves alone what the file says is meant
    const late = `puppet a 200\neye rect 40 fill=#f00 look=1,1 blink=.1\nz rect 9 fill=#00f o=0\nclip c 4000 loop\n  z.o=0@0,0@3000,1@3200,0@4000\n  eye.x=0@0,150@2000,0@4000\nstate a play=c`;
    const notes = review(read(late));
    check(!notes.some((n) => n.startsWith('never seen')) && notes.some((n) => n.startsWith('cut off')), notes);
    check(!review(read(`// fine: cut off by the edge\n${late}`)).some((n) => n.startsWith('cut off')), 'meant');
    check(review(read('puppet a 200\nb rect 100 fill=#f00\n  p pin at=90,0\n  q pin at=-50,0\nstate a')).some((n) => n.includes('the pin p is 40px outside b')), 'a pin off its shape');
  });

  it('shades a colour, and plays where there are no modules', () => {
    const p = read('puppet "my cat" 200\ncolors fur=#ffb35c\nx rect 40 fill=soft(fur)\ny rect 40 fill=soft(#fff,.5)\nstate a'), d = compile(p);
    check(print(p).includes('fill=soft(fur)') && print(p).includes('fill=soft(#fff,.5)'), print(p));
    check(d.cols.filter((c) => typeof c !== 'string' && c.s?.length === 3).length === 2, d.cols);
    const f = toScript(p); check(f.filename === 'my-cat.script.js' && !/^(import|export) /m.test(f.text), f.text.slice(0, 200));
    const window: Record<string, unknown> = {}; new Function('window', f.text)(window); check(typeof window.myCat === 'function', Object.keys(window));
  });

describe('outline', () => {
  const doc = (more = '') => compile(parse(`puppet T 200\ncolors ink=#112233\nme group outline=ink,6\n  body ellipse 100 fill=#ff0000\n    belly ellipse 60 fill=#ffffff mask=^\n      spot ellipse 10 fill=#00ff00\n    toe ellipse 12 fill=#ffffff\n    bare ellipse 40 fill=#ffffff line=none\n    own ellipse 40 fill=#ffffff line=#00ff00,2\n  whisker pen 0,0 40,0 open line=#999999,3${more}`).puppet);
  it('inks what is on it: thinner on what is small, not what is masked, bare or has a line', () => {
    const d = doc(), w = Object.fromEntries(d.parts.map((p) => [p.id, p.l ? p.lw : 0]));
    expect(w).toMatchObject({ me: 0, body: 6, belly: 0, spot: 0, bare: 0, own: 2, whisker: 3 });
    expect(w.toe).toBeGreaterThan(2.9); expect(w.toe).toBeLessThan(4);
  });
  it('is written back, and follows its colour to a new name', () => {
    const p = parse('puppet T 200\ncolors ink=#112233\nme group outline=ink,6\n  a rect 20x20 fill=ink line=none').puppet;
    expect(print(p)).toMatch(/me group .*outline=ink,6/); expect(print(p)).toMatch(/line=none/);
    E.mapColors(p, (c) => (c === 'ink' ? 'night' : c)); expect(print(p)).toContain('outline=night,6');
  });
});

it('hears a jump between two states, and none in a quick move', () => {
  const two = (to: string) => parse(`puppet X 400x400\nball ellipse 80 fill=#f00 move=y,3,.4\npose far ball.x=120\nstate a\nstate b pose=far ${to}\ninput go trigger\non go in a -> b\non go in b -> a`).puppet;
  expect(review(two('mix=0')).join()).toContain('it jumps: ball by 120px in one frame (a to b');
  // what swings is left behind past its own joint by a quick hop: it comes straight, it does not turn over
  const hat = parse(CHARACTERS.find((c) => c.id === 'buddy')!.text.replace(/^( *)face group/m, '$1hat poly 60x84 at=6,-160 pivot=0,40 n=3 fill=#ffd23f swing=140,7,24\n$&')).puppet;
  expect(hat.parts.some((x) => x.id === 'hat')).toBe(true);
  expect(review(hat).join()).not.toContain('it jumps');
  expect(review(two('mix=90')).join()).not.toContain('jumps');
});

it('leaves a z where it rose to while it fades, and closes an eye before it colours it', () => {
  const { puppet } = parse('puppet X 400x400\nhead ellipse 200 fill=#0f0\n  use gems\nuse zzz\npose doze eye*.shape=shut eye*.fill=#000 iris*.o=0\nstate up\nstate asleep pose=doze play=zzz mix=600\ninput mood awake|asleep\non mood=asleep -> asleep\non mood=awake -> up'), d = compile(puppet), z = d.parts.findIndex((q) => q.id === 'zzz1'), eye = d.parts.findIndex((q) => q.id === 'eyeL');
  const [up, going, gone] = watch(d, { cues: readCues('mood=asleep@0 mood=awake@1500') }, [1500, 1600, 2400], (st) => ({ y: st.m[z][5], o: st.o[z] }));
  expect(up.o).toBeGreaterThan(0.5);
  expect(going.o).toBeLessThan(up.o); expect(going.o).toBeGreaterThan(0);
  expect(Math.abs(going.y - up.y)).toBeLessThan(12);
  expect(gone.o).toBe(0);
  const [half] = watch(d, { cues: readCues('mood=asleep@0') }, [300], (st) => st.f[eye]);
  expect(Number(/\d+/.exec(String(half))![0])).toBeGreaterThan(200);     // still nearly white, as it was drawn
});
