import { describe, expect, it } from 'vitest';
import { fromBinary, HEADER, schemaHeader, toBinary } from './binary';
import { CHARACTERS } from './characters';
import { compile } from './compile';
import { parse } from './doc';
import { KITS } from './kits';
import { markup, set, start, tick, type Doc } from './runtime';

const check = (ok: unknown, detail?: unknown) => expect(!!ok, JSON.stringify(detail)).toBe(true);
/** as the file keeps it: colours in full, no `bone` (the Studio's own), and a missing ease is null */
const plain = (d: Doc) => {
  const hex = (c: string) => { const h = c.length < 6 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1); return `#${h.toLowerCase().replace(/^(.{6})ff$/, '$1')}`; };
  const q = structuredClone(d);
  q.cols = q.cols.map((c) => (typeof c === 'string' ? hex(c) : c.none ? c : { ...c, s: c.s!.map(hex) }));
  if (q.bg) q.bg = hex(q.bg);
  for (const p of q.parts) { delete p.bone; delete p.d; if (p.st) p.st = [p.st[0], ...p.st.slice(1).map((c) => hex(String(c)))] as typeof p.st; }
  return JSON.parse(JSON.stringify(q));
};
const run = (d: Doc) => { const st = start(d); let out = markup(d, st); for (let k = 0; k < 90; k++) { if (k === 20) for (const q of d.in) if (q.t === 't') set(d, st, q.n); tick(d, st, 1000 / 60); if (k % 15 === 0) out += markup(d, st); } return out.replace(/"#([\da-f]{3,4})"/gi, (_, h: string) => `"#${[...h].map((x) => x + x).join('').toLowerCase()}"`).replace(/ d="M[^"]*"/g, (x) => x.replace(/([MLCZ])\s*/g, '$1').replace(/\s+(?=[MLCZ"])/g, '')); };

describe('.blooby', () => {
  it.each(CHARACTERS.map((c) => [c.id, c.text]))('%s comes back the same, to the last digit', async (_, text) => {
    const d = compile(parse(text).puppet), bytes = await toBinary(d), back = await fromBinary(bytes);
    expect(plain(back)).toEqual(plain(d));
    // and draws the same
    check(run(back) === run(d), 'drawn otherwise');
    check(bytes.length < JSON.stringify(d).length / 3, [bytes.length, JSON.stringify(d).length]);
    expect(await toBinary(d)).toEqual(bytes);
  });

  it('keeps every kit, an arc out of an SVG and the pointer\'s settings', async () => {
    for (const k of Object.keys(KITS)) { const d = compile(parse(`puppet k 300\nuse ${k}`).puppet); expect(plain(await fromBinary(await toBinary(d)))).toEqual(plain(d)); }
    const d = compile(parse('puppet a 100 bg=#fff8\npointer off\nx path "M0 0A5 5 0 0 1 10 0L10 10z" fill=none line=#123,2\ny path "m0 0h10v10h-10z" fill=radial(#fff,#0000)').puppet), back = await fromBinary(await toBinary(d));
    check(back.ptr?.follow === false && back.ptr.touch === false && back.bg === '#ffffff88', back);
    check(/^M 0 0 C /.test(back.parts[0].d!), back.parts[0].d);
  });

  it('refuses what is not one, is damaged, is too new or says it is huge', async () => {
    const good = await toBinary(compile(parse('puppet a 100\nx rect 20').puppet)), bad = (f: (b: Uint8Array) => Uint8Array | void) => { const b = good.slice(); return expect(fromBinary(f(b) ?? b)).rejects; };
    await bad(() => new Uint8Array(3)).toThrow('not a .blooby');
    await bad((b) => { b[0] = 0; }).toThrow('not a .blooby');
    await bad((b) => { b[4] = 9; }).toThrow('newer');
    await bad((b) => { b[8] = 1; }).toThrow('newer');
    await bad((b) => { b[15] = 0xff; }).toThrow('too large');
    await bad((b) => { b[12]--; }).toThrow('damaged');
    await bad((b) => { b[HEADER + 6] ^= 0x55; }).toThrow('damaged');
    await bad((b) => b.slice(0, -5)).toThrow('damaged');
  });

  it('is written down for the C++ reader as it is here', async () => {
    await expect(schemaHeader()).toMatchFileSnapshot('../../../native/cpp/schema.gen.hpp');
  });
});
