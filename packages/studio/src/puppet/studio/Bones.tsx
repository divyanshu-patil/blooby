import type { PointerEvent as Press } from 'react';
import { Icon } from '../../ui/bits';
import { names, pointsOf, reaching, type Part, type Puppet } from '../doc';
import { addPart, baseOf, childrenOf, freeId, movePart, partOf, under } from '../edit';
import { start, type Doc, type St } from '../runtime';
import { apply, cubics } from '../shape';
import { Num, Pick, Section } from './controls';
import { current, edit, indexOf, parentMatrix, round, scene, select, ui, undo, usePuppet, useStudio, type Target } from './state';

/** The skeleton on the stage and in the inspector: drawing bones, turning them, binding a shape to them and saying how much each has of a point. */

type XY = [number, number];
export interface Stage {
  puppet: Puppet; doc: Doc; st: St; view: number[]; page: string; on: Target | null;
  at(e: { clientX: number; clientY: number }): XY;
  drag(e: Press, move: (x: number, y: number, ev: PointerEvent, label: string) => void, done?: (moved: boolean) => void): void;
  /** puts a part somewhere, on the page's own terms: where it sits, or a key */
  move(e: Press, ids: string[], click?: () => void, joint?: boolean): void;
  say(p: Puppet, id: string, prop: string, f: (was: number) => number, from: Puppet): void;
}
const deg = (v: number) => { const a = (v * 180) / Math.PI; return a > 180 ? a - 360 : a <= -180 ? a + 360 : a; };

/** each bone of a skin by its colour: on the stage, in the list and in the points it has a share of */
const COLORS = ['#ff9f5a', '#5cb8ff', '#9be15d', '#d9a0ff', '#ffe066', '#ff7fae', '#4fe0c8', '#c9b79c'];
export const colorOf = (bones: string[], id: string) => COLORS[bones.indexOf(id) % COLORS.length];

/** where the tip of a bone is on the stage */
export const tipOf = (st: St, i: number, long: number): XY => apply(st.m[i], long, 0) as XY;
/** a bone, thick where it starts, the way rigs are drawn */
export const bonePath = (a: number[], b: number[], w = 4) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), k = Math.min(w, l / 5), nx = (-dy / l) * k, ny = (dx / l) * k, x = a[0] + dx * 0.12, y = a[1] + dy * 0.12; return l < 6 ? '' : `M${a}L${x + nx} ${y + ny}L${b}L${x - nx} ${y - ny}Z`; };

/** Puts a part back where it was on the stage, and turned as it was, after what it hangs from has changed. `m` is its matrix there. */
export function settle(p: Puppet, id: string, m: number[]) {
  const d = scene(p, 'rig', null), st = start(d), i = indexOf(d, id), x = partOf(p, id);
  if (i < 0 || !x) return;
  const pm = parentMatrix(d, st, i), pv = x.pivot ?? [0, 0], up = x.bone !== undefined ? partOf(p, x.parent)?.bone ?? 0 : 0, [jx, jy] = undo(pm, ...(apply(m, pv[0], pv[1]) as XY)), [ax, ay] = undo(pm, m[0], m[1], true), k = (x.s?.[0] ?? 1) < 0 ? -1 : 1, rot = deg(Math.atan2(ay * k, ax * k));
  x.at = [round(jx - pv[0] - up, 0.5), round(jy - pv[1], 0.5)];
  if (Math.abs(deg(((rot - (x.rot ?? 0)) * Math.PI) / 180)) > 0.3) x.rot = round(rot, 0.5) || undefined;
}
/** how everything is on the stage at rest, to put things back where they were */
const now = (p: Puppet) => { const d = scene(p, 'rig', null), st = start(d); return (id: string) => { const i = indexOf(d, id); return i < 0 ? null : st.m[i]; }; };

/** Puts a part somewhere else in the tree without it moving on the stage. */
export function dropPart(id: string, to: { parent?: string; before?: string; after?: string }) {
  edit((p) => { const m = now(p)(id); movePart(p, id, to); if (m) settle(p, id, m); });
}

