import { expect, it } from 'vitest';
import { compile } from './compile';
import { parse, pointsOf, print } from './doc';
import { watch } from './frames';
import { toLottie } from './lottie';
import { review } from './review';
import { hit, start, tick, type Doc, type St } from './runtime';
import { cubics } from './shape';
import { duplicatePart, partOf, removePart, renamePart, under } from './edit';
import { addReach, bonesIn, setShare, sharesOf, toggleBone } from './studio/Bones';

const check = (ok: unknown, detail?: unknown) => expect(!!ok, JSON.stringify(detail)?.slice(0, 400)).toBe(true);
const read = (text: string) => { const r = parse(text); check(!r.problems.length, r.problems); return r.puppet; };
const near = (a: number[], b: number[], by = 0.6) => a.every((v, i) => Math.abs(v - b[i]) < by);
const at = (d: Doc, id: string) => d.parts.findIndex((q) => q.id === id);
/** where a bone starts and ends on the stage */
const ends = (d: Doc, st: St, id: string) => { const i = at(d, id), m = st.m[i], l = d.parts[i].bone!; return { a: [m[4], m[5]], b: [m[0] * l + m[4], m[1] * l + m[5]] }; };
const ARM = 'puppet T 400\nbody group\n  upper bone 80 at=20,0 rot=90\n    fore bone 60 rot=-30\n';
const says = (text: string) => parse(text).problems.map((p) => `${p.message} ${p.hint ?? ''}`).join('\n');

it('a bone starts at the tip of the one it is on, and is the mirror image on the far side', () => {
  const p = read(`${ARM.replace('rot=90', 'rot=90 twin=upperR')}      nail bone 10 at=5,0\n`), d = compile(p), st = start(d), up = ends(d, st, 'upper'), fore = ends(d, st, 'fore');
  check(near(up.a, [220, 200]) && near(up.b, [220, 280]) && near(fore.a, up.b), [up, fore]);
  check(near(fore.b, [220 + 60 * Math.sin(Math.PI / 6), 280 + 60 * Math.cos(Math.PI / 6)]), fore);
  const far = ends(d, st, d.parts[at(d, 'upperR') + 1].id);
  check(near(far.b, [400 - fore.b[0], fore.b[1]]), [far, fore]);
  expect(print(p)).toContain('nail bone 10 at=5,0'); expect(print(p)).not.toContain('fore bone 60 at');
  expect(print(parse(print(p)).puppet)).toBe(print(p));
});

const LIMB = (ik: string, more = '', hand = '60,90') => `puppet T 400\nbody group\n  hand group at=${hand}\n  one bone 60 rot=60\n    two bone 50 rot=25\n${ik}${more}`;
const tip = (text: string, id: string, state?: string, ms = 0) => { const d = compile(read(text)), st = watch(d, { state }, [ms], (x) => x)[0]; return { d, st, tip: ends(d, st, id).b, hand: st.m[at(d, 'hand')].slice(4) }; };

it('one bone points at its target; two, three or five reach it, bending the way they were drawn', () => {
  const two = 'puppet T 400\nbody group\n  hand group at=60,50\n  one bone 60 rot=60\n    two bone 50 rot=25 ik=hand', r = tip(two, 'two'), knee = ends(r.d, r.st, 'two').a;
  check(near(r.tip, r.hand, 0.05), r.tip);
  const f = tip(two.replace('ik=hand', 'ik=hand,-1'), 'two'), other = ends(f.d, f.st, 'two').a;
  check(near(f.tip, f.hand, 0.05) && Math.hypot(knee[0] - other[0], knee[1] - other[1]) > 20, [knee, other]);
  // drawn bent to the other side it bends to the other side
  const drawn = tip(two.replace('rot=25', 'rot=-25'), 'two'); check(near(ends(drawn.d, drawn.st, 'two').a, other, 0.05), 'the way it is drawn');
  const tail = LIMB('      three bone 40 rot=10\n        four bone 30 rot=10\n          five bone 20 ik=hand,bones:5\n'), t = tip(tail, 'five'); check(near(t.tip, t.hand, 0.05), t.tip);
  const last3 = tip(tail.replace('bones:5', 'bones:3'), 'five', undefined), d = last3.d; check(d.parts[at(d, 'three')].chain?.length === 3 && !d.parts[at(d, 'one')].ik, 'only the last three');
  const single = tip(two.replace('ik=hand', 'ik=hand,bones:1'), 'two'), e = ends(single.d, single.st, 'two'), cross = (e.b[0] - e.a[0]) * (single.hand[1] - e.a[1]) - (e.b[1] - e.a[1]) * (single.hand[0] - e.a[0]); check(Math.abs(cross) < 1, 'points at it');
  // the far side of a pair is its mirror image
  const pair = tip('puppet T 400\nhand group at=60,50 twin=handR\none bone 60 at=10,0 rot=60 twin=oneR\n  two bone 50 rot=25 ik=hand', 'two'), oneR = at(pair.d, 'oneR'), r2 = ends(pair.d, pair.st, pair.d.parts[pair.d.parts.findIndex((q) => q.p === oneR)].id);
  check(near(r2.b, [400 - pair.tip[0], pair.tip[1]], 0.05), [r2, pair.tip]);
});

