import { beforeAll, describe, expect, it } from 'vitest';
import { renderAsync } from '@resvg/resvg-js';
import { go, markup, start, tick, type Doc } from '../../studio/src/puppet/runtime';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { MIXED } from './mixed';
import { docs, file, play, tool } from './tool';

/** What the C++ says to draw against the web player's own SVG, both drawn by the same rasterizer: every state, on its way in and there */
const shot = async (svg: string) => (await renderAsync(svg, { fitTo: { mode: 'width', value: 240 }, background: '#7f7f7f' })).pixels;
/** the most one colour of one pixel is off, and how many are off by more than rounding */
const apart = (a: Uint8Array, b: Uint8Array) => { let most = 0, many = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > most) most = d; if (d > 2) many++; } return { most, share: many / a.length }; };

let bin = '';
beforeAll(async () => { bin = await tool(); }, 120_000);

const compare = async (name: string, d: Doc) => {
  const states = d.layers.flatMap((l) => l.states.map((s) => s.n)), script: string[] = [], want: string[] = [], where: string[] = [], st = start(d);
  for (const s of states.length ? states : ['']) {
    if (s) { script.push(`go ${s}`); go(d, st, s); }
    for (const [ms, times] of [[1000 / 60, 7], [1000 / 60, 50]]) { for (let k = 0; k < times; k++) { script.push(`tick ${ms}`); tick(d, st, ms); } script.push('svg'); want.push(markup(d, st)); where.push(`${name} ${s} +${times}`); }
  }
  const got = play(bin, await file(`px-${name}`, d), script).filter((x) => typeof x === 'string') as string[];
  expect(got.length).toBe(want.length);
  const off = (await Promise.all(got.map(async (g, i) => ({ at: where[i], ...apart(await shot(g), await shot(want[i])) })))).filter((x) => x.share > 0.00002 || x.most > 40);
  expect(off.sort((a, b) => b.share - a.share).slice(0, 5), `${off.length} of ${got.length}`).toEqual([]);
};

describe('the same picture as on the web', () => {
  it.concurrent.each(Object.keys(docs))('%s', (id) => compare(id, docs[id]));
  it('blends, masks, cuts, stickers and gradients in one another', () => compare('mixed', compile(parse(MIXED).puppet)));
});
