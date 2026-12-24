import { crc32 } from '../export/zip';
import type { Doc, DocNode } from './runtime';
import { cubics } from './shape';

/**
 * The compiled character as a `.blooby` file: what the native players (packages/native) load.
 *
 * Twenty bytes of header, then the `Doc` as deflated records. Every number comes back as the very
 * same double, so a phone starts from exactly what the web player starts from. This table IS the
 * format: the TypeScript writer and reader are made from it, and `schema.gen.hpp`, which the C++
 * reader is written against, is printed from it (`binary.test.ts`, `-u` after a change).
 *
 * A field is its number, its length and its bytes, so a reader passes over one it does not know.
 * Never give an old number to something else. What an old reader must not pass over sets a bit in
 * NEEDS, and that reader then says the file is too new instead of drawing it wrong.
 */

export const MAGIC = 'BLBY', VERSION = 1, HEADER = 20;
/** what a reader has to know to play the file. None yet: version 1 readers know all there is */
export const NEEDS: Record<string, number> = {};
export const LIMITS = { bytes: 16 * 1024 * 1024, parts: 4096, points: 1_000_000, depth: 64 };

// ---------------------------------------------------------------------------
// bytes

class Out {
  b = new Uint8Array(4096); n = 0;
  byte(v: number) { if (this.n === this.b.length) { const b = new Uint8Array(this.n * 2); b.set(this.b); this.b = b; } this.b[this.n++] = v; }
  /** seven bits at a time, the low ones first */
  uint(v: number) { while (v > 127) { this.byte((v % 128) | 128); v = Math.floor(v / 128); } this.byte(v); }
  raw(b: Uint8Array) { for (const v of b) this.byte(v); }
  get done() { return this.b.slice(0, this.n); }
}
class In {
  n = 0; b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  byte() { if (this.n >= this.b.length) throw new Error('The file ends too soon.'); return this.b[this.n++]; }
  uint() { let v = 0, k = 1; for (let i = 0; i < 8; i++) { const c = this.byte(); v += (c & 127) * k; if (c < 128) return v; k *= 128; } throw new Error('A number in the file is too long.'); }
}
interface Codec<T> { w(o: Out, v: T): void; r(i: In): T }

const zig = (v: number) => (v < 0 ? -2 * v - 1 : 2 * v), zag = (v: number) => (v % 2 ? -(v + 1) / 2 : v / 2);
const int: Codec<number> = { w: (o, v) => o.uint(zig(v)), r: (i) => zag(i.uint()) };
const f64 = new DataView(new ArrayBuffer(8));
const BIG = 2 ** 40;
/** The low two bits say how it is kept: whole, in hundredths, in hundred-thousandths, or as the eight bytes it is. Always the same double again. */
const num: Codec<number> = {
  w(o, v) {
    if (!Number.isFinite(v)) throw new Error(`${v} is not a number that can be kept.`);
    for (const [tag, k] of [[0, 1], [1, 100], [2, 1e5]]) { const n = Math.round(v * k); if (n / k === v && Math.abs(n) < BIG) return o.uint(zig(n || 0) * 4 + tag); }
    o.uint(3); f64.setFloat64(0, v, true); for (let k = 0; k < 8; k++) o.byte(f64.getUint8(k));
  },
  r(i) {
    const v = i.uint(), tag = v % 4;
    if (tag < 3) return zag(Math.floor(v / 4)) / [1, 100, 1e5][tag];
    for (let k = 0; k < 8; k++) f64.setUint8(k, i.byte());
    return f64.getFloat64(0, true);
  },
};
const str: Codec<string> = { w: (o, v) => { const b = new TextEncoder().encode(v); o.uint(b.length); o.raw(b); }, r: (i) => { const n = i.uint(), b = i.b.subarray(i.n, i.n + n); if (b.length < n) throw new Error('The file ends too soon.'); i.n += n; return new TextDecoder().decode(b); } };
const list = <T>(c: Codec<T>): Codec<T[]> => ({ w: (o, v) => { o.uint(v.length); for (const x of v) c.w(o, x); }, r: (i) => Array.from({ length: Math.min(i.uint(), LIMITS.points) }, () => c.r(i)) });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const tuple = (...c: Codec<Any>[]): Codec<Any[]> => ({ w: (o, v) => c.forEach((x, k) => x.w(o, v[k])), r: (i) => c.map((x) => x.r(i)) });
const nums = list(num), ints = list(int);
/** true when it is there at all */
const flag: Codec<1> = { w: () => {}, r: () => 1 };
const oneOf = (names: readonly string[]): Codec<string> => ({ w: (o, v) => { const k = names.indexOf(v); if (k < 0) throw new Error(`"${v}" cannot be kept in a .blooby file.`); o.uint(k); }, r: (i) => names[i.uint()] });