/** What new bones hang from: a group, a bone, or something that carries others. A plain shape is what they will bend, so they go beside it. */
export function hostOf(p: Puppet, id?: string): string | undefined {
  const x = partOf(p, id);
  return !x ? undefined : !x.shape || (!x.parent && childrenOf(p, x.id).length) ? (x.pin ? hostOf(p, x.parent) : x.id) : x.parent;
}
/** A bone from one point of the stage to another. On a bone it starts at the tip of that. */
export function addBone(v: Pick2, on: string | undefined, a: XY, b: XY): string {
  const i = on === undefined ? -1 : indexOf(v.doc, on), m = i < 0 ? [1, 0, 0, 1, v.doc.w / 2, v.doc.h / 2] : v.st.m[i], up = partOf(v.puppet, on)?.bone ?? 0, [ax, ay] = undo(m, ...a), [bx, by] = undo(m, ...b), rot = round(deg(Math.atan2(by - ay, bx - ax)), 0.5);
  return edit((p) => addPart(p, { id: 'bone', ...(on === undefined ? {} : { parent: on }), bone: Math.max(4, round(Math.hypot(bx - ax, by - ay), 1)), at: [round(ax - up, 0.5), round(ay, 0.5)], ...(rot ? { rot } : {}) }));
}
type Pick2 = { puppet: Puppet; doc: Doc; st: St };
/** the bone whose tip is under the pointer */
export const tipAt = (v: Stage, [x, y]: XY) => v.doc.parts.find((q, i) => { if (!q.bone) return false; const [a, b] = tipOf(v.st, i, q.bone); return Math.hypot(a - x, b - y) * v.view[0] < 10; })?.id;

/** the limb a bone is part of, while it reaches: then it is posed by its hand */
export const limbOf = (d: Doc, st: St, i: number) => d.parts.find((q) => { const end = q.chain?.at(-1)?.[0]; return end !== undefined && q.chain!.some((c) => c[0] === i) && (d.parts[end].mix ?? 1) + st.P[end][13] >= 0.5; });

/** Turns a bone by what is dragged on it, as FK does; one that reaches takes its hand along instead. */
export function turnBone(v: Stage, e: Press, i: number, click?: () => void) {
  const { doc, st, puppet: from } = v, limb = limbOf(doc, st, i);
  if (limb) return v.move(e, [doc.parts[limb.ik![0]].id], click);
  const id = doc.parts[i].id, base = baseOf(from, id)!, m = st.m[i], pm = parentMatrix(doc, st, i), way = pm[0] * pm[3] - pm[1] * pm[2] < 0 ? -1 : 1, [x0, y0] = v.at(e), a0 = Math.atan2(y0 - m[5], x0 - m[4]);
  v.drag(e, (x, y, ev, label) => edit((p) => {
    const a = deg(Math.atan2(y - m[5], x - m[4]) - a0) * way, snap = (w: number) => (ev.shiftKey ? Math.round(w / 15) * 15 : round(w, 0.5));
    if (v.page === 'animate') v.say(p, id, 'rot', (w) => snap(w + a), from); else partOf(p, base.part.id)!.rot = snap((base.part.rot ?? 0) + a * (base.mirrored ? -1 : 1)) || undefined;
  }, label, from), (moved) => { if (!moved) click?.(); });
}
/** Its tip: how long it is and where it points. With Alt what is on it stays where it was. */
function pullTip(v: Stage, e: Press, i: number) {
  if (v.page === 'animate') return turnBone(v, e, i);
  const { doc, st, puppet: from } = v, base = baseOf(from, doc.parts[i].id)!, m = st.m[i], pm = parentMatrix(doc, st, i), limb = limbOf(doc, st, i), kids = childrenOf(from, base.part.id).map((x) => x.id), was = now(from);
  v.drag(e, (x, y, ev, label) => edit((p) => {
    const part = partOf(p, base.part.id)!, [jx, jy] = undo(pm, m[4], m[5]), [tx, ty] = undo(pm, x, y), a = deg(Math.atan2(ty - jy, tx - jx));
    part.bone = Math.max(4, round(Math.hypot(tx - jx, ty - jy) / Math.abs(part.s?.[0] || 1), 1));
    if (!limb) { const r = base.mirrored ? 180 - a : a; part.rot = (ev.shiftKey ? Math.round(r / 15) * 15 : round(r, 0.5)) || undefined; }
    if (ev.altKey && !base.mirrored) for (const k of kids) { const w = was(k); if (w) settle(p, k, w); }
  }, label, from));
}

