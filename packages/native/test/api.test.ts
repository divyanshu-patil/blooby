import { beforeAll, describe, expect, it } from 'vitest';
import { Controller, readInfo, setupOf, type Ask, type BloobyProps } from '../src/api';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { file, play, tool } from './tool';

/** The half in TypeScript, held to the half in C++: what one writes the other reads */
const made = parse(`puppet t 200x100
colors skin=#ff8800
body rect 80x80 fill=skin look=4,4

input busy off
input mood calm|glad
input level 0..10 start=2
input poke trigger
input tilt xy

clip spin 400 loop
  body.rot=0@0,360@400/linear
clip hop 300
  body.y=0@0,-20@150,0@300

state idle
state work play=spin
state jump play=hop
on busy in idle -> work
on poke in idle -> jump
`);

let bin = '', path = '';
beforeAll(async () => { bin = await tool(); path = await file('api', compile(made.puppet)); }, 120_000);
const plain = (s: string) => s.replaceAll('\u001f', '|').replaceAll('\u001e', ';');
const lines = (s: string) => s.replaceAll('|', '\u001f').replaceAll(';', '\u001e');
const ask = (...script: string[]) => play(bin, path, script);

describe('the api', () => {
  it('has a character that means what it says', () => expect(made.problems).toEqual([]));

  it('says the props so that the engine does them', () => {
    const p: BloobyProps = { state: 'work', speed: 2, loop: false, mode: 'bounce', segment: [100, 300], mix: 250, onProgress: () => {}, maxFps: 30, fit: 'cover', overflow: 'hidden', motion: 'always', background: 'none', playing: true, colors: { skin: '#123456' }, inputs: { mood: 'glad', level: 7, busy: false, tilt: [0.5, -1] }, pointer: { follow: false, smooth: 0.2 } };
    const each = plain(setupOf(p)).split(';');
    expect(each.length).toBe(20);
    expect(ask('setup', ...each.map((l) => `call ${l}`))).toEqual(each.map(() => true));
    expect(ask(`setup ${each.join(';')}`, 'state')).toEqual(['work']);
    expect(setupOf({})).toBe('');
    // round and round, once, or so many times
    expect(([true, false, 3, 0, Infinity] as const).map((loop) => plain(setupOf({ loop })))).toEqual(['loop|||0|0', 'loop|||1|0', 'loop|||3|0', 'loop|||1|0', 'loop|||0|0']);
    // `autoPlay` is how it begins, `playing` is what goes
    expect([setupOf({ autoPlay: false }), setupOf({ autoPlay: false, playing: true }), setupOf({ state: 'jump', progress: 0.5 })].map(plain)).toEqual(['playing|||0|0', 'playing|||1|0', 'state||jump|0|0;progress|||0.5|0']);
    // nothing in a name can start a line of its own
    expect(setupOf({ colors: { 'a\u001eb': 'c\u001fd' } }).split('\u001e').length).toBe(1);
  });

  it('reads what the engine says of a character', () => {
    const info = readInfo(lines(ask('about')[0] as string));
    expect([info.name, info.width, info.height, info.colors]).toEqual(['t', 200, 100, ['skin']]);
    expect(info.states).toEqual([{ name: 'idle', layer: 'main', ms: 0, loops: true }, { name: 'work', layer: 'main', ms: 400, loops: true }, { name: 'jump', layer: 'main', ms: 300, loops: false }]);
    const of = (n: string) => info.inputs.find((i) => i.name === n)!;
    expect(of('mood')).toMatchObject({ type: 'choice', options: ['calm', 'glad'] });
    expect(of('level')).toMatchObject({ type: 'number', min: 0, max: 10 });
    expect([of('busy').type, of('poke').type]).toEqual(['boolean', 'trigger']);
  });

  it('keeps what is asked until it is loaded, then says no to what is not there', () => {
    const sent: Ask[] = [], heard: string[] = [];
    const c = new Controller((...a) => { sent.push(a); });
    expect([c.set('poke'), c.go('jump', 300), sent.length, c.info]).toEqual([true, true, 0, null]);
    c.told('load', 't', lines(ask('about')[0] as string), { onLoad: (i) => heard.push(i.name) });
    expect(sent).toEqual([['number', 'poke', '', 1, 0], ['go', '', 'jump', 300, 0]]);
    expect([c.set('nope', 1), c.set('mood', 'sad'), c.go('nowhere'), c.seek(10, 'nowhere'), c.color('hair', '#fff')]).toEqual([false, false, false, false, false]);
    expect(sent.length).toBe(2);
    expect(c.playing).toBe(true);
    expect([c.set('mood', 'glad'), c.set('tilt', [1, 0]), c.go('work'), c.seek(100), c.progress(0.5, 'work'), c.color('skin', '#fff')].every(Boolean)).toBe(true);
    c.play(); c.play(50); c.play(50, 200); c.pause(); c.stop(); c.speed(2); c.pointer(false);
    // every one of them is something the engine knows
    expect(ask('setup', ...sent.map((a) => `call ${a.join('|')}`))).toEqual(sent.map(() => true));
  });

  it('passes on what it is told, to whoever listens', () => {
    const heard: unknown[] = [];
    const c = new Controller(() => {}), to: BloobyProps = { onError: (e) => heard.push(e), onState: (...a) => heard.push(a), onEvent: (...a) => heard.push(a), onTap: (...a) => heard.push(a), onLoop: (...a) => heard.push(a), onComplete: (...a) => heard.push(a), onInterrupt: (...a) => heard.push(a), onPlay: () => heard.push(c.playing), onPause: () => heard.push(c.playing), onStop: () => heard.push(c.playing), onProgress: (at) => heard.push(at) };
    c.told('load', 't', lines(ask('about')[0] as string), to);
    expect(c.state).toBe('idle');
    for (const t of [['error', 'damaged', 'why'], ['state', 'work', 'main'], ['event', 'landed', ''], ['tap', 'body', ''], ['loop', 'work', '2'], ['complete', 'jump', ''], ['cancel', 'jump', ''], ['pause', 'jump', ''], ['play', 'jump', ''], ['stop', 'jump', ''], ['progress', 'work', '100\u001f0.25']]) c.told(t[0], t[1], t[2], to);
    expect(heard).toEqual([{ code: 'damaged', message: 'why' }, ['work', 'main'], ['landed'], ['body'], ['work', 2], ['jump'], ['jump'], false, true, false, { state: 'work', ms: 100, progress: 0.25 }]);
    expect(c.state).toBe('work');
    c.told('state', 'work', 'main', {});   // nobody listening is fine
  });
});