/** x and y by turns, in hundredths and each from the one two before it; or as they are, when hundredths would lose something */
const points: Codec<number[]> = {
  w(o, v) {
    const c = v.map((x) => Math.round(x * 100)), fine = c.every((x, k) => x / 100 === v[k]);
    o.uint(v.length * 2 + (fine ? 0 : 1));
    if (fine) c.forEach((x, k) => int.w(o, x - (k > 1 ? c[k - 2] : 0))); else for (const x of v) num.w(o, x);
  },
  r(i) {
    const n = i.uint(), many = Math.min(Math.floor(n / 2), LIMITS.points), out: number[] = [];
    if (n % 2) return Array.from({ length: many }, () => num.r(i));
    for (let k = 0; k < many; k++) out.push(int.r(i) + (k > 1 ? out[k - 2] : 0));
    return out.map((x) => x / 100);
  },
};
/** `[closed, x, y, c1x, …]` */
const outline: Codec<number[]> = { w: (o, s) => { o.uint(s[0]); points.w(o, s.slice(1)); }, r: (i) => [i.uint(), ...points.r(i)] };
const outlines = list(outline);

const VERBS = 'MLCZ', TAKES = [2, 2, 6, 0];
/** Path data. Its lines stay lines; what is neither line nor curve (an arc out of someone's SVG) becomes curves here, once, for every phone alike. */
const path: Codec<string> = {
  w(o, d) {
    const plain = /^[MLCZ\d\s.,-]*$/.test(d) ? d : cubics(d).map((s) => { let t = ''; for (let k = 1; k < s.length; k += 2) t += `${k === 1 ? 'M' : k % 6 === 3 ? 'C' : ' '}${s[k]} ${s[k + 1]}`; return s[0] ? `${t}Z` : t; }).join('');
    const verbs: number[] = [], xy: number[] = [];
    for (const [, c, rest] of plain.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const k = VERBS.indexOf(c), n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
      if (!TAKES[k]) { verbs.push(k); continue; }
      if (n.length % TAKES[k]) throw new Error('A path in this character is cut short.');
      // more pairs after an M are lines
      for (let j = 0; j < n.length; j += TAKES[k]) { verbs.push(k === 0 && j ? 1 : k); xy.push(...n.slice(j, j + TAKES[k])); }
    }
    o.uint(verbs.length); for (const v of verbs) o.byte(v); points.w(o, xy);
  },
  r(i) {
    const verbs = Array.from({ length: Math.min(i.uint(), LIMITS.points) }, () => i.byte()), xy = points.r(i);
    let k = 0;
    return verbs.map((v) => { const a = xy.slice(k, k += TAKES[v]); return `${VERBS[v]}${a.length ? ` ${a.join(' ')}` : ''}`; }).join(' ');
  },
};

type Table = Record<string, [number, Codec<Any>]>;
const record = (t: Table): Codec<Any> => {
  const by = new Map(Object.entries(t).map(([k, [id, c]]) => [id, [k, c] as const]));
  return {
    w(o, v) {
      for (const [k, [id, c]] of Object.entries(t)) { if (v[k] === undefined || v[k] === null) continue; const one = new Out(); c.w(one, v[k]); o.uint(id); o.uint(one.n); o.raw(one.done); }
      o.uint(0);
    },
    r(i) {
      const out: Any = {};
      for (let id = i.uint(); id; id = i.uint()) { const n = i.uint(), end = i.n + n, f = by.get(id); if (end > i.b.length) throw new Error('The file ends too soon.'); if (f) out[f[0]] = f[1].r(i); i.n = end; }
      return out;
    },
  };
};