/** One bone more or one fewer in the skin of a shape. */
export function toggleBone(p: Puppet, id: string, bone: string) {
  const x = partOf(p, id)!, has = x.skin?.bones ?? [];
  delete x.weights;
  if (has.includes(bone)) { x.skin!.bones = has.filter((b) => b !== bone); if (!x.skin!.bones.length) delete x.skin; return; }
  // a bone cannot bend what it hangs from: it goes beside it first, and stays where it is on the stage
  if (under(p, id).some((y) => y.id === bone)) { let r = partOf(p, bone)!; while (r.parent !== id) r = partOf(p, r.parent)!; const m = now(p)(r.id); movePart(p, r.id, { parent: x.parent, before: id }); if (m) settle(p, r.id, m); }
  x.skin = { ...x.skin, bones: [...has, bone] };
}
/** The bones that lie in a shape. Those on the same body come before what is only behind or in front of it, such as the other leg. ponytail: in its box, not its outline; what is too much is one click to take out */
export function bonesIn(p: Puppet, doc: Doc, id: string): string[] {
  const st = start(doc), i = indexOf(doc, id), b = doc.parts[i]?.box;
  const inside = b ? doc.parts.flatMap((q, j) => (q.bone && [0.1, 0.3, 0.5, 0.7, 0.9].filter((t) => { const [x, y] = undo(st.m[i], ...tipOf(st, j, q.bone! * t)); return x > b[0] && x < b[2] && y > b[1] && y < b[3]; }).length > 2 ? [q.id] : [])) : [];
  const parent = partOf(p, id)?.parent, body = parent ? under(p, parent).map((x) => x.id) : [], own = inside.filter((x) => body.includes(x));
  return own.length ? own : inside;
}
/** Binds a shape to the bones in it, or asks for them. */
function bind(id: string) {
  const inside = bonesIn(current(), scene(current(), 'rig', null), id);
  if (inside.length) edit((p) => inside.forEach((x) => toggleBone(p, id, x))); else ui({ tool: 'bind' });
}

// ---------------------------------------------------------------------------
// shares

/** The points of the selected outline as they are on the stage now, with the share each bone has of them. */
export function sharesOf(v: { puppet: Puppet; doc: Doc; st?: St; view?: number[] }, id: string | undefined): { n: number; w: number[]; p: number[] }[] {
  const base = baseOf(v.puppet, id), i = id === undefined ? -1 : indexOf(v.doc, id), q = v.doc.parts[i];
  if (!base?.part.shape || !q?.sw || !q.v) return [];
  const side = base.mirrored ? -1 : 1, rest = q.v[0], bent = v.st ? cubics(v.st.d[i]) : rest;
  return pointsOf(base.part.shape).map(([x, y], n) => {
    let best = Infinity, a = 0, b = 0;
    rest.forEach((s, k) => { for (let j = 0; 1 + j * 6 < s.length; j++) { const far = Math.hypot(s[1 + j * 6] - x * side, s[2 + j * 6] - y); if (far < best) { best = far; a = k; b = j; } } });
    // an outline that closes has its first point again at the end, and what reads it back leaves that out
    const s = bent[a] ?? [], j = 1 + b * 6 < s.length ? b : 0;
    return { n: n + 1, w: q.sw![a][b], p: v.st && v.view ? apply(v.view, ...(apply(v.st.m[i], s[1 + j * 6], s[2 + j * 6]) as XY)) : [0, 0] };
  });
}
/** so much of these points to one bone; the rest of it is shared out as it was */
export function setShare(p: Puppet, id: string, bone: number, much: number, from: { n: number; w: number[] }[]) {
  const x = partOf(p, id)!;
  for (const { n, w } of from) {
    const rest = w.reduce((a, b, i) => a + (i === bone ? 0 : b), 0), others = w.length - 1;
    (x.weights ??= {})[n] = w.map((s, i) => round(i === bone ? (others ? much : 1) : rest ? (s / rest) * (1 - much) : (1 - much) / others, 0.01));
  }
}

