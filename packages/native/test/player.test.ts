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
    expect(told(ask('setup state||work|0|0;loop|||0|0', ...frames(0, 1500), 'told'))).toEqual(['complete:work']);
    // what goes through once and has nowhere to go is played again only when it was asked to
    const hop = 'setup state||jump|0|0';
    expect(told(ask(`${hop};loop|||1|0`, ...frames(0, 700), 'told')).filter((x) => x.startsWith('complete')).length).toBe(2);
    expect(told(ask(hop, ...frames(0, 700), 'told'))).toEqual(['complete:jump']);
    // and once asked to it is told what it did on the way
    expect(told(ask('setup', 'call number|poke||1|0', ...frames(0, 600), 'told'))).toEqual(['state:jump:main', 'event:landed', 'complete:jump', 'state:idle:main']);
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
  });

  it('has nothing new to draw when nothing moved', () => {
    expect(ask('setup playing|||0|0', 'frame 10', 'frame 20', 'call color|skin|#000|0|0', 'frame 30', 'frame 40')).toEqual([true, false, true, true, false]);
  });
});
