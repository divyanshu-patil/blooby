import { mapPath, pathBounds } from '../core/path';
import { parseSvgGeometry } from '../core/svg';
import type { ColorStop } from '../core/types';
import { emptyPuppet, type Part, type Puppet } from './doc';
import { cubics, isOpen, shapeNodes, shapePath, type Node, type Shape } from './shape';

const hex = (c: ColorStop) => `#${[c.r, c.g, c.b, ...(c.a < 1 ? [c.a * 255] : [])].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const r1 = (v: number) => Math.round(v * 10) / 10 || 0;

/**
 * A drawing from Figma, Affinity or Illustrator, as a puppet: each layer a part with its own name,
 * each named group a joint, ready for rules. Name the layers there and they keep the names here.
 */
export function fromSvg(text: string, name = 'Drawing'): { puppet: Puppet; warnings: string[] } | null {
  const geo = parseSvgGeometry(text), p = emptyPuppet(name);
  const drawn = geo?.paths.flatMap((x) => { const b = pathBounds(x.d); return b ? [{ ...x, b }] : []; }) ?? [];
  if (!geo || !drawn.length) return null;
  const [vx, vy, vw, vh] = /viewBox="([^"]+)"/i.exec(text)?.[1].trim().split(/[\s,]+/).map(Number) ?? [];
  const all = { x0: Math.min(...drawn.map((x) => x.b.x0)), y0: Math.min(...drawn.map((x) => x.b.y0)), x1: Math.max(...drawn.map((x) => x.b.x1)), y1: Math.max(...drawn.map((x) => x.b.y1)) };
  const frame = vw > 0 && vh > 0 ? [vx, vy, vw, vh] : [all.x0, all.y0, all.x1 - all.x0, all.y1 - all.y0];
  // small icons come up to a size where a pixel is a pixel
  const k = Math.max(1, 400 / Math.max(frame[2], frame[3])), mid = [frame[0] + frame[2] / 2, frame[1] + frame[3] / 2];
  p.size = [Math.round(frame[2] * k), Math.round(frame[3] * k)];
  const used = new Set<string>(), id = (want: string) => { const base = want.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^[^A-Za-z_]+/, '') || 'shape'; let n = base; for (let i = 2; used.has(n); i++) n = `${base}${i}`; used.add(n); return n; };
  const groups = new Map<string, { id: string; x: number; y: number }>();
  for (const x of drawn) {
    let parent: { id: string; x: number; y: number } | undefined, key = '';
    for (const g of x.groups ?? []) {
      key += `/${g}`;
      if (!groups.has(key)) {
        const inside = drawn.filter((y) => `/${(y.groups ?? []).join('/')}/`.startsWith(`${key}/`)).map((y) => y.b), cx = ((Math.min(...inside.map((b) => b.x0)) + Math.max(...inside.map((b) => b.x1))) / 2 - mid[0]) * k, cy = ((Math.min(...inside.map((b) => b.y0)) + Math.max(...inside.map((b) => b.y1))) / 2 - mid[1]) * k;
        const made = { id: id(g), x: cx, y: cy };
        p.parts.push({ id: made.id, ...(parent ? { parent: parent.id } : {}), at: [r1(cx - (parent?.x ?? 0)), r1(cy - (parent?.y ?? 0))] });
        groups.set(key, made);
      }
      parent = groups.get(key);
    }
    const cx = (x.b.x0 + x.b.x1) / 2, cy = (x.b.y0 + x.b.y1) / 2;
    const part: Part = {
      id: id(x.name ?? 'shape'), ...(parent ? { parent: parent.id } : {}),
      shape: { kind: 'path', w: r1((x.b.x1 - x.b.x0) * k), h: r1((x.b.y1 - x.b.y0) * k), d: mapPath(x.d, (q) => ({ x: r1((q.x - cx) * k), y: r1((q.y - cy) * k) })) },
      at: [r1((cx - mid[0]) * k - (parent?.x ?? 0)), r1((cy - mid[1]) * k - (parent?.y ?? 0))],
      ...(x.fill === null ? {} : { fill: { color: x.fill ? hex(x.fill) : '#000000' } }),
      ...(x.stroke ? { line: { color: hex(x.stroke), width: r1((x.strokeWidth ?? 1) * k) } } : {}),
    };
    p.parts.push(part);
  }
  return { puppet: p, warnings: geo.unsupported.length ? [`Not carried over: ${geo.unsupported.join(', ')}. Use mask= and blend= on the parts instead.`] : [] };
}

/** Any shape as points to drag: what "Edit points" does. A path of several outlines keeps its first. */
export function toPen(s: Shape): Shape {
  const plain = !s.taper && !s.bend && !s.lean && !s.flip;
  if (s.kind === 'pen' && plain) return s;
  const own = plain ? shapeNodes(s) : null;
  const nodes = own ?? ((): Node[] => {
    const c = cubics(shapePath(s))[0];
    if (!c) return [];
    const pts: Node[] = [{ x: r1(c[1]), y: r1(c[2]) }];
    for (let i = 3; i < c.length; i += 6) {
      const last = pts[pts.length - 1], out: [number, number] = [r1(c[i] - last.x), r1(c[i + 1] - last.y)], end = { x: r1(c[i + 4]), y: r1(c[i + 5]) }, into: [number, number] = [r1(c[i + 2] - end.x), r1(c[i + 3] - end.y)];
      if (out[0] || out[1]) last.out = out;
      const node: Node = c[0] && i + 6 >= c.length ? pts[0] : end;
      if (into[0] || into[1]) node.in = into;
      if (node !== pts[0]) pts.push(node);
    }
    return pts.map((n) => (n.in || n.out ? { ...n, smooth: true, in: n.in ?? [0, 0], out: n.out ?? [0, 0] } : n));
  })();
  return { kind: 'pen', w: s.w, h: s.h, nodes: nodes.map((n) => ({ ...n, x: r1(n.x), y: r1(n.y) })), ...(s.smooth ? { smooth: s.smooth } : {}), ...(isOpen(s) ? { open: true } : {}) };
}