it('out of reach it is straight, or stretches; soft slows down first; mix and the property ik let go', () => {
  const far = (ik: string, more = '', state?: string) => tip(`puppet T 400\nbody group\n  hand group at=0,180\n  one bone 60 rot=60\n    two bone 50 rot=25 ik=hand${ik}\n${more}`, 'two', state);
  const plain = far(''); check(near(plain.tip, [200, 310], 0.3), plain.tip);
  check(near(far(',stretch').tip, [200, 380], 0.3), far(',stretch').tip);
  const soft = (y: number) => 200 + 110 - tip(`puppet T 400\nbody group\n  hand group at=0,${y}\n  one bone 60 rot=60\n    two bone 50 rot=25 ik=hand,soft:20`, 'two').tip[1];
  check(soft(180) > 0.1 && soft(180) < 3 && soft(110) > soft(120) && soft(70) - 40 < 0.1, [soft(70), soft(110), soft(180)]);
  // drawn it points 60 and 85 degrees down
  const loose = [200 + 60 * Math.cos(Math.PI / 3) + 50 * Math.cos((85 * Math.PI) / 180), 200 + 60 * Math.sin(Math.PI / 3) + 50 * Math.sin((85 * Math.PI) / 180)];
  check(near(far(',mix:0').tip, loose, 0.05), far(',mix:0').tip);
  check(near(far('', 'pose off two.ik=0\nstate a pose=off', 'a').tip, loose, 0.05), 'let go by a pose');
  check(near(far(',mix:0', 'pose on two.ik=1\nstate a pose=on', 'a').tip, [200, 310], 0.3), 'and taken again');
  const half = far('', 'pose off two.ik=.5\nstate a pose=off', 'a').tip; check(half[0] > 201 && half[0] < loose[0], half);
  check(near(far('', 'input free 0..1 start=1\nstate a', 'a').tip, plain.tip) && near(far('', 'pose off two.ik=0 one.rot=30\nstate a pose=off', 'a').tip, [200 + 50 * Math.cos((115 * Math.PI) / 180), 200 + 60 + 50 * Math.sin((115 * Math.PI) / 180)], 0.05), 'then it turns as it is keyed');
});

const SLEEVE = (keys = '', rest = '') => `puppet T 400\nbody group\n  upper bone 80 rot=0\n    fore bone 80\n  sleeve rect 200x30 r=15 at=80,0 fill=#f00 skin=upper,fore${keys}\n${rest}`;
const line = (d: Doc, st: St, id = 'sleeve') => { const i = at(d, id), m = st.m[i]; return cubics(st.d[i])[0].slice(1).reduce<number[][]>((o, v, k, all) => (k % 6 === 0 ? [...o, [m[0] * v + m[2] * all[k + 1] + m[4] - 200, m[1] * v + m[3] * all[k + 1] + m[5] - 200]] : o), []); };

it('a skin is as drawn until its bones move, then every point goes with the nearest', () => {
  const p = read(SLEEVE('', 'pose bent fore.rot=90\nstate a\nstate b pose=bent')), d = compile(p), i = at(d, 'sleeve'), was = line(d, start(d)), now = line(d, start(d, { state: 'b' })), sw = d.parts[i].sw![0];
  check(sw.every((w) => Math.abs(w[0] + w[1] - 1) < 0.002) && sw.length === was.length, sw);
  check(Math.max(...was.map((q) => q[0])) === 180 && Math.min(...was.map((q) => q[0])) === -20 && was.every((q) => Math.abs(q[1]) <= 15.01), was);
  // the shoulder end stays, the hand end turns about the elbow at 80,0
  was.forEach(([x, y], k) => { if (x < 20) check(near(now[k], [x, y], 1.5), [x, y, now[k]]); if (x > 140) check(near(now[k], [80 - y, x - 80], 1.5), [x, y, now[k]]); });
  // and at the elbow the two share it
  const mid = sw.filter((w) => w[0] > 0.2 && w[0] < 0.8).length; check(mid >= 2, sw);
  const cut = compile(read(SLEEVE(',blend:0'))).parts[i].sw![0]; check(cut.filter((w) => w[0] > 0.02 && w[0] < 0.98).length < sw.filter((w) => w[0] > 0.02 && w[0] < 0.98).length, 'blend 0 is a clean cut');
  // pressed where it is now, not where it was drawn
  const t = compile(read(SLEEVE(' tap=poke', 'input poke trigger\npose bent fore.rot=90\nstate b pose=bent'))), st = start(t); check(hit(t, st, 280, 270, 'tap') === at(t, 'sleeve') && hit(t, st, 370, 200, 'tap') < 0, st.box[at(t, 'sleeve')]);
  expect(print(p)).toContain('skin=upper,fore'); expect(print(parse(print(p)).puppet)).toBe(print(p));
  check(!review(p).some((n) => /cut off|sleeve/.test(n)), review(p));
});