const Pie = ({ p, w, bones, on, onDown }: { p: number[]; w: number[]; bones: string[]; on: boolean; onDown: (e: Press) => void }) => {
  let a = -Math.PI / 2;
  const at = (t: number) => `${Math.cos(t) * 6.5} ${Math.sin(t) * 6.5}`;
  return <g className="px-pie" data-on={on || undefined} transform={`translate(${p[0]} ${p[1]})`} onPointerDown={onDown}>
    <circle r={8.5} />
    {w.map((s, i) => { if (s < 0.005) return null; const from = a, to = (a += s * Math.PI * 2); return s > 0.995 ? <circle key={i} r={6.5} style={{ fill: COLORS[i % COLORS.length] }} /> : <path key={i} style={{ fill: COLORS[i % COLORS.length] }} d={`M0 0L${at(from)}A6.5 6.5 0 ${s > 0.5 ? 1 : 0} 1 ${at(to)}Z`} />; })}
    <title>{bones.map((b, i) => `${b} ${Math.round((w[i] ?? 0) * 100)}%`).join(', ')}</title>
  </g>;
};

// ---------------------------------------------------------------------------
// on the stage

/** The bones, what they reach for, and the shares of the shape that is picked. */
export function Skeleton({ v, draft }: { v: Stage; draft: [XY, XY] | null }) {
  const s = useStudio(), { puppet, doc, st, view } = v, picked = baseOf(puppet, s.sel[0])?.part, skin = picked?.skin?.bones ?? [], free = s.tool === 'select' || s.tool === 'bind', goals = new Set(doc.parts.flatMap((q) => (q.ik ? [q.ik[0]] : [])));
  const bones = doc.parts.flatMap((q, i) => (q.bone ? [{ q, i, a: apply(view, st.m[i][4], st.m[i][5]), b: apply(view, ...tipOf(st, i, q.bone)) }] : [])), hot = s.tool === 'bind' || skin.length > 0;
  const down = (i: number, how: (e: Press) => void) => (e: Press) => {
    if (e.button || !free) return;
    const id = doc.parts[i].id;
    if (s.tool === 'bind') { e.stopPropagation(); if (picked?.shape) edit((p) => toggleBone(p, picked.id, id)); return; }
    select(e.shiftKey ? [...new Set([...s.sel, id])] : [id]); how(e);
  };
  const shares = s.weights ? sharesOf(v, s.sel[0]) : []; // a round end is two points in one place: they are picked together
  const long = draft ? apply(view, ...draft[0]) : null, end = draft ? apply(view, ...draft[1]) : null;
  return <g data-still={free ? undefined : true} className="px-skeleton">
    {bones.map(({ q, i, a, b }) => { const has = skin.includes(q.id), on = s.sel.includes(q.id) || undefined; return <path key={q.id} className="px-bone" data-real data-on={on} data-bound={has || undefined} data-loose={(hot && !has) || undefined} style={has ? { fill: colorOf(skin, q.id), stroke: '#17161b' } : undefined} d={bonePath(a, b, 8)} onPointerDown={down(i, (e) => turnBone(v, e, i))}><title>{s.tool === 'bind' ? `${q.id}: click to ${has ? 'let go of it' : `bend ${picked?.id} with it`}` : `${q.id}: drag to turn it`}</title></path>; })}
    {[...goals].map((i) => { const pv = doc.parts[i].pv ?? [0, 0], p = apply(view, ...(apply(st.m[i], pv[0], pv[1]) as XY)); return <g key={`g${i}`} className="px-goal" data-on={s.sel.includes(doc.parts[i].id) || undefined} transform={`translate(${p[0]} ${p[1]})`} onPointerDown={down(i, (e) => v.move(e, [doc.parts[i].id]))}><circle r={13} /><path d="M-18 0H-8M8 0H18M0 -18V-8M0 8V18" /><title>{`${doc.parts[i].id}: what a limb reaches for. Drag it, and the bones follow`}</title></g>; })}
    {s.tool !== 'bind' && bones.map(({ q, i, a, b }) => { const on = s.sel.includes(q.id) || undefined, chained = q.p >= 0 && doc.parts[q.p].bone && !q.at[1] && q.at[0] === doc.parts[q.p].bone; return <g key={`j${q.id}`}>
      {!chained && <circle className="px-joint" data-on={on} cx={a[0]} cy={a[1]} r={6} onPointerDown={down(i, (e) => v.move(e, [q.id], undefined, true))}><title>{`${q.id} starts here: drag to move it and what it carries`}</title></circle>}
      {/* what it reaches for is there already, and is what a person means to take */}
      {limbOf(doc, st, i)?.chain!.at(-1)![0] !== i && <circle className="px-joint px-tip" data-on={on} cx={b[0]} cy={b[1]} r={5} onPointerDown={down(i, (e) => pullTip(v, e, i))}><title>{v.page === 'animate' ? `${q.id}: drag to turn it` : `The tip of ${q.id}: drag for its length and where it points. Alt leaves what is on it where it is`}</title></circle>}
    </g>; })}
    {long && end && <><path className="px-bone" data-on d={bonePath(long, end, 8)} /><circle className="px-joint" data-on cx={long[0]} cy={long[1]} r={6} />
      {Math.hypot(end[0] - long[0], end[1] - long[1]) > 8 && <text className="px-measure" x={end[0] + 14} y={end[1] + 4}>{Math.round(Math.hypot(draft![1][0] - draft![0][0], draft![1][1] - draft![0][1]))} px, {Math.round(deg(Math.atan2(draft![1][1] - draft![0][1], draft![1][0] - draft![0][0])))}°</text>}</>}
    {s.weights && shares.map(({ n, w, p }) => <Pie key={n} p={p} w={w} bones={skin} on={s.pts.includes(n)} onDown={(e) => { if (e.button || s.tool !== 'select') return; e.stopPropagation(); const here = shares.filter((x) => Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) < 1).map((x) => x.n); ui({ pts: !e.shiftKey ? here : s.pts.includes(n) ? s.pts.filter((x) => !here.includes(x)) : [...s.pts, ...here] }); }} />)}
  </g>;
}

