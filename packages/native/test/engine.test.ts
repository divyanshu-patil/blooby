import { beforeAll, describe, expect, it } from 'vitest';
import { go, hit, markup, point, recolor, set, settle, start, tick, type Doc, type St } from '../../studio/src/puppet/runtime';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { KITS } from '../../studio/src/puppet/kits';
import { docs, file, play, tool } from './tool';

/**
 * The C++ against runtime.js, which is what the web runs: the same things done to both, and everything that is drawn has to be
 * the same number. Not near: the same, as the browser is given it.
 */
const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000, r4 = (v: number) => Math.round(v * 1e4) / 1e4;
type Dump = { t: number; blink: number; seed: number; inp: number[]; raw: number[]; P: number[]; order: number[]; states: number[]; parts: { m: number[]; o: number; a: number; R: number; f: number[] | number | null; l: number[] | number | null; d: number[][]; k: [number[], number] | null; box: number[] | null }[] };

const colour = (c: number[] | number | null, none: string | null) => (c === null ? none : typeof c === 'number' ? `url(#${c})` : c[3] < 1 ? `rgba(${c.join(',')})` : `rgb(${c.slice(0, 3).join(',')})`);
const line = (subs: number[][]) => subs.map((s) => s.slice(1).map((v, i) => (i % 2 ? ' ' : i === 0 ? 'M' : i % 6 === 2 ? 'C' : ' ') + v).join('') + (s[0] ? 'Z' : '')).join('');

/** what each says is on the screen */
const web = (d: Doc, st: St) => ({
  order: [...st.order], states: st.L.map((l) => l.s), seed: st.seed,
  parts: d.parts.map((q, i) => ({ m: st.m[i].map((v, k) => (k < 4 ? r4(v) : r2(v))), o: r3(st.o[i]), a: r3(st.a[i]), f: st.f[i], l: st.l[i], d: q.d === undefined ? st.d[i] : '', k: st.k[i] && [st.k[i]![0], r3(st.k[i]![1])] })),
});
const native = (d: Doc, x: Dump) => ({
  order: x.order, states: x.states, seed: x.seed,
  parts: d.parts.map((q, i) => { const p = x.parts[i]; return { m: p.m.map((v, k) => (k < 4 ? r4(v) : r2(v))), o: r3(p.o), a: r3(p.a), f: colour(p.f, q.f ? 'none' : null), l: colour(p.l, q.l ? 'none' : null), d: line(p.d), k: p.k && [p.k[0], r3(p.k[1])] }; }),
});

/** Does a long and lively script to both, looking every few frames */
function pair(d: Doc, seed: number, frames: number) {
  let n = seed;
  const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
  const st = start(d), script: string[] = [], said: unknown[] = [], states = d.layers.flatMap((l) => l.states.map((s) => s.n)), look = () => { said.push(web(d, st), st.events.splice(0)); script.push('dump', 'events'); };
  look();
  for (let k = 0; k < frames; k++) {
    const what = rnd();
    if (what < 0.03 && states.length) { const s = pick(states); script.push(`go ${s}`); said.push(go(d, st, s)); }
    else if (what < 0.1 && d.in.length > 4) {
      const q = pick(d.in.slice(4));
      if (q.t === 't') { script.push(`set ${q.n} 1`); said.push(set(d, st, q.n, true)); } else if (q.t === 'c') { const v = pick(q.o!); script.push(`say ${q.n} ${v}`); said.push(set(d, st, q.n, v)); } else { const v = q.t === 'b' ? Math.round(rnd()) : q.a + (q.b - q.a) * rnd(); script.push(`set ${q.n} ${v}`); said.push(set(d, st, q.n, v)); }
    } else if (what < 0.15) { const p = [rnd() * 600 - 300, rnd() * 600 - 300]; script.push(`look ${p.join(' ')} 300 360`); point(d, st, p[0], p[1], 300, 360); }
    else if (what < 0.18) { const p = [rnd() * d.w, rnd() * d.h]; script.push(`hit ${p.join(' ')}`); said.push((['tap', 'grab', 'id'] as const).map((key) => hit(d, st, p[0], p[1], key as 'tap'))); }
    else if (what < 0.2) { const g = d.parts.findIndex((q) => q.grab); if (g >= 0) { const p = [rnd() * 80 - 40, rnd() * 80 - 40]; script.push(`drag ${g} ${p.join(' ')}`); st.drag = { p: g, x: p[0], y: p[1] }; } }
    else if (what < 0.23) { script.push('drop'); st.drag = null; }
    else if (what < 0.24) { const c = Object.keys(d.names); if (c.length) { const name = pick(c); script.push(`color ${name} #12ab9f`, 'tick 0'); said.push(recolor(d, st, name, '#12ab9f')); tick(d, st, 0); } }
    const ms = pick([1000 / 120, 1000 / 60, 1000 / 60, 1000 / 30, 50, 3.3]);
    script.push(`tick ${ms}`); tick(d, st, ms);
    if (k % 7 === 0) look();
  }
  script.push('settle'); settle(d, st); look();
  return { script, said };
}

let bin = '';
beforeAll(async () => { bin = await tool(); }, 120_000);

const same = (d: Doc, got: unknown[], want: unknown[]) => {
  expect(got.length).toBe(want.length);
  got.forEach((g, i) => { const x = g as Dump; expect(x?.parts ? native(d, x) : Array.isArray(g) && (g as unknown[][]).some((e) => e[0] === 'state' || e[0] === 'emit') ? g : g, `answer ${i}`).toEqual(want[i]); });
};

describe('the same numbers as on the web', () => {
  it.each(Object.keys(docs))('%s', async (id) => {
    const d = docs[id], path = await file(id, d);
    for (const seed of [1, 2]) { const { script, said } = pair(d, seed, 600); same(d, play(bin, path, script), said); }
  });
  it('every kit', async () => {
    for (const k of Object.keys(KITS)) { const d = compile(parse(`puppet k 300\nuse ${k}`).puppet), { script, said } = pair(d, 3, 200); same(d, play(bin, await file(`kit-${k}`, d), script), said); }
  });
});