it('shares can be set by hand, what is on a skin goes with it, and the far side mirrors', () => {
  const p = read(SLEEVE('', 'state a')), n = pointsOf(p.parts.find((x) => x.id === 'sleeve')!.shape!).length;
  const all = Array.from({ length: n }, (_, k) => `${k + 1}:1/0`).join(';'), held = compile(read(SLEEVE(` weights=${all}`, 'pose bent fore.rot=90\nstate b pose=bent'))), st = start(held); check(near(line(held, st).flat(), line(compile(p), start(compile(p))).flat(), 0.2), 'all of it on the upper bone');
  const one = compile(read(SLEEVE(' weights=1:3/1'))).parts.find((q) => q.id === 'sleeve')!.sw![0]; check(near(one[0], [0.75, 0.25], 0.01) && near(one.at(-1)!, one[0], 0.01), one);
  const b = compile(read(`puppet T 400\nbody group\n  upper bone 80\n    fore bone 80\n  sleeve rect 200x30 at=80,0 skin=upper,fore\n    cuff rect 10 at=80,0\npose bent fore.rot=90\nstate b pose=bent`)), s = start(b), cuff = s.m[at(b, 'cuff')]; check(near(cuff.slice(4), [280, 280], 2) && near(cuff.slice(0, 2), [0, 1], 0.05), cuff);
  const two = compile(read(`puppet T 400\nupper bone 60 at=20,0 rot=20 twin=upperR\n  fore bone 60\nsleeve rect 120x24 at=80,20 rot=20 skin=upper,fore twin=sleeveR\npose bent upper+upperR.rot=30\nstate b pose=bent`)), w = start(two), left = line(two, w), right = line(two, w, 'sleeveR'), box = (q: number[][]) => [Math.min(...q.map((v) => v[0])), Math.max(...q.map((v) => v[0])), Math.max(...q.map((v) => v[1]))], l = box(left), r = box(right); check(near(l, [-r[1], -r[0], r[2]], 1), [l, r]);
});

it('copy turns, moves and scales by some of what another part does, a knee that an IK bends included', () => {
  const p = read('puppet T 400\nbody group\n  hand group at=60,50\n  one bone 60 rot=60\n    two bone 50 rot=25 ik=hand\n      cap rect 10 copy=two,rot,-.5\n  wheel rect 20 copy=hand,x,2;hand,rot\npose far hand.x=-20 hand.rot=30\nstate a\nstate b pose=far'), d = compile(p), st = start(d, { state: 'b' }), i = at(d, 'wheel');
  check(near(st.m[i].slice(4), [160, 200], 0.01) && Math.abs(st.R[i] - 30) < 0.01 && Math.abs(st.R[at(d, 'cap')] + st.R[at(d, 'two')] / 2) < 0.01 && Math.abs(st.R[at(d, 'two')]) > 5, st.R);
  expect(print(p)).toContain('copy=hand,x,2;hand,rot');
});

it('it is in a Lottie, and the same at 60 and 120 a second', () => {
  const p = read(SLEEVE('', 'clip wave 1000 loop\n  fore.rot=0@0,80@500,0@1000\nstate a play=wave')), text = toLottie(p, { state: 'a' }).text; check(text.includes('"sleeve"') && text.length > 4000, text.length);
  const d = compile(p), a = start(d), b = start(d); for (let k = 0; k < 24; k++) tick(d, a, 1000 / 60); for (let k = 0; k < 48; k++) tick(d, b, 1000 / 120); check(near(line(d, a).flat(), line(d, b).flat(), 0.05), 'the same');
});