// ---------------------------------------------------------------------------
// in the inspector

export function BoneSection({ part }: { part: Part }) {
  const { puppet } = usePuppet(), on = partOf(puppet, part.parent), set = (fn: (x: Part) => void, label: string) => edit((p) => fn(partOf(p, part.id)!), `${part.id}.${label}`);
  return <Section title="Bone" id="bone">
    <div className="px-two">
      <Num label="Length" title="px from where it starts to its tip. A bone on it starts there" value={part.bone!} onChange={(v) => set((x) => { x.bone = Math.max(1, v); }, 'bone')} />
      <Num label="Rotation" title="Degrees from the bone it is on: 0 goes straight on. On anything else 0 points right and 90 down" value={part.rot ?? 0} onChange={(v) => set((x) => { x.rot = v || undefined; }, 'rot')} />
      {(on?.bone === undefined || part.at[0] !== 0 || part.at[1] !== 0) && <><Num label="X" title={on?.bone === undefined ? 'Where it starts, across from the middle of what it is on' : 'How far on from the tip of the bone it is on'} value={part.at[0]} onChange={(v) => set((x) => { x.at = [v, x.at[1]]; }, 'x')} />
        <Num label="Y" title={on?.bone === undefined ? 'Where it starts, down from the middle of what it is on' : 'How far beside the tip of the bone it is on'} value={part.at[1]} onChange={(v) => set((x) => { x.at = [x.at[0], v]; }, 'y')} /></>}
    </div>
    <button type="button" className="px-add-btn" title="Go on from its tip: each click is where the next one ends (B)" onClick={() => ui({ tool: 'bone', live: false, page: 'rig' })}><BoneIcon size={15} />Bone from its tip</button>
  </Section>;
}

