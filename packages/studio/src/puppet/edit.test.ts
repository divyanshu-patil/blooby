import { expect, it } from 'vitest';
import { CHARACTERS } from './characters';
import { compile } from './compile';
import { names, parse, print, PROPS, type Puppet } from './doc';
import * as E from './edit';
import { cast, film, frames, readCues, watch, type Shot } from './frames';
import { PUPPET_GUIDE } from './guide';
import { toPen } from './import';
import { KITS } from './kits';
import { groupBox, review, values } from './review';
import { markup, start, tick } from './runtime';
import { nodesToPath, SHAPES, shapePath, type Node, type Shape } from './shape';
import { pathBounds } from '../core/path';

const read = (text: string) => { const r = parse(text); if (r.problems.length) throw new Error(JSON.stringify(r.problems)); return r.puppet; };
/** Whatever was done to it, the file it becomes must open again and say the same thing. */
const sound = (p: Puppet, what: string) => { const text = print(p), r = parse(text); expect(r.problems, `${p.name}: ${what}`).toEqual([]); expect(print(r.puppet), `${p.name}: ${what}`).toBe(text); };
const all = () => CHARACTERS.map((c) => read(c.text));
const each = (what: string, list: (p: Puppet) => string[], act: (p: Puppet, name: string) => void, on = all()) => {
  for (const p of on) for (const n of list(p)) { const q = structuredClone(p); act(q, n); sound(q, `${what} ${n}`); }
};
const ids = (p: Puppet) => p.parts.map((x) => x.id);

// one test a character: it draws each of them once per part, so the time limit must not depend on how many there are.
// 20 s for the largest on CI by itself, and more beside the native player's C++
it.each(all().map((p) => [p.name, p] as const))('any part of %s can be removed, renamed, copied, or put in another and back, and the file still opens', (_, one) => {
  each('remove', ids, (p, id) => { E.removePart(p, id); expect(E.partOf(p, id)).toBeUndefined(); }, [one]);
  // under another name it is still the same character, in every state
  const looks = (p: Puppet) => {
    const d = compile(p);
    return p.layers.flatMap((l) => l.states.map((s) => { const st = start(d, { state: s.name }); tick(d, st, 16); for (let i = 0; i < 4; i++) tick(d, st, 90); return markup(d, st, { id: 'x' }); })).join();
  };
  const was = looks(one);
  each('rename', ids, (p, id) => { expect(E.renamePart(p, id, 'some name')).toBe('some_name'); expect(E.partOf(p, id)).toBeUndefined(); expect(looks(p) === was, `${p.name}: ${id} changed`).toBe(true); }, [one]);
  each('duplicate', ids, (p, id) => { const n = p.parts.length, to = E.duplicatePart(p, id); expect(p.parts.length).toBe(n + 1 + E.under(p, id).length); expect(E.partOf(p, to)!.at[0]).toBe(E.partOf(p, id)!.at[0] + 12); }, [one]);
  // a pin belongs to the shape it is on
  each('move', (p) => p.parts.filter((x) => !x.pin).map((x) => x.id), (p, id) => { E.movePart(p, id, {}, [5, 6]); expect(E.partOf(p, id)).toMatchObject({ at: [5, 6] }); expect(E.partOf(p, id)!.parent).toBeUndefined(); }, [one]);
}, 120_000);

it('any clip, pose, state or input can go or be called something else, and nothing still asks for the old one', () => {
  const lists = { clip: (p: Puppet) => p.clips.map((x) => x.name), pose: (p: Puppet) => p.poses.map((x) => x.name), state: (p: Puppet) => p.layers.flatMap((l) => l.states.map((s) => s.name)), input: (p: Puppet) => p.inputs.map((x) => x.name) };
  for (const kind of ['clip', 'pose', 'state', 'input'] as const) {
    each(`remove ${kind}`, lists[kind], (p, n) => { E.removeIn(p, kind, n); expect(lists[kind](p)).not.toContain(n); });
    each(`rename ${kind}`, lists[kind], (p, n) => { expect(E.renameIn(p, kind, n, 'brand-new')).toBe('brand-new'); expect(lists[kind](p)).toContain('brand-new'); expect(lists[kind](p)).not.toContain(n); });
  }
  const p = all()[0], [a, b] = lists.state(p);
  expect(E.renameIn(p, 'state', a, b)).toBe(a);      // taken
  expect(E.renameIn(p, 'state', a, '  ')).toBe(a);
  expect(E.freeName([{ name: 'wave' }, { name: 'wave2' }], 'wave')).toBe('wave3');
});