it('says what is wrong with a rig', () => {
  for (const [text, want] of [
    ['a bone', /length/], ['a bone 40 pivot=0,5', /no pivot/], ['a bone 40 fill=#f00', /draws nothing/], ['a rect 40 skin=b', /skin=b is not a part/], ['b rect 20\na rect 40 skin=b', /not a bone/], ['a rect 40 skin=b\n  b bone 20', /hangs from it/],
    ['b bone 20\na group skin=b', /outline/], ['b bone 20\na rect 40 skin=b\n  p pin at=0,0', /Keep one/], ['b bone 20\na rect 40 r=0 skin=b weights=9:1', /no point 9 .*has 4/], ['b bone 20\nc bone 20\na rect 40 skin=b,c weights=1:1', /share for each/], ['a rect 40 weights=1:1', /go with skin/],
    ['h group\nb bone 20 ik=h,bones:3', /asks for 3 bones and there are 1/], ['b bone 20 ik=h', /ik=h is not a part/], ['b bone 20\n  c bone 20 ik=h\n    h group', /cannot lead it/], ['h group\nb bone 20 ik=h,bend', /ik has no "bend"/], ['a rect 20 copy=b,rot', /not another part/],
  ] as [string, RegExp][]) expect(says(`puppet T 200\n${text}\n`), text).toMatch(want);
  check(!says('puppet T 200\nh group at=30,0\nb bone 40 ik=h\n'), 'one bone alone reaches by itself');
});

it('the Studio binds, shares out and reaches without anything moving on the stage', () => {
  const p = read('puppet T 400\nbody group at=10,0\n  sleeve rect 34x170 r=17 at=60,20 rot=10\n    up bone 72 at=0,-70 rot=90\n      low bone 70 rot=5\n'), at0 = compile(p), before = start(at0);
  const same = (what: string) => { const d = compile(read(print(p))), s = start(d); for (const id of ['up', 'low', 'sleeve']) check(near(s.m[at(d, id)], before.m[at(at0, id)], 0.6), `${what}: ${id} ${s.m[at(d, id)]} was ${before.m[at(at0, id)]}`); return d; };
  // a bone that hangs from what it is to bend goes beside it, and stays where it is
  toggleBone(p, 'sleeve', 'up'); toggleBone(p, 'sleeve', 'low'); same('bound');
  expect([partOf(p, 'up')!.parent, partOf(p, 'sleeve')!.skin!.bones]).toEqual(['body', ['up', 'low']]);
  const shares = sharesOf({ puppet: p, doc: compile(p) }, 'sleeve'); check(shares.length === 8 && shares.every(({ w }) => Math.abs(w[0] + w[1] - 1) < 0.01), shares);
  setShare(p, 'sleeve', 1, 0.3, shares.slice(0, 1)); expect(partOf(p, 'sleeve')!.weights).toEqual({ 1: [0.7, 0.3] });
  // a target is made where the tip is, beside the first bone of the limb
  addReach(p, 'low'); expect([partOf(p, 'low')!.ik!.part, partOf(p, 'lowTarget')!.parent]).toEqual(['lowTarget', 'body']); same('reaching');
  // names follow, and a bone that is gone takes its share along
  renamePart(p, 'up', 'upper'); expect(partOf(p, 'sleeve')!.skin!.bones).toEqual(['upper', 'low']);
  const two = duplicatePart(p, 'body')!, copy = under(p, two).find((x) => x.skin)!; check(copy.skin!.bones.every((b) => under(p, two).some((x) => x.id === b)), copy.skin); expect(says(print(p))).toBe('');
  removePart(p, 'low'); expect([partOf(p, 'sleeve')!.skin!.bones, partOf(p, 'sleeve')!.weights]).toEqual([['upper'], undefined]); expect(says(print(p))).toBe('');
  toggleBone(p, 'sleeve', 'upper'); expect(partOf(p, 'sleeve')!.skin).toBeUndefined();
});

it('binds to its own leg, not the one behind; and to that one too, wherever it is in the file', () => {
  // the far leg goes along with the body, so it waits for it; a shape on the body that bends with the far leg waits for that
  const text = (skin: string) => `puppet T 400\nfar group copy=body,y\n  b1 bone 60 at=0,-60 rot=90\nbody group\n  leg rect 30x120 r=15${skin}\n  f1 bone 60 at=0,-60 rot=90\n    f2 bone 60\n`;
  const p = read(text('')); expect(bonesIn(p, compile(p), 'leg')).toEqual(['f1', 'f2']);
  const d = compile(read(text(' skin=f1,f2,b1'))), st = start(d), xy = line(d, st, 'leg').map((q) => q[1]); check(near([Math.min(...xy), Math.max(...xy)], [-60, 60], 1), xy);
});