/** Which bones a shape bends with, how softly, and by hand where that is not right. */
export function SkinSection({ part }: { part: Part }) {
  const { puppet, doc } = usePuppet(), s = useStudio(), some = doc.parts.some((q) => q.bone), bones = part.skin?.bones ?? [], put = (fn: (x: Part) => void, label = '') => edit((p) => fn(partOf(p, part.id)!), label && `${part.id}.${label}`);
  if (!bones.length) return <Section title="Bones" id="skin">
    <button type="button" className="px-add-btn" disabled={!some} title="Bends it with the bones that lie in it. If none do, click them on the stage" onClick={() => bind(part.id)}><BoneIcon size={15} />{s.tool === 'bind' ? 'Click its bones on the stage' : 'Bind to bones'}</button>
    <p className="px-note">{some ? 'Its outline bends with them instead of turning as one piece: every point goes with the bone nearest to it, and is shared near a joint.' : 'First draw bones inside it with the Bone tool (B). Bound to them it bends at the joint, instead of turning as one piece.'}</p>
  </Section>;
  const all = sharesOf({ puppet, doc }, part.id), mine = all.filter((x) => s.pts.includes(x.n)), mean = (i: number) => (mine.length ? mine.reduce((a, x) => a + (x.w[i] ?? 0), 0) / mine.length : 0);
  return <Section title="Bound to bones" id="skin">
    {bones.map((b, i) => <div key={b} className="px-f px-share"><span><i style={{ background: colorOf(bones, b) }} />{b}</span>
      {s.weights && mine.length > 0 && <><input type="range" min={0} max={1} step={0.01} value={mean(i)} aria-label={`${b}: share`} title={`How much ${b} has of ${mine.length === 1 ? 'this point' : 'these points'}. All of them together are 100%`} onChange={(e) => edit((p) => setShare(p, part.id, i, Number(e.target.value), mine), `share.${part.id}.${i}`)} /><output>{Math.round(mean(i) * 100)}%</output></>}
      <button type="button" className="px-mini" title={`Let go of ${b}`} aria-label={`Let go of ${b}`} onClick={() => edit((p) => toggleBone(p, part.id, b))}><Icon name="close" size={12} /></button></div>)}
    <Num label="Blend" title="How far it goes over from one bone to the next round a joint. 0 is a clean cut, 2 as soft as rubber" min={0} max={2} step={0.05} value={part.skin!.blend ?? 1} onChange={(v) => put((x) => { if (v === 1) delete x.skin!.blend; else x.skin!.blend = v; }, 'blend')} />
    <div className="px-chips">
      <button type="button" aria-pressed={s.tool === 'bind'} title="Click bones on the stage to take them in, or out" onClick={() => ui({ tool: s.tool === 'bind' ? 'select' : 'bind', weights: false, pts: [] })}>{s.tool === 'bind' ? 'Done' : 'Pick bones'}</button>
      <button type="button" aria-pressed={s.weights} title="Each point of the outline, and how much of it each bone has. Pick points and share them out by hand" onClick={() => ui({ weights: !s.weights, pts: [], tool: 'select' })}>Weights</button>
      {part.weights && <button type="button" title={mine.length ? 'These points by the nearest bone again' : 'Every point by the nearest bone again'} onClick={() => put((x) => { if (!mine.length) { delete x.weights; return; } for (const { n } of mine) delete x.weights![n]; })}>Automatic</button>}
    </div>
    {s.weights && !mine.length && <p className="px-note">Click a point on the stage, or drag a box round some. Each is a pie of the bones that have it.</p>}
  </Section>;
}