const ARM = `
puppet Arm 400
body rect 80 at=0,0
  arm rect 20x80 at=-40,40 pivot=0,-30 twin=armR
    fore rect 20x80 at=0,60 pivot=0,-30 ik=hand
hand ellipse 20 at=-60,90 twin=handR
clip wave 1000 loop
  hand*.x=0@0,30@500,0@1000
  hand*.y=0@0,-60@500,0@1000
state idle play=wave
`;
it('two bones reach for a hand: in the same frame, without changing length, bent the way that was asked', () => {
  const far = (text: string, ms: number) => {
    const d = compile(read(text)), i = (id: string) => d.parts.findIndex((q) => q.id === id), on = (m: number[], x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    return watch(d, {}, [ms], (st) => ['', 'R'].map((s) => {
      const f = st.m[i(s ? 'armR-fore' : 'fore')], h = st.m[i(`hand${s}`)], tip = on(f, 0, 30), elbow = on(f, 0, -30), top = on(st.m[i(`arm${s}`)], 0, -30);
      return { off: Math.hypot(tip[0] - h[4], tip[1] - h[5]), bones: [Math.hypot(elbow[0] - top[0], elbow[1] - top[1]), Math.hypot(tip[0] - elbow[0], tip[1] - elbow[1])], elbow: elbow[0] - top[0], gap: Math.hypot(h[4] - top[0], h[5] - top[1]) };
    }))[0];
  };
  for (const ms of [16, 250, 480, 700]) {
    const [l, r] = far(ARM, ms), [f] = far(ARM.replace('ik=hand', 'ik=hand,-1'), ms);
    for (const a of [l, r, f]) { expect(a.off).toBeLessThan(0.01); expect(a.bones[0]).toBeCloseTo(60, 3); expect(a.bones[1]).toBeCloseTo(60, 3); }
    expect(l.elbow).toBeCloseTo(-r.elbow, 1);      // the far side is its mirror image
    expect(l.elbow).toBeGreaterThan(f.elbow);
  }
  // out of reach it points there, straight, and says so
  const long = ARM.replace('hand ellipse 20 at=-60,90', 'hand ellipse 20 at=-60,170');
  expect(far(long, 16)[0].off).toBeCloseTo(far(long, 16)[0].gap - 120, 1);
  expect(review(read(long)).join()).toContain('too short to reach hand');
  const says = (from: string, to: string) => parse(ARM.replace(from, to)).problems.map((x) => x.message).join();
  expect(says('ik=hand', 'ik=hnd')).toContain('not a part');
  expect(says('fore rect 20x80 at=0,60 pivot=0,-30', 'fore rect 20x80 at=0,60')).toContain('where the elbow or knee is');
  expect(says('ik=hand', 'ik=arm')).toContain('cannot lead it');
  expect(says('hand ellipse 20 at=-60,90 twin=handR', 'hand ellipse 20 at=-60,90 twin=handR ik=body')).toContain('two bones');
  // a hand put on its own arm no longer leads it
  const p = read(ARM); E.movePart(p, 'hand', { parent: 'fore' }); expect(E.partOf(p, 'fore')!.ik).toBeUndefined();
});

const PAIR = `
puppet Pair 400
body rect 200 r=40
  eyeL ellipse 40 at=-40,-20 twin=eyeR
  eyeL/wide ellipse 60
    pupilL ellipse 16
  hat star 60 at=0,-120 aim=eyeL,.5 cut=body
handL ellipse 40 at=-140,60
arm hose reach=handL length=120 line=#222,12
pose look eyeL.shape=wide
clip nod 1000 loop
  body.y=0@0,10@500,0@1000
  eyeL.shape=rest@0,wide@500,rest@1000
state idle play=nod
state looking pose=look
on poke -> looking
input poke trigger
`;
it('knows the far one of a pair, and says both in one word when it can', () => {
  const p = read(PAIR);
  expect(E.baseOf(p, 'eyeR')).toMatchObject({ mirrored: true, other: 'eyeL', part: { id: 'eyeL' } });
  expect(E.baseOf(p, 'eyeL')).toMatchObject({ mirrored: false, other: 'eyeR' });
  expect(E.baseOf(p, 'hat')).toEqual({ part: E.partOf(p, 'hat'), mirrored: false });
  expect([E.baseOf(p, null), E.baseOf(p, 'nobody')]).toEqual([null, null]);
  expect(E.bothOf(p, 'eyeL', 'eyeR')).toBe('eye*');
  expect(E.bothOf(p, 'hat', 'body')).toBe('hat+body');
});

it('puts a part before or after another, keeps families together, and never inside itself', () => {
  const p = read(PAIR);
  E.movePart(p, 'eyeL', { parent: 'eyeL' }); E.movePart(p, 'body', { parent: 'pupilL' });
  expect(ids(p)).toEqual(['body', 'eyeL', 'pupilL', 'hat', 'handL', 'arm']);
  E.movePart(p, 'handL', { before: 'body' });
  expect(ids(p)[0]).toBe('handL');
  E.partOf(p, 'body')!.z = 3;
  E.movePart(p, 'arm', { after: 'body' });
  expect(ids(p)).toEqual(['handL', 'body', 'eyeL', 'pupilL', 'hat', 'arm']);
  expect(E.partOf(p, 'arm')!.z).toBe(3);
  E.movePart(p, 'handL', { parent: 'body' });
  expect(ids(p)).toEqual(['body', 'eyeL', 'pupilL', 'hat', 'handL', 'arm']);
  sound(p, 'moved about');
});

it('adds lines and drawings under names that are free', () => {
  const p = read(PAIR);
  const got = E.addLines(p, 'handL ellipse 30\narm hose reach=handL length=60 line=#222,8 mask=handL\nlid rect 10 cut=arm twin=eyeR\n  hold pin on=handL', 'body');
  expect(got).toEqual(['handL2', 'arm2', 'lid', 'hold']);
  expect(E.partOf(p, 'arm2')).toMatchObject({ parent: 'body', mask: 'handL2', shape: { target: 'handL2' } });
  expect(E.partOf(p, 'lid')).toMatchObject({ cut: 'arm2' });
  expect(E.partOf(p, 'hold')).toMatchObject({ parent: 'lid', on: 'handL2' });
  E.movePart(p, 'hold', {});
  expect(E.partOf(p, 'hold')!.parent).toBe('lid');
  expect(E.partOf(p, 'lid')!.twin).not.toBe('eyeR');
  expect(E.addLines(p, '9lives ellipse 5').length).toBeLessThan(2);
  expect(E.freeId(p, '9 lives!')).toBe('_lives_');
  expect(E.freeId(p, '***')).toBe('_');

  const svg = `<svg viewBox="0 0 100 100"><g id="Cat"><path id="Left ear" d="M10 10h20v20z" fill="#f80"/><circle id="face" cx="50" cy="60" r="30" fill="#ff880080" stroke="#222" stroke-width="2"/></g><rect x="0" y="90" width="100" height="10"/></svg>`;
  const made = E.addSvg(p, svg, 'body')!;
  expect(made).toEqual(['Cat', 'Left_ear', 'face', 'shape']);
  expect(E.partOf(p, 'Cat')!.parent).toBe('body');
  expect(E.partOf(p, 'face')).toMatchObject({ parent: 'Cat', fill: { color: '#ff880080' }, line: { color: '#222222', width: 8 } });
  expect(E.addSvg(p, 'not a drawing')).toBeNull();
  sound(p, 'added to');
});

it('renames another of a part\'s shapes wherever it is worn', () => {
  const p = read(PAIR);
  p.parts.find((x) => x.id === 'eyeL')!.drive = [{ input: 'poke', prop: 'shape/wide', from: 0, to: 1 }] as never;
  p.clips[0].tracks.push({ target: 'eye*', prop: 'shape/wide', keys: [{ t: 0, v: 0 }] });
  p.poses[0].set.push({ target: 'eyeR', prop: 'shape/wide', value: 1 });
  expect(E.renameShape(p, 'eyeL', 'wide', 'rest')).toBe('wide');
  expect(E.renameShape(p, 'eyeL', 'wide', 'big eyes')).toBe('big-eyes');
  expect(JSON.stringify(p)).not.toContain('wide');
});

it('writes keys: the first also holds how it was, and one that lands on another takes its place', () => {
  const p = read(PAIR), c = p.clips[0];
  E.writeKey(p, 'nod', 'hat', 'rot', 400, 20);
  expect(c.tracks.at(-1)).toMatchObject({ target: 'hat', prop: 'rot', keys: [{ t: 0, v: 0 }, { t: 400, v: 20 }] });
  E.writeKey(p, 'nod', 'hat', 'rot', 400.4, 30);
  E.writeKey(p, 'nod', 'hat', 'rot', 200, 5);
  E.writeKey(p, 'nod', 'hat', 'o', 9999, 0);
  E.writeKey(p, 'nod', 'hat', 'fill', 0, '#f00');
  expect(c.tracks.find((t) => t.prop === 'o')!.keys).toEqual([{ t: 0, v: 1 }, { t: 1000, v: 0 }]);
  expect(c.tracks.find((t) => t.prop === 'fill')!.keys).toEqual([{ t: 0, v: '#f00' }]);
  const rot = c.tracks.find((t) => t.prop === 'rot')!;
  expect(rot.keys.map((k) => [k.t, k.v])).toEqual([[0, 0], [200, 5], [400, 30]]);
  expect(E.trackValue({ ...rot, keys: [{ t: 0, v: 0, ease: 'linear' }, { t: 100, v: 10, ease: 'linear' }] }, 50)).toBe(5);
  expect(E.trackValue(rot, 900)).toBe(30);
  expect(E.trackValue({ target: 'hat', prop: 'shape', keys: [] }, 0)).toBe('rest');
  expect(E.easeOf('b(0,0,1,1)', 0.5)).toBeCloseTo(0.5, 2);

  const at = (t: number) => ({ target: 'hat', prop: 'rot', t });
  expect(E.moveKeys(p, 'nod', [at(200)], 200)).toEqual([at(400)]);
  expect(rot.keys.map((k) => [k.t, k.v])).toEqual([[0, 0], [400, 5]]);
  E.moveKeys(p, 'nod', [at(400)], 300, true);
  expect(rot.keys.map((k) => k.t)).toEqual([0, 400, 700]);
  E.moveKeys(p, 'nod', [at(400), at(700)], 5000);
  expect(rot.keys.map((k) => k.t)).toEqual([0, 1000]);
  E.stretchClip(c, 2000);
  expect([c.ms, rot.keys.at(-1)!.t]).toEqual([2000, 2000]);
  E.removeKeys(p, 'nod', [at(0), at(2000)]);
  expect(c.tracks.some((t) => t.prop === 'rot')).toBe(false);
  E.setPose(p, 'look', 'hat', 'rot', 9); E.setPose(p, 'look', 'hat', 'rot', 12);
  expect(p.poses[0].set.filter((s) => s.target === 'hat')).toEqual([{ target: 'hat', prop: 'rot', value: 12 }]);
  sound(p, 'keyed');
});

it('a point added to an outline does not change it, and a shape scales with its points', () => {
  const round: Node[] = [{ x: -50, y: 0, smooth: true, in: [0, 27], out: [0, -27] }, { x: 0, y: -50, smooth: true, in: [-27, 0], out: [27, 0] }, { x: 50, y: 0, smooth: true, in: [0, -27], out: [0, 27] }, { x: 0, y: 50, smooth: true, in: [27, 0], out: [-27, 0] }];
  const box = (n: Node[]) => Object.values(pathBounds(nodesToPath(n, true))!).map(Math.round);
  const more = E.addNode(round, 3, 0.5, true);
  expect(more).toHaveLength(5);
  expect(box(more)).toEqual(box(round));
  const flat = E.addNode([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 0, 0.5, false);
  expect(flat[1]).toEqual({ x: 5, y: 0 });
  const near = E.nearestOn(round, -40, -40, true);
  expect([near.i, near.far < 10]).toEqual([0, true]);
  expect(E.nearestOn([{ x: 0, y: 0 }, { x: 100, y: 0 }], 50, 10, false)).toMatchObject({ i: 0, x: 50, far: 10 });
  const big = E.resized({ kind: 'pen', w: 100, h: 100, nodes: [...round, { x: 1, y: 1 }] }, 2, 0.5);
  expect([big.w, big.h, big.nodes![0], big.nodes![4]]).toEqual([200, 50, { x: -100, y: 0, smooth: true, in: [0, 13.5], out: [0, -13.5] }, { x: 2, y: 0.5 }]);
  const drawn = E.resized({ kind: 'path', w: 10, h: 10, d: 'M-5-5H5V5H-5Z' }, 3, 2);
  expect(Object.values(pathBounds(drawn.d!)!)).toEqual(expect.arrayContaining([-15, -10, 15, 10]));
});

it('changes a colour everywhere it is said', () => {
  const p = read(`puppet C 200\ncolors skin=#fca\na rect 50 fill=linear(90,skin,#000) line=skin,4 sticker=4,skin,#0002\nb rect 20 fill=radial(skin,#fff)\npose hot a.fill=skin a.line=rest a.fill/skin=1\nclip c 500\n  b.fill=skin@0,rest@500\nstate idle play=c pose=hot`);
  E.mapColors(p, (c) => (c === 'skin' ? '#00f' : c));
  const text = print(p).split('\n').filter((l) => !l.startsWith('colors')).join('\n');
  expect(text).not.toContain('skin');
  expect(text).toContain('a.line=rest');
  expect(names(p)).toHaveLength(2);
});

it('says what a person would notice, and nothing about a character that is fine', () => {
  const said = (text: string) => review(read(text)).join('\n');
  expect(said(`puppet A 200\nface rect 80\ninput mood calm|happy\npose sad face.y=4\nclip nod 1000 loop\n  face.y=0@0,9@800\nclip late 500\n  face.rot=0@0,5@900\nstate idle\nstate lost`).split('\n')).toEqual([
    expect.stringMatching(/clip nod: face\.y .* loop jumps/), expect.stringMatching(/clip nod is never played/),
    expect.stringMatching(/clip late: face\.rot has a key at 900ms, after/), expect.stringMatching(/clip late is never played/),
    expect.stringMatching(/pose sad is never used/), expect.stringMatching(/nothing leads to the state lost/), expect.stringMatching(/input mood does nothing yet/),
    expect.stringMatching(/idle stands perfectly still/), expect.stringMatching(/lost stands perfectly still/),
    expect.stringMatching(/nothing blinks/), expect.stringMatching(/nothing follows the gaze/),
  ]);
  expect(said('puppet B 200\nball ellipse 90 at=90,0\nghost ellipse 20 o=0')).toMatch(/there is no state[^]*cut off by the edge of the 200x200 canvas: ball by 35px \(rest at 0ms\)[^]*never seen in any state: ghost/);
  for (const c of CHARACTERS) expect(review(read(c.text)), c.name).toEqual([]);
});

it('gives the numbers of a moment, and the box of a part with everything on it', () => {
  const d = compile(read('puppet C 200\nbody group at=0,20\n  a rect 40x20 at=-30,0 rot=90\n  b rect 20 at=30,0 o=0\nempty group')), st = start(d);
  tick(d, st, 16);
  expect(values(d, st, ['a', 'b', 'body'])).toBe('a: box 60 100 80 140\nb: box 120 110 140 130; hidden\nbody: at 100 120');
  const i = (id: string) => d.parts.findIndex((q) => q.id === id);
  expect(groupBox(d, st, i('body'))!.map(Math.round)).toEqual([60, 100, 80, 140]);
  expect(groupBox(d, st, i('empty'))).toBeNull();
});

it('reads what to do to it and when, and says what it did not understand', () => {
  const p = read(PAIR);
  expect(readCues('poke@200 look=.5,-.5@1s progress=40 mood=sad@5ms looking!@9 awake=false')).toMatchObject([
    { at: 0, value: 40 }, { at: 0, value: false }, { at: 5, value: 'sad' }, { at: 9, name: 'looking!', value: true }, { at: 200, value: true }, { at: 1000, value: [0.5, -0.5] },
  ]);
  expect(() => readCues('@@')).toThrow(/is not something to do/);
  const look = (shot: Shot) => watch(cast(p, shot), shot, [0], () => 1);
  expect(() => look({ clip: 'nope' })).toThrow(/There is no clip "nope". Pair has: nod/);
  expect(() => look({ state: 'nope' })).toThrow(/There is no state "nope". Pair has: idle, looking/);
  expect(() => look({ cues: readCues('nope@0') })).toThrow(/Pair has no input "nope"/);
  expect(() => look({ cues: readCues('nope!@0') })).toThrow(/Pair has no state "nope". States: idle, looking/);
  // a tap on the very moment a frame is taken still counts
  const tapped = { cues: readCues('poke@100') };
  expect(watch(cast(p, tapped), tapped, [100, 200], (st) => st.L[0].s)).toEqual([0, 1]);
  const f = film(PAIR), late = f.at(500);
  expect(f.at(0)).not.toBe(late);
  expect(f.at(500)).toBe(late);      // back and forth in time, the same picture
  expect(film(PAIR)).toBe(f);        // read once
  for (let i = 0; i < 31; i++) film(`puppet P${i} 100`);
  expect(film(PAIR)).not.toBe(f);    // and let go of when there are many
  expect(new Set(frames(p, { clip: 'nod' }, [0, 250, 500])).size).toBe(3);
});

it('turns any shape into points that draw the same thing', () => {
  for (const s of [{ kind: 'rect', w: 80, h: 40, r: [10, 10, 10, 10] }, { kind: 'star', w: 60, h: 60, n: 5 }, { kind: 'arc', w: 60, h: 30 }, { kind: 'rect', w: 80, h: 40, taper: 0.3, bend: 10 }, { kind: 'path', w: 10, h: 10, d: 'M-5-5H5V5H-5Z' }] as Shape[]) {
    const pen = toPen(s), box = (d: string) => Object.values(pathBounds(d)!);
    expect(pen.kind).toBe('pen');
    box(shapePath(pen)).forEach((v, i) => expect(Math.abs(v - box(shapePath(s))[i]), `${s.kind} ${i}`).toBeLessThan(0.6));
    expect(toPen(pen)).toBe(pen);
  }
  expect(toPen({ kind: 'path', w: 1, h: 1, d: '' }).nodes).toEqual([]);
});

it('the guide names every shape, kit and property there is', () => {
  for (const k of [...Object.keys(SHAPES), ...Object.keys(KITS), ...Object.keys(PROPS)]) expect(PUPPET_GUIDE, k).toContain(k);
});

it('a line it cannot read is named, with what to write instead', () => {
  const bad = (lines: string) => parse(`puppet X 200\n${lines}`).problems.map((x) => `${x.line} ${x.message}${x.hint ? ` | ${x.hint}` : ''}`).join('\n');
  const wrong: string[] = [];
  for (const [lines, says] of [
    ['a pen 0,0 5,q 10,10', /5,q/], ['a rect 20 blend=glow', /glow[^]*\|/], ['a rect 20 drag', /./], ['a rect 20 lag=3', /./], ['a', /"a" needs a shape \| One of:.*rect/],
    ['a rect 20\na rect 30', /already a part called "a" \| Line 2/], ['a rect 20\nb/wide rect 30', /another shape for "b"/], ['a rect 20\na/wide rect 30 at=1,2', /another shape has no "at"/],
    ['a rect 20\npose p a', /should be part\.property=value/], ['a rect 20\nclip c 100\n  a.x=5', /value@milliseconds/], ['a rect 20\nclip c 100\n  a.x=0@0,5@100\/bouncy', /no easing "bouncy"/],
    ['use wings', /no kit "wings" \|/], ['use eyes colour=4', /eyes has no "colour" \|/], ['use', /needs a shape/],
    ['a rect 20\nstate idle dance=1', /a state has no "dance"/], ['on poke -> laugh', /on comes after the states/], ['state idle\non poke', /on needs a state to go to/], ['state idle\non ??? -> idle', /not a condition/],
    ['input', /./], ['input a/b 0..1', /"a\/b"/], ['input speed fast', /"fast" is not a kind of input \| 0\.\.1/],
    ['a rect 20 show=mood=sad', /no input "mood"/], ['a rect 20 drive=go,x,0,1', /no input "go"/], ['a rect 20 tap=go', /no input "go" \| Add a line: input go trigger/], ['a hose reach=hand length=20', /a hose needs reach=part/],
    ['a rect 20 mask=b', /mask=b is not a part/], ['a rect 20 aim=b', /aim=b is not a part/], ['a rect 20 on=b', /on= is for a pin/], ['a pin at=0,0', /a pin goes on a part with a shape/],
    ['a rect 20\npose p a.shape=wide', /a has no shape called "wide" \| Add a line: a\/wide/], ['a rect 20\nstate idle pose=p play=c then=z', /no pose "p"[^]*no clip "c"[^]*then=z is not a state/], ['state idle\non done -> z', /no state "z" in main/], ['state idle\non go -> idle', /no input "go"/],
  ] as [string, RegExp][]) if (!says.test(bad(lines))) wrong.push(`${lines} -> ${bad(lines)}`);
  expect(wrong).toEqual([]);
});

it('everything the format can say comes back the same from being written down', () => {
  const p = read(`puppet "All of it" 300x200 bg=#fff
colors skin=#fca
body group at=0,10 rot=5 s=1.2 pivot=1,2 z=2 limit=x,-5,5;rot,-10,10 move=y,3,.4;rot,2,.3,.5
  a rect 80x40 r=4 fill=linear(45,skin,#000) line=radial(#fff,#000),4 cap=butt dash=6,4 blend=multiply look=3,2 swing=120,8 hidden
  b rect 20 at=4,0 rot=3 s=1.5,2 blink=o,.2 aim=a,.5 cut=a o=.5 fill=none line=#222,2 cap=square
  c rect 20 mask=a blend=screen fill=#0f08
hand ellipse 20 at=60,0 drive=go,x,0,5;look.x,y,0,3 show=mood=sad
arm hose reach=hand,2,3 length=90 line=#222,8
input go 0..1 spring=120,12
input far -5..5 start=2
input aim xy spring=80,9
input lit off
input mood happy|sad start=sad
blink every=3 close=60 open=90 double=.3
pose up a.shape=rest a.y=-4
clip c 400 loop
  a.x=0@0,5@200/out,0@400/b(.2,0,.1,1)
layer face mix=200
state idle play=c pose=up for=900 then=calm mix=120,out
state calm
on go>.5 & !lit in idle -> calm mix=90
on after>800 -> idle`), text = print(p);
  expect(print(read(text))).toBe(text);
  expect(compile(read(text))).toEqual(compile(p));
  for (const id of ['a', 'b', 'body', 'hand']) expect(text).toMatch(new RegExp(`^ *${id} .{8,}`, 'm'));
});

it('half a walk pasted is the other leg: over the end of a loop comes in at its start', () => {
  const p = read('puppet T 400\na rect 10\nb rect 10\nclip walk 800 loop\n  a.x=36@0,-36@400/linear,36@800\nclip once 800\n  a.x=0@0'), half = p.clips[0].tracks[0].keys.map((k) => ({ target: 'b', prop: 'x', t: k.t, v: k.v, ease: k.ease }));
  E.pasteKeys(p, 'walk', half, 400); expect(p.clips[0].tracks[1].keys).toEqual([{ t: 0, v: -36 }, { t: 400, v: 36 }, { t: 800, v: -36, ease: 'linear' }]);
  E.pasteKeys(p, 'once', half, 700); expect(p.clips[1].tracks[1].keys.at(-1)!.t).toBe(800);
  sound(p, 'pasted keys');
});

it('ready-made parts go on the head, not on the eye added before them, and are as big as it asks for', () => {
  const p = read('puppet T 400\nhead ellipse 115 fill=#fbbf79');
  const add = (kit: string, on: string) => E.addLines(p, E.kitLine(p, kit, E.faceOf(p, on)), E.faceOf(p, on))[0];
  const eye = add('gems', 'head'), smile = add('smile', eye), cheek = add('cheeks', smile);
  for (const id of [eye, smile, cheek]) expect(E.partOf(p, id)!.parent).toBe('head');
  expect(E.partOf(p, eye)!.at[0]).toBeCloseTo(-27.5, 0);
  expect(E.partOf(p, smile)!.shape!.w).toBeCloseTo(35, 0);
  // what a person drew keeps what is put on it, whatever it hangs from
  p.parts.push({ id: 'hat', parent: 'head', at: [0, -60], shape: { kind: 'rect', w: 60, h: 30 } });
  expect(E.faceOf(p, 'hat')).toBe('hat');
  expect(E.kitLine(p, 'badge', 'head')).toBe('use badge');
  expect(E.faceOf(read('puppet T 400\nuse gems'), 'eyeL')).toBeUndefined();
  sound(p, 'kits on a small head');
});
