import { beforeAll, describe, expect, it } from 'vitest';
import { start, tick, type Doc } from '../../studio/src/puppet/runtime';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { file, play, tool } from './tool';

/** What a view asks of it, through the one door: the lines of `setup`, `call`, the clock and a finger */
const made = parse(`puppet t 200x100
colors skin=#ff8800
body rect 80x80 fill=skin tap=poke look=4,4
knob ellipse 30x30 at=60,0 fill=#00aaff grab=40

input busy off
input mood calm|glad
input level 0..10 start=2
input poke trigger
input hover off
input press off

clip spin 400 loop
  body.rot=0@0,360@400/linear
clip hop 300
  body.y=0@0,-20@150,0@300

state idle
state work play=spin
state jump play=hop emit=landed
on busy in idle -> work
on !busy in work -> idle
on poke in idle -> jump
on done in jump -> idle
`);
const d: Doc = compile(made.puppet);

let bin = '', path = '';
beforeAll(async () => { bin = await tool(); path = await file('player', d); }, 120_000);
const ask = (...script: string[]) => play(bin, path, script);
const frames = (from: number, ms: number) => Array.from({ length: Math.round(ms / 10) }, (_, k) => `frame ${from + (k + 1) * 10}`);
const quiet = (l: unknown[]) => l.filter((x) => typeof x !== 'boolean');