/** What a limb reaches for, and how. */
export function Reach({ part }: { part: Part }) {
  const { puppet } = usePuppet(), q = part.ik!, put = (fn: (x: NonNullable<Part['ik']>) => void, label = '') => edit((p) => fn(partOf(p, part.id)!.ik!), label && `${part.id}.ik.${label}`), most = part.bone === undefined ? 2 : reaching(puppet.parts, { ...part, ik: { ...q, bones: 99 } }).length, first = reaching(puppet.parts, part)[0].id, own = new Set([first, ...under(puppet, first).map((x) => x.id)]);
  return <>
    <Pick label="Target" title="What its tip goes to. Move that, and the bones follow" value={q.part} options={names(puppet).map((x) => x.id).filter((id) => !own.has(id))} onChange={(v) => put((x) => { x.part = v; })} />
    {most > 1 && part.bone !== undefined && <Num label="Bones" title="How many of them bend to get there, this one included" min={1} max={most} value={Math.min(most, q.bones ?? 2)} onChange={(v) => put((x) => { if (Math.round(v) === 2) delete x.bones; else x.bones = Math.round(v); }, 'bones')} />}
    <Num label="Strength" title="1 reaches (IK), 0 turns as each bone is keyed (FK). On the Animate page IK is this, at a moment: go from one to the other in a clip" min={0} max={1} step={0.05} value={q.mix ?? 1} onChange={(v) => put((x) => { if (v === 1) delete x.mix; else x.mix = v; }, 'mix')} />
    <Num label="Softness" title="px before it is straight that it starts to slow down, so a knee does not snap. 0 for none" min={0} max={60} value={q.soft ?? 0} onChange={(v) => put((x) => { if (v) x.soft = v; else delete x.soft; }, 'soft')} />
    <div className="px-chips"><button type="button" aria-pressed={q.side < 0} title="Bend the elbow or the knee the other way" onClick={() => put((x) => { x.side = x.side < 0 ? 1 : -1; })}>Flip bend</button><button type="button" aria-pressed={!!q.stretch} title="Longer when the target is out of reach, instead of falling short" onClick={() => put((x) => { if (x.stretch) delete x.stretch; else x.stretch = true; })}>Stretch</button></div>
  </>;
}
/** Has a bone reach: for the hand or foot at its tip, or a target made there. */
export function addReach(p: Puppet, id: string) {
  const d = scene(p, 'rig', null), st = start(d), x = partOf(p, id)!, i = indexOf(d, id), tip = tipOf(st, i, x.bone!), first = reaching(p.parts, { ...x, ik: { part: '', side: 1 } })[0], own = new Set([first.id, ...under(p, first.id).map((y) => y.id)]);
  const near = p.parts.map((y) => ({ y, j: indexOf(d, y.id) })).filter(({ y, j }) => j >= 0 && !own.has(y.id) && !y.pin && y.bone === undefined && !under(p, y.id).some((k) => k.id === id)).map(({ y, j }) => { const [px, py] = apply(st.m[j], y.pivot?.[0] ?? 0, y.pivot?.[1] ?? 0); return { y, far: Math.hypot(px - tip[0], py - tip[1]) }; }).filter((c) => c.far < 14).sort((a, b) => a.far - b.far)[0];
  let to = near?.y.id;
  if (!to) { const up = first.parent, pm = up ? st.m[indexOf(d, up)] : [1, 0, 0, 1, d.w / 2, d.h / 2], [ax, ay] = undo(pm, ...tip); const pair = /L$/.test(id), name = pair ? `${id.slice(0, -1)}TargetL` : `${id}Target`, two = reaching(p.parts, { ...x, ik: { part: '', side: 1 } }).some((y) => y.twin); to = addPart(p, { id: name, ...(two ? { twin: freeId(p, pair ? `${id.slice(0, -1)}TargetR` : `${name}2`) } : {}), ...(up ? { parent: up } : {}), at: [round(ax, 0.01), round(ay, 0.01)] }); } // half a pixel at the hand of a limb that is nearly straight is several at the elbow
  partOf(p, id)!.ik = { part: to, side: 1 };
}

export const BoneIcon = ({ size = 17 }: { size?: number }) => <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round"><path d="M-6.5 6.5L-4.6 -1.2L8 -8L1.2 4.6Z" fill="currentColor" fillOpacity={0.28} /><circle cx={-7} cy={7} r={2.6} /></svg>;