// ---------------------------------------------------------------------------
// what is in it

export const EASES = ['io', 'linear', 'hold', 'in', 'out', 'back', 'elastic', 'bounce'] as const;
const named = oneOf(EASES);
/** one of the names, or the four numbers of a curve drawn by hand */
const ease: Codec<string | number[] | null | undefined> = { w: (o, v) => { if (Array.isArray(v)) { o.uint(EASES.length); for (let k = 0; k < 4; k++) num.w(o, v[k]); } else named.w(o, v ?? 'io'); }, r: (i) => { if (i.b[i.n] === EASES.length) { i.n++; return [num.r(i), num.r(i), num.r(i), num.r(i)]; } const v = named.r(i); return v === 'io' ? null : v; } };
/** red, green, blue, alpha */
const color: Codec<string> = {
  w: (o, v) => { const h = v.length < 6 ? [...v.slice(1)].map((x) => x + x).join('') : v.slice(1); if (!/^([\da-f]{6}|[\da-f]{8})$/i.test(h)) throw new Error(`"${v}" is not a colour that can be kept.`); for (let k = 0; k < 8; k += 2) o.byte(k < h.length ? parseInt(h.slice(k, k + 2), 16) : 255); },
  r: (i) => { const c = Array.from({ length: 4 }, () => i.byte().toString(16).padStart(2, '0')); return `#${c.slice(0, c[3] === 'ff' ? 3 : 4).join('')}`; },
};
const paint: Codec<Doc['cols'][number]> = {
  w: (o, c) => { if (typeof c === 'string') { o.uint(0); color.w(o, c); } else if (c.none) o.uint(1); else if (c.a === undefined) { o.uint(2); list(color).w(o, c.s); } else { o.uint(3); num.w(o, c.a); list(color).w(o, c.s); } },
  r: (i) => { const k = i.uint(); return k === 0 ? color.r(i) : k === 1 ? { none: 1 } : k === 2 ? { s: list(color).r(i) } : { a: num.r(i), s: list(color).r(i) }; },
};
const node: Codec<DocNode> = { w: (o, n) => { o.uint(n[0]); list(node).w(o, n[1]); list(node).w(o, n[2]); }, r: (i) => [i.uint(), list(node).r(i), list(node).r(i)] };
const CAPS = ['round', 'butt', 'square'] as const;
export const BLEND = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'] as const;
const own = list(tuple(int, num, ease, num));
/** ms, ease, wait, and the channels that take their own time */
const mix: Codec<Any> = { w: (o, m) => { num.w(o, m[0]); ease.w(o, m[1]); num.w(o, m[2] ?? 0); own.w(o, Object.entries(m[3] ?? {}).map(([c, x]) => [Number(c), ...(x as Any[])])); }, r: (i) => { const m = [num.r(i), ease.r(i)] as Any[], wait = num.r(i), o = own.r(i); if (wait || o.length) m.push(wait); if (o.length) m.push(Object.fromEntries(o.map(([c, ...x]) => [c, x]))); return m; } };
const test = tuple(int, int, num);
/** outline and edge colours of a sticker's border */
const sticker: Codec<Any[]> = { w: (o, v) => { num.w(o, v[0]); list(color).w(o, v.slice(1)); }, r: (i) => [num.r(i), ...list(color).r(i)] };
const key: Codec<Any[]> = { w: (o, k) => { num.w(o, k[0]); num.w(o, k[1]); ease.w(o, k[2]); }, r: (i) => { const k = [num.r(i), num.r(i)] as Any[], e = ease.r(i); if (e) k.push(e); return k; } };