describe('the player', () => {
  it('has a character that means what it says', () => expect(made.problems).toEqual([]));
  it('starts as it is told, and does only what is new when told again', () => {
    expect(quiet(ask('setup state||work|0|0', 'state', 'told'))).toEqual(['work', []]);
    expect(quiet(ask('setup number|busy||1|0', ...frames(0, 100), 'state', 'told'))).toEqual(['work', ['state:work:main']]);
    // the same lines again do nothing; one that has gone changes nothing; a new one is done
    expect(quiet(ask('setup number|level||3|0', 'setup number|level||3|0;number|busy||1|0', 'state', 'setup number|level||3|0', 'state', 'told'))).toEqual(['work', 'work', ['state:work:main']]);
    expect(quiet(ask('setup state||idle|0|0', 'setup state||work|0|0', 'state'))).toEqual(['work']);
  });

  it('says no to what is not there', () => {
    expect(ask('setup', 'call number|nope||1|0', 'call text|mood|sad|0|0', 'call text|mood|glad|0|0', 'call go||nowhere|-1|0', 'call go||work|-1|0', 'call color|skin|#123456|0|0', 'call color|skin|red|0|0', 'call color|hair|#fff|0|0', 'call dance||||', 'call number|poke||1|0')).toEqual([false, false, true, false, true, true, false, false, false, true]);
  });

  it('mixes between states, and does not jump', () => {
    // half way through a mix the body is part of the way there, never at either end
    const at = (l: unknown[]) => (l.filter((x) => (x as { parts?: unknown })?.parts) as { parts: { m: number[] }[] }[]).map((x) => x.parts[0].m[5]);
    const ys = at(ask('setup', 'call go||jump|400|0', ...frames(0, 150).flatMap((f) => [f, 'dump'])));
    ys.slice(1).forEach((y, k) => expect(Math.abs(y - ys[k])).toBeLessThan(4));
    expect(Math.min(...ys)).toBeLessThan(49);
    expect(quiet(ask('setup', 'call go||work|0|0', 'frame 10', 'told'))).toEqual([['state:work:main']]);
  });

  it('seeks to the same moment as the web player, and stays there', () => {
    const st = start(d, { state: 'work' });
    for (let t = 0; t < 130 - 1e-6;) { const s = Math.min(1000 / 60, 130 - t); tick(d, st, s); t += s; }
    tick(d, st, 0);
    const [ok, x, still, , y] = ask('setup', 'call seek||work|130|0', 'dump', 'running', 'frame 900', 'dump').slice(0) as [boolean, { parts: { m: number[] }[] }, boolean, boolean, { parts: { m: number[] }[] }];
    expect(ok).toBe(true); expect(still).toBe(false);
    x.parts[0].m.forEach((v, k) => expect(v).toBeCloseTo(st.m[0][k], 9));
    expect(y.parts).toEqual(x.parts);
    expect((ask('setup', 'call progress||work|0.325|0', 'dump')[1] as typeof x).parts).toEqual(x.parts);
  });

  it('plays, pauses, stops, and goes at its own speed', () => {
    expect(ask('setup playing|||0|0', 'running', 'call play||||', 'running', 'call pause||||', 'running', 'call stop||||', 'running', 'state')).toEqual([false, true, true, true, false, true, false, 'idle']);
    const t = (l: unknown[]) => (l.at(-1) as { t: number }).t;
    expect(t(ask('setup speed|||2|0', ...frames(0, 200), 'dump'))).toBeCloseTo(2 * (16 + 190), 6);
    expect(t(ask('setup speed|||0|0', ...frames(0, 200), 'dump'))).toBe(0);
    // a long wait is not made up for, and one off screen is none at all
    expect(t(ask('setup', 'frame 10', 'frame 9000', 'dump'))).toBeCloseTo(66, 6);
    // as many frames as it was allowed
    expect(ask('setup fps|||30|0', ...Array.from({ length: 24 }, (_, k) => `frame ${((k + 1) * 1000) / 120}`)).filter((x) => x === true).length).toBeLessThanOrEqual(7);
  });

  it('tells when a round is over, goes round once, or on and on', () => {
    const told = (l: unknown[]) => (l.filter((x) => Array.isArray(x)) as string[][]).flat();
    expect(told(ask('setup state||work|0|0', ...frames(0, 900), 'told'))).toEqual(['loop:work:1', 'loop:work:2']);
    expect(told(ask('setup state||work|0|0;loop|||1|0', ...frames(0, 1500), 'told'))).toEqual(['complete:work']);
    // what goes through once and has nowhere to go is played again only when it was asked to
    const hop = 'setup state||jump|0|0';
    expect(told(ask(`${hop};loop|||0|0`, ...frames(0, 700), 'told')).filter((x) => x !== 'event:landed')).toEqual(['loop:jump:1', 'loop:jump:2']);
    expect(told(ask(hop, ...frames(0, 700), 'told'))).toEqual(['complete:jump']);
    // and once asked to it is told what it did on the way
    expect(told(ask('setup', 'call number|poke||1|0', ...frames(0, 600), 'told'))).toEqual(['state:jump:main', 'event:landed', 'complete:jump', 'state:idle:main']);
  });

  /** What it told of its rounds, and where its first two parts are: how far the body is turned, and how high */
  const told = (l: unknown[]) => (l.filter((x) => Array.isArray(x)) as string[][]).flat().filter((x) => typeof x === 'string' && x !== 'event:landed');
  const turned = (l: unknown[]) => (l.filter((x) => (x as { parts?: unknown })?.parts) as { parts: { m: number[] }[] }[]).map((x) => { const [a, b] = x.parts[0].m, deg = (Math.atan2(b, a) * 180) / Math.PI; return (Math.round(deg * 10) / 10 + 360) % 360; });
  const high = (l: unknown[]) => (l.filter((x) => (x as { parts?: unknown })?.parts) as { parts: { m: number[] }[] }[]).map((x) => Math.round(x.parts[0].m[5] * 100) / 100);

  it('goes round as often as it was asked to, then is at the end', () => {
    // 'spin' turns once in 400 ms; the clock below runs from 16 on
    expect(told(ask('setup state||work|0|0;loop|||3|0', ...frames(0, 2500), 'told'))).toEqual(['loop:work:1', 'loop:work:2', 'complete:work']);
    expect(told(ask('setup state||jump|0|0;loop|||2|0', ...frames(0, 2500), 'told'))).toEqual(['loop:jump:1', 'complete:jump']);
    // told to go on after that, it does; and `play` begins it again
    expect(told(ask('setup state||work|0|0;loop|||1|0', ...frames(0, 600), 'setup state||work|0|0;loop|||0|0', ...frames(600, 900), 'told')).slice(0, 2)).toEqual(['complete:work', 'loop:work:2']);
    expect(told(ask('setup state||work|0|0;loop|||1|0', ...frames(0, 600), 'call play||||', ...frames(600, 600), 'told'))).toEqual(['complete:work', 'play:work', 'complete:work']);
  });

  it('plays backwards, there and back, and only a part', () => {
    const at = (setup: string, ms: number) => turned(ask(`setup state||work|0|0;${setup}`, ...frames(0, ms), 'dump'))[0];
    // frame 10 is the first and is worth 16, so after `ms` it has been going for ms + 6
    expect(at('speed|||1|0', 94)).toBeCloseTo(86.4, 0);
    expect(at('mode||reverse|0|0', 100)).toBeCloseTo(360 - 0.9 * 106, 0);
    expect(at('speed|||-1|0', 100)).toBeCloseTo(360 - 0.9 * 106, 0);
    expect(at('mode||reverse|0|0;speed|||-1|0', 100)).toBeCloseTo(0.9 * 106, 0);
    expect(at('mode||bounce|0|0', 500)).toBeCloseTo(0.9 * (800 - 506), 0);
    expect(at('mode||reverse-bounce|0|0', 500)).toBeCloseTo(0.9 * 106, 0);
    expect(at('segment||work|100|200', 150)).toBeCloseTo(0.9 * 156, 0);
    // round the part again, and at its end when it is done
    expect(at('segment||work|100|200;loop|||2|0', 900)).toBeCloseTo(180, 0);
    expect(at('segment||work|100|200;mode||reverse|0|0;loop|||1|0', 900)).toBeCloseTo(90, 0);
    // it is that of the state it names, and no other's
    expect(at('segment||jump|100|200', 200)).toBeCloseTo(0.9 * 206, 0);
    expect(told(ask('setup state||work|0|0;segment|||100|200;loop|||2|0', ...frames(0, 900), 'told'))).toEqual(['loop:work:1', 'complete:work']);
    // from there to there, once asked; and what makes no sense is said no to
    const l = ask('setup', 'call play||work|200|300', 'dump', 'call play||nowhere|1|2', 'call segment|||9|3', 'call mode||sideways|0|0', 'call loop|||NaN|0');
    expect(l.filter((x) => typeof x === 'boolean')).toEqual([true, false, false, false, false]); expect(turned(l)[0]).toBeCloseTo(180, 0);
    // turned round on the way it goes back from where it is
    const [a, b] = turned(ask('setup state||work|0|0', ...frames(0, 200), 'dump', 'call mode||reverse|0|0', ...frames(200, 50), 'dump'));
    expect(a - b).toBeCloseTo(45, 0);
  });

  it('comes to the same moment whichever way it plays', () => {
    const [plain] = high(ask('setup', 'call seek||jump|70|0', 'dump')), [back] = high(ask('setup mode||reverse|0|0;segment||jump|50|200', 'call seek||jump|70|0', 'dump'));
    expect(back).toBe(plain); expect(plain).toBeLessThan(49);
    // a prop that says how far, for a slider: without a state it is the one it is in
    expect(high(ask('setup state||jump|0|0;progress|||0.5|0', ...frames(0, 100), 'dump'))[0]).toBeCloseTo(high(ask('setup', 'call seek||jump|150|0', 'dump'))[0], 5);
    // and once nobody says it any more it plays on
    expect(ask('setup state||jump|0|0;progress|||0.5|0', 'running', 'setup state||jump|0|0', 'running')).toEqual([false, true]);
  });

  it('takes as long over a change of state as it is told', () => {
    const after = (mix: string) => high(ask(`setup${mix}`, 'call seek||jump|150|0', 'call play||||', 'call go||idle|-1|0', 'frame 10', 'dump'))[0];
    expect(after(' mix|||0|0')).toBeCloseTo(50, 1);
    expect(after(' mix|||2000|0')).toBeLessThan(31);
    expect(after(' mix|||2000|0')).toBeLessThan(after(''));
  });

  it('says that it plays, stands still, was interrupted, and where it is', () => {
    expect(told(ask('setup', 'call pause||||', 'call pause||||', 'call play||||', 'call stop||||', 'told'))).toEqual(['pause:idle', 'play:idle', 'stop:idle']);
    expect(told(ask('setup state||jump|0|0', ...frames(0, 100), 'call go||work|-1|0', ...frames(100, 100), 'told'))).toEqual(['cancel:jump', 'state:work:main']);
    expect(told(ask('setup state||jump|0|0', ...frames(0, 400), 'call go||work|-1|0', 'told'))).toEqual(['complete:jump', 'state:work:main']);
    const where = (ask('setup state||work|0|0;tell|progress||1|0', 'frame 10', 'frame 94', 'told').at(-1) as string[]).map((x) => x.split(/[:|]/));
    expect(where).toEqual([['progress', 'work', '16', '0.04'], ['progress', 'work', '66', '0.165']]);
    expect(told(ask('setup state||work|0|0', 'frame 10', 'told'))).toEqual([]);
  });

  it('is as it was made again once nobody says otherwise', () => {
    const all = 'setup speed|||3|0;loop|||1|0;fit||cover|0|0;color|skin|#000000|0|0;playing|||0|0;mode||reverse|0|0;pointer|follow||0|0', l = ask(all, 'size 400 400', 'setup', 'size 400 401', 'running', 'dump');
    expect((l[0] as number[])[0]).toBe(4); expect((l[1] as number[])[0]).toBe(2); expect(l[2]).toBe(true);
    expect((l[3] as { parts: { f: number[] }[] }).parts[0].f).toEqual([255, 136, 0, 1]);
  });

  it('takes a finger: taps, drags, presses, looks', () => {
    // the view is twice as wide as high, like the character; the body is in the middle
    expect(quiet(ask('size 400 200', 'setup', 'down 200 100', 'frame 10', 'up', 'told', 'state')).slice(-2)).toEqual([['tap:body', 'state:jump:main', 'event:landed'], 'jump']);
    // it holds on to a part that can be dragged, and to nothing else: that would be a scroll
    expect(ask('size 400 200', 'setup', 'down 320 100', 'up', 'down 200 100', 'up', 'down 10 10').slice(1)).toEqual([true, false, false]);
    const last = ask('size 400 200', 'setup', 'down 320 100', 'move 360 100', ...frames(0, 300), 'dump').at(-1) as { parts: { m: number[] }[]; inp: number[]; raw: number[] };
    expect(last.parts[1].m[4]).toBeGreaterThan(d.w / 2 + 60 + 10);
    expect(last.raw[d.in.findIndex((i) => i.n === 'press')]).toBe(1);
    const none = ask('size 400 200', 'setup pointer|touch||0|0;pointer|follow||0|0', 'down 200 100', 'told', 'dump').at(-1) as typeof last;
    expect(none.raw.slice(0, 2)).toEqual([0, 0]); expect(none.raw[d.in.findIndex((i) => i.n === 'press')]).toBe(0);
    const looks = ask('size 400 200', 'setup', 'move 400 0', 'dump').at(-1) as typeof last;
    expect(looks.raw[0]).toBeGreaterThan(0.3); expect(looks.raw[1]).toBeLessThan(-0.1);
  });

  it('fits', () => {
    expect(ask('size 400 400')).toEqual([[2, 0, 0, 2, 0, 100]]);
    expect(ask('setup fit||cover|0|0', 'size 400 400')).toEqual([[4, 0, 0, 4, -200, 0]]);
    expect(ask('setup fit||fill|0|0', 'size 400 400')).toEqual([[2, 0, 0, 4, 0, 0]]);
  });

  it('says how far it reaches out of its box, unless that is to be hidden', () => {
    const [box, , , up] = ask('reach', 'setup', 'call go||jump|0|0', 'frame 16', 'frame 60', 'frame 100', 'frame 140', 'frame 160', 'reach').filter(Array.isArray).map((x) => x as number[]).flatMap((x) => [x, 0, 0]) as number[][];
    expect(box).toEqual([0, 0, 200, 100]); expect(up[1]).toBeLessThan(-5); expect(up[3]).toBeGreaterThan(105);
    expect(ask('setup overflow||hidden|0|0', 'call go||jump|0|0', 'frame 16', 'frame 60', 'frame 140', 'frame 160', 'reach').at(-1)).toEqual([0, 0, 200, 100]);
  });

  it('with less motion shows where things end, and not the way there', () => {
    expect(quiet(ask('still 1', 'setup', 'running', 'call number|busy||1|0', 'state', 'told'))).toEqual(['work', ['state:work:main']]);
    expect(ask('still 1', 'setup', 'running')).toEqual([false]);
    expect(ask('still 1', 'setup motion||always|0|0', 'running')).toEqual([true]);
    expect(ask('setup motion||never|0|0', 'running')).toEqual([false]);
    // whoever waits for the end is told of it, and once
    expect(told(ask('still 1', 'setup state||jump|0|0', 'told', 'frame 10', 'frame 20', 'told'))).toEqual(['complete:jump']);
    expect(told(ask('still 1', 'setup', 'call number|poke||1|0', 'told'))).toEqual(['state:jump:main', 'complete:jump', 'state:idle:main']);
  });

  it('has nothing new to draw when nothing moved', () => {
    expect(ask('setup playing|||0|0', 'frame 10', 'frame 20', 'call color|skin|#000|0|0', 'frame 30', 'frame 40')).toEqual([true, false, true, true, false]);
  });
});