export const PART: Table = {
  id: [1, str], p: [2, int], at: [3, nums], pv: [4, nums], rot: [5, num], s: [6, nums], o: [7, num], lift: [8, num], w: [9, int],
  d: [10, path], v: [11, list(outlines)], c: [12, outlines], box: [13, nums], len: [14, num], tip: [15, nums], hose: [16, nums],
  pins: [17, list(nums)], pin: [18, nums], on: [19, nums], look: [20, nums], lag: [21, nums], swing: [22, nums], move: [23, list(nums)], late: [24, flag],
  limit: [25, list(nums)], drive: [26, list(tuple(int, int, nums))], blink: [27, nums], aim: [28, nums], copy: [29, list(tuple(int, int, num))],
  ik: [30, nums], chain: [31, list(nums)], mix: [32, num], skin: [33, list(nums)], sw: [34, list(list(nums))], sg: [35, list(list(nums))], held: [36, nums],
  tap: [37, str], grab: [38, num], show: [39, test], f: [40, ints], l: [41, ints], lw: [42, num], cap: [43, oneOf(CAPS)], dash: [44, nums], trim: [45, flag],
  blend: [46, oneOf(BLEND)], cut: [47, int], mask: [48, int], st: [49, sticker], ov: [50, list(tuple(int, int))], z: [51, nums],
};
export const INPUT: Table = { n: [1, str], t: [2, oneOf(['n', 'b', 'c', 't'])], a: [3, num], b: [4, num], v: [5, num], k: [6, nums], o: [7, list(str)] };
export const CLIP: Table = { n: [1, str], ms: [2, num], loop: [3, flag], k: [4, list(tuple(int, list(key)))] };
export const STATE: Table = { n: [1, str], p: [2, ints], c: [3, ints], ms: [4, num], for: [5, num], then: [6, int], mix: [7, mix], emit: [8, str] };
export const MOVE: Table = { f: [1, ints], to: [2, int], w: [3, list(test)], mix: [4, mix] };
export const LAYER: Table = { n: [1, str], states: [2, list(record(STATE))], moves: [3, list(record(MOVE))] };
export const BLINK: Table = { every: [1, nums], close: [2, num], open: [3, num], double: [4, num] };
export const POINTER: Table = { follow: [1, int], touch: [2, int], sensitivity: [3, num], amount: [4, num], smooth: [5, num], near: [6, num] };
export const DOC: Table = {
  n: [1, str], w: [2, num], h: [3, num], bg: [4, color], cols: [5, list(paint)], names: [6, list(tuple(str, int))], parts: [7, list(record(PART))], tree: [8, list(node)],
  ch: [9, list(tuple(int, int))], in: [10, list(record(INPUT))], poses: [11, list(nums)], clips: [12, list(record(CLIP))], layers: [13, list(record(LAYER))], blink: [14, record(BLINK)], ptr: [15, record(POINTER)],
};

// ---------------------------------------------------------------------------

async function through(bytes: Uint8Array, s: CompressionStream | DecompressionStream, most = Infinity): Promise<Uint8Array> {
  const out: Uint8Array[] = [], w = s.writable.getWriter();
  let n = 0;
  w.write(bytes as Uint8Array<ArrayBuffer>).catch(() => {}); w.close().catch(() => {});
  for (const r = s.readable.getReader(); ;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { await r.cancel(); throw new Error('The file is larger than it says.'); } out.push(value); }
  const all = new Uint8Array(n);
  let at = 0;
  for (const b of out) { all.set(b, at); at += b.length; }
  return all;
}

/** A compiled character → the bytes of its `.blooby` file. The same character gives the same bytes. */
export async function toBinary(d: Doc): Promise<Uint8Array<ArrayBuffer>> {
  const o = new Out(), ptr = d.ptr && { ...d.ptr, ...(d.ptr.follow === undefined ? {} : { follow: +d.ptr.follow }), ...(d.ptr.touch === undefined ? {} : { touch: +d.ptr.touch }) };
  record(DOC).w(o, { ...d, names: Object.entries(d.names), ptr });
  const body = o.done as Uint8Array<ArrayBuffer>;
  if (d.parts.length > LIMITS.parts || body.length > LIMITS.bytes) throw new Error(`${d.n} is too large for a .blooby file.`);
  const packed = await through(body, new CompressionStream('deflate')), out = new Uint8Array(HEADER + packed.length), v = new DataView(out.buffer);
  out.set(new TextEncoder().encode(MAGIC));
  v.setUint8(4, VERSION); v.setUint8(5, 1);
  v.setUint32(8, 0, true); v.setUint32(12, body.length, true); v.setUint32(16, crc32(body), true);
  out.set(packed, HEADER);
  return out;
}

/** The parts under each other in the order they are drawn, which the tree says already */
const orderOf = (tree: DocNode[]): number[] => tree.flatMap(([i, back, front]) => [...orderOf(back), i, ...orderOf(front)]);

/** The `Doc` out of a `.blooby` file again, for the web player and to look into one. */
export async function fromBinary(bytes: Uint8Array): Promise<Doc> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length < HEADER || new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC) throw new Error('This is not a .blooby file.');
  if (v.getUint8(4) > VERSION || v.getUint32(8, true)) throw new Error('This .blooby file was made by a newer Blooby.');
  const size = v.getUint32(12, true);
  if (size > LIMITS.bytes) throw new Error('This .blooby file is too large.');
  const body = (v.getUint8(5) & 1 ? await through(bytes.subarray(HEADER), new DecompressionStream('deflate'), size).catch(() => null) : bytes.slice(HEADER)) as Uint8Array<ArrayBuffer> | null;
  if (body?.length !== size || crc32(body) !== v.getUint32(16, true)) throw new Error('This .blooby file is damaged.');
  const d = record(DOC).r(new In(body)), has = (k: 'mask' | 'cut') => [...new Set<number>(d.parts.map((q: Any) => q[k]).filter((x: Any) => x !== undefined))];
  return {
    ...d, v: 1, names: Object.fromEntries(d.names), order: orderOf(d.tree), masks: has('mask'), cuts: has('cut'), blinkIn: d.in.findIndex((q: Any) => q.n === 'blink'),
    ...(d.ch.some(([i, s]: number[]) => i >= 0 && s === 12) ? { zs: 1 } : {}), ...(d.ptr ? { ptr: { ...d.ptr, ...(d.ptr.follow === undefined ? {} : { follow: !!d.ptr.follow }), ...(d.ptr.touch === undefined ? {} : { touch: !!d.ptr.touch }) } } : {}),
  };
}

/** The same numbers for the C++ reader. */
export function schemaHeader(): string {
  const name = (k: string) => (/^(for|double)$/.test(k) ? `${k}_` : k), each = (n: string, t: Table) => `namespace ${n} { enum : uint32_t { ${Object.entries(t).map(([k, [id]]) => `${name(k)} = ${id}`).join(', ')} }; }`;
  return `// Printed from packages/studio/src/puppet/binary.ts. Do not edit: change the table there and run
//   pnpm --filter @blooby/studio exec vitest run src/puppet/binary.test.ts -u
#pragma once
#include <cstdint>
namespace blooby::schema {
constexpr uint8_t version = ${VERSION};
constexpr uint32_t header = ${HEADER}, needs = ${Object.values(NEEDS).reduce((a, b) => a | b, 0)}, maxBytes = ${LIMITS.bytes}, maxParts = ${LIMITS.parts}, maxPoints = ${LIMITS.points}, maxDepth = ${LIMITS.depth};
${Object.entries({ part: PART, input: INPUT, clip: CLIP, state: STATE, move: MOVE, layer: LAYER, blink: BLINK, pointer: POINTER, doc: DOC }).map(([n, t]) => each(n, t)).join('\n')}
enum class Ease : uint8_t { ${EASES.join(', ')}, curve };
enum class Blend : uint8_t { ${BLEND.map((b) => b.replace('-', '_')).join(', ')} };
enum class Cap : uint8_t { ${CAPS.join(', ')} };
}
`;
}
