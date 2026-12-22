import { blobOf } from '../core/blob';
import { compOf } from '../core/comp';
import { bodyTurnScale, effectiveYaw, silhouetteScale } from '../core/curvature';
import { aligned, naturalOutline } from '../core/path';
import { buildScene, evaluateRig, stretchOf } from '../core/scene';
import { easingToBezier, initialState } from '../core/stateMachine';
import { asTimeline, rigOf, type ColorStop, type Project, type Rig, type RigNode, type Timeline, type Vec2 } from '../core/types';
import { sceneBounds, unionBounds, type Bounds } from '../ui/Mascot';

/**
 * The live mascot: one component an app owns, with no Blooby in it at runtime.
 *
 * The other exports are recordings. This one is the character: the pose of every state is
 * written out as numbers, and the sphere maths of core/curvature.ts beside them, so the head
 * can follow a finger and the mood can change while it runs. `place` in the generated file is
 * the same arithmetic as `buildScene`, for a body, a face and the shapes on it —
 * live.test.ts holds the two to half a pixel of each other.
 */
export interface LiveOptions {
  target?: 'react-native' | 'react';
  /** state name → the ms whose pose is that mood; otherwise `poseTime` picks one */
  poses?: Record<string, number>;
}

const OUTLINE_POINTS = 96;
const r3 = (v: number) => Math.round(v * 1000) / 1000 || 0;
const r6 = (v: number) => Number(v.toFixed(6));
const rounded = <T extends Record<string, number>>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r3(v)])) as T;
const hex = (c: ColorStop) => `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const bodyOf = (rig: Rig): RigNode | undefined => rig.nodes[rig.rootId];
const faceOf = (rig: Rig) => Object.values(rig.nodes).find((n) => n.parentId === rig.rootId && n.kind === 'group' && n.role === 'face' && n.visible);
/** the simple shapes on the face (or, with no face, on the body): the eyes first of all */
const featuresOf = (rig: Rig) => {
  const on = faceOf(rig)?.id ?? rig.rootId;
  return Object.values(rig.nodes).filter((n) => n.parentId === on && n.visible && (n.kind === 'eye' || n.kind === 'primitive')).sort((a, b) => a.zIndex - b.zIndex);
};

/**
 * Which moment of a state stands for it as a mood: the pose it holds longest away from rest.
 *
 * Every built-in opens and closes on the resting pose, so its first frame says nothing, and
 * its extreme is often a blink or an overshoot passed straight through. What a viewer reads as
 * "happy" is what is held. A state that never leaves rest, or never stops moving, is its first frame.
 */
export function poseTime(project: Project, tl: Timeline): number {
  const p = asTimeline(project, tl.id);
  const step = Math.max(40, tl.timelineDurationMs / 200);
  const look = (t: number) => {
    const rig = evaluateRig(p, t), out: number[] = [];
    for (const n of [bodyOf(rig), faceOf(rig), ...featuresOf(rig)]) {
      if (!n) continue;
      const s = stretchOf(n), o = n.surface.flatOffset;
      // each in units of "enough to notice"
      out.push((o?.x ?? 0) / 10, (o?.y ?? 0) / 10, s.x / 0.08, s.y / 0.08, n.transform.rotation / 5, n.surface.yaw / 8, n.surface.pitch / 8, (n.eye?.openness ?? 1) / 0.2, (n.transform.length ?? 1) / 0.2);
    }
    return out;
  };
  const far = (a: number[], b: number[]) => (a.length === b.length ? Math.max(0, ...a.map((v, i) => Math.abs(v - b[i]))) : 99);
  const rest = look(0);
  let best = { ms: 0, at: 0 }, from = 0, start = rest;
  for (let t = step; t <= tl.timelineDurationMs; t += step) {
    const now = look(t);
    if (far(now, start) > 0.6) { from = t; start = now; continue; }
    if (t - from >= 200 && t - from > best.ms && far(start, rest) >= 1) best = { ms: t - from, at: (from + t) / 2 };
  }
  return Math.round(best.at);
}

// ---------------------------------------------------------------------------
// one mood, as numbers

function poseOf(rig: Rig, width: number, height: number) {
  const body = bodyOf(rig)!, face = faceOf(rig);
  const z = body.parentId === null && body.depth?.z ? 1000 / Math.max(50, 1000 + body.depth.z) : 1;
  const k = (rig.camera.zoom ?? 1) * z;
  const st = stretchOf(body), at = body.surface.flatOffset ?? { x: 0, y: 0 }, pivot = body.anchor ?? { x: 0, y: 0 };
  const sf = face ? stretchOf(face) : { x: 1, y: 1 }, fo = face?.surface.flatOffset ?? { x: 0, y: 0 };
  const mean = (s: { x: number; y: number }) => Math.sqrt(Math.max(1e-6, s.x * s.y));
  const seen = body.presence ?? 1, bodyAlpha = (body.opacity ?? 1) * (face?.opacity ?? 1);
  const paint = (n: RigNode) => (n.fill?.enabled === false ? 0 : n.fill?.opacity ?? 1) * n.color.a;
  const cum = k * mean(st) * mean(sf);
  return {
    body: rounded({
      x: width / 2 + (rig.camera.offset.x + at.x + pivot.x) * k, y: height / 2 + (rig.camera.offset.y + at.y + pivot.y) * k,
      rx: body.size.x * st.x * k, ry: (body.size.y || body.size.x) * st.y * k,
      pivotX: pivot.x * st.x * k, pivotY: pivot.y * st.y * k,
      roll: body.transform.rotation, yaw: body.surface.yaw + (body.depth?.rotateY ?? 0), pitch: body.surface.pitch + (body.depth?.rotateX ?? 0),
      alpha: seen * bodyAlpha * paint(body), seen,
    }),
    face: rounded({
      x: fo.x * st.x * k, y: fo.y * st.y * k, sx: sf.x, sy: sf.y, scale: mean(sf),
      roll: face?.transform.rotation ?? 0, yaw: face?.surface.yaw ?? 0, pitch: face?.surface.pitch ?? 0,
    }),
    features: new Map(featuresOf(rig).map((n) => {
      const s = stretchOf(n), o = n.surface.flatOffset ?? { x: 0, y: 0 }, there = n.presence ?? 1;
      return [n.id, rounded({
        yaw: effectiveYaw(n), pitch: n.surface.pitch, x: o.x * st.x * sf.x * k, y: o.y * st.y * sf.y * k,
        w: Math.abs(n.size.x * s.x * Math.cos(((n.depth?.rotateY ?? 0) * Math.PI) / 180) * cum) * there,
        h: Math.abs(n.size.y * (n.transform.length ?? 1) * s.y * Math.cos(((n.depth?.rotateX ?? 0) * Math.PI) / 180) * cum) * there,
        open: n.eye?.openness ?? 1, roll: n.transform.rotation, alpha: there * (n.opacity ?? 1) * bodyAlpha * paint(n),
      })];
    })),
  };
}

const outlineOf = (n: RigNode) => n.shapePath ?? blobOf(n.blob);

/** Evenly spaced points step over a sharp corner; the nearest one is moved onto it. */
function cornered(points: Vec2[], d: string): Vec2[] {
  const out = [...points];
  for (const [, , args] of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
    const [x, y] = args.trim().split(/[\s,]+/).map(Number).slice(-2);
    let near = 0;
    out.forEach((q, i) => { if (Math.hypot(q.x - x, q.y - y) < Math.hypot(out[near].x - x, out[near].y - y)) near = i; });
    out[near] = { x, y };
  }
  return out;
}

const NOT_ON_FACE = 'this layer (attach it to the face in every state: set_layer_attachment, mode "mascot", anchor "face")';

/** What this format leaves behind, by layer, in words a person can act on. */
function leftOut(moods: { tl: Timeline; rig: Rig }[]): string[] {
  const why = new Map<string, Set<string>>();
  const add = (name: string, what: string) => why.set(name, (why.get(name) ?? new Set()).add(what));
  for (const { tl, rig } of moods) {
    const face = faceOf(rig), drawn = new Set([rig.rootId, face?.id, ...featuresOf(rig).map((n) => n.id)]);
    for (const n of Object.values(rig.nodes)) {
      if (!drawn.has(n.id)) { if (n.visible && !n.guide && (n.presence ?? 1) > 0 && (n.opacity ?? 1) > 0) add(n.name, n.kind === 'primitive' ? NOT_ON_FACE : 'this layer'); continue; }
      const fx = (n.effects ?? []).filter((e) => e.enabled !== false).map((e) => e.kind);
      for (const what of [...fx, ...(n.stroke?.enabled ? ['its stroke'] : []), ...(n.gradient ? ['its gradient'] : []), ...(n.mask ? ['its mask'] : []), ...(n.blend && n.blend !== 'normal' ? ['its blend mode'] : [])]) add(n.name, what);
      if (n.id !== rig.rootId && (n.anchor?.x || n.anchor?.y)) add(n.name, 'its pivot');
      if (n.id === face?.id && n.surface.mapped) add(n.name, 'a face placed on the sphere');
    }
    for (const m of tl.modifiers) add(rig.nodes[m.nodeId]?.name ?? 'Camera', `${m.kind} (a mood is one held pose)`);
    for (const e of tl.emitters ?? []) add(e.name, 'particles');
  }
  const first = moods[0].rig;
  for (const { tl, rig } of moods.slice(1)) {
    for (const n of [bodyOf(rig)!, ...featuresOf(rig)]) if (first.nodes[n.id] && hex(first.nodes[n.id].color) !== hex(n.color)) add(n.name, `its colour in ${tl.name} (pass colors from the app)`);
  }
  return [...why].map(([name, what]) => `${name}: ${[...what].join(', ')} ${what.size > 1 ? 'are' : 'is'} not in the live component`);
}

// ---------------------------------------------------------------------------

export function buildLive(project: Project, o: LiveOptions = {}) {
  const target = o.target ?? 'react-native';
  const comp = compOf(project);
  const start = initialState(project);
  // the state it opens in is the default mood, and the one the others are measured against
  const states = [start, ...project.timelines.filter((t) => t.id !== start.id)].filter((t) => bodyOf(rigOf(project, t)));
  if (!states.length) throw new Error('There is no mascot in this project: the live component draws a body with a face.');
  const unknown = Object.keys(o.poses ?? {}).find((n) => !states.some((t) => t.name === n));
  if (unknown) throw new Error(`There is no state "${unknown}". States: ${states.map((t) => t.name).join(', ')}.`);

  const moods = states.map((tl) => {
    const atMs = o.poses?.[tl.name] ?? poseTime(project, tl);
    const rig = evaluateRig(asTimeline(project, tl.id), atMs);
    return { tl, atMs, rig, pose: poseOf(rig, comp.width, comp.height) };
  });

  // every feature any mood has; one a mood lacks is there, invisible, so the blend has both ends
  const features = new Map<string, { node: RigNode; key: string }>();
  const keys = new Set(['body', 'face']);
  for (const m of moods) {
    for (const n of featuresOf(m.rig)) {
      if (features.has(n.id)) continue;
      const base = n.name.replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ?? '').toUpperCase()).replace(/^[^A-Za-z]+/, '').replace(/^./, (c) => c.toLowerCase()) || 'shape';
      let key = base;
      for (let i = 2; keys.has(key); i++) key = `${base}${i}`;
      keys.add(key);
      features.set(n.id, { node: n, key });
    }
  }

  // an outline drawn by hand in any mood is points in every mood, matched so they can blend
  const shapes = new Map<string, { kind: 'ellipse' | 'pill' | 'outline'; outlines: number[][] }>();
  for (const [id, first] of [[project.rig.rootId, bodyOf(moods[0].rig)!] as const, ...[...features].map(([k, f]) => [k, f.node] as const)]) {
    const nodes = moods.map((m) => (id === project.rig.rootId ? bodyOf(m.rig)! : m.rig.nodes[id] ?? first));
    const round = first.kind === 'body' || first.primitive?.shape === 'circle';
    if (!nodes.some(outlineOf)) { shapes.set(id, { kind: round ? 'ellipse' : 'pill', outlines: [] }); continue; }
    const d = nodes.map((n) => outlineOf(n) ?? naturalOutline(n));
    shapes.set(id, { kind: 'outline', outlines: d.map((x, i) => {
      const a = aligned(d[0], x, OUTLINE_POINTS);
      return a ? cornered(i ? a.pb : a.pa, x).flatMap((q) => [r3(q.x), r3(q.y)]) : [];
    }) });
  }

  // the frame: everywhere the mascot reaches, looking any way, in any mood
  let box: Bounds | null = null;
  const drawn = new Set([...features.keys()]);
  for (const m of moods) {
    for (const yaw of [-50, 0, 50]) for (const pitch of [-35, 0, 35]) {
      const rig = structuredClone(m.rig), body = bodyOf(rig)!;
      body.surface.yaw += yaw; body.surface.pitch += pitch;
      box = unionBounds(box, sceneBounds(buildScene(rig, comp).filter((s) => s.id === rig.rootId || drawn.has(s.id)).map((s) => (s.id === rig.rootId ? { ...s, w: Math.max(s.w, s.h) / Math.SQRT2, h: Math.max(s.w, s.h) / Math.SQRT2 } : s))));
    }
  }
  const b = box!, pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.04;
  const view = { x: Math.floor(b.x0 - pad), y: Math.floor(b.y0 - pad), w: Math.ceil(b.x1 - b.x0 + 2 * pad), h: Math.ceil(b.y1 - b.y0 + 2 * pad) };

  const cam = moods[0].rig.camera;
  const source = component({
    target, name: project.name, view, camera: cam, limb: silhouetteScale(cam.fov, cam.distance),
    body: { fill: hex(bodyOf(moods[0].rig)!.color), shape: shapes.get(project.rig.rootId)!.kind },
    features: [...features].map(([id, f]) => ({ key: f.key, eye: f.node.kind === 'eye', mapped: f.node.surface.mapped, fill: hex(f.node.color), shape: shapes.get(id)!.kind })),
    moods: moods.map((m, i) => ({
      name: m.tl.name, ms: m.tl.transitionMs ?? 300, ease: easingToBezier(m.tl.transitionEasing ?? { type: 'preset', name: 'easeInOut' }).map(r3), atMs: m.atMs,
      body: { ...m.pose.body, outline: shapes.get(project.rig.rootId)!.outlines[i] },
      face: m.pose.face,
      features: Object.fromEntries([...features].map(([id, f]) => {
        const other = moods.find((x) => x.pose.features.has(id))!.pose.features.get(id)!;
        return [f.key, { ...(m.pose.features.get(id) ?? { ...other, alpha: 0 }), outline: shapes.get(id)!.outlines[i] }];
      })),
    })),
  });
  return {
    filename: 'Mascot.tsx', mimeType: 'text/plain', bytes: new TextEncoder().encode(source) as Uint8Array<ArrayBuffer>,
    warnings: leftOut(moods),
    info: { target, moods: Object.fromEntries(moods.map((m) => [m.tl.name, { poseAtMs: m.atMs }])) } as Record<string, unknown>,
  };
}

// ---------------------------------------------------------------------------
// the file

type Shape = 'ellipse' | 'pill' | 'outline';
type Numbers = Record<string, number | number[] | undefined>;
interface Spec {
  target: 'react-native' | 'react'; name: string; view: { x: number; y: number; w: number; h: number };
  camera: { fov: number; distance: number }; limb: number;
  body: { fill: string; shape: Shape };
  features: { key: string; eye: boolean; mapped: boolean; fill: string; shape: Shape }[];
  moods: { name: string; ms: number; ease: number[]; atMs: number; body: Numbers; face: Numbers; features: Record<string, Numbers> }[];
}

const literal = (o: Numbers) => `{ ${Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join(', ')} }`;

function component(s: Spec): string {
  const native = s.target === 'react-native';
  // every function the UI thread runs says so; on the web there is only one thread
  const w = native ? "\n  'worklet';" : '';
  const eyes = s.features.filter((f) => f.eye), others = s.features.filter((f) => !f.eye);
  const uses = (k: Shape) => s.body.shape === k || s.features.some((f) => f.shape === k);
  const first = JSON.stringify(s.moods[0].name);
  // the first mood, half way to the second: an example that uses names this file really has
  const other = JSON.stringify((s.moods[1] ?? s.moods[0]).name);
  const wide = Math.min(Math.max(s.camera.fov, 0), 89) / 90, far = Math.max(s.camera.distance, 1.2);
  const fillOf = (f: { eye: boolean; fill: string }) => (f.eye ? `colors?.eyes ?? '${f.fill}'` : `'${f.fill}'`);
  const colorsType = `{ body?: string${eyes.length ? '; eyes?: string' : ''} }`;

  const maths = `type Body = { x: number; y: number; rx: number; ry: number; pivotX: number; pivotY: number; roll: number; yaw: number; pitch: number; alpha: number; seen: number };
type Face = { x: number; y: number; sx: number; sy: number; scale: number; roll: number; yaw: number; pitch: number };
type Feature = { yaw: number; pitch: number; x: number; y: number; w: number; h: number; open: number; roll: number; alpha: number };
${uses('outline') ? '/** a hand-drawn outline, as x, y, x, y… in a unit box */\ntype Outline = { outline: number[] };\n' : ''}type Pose = {
  body: Body${s.body.shape === 'outline' ? ' & Outline' : ''};
  face: Face;
${s.features.map((f) => `  ${f.key}: Feature${f.shape === 'outline' ? ' & Outline' : ''};`).join('\n')}
};

/** One pose per state in Blooby. ms and ease are how it is blended into. */
const MOODS = {
${s.moods.map((m) => `  ${JSON.stringify(m.name)}: {
    ms: ${m.ms}, ease: [${m.ease.join(', ')}],
    pose: {
      body: ${literal(m.body)},
      face: ${literal(m.face)},
${s.features.map((f) => `      ${f.key}: ${literal(m.features[f.key])},`).join('\n')}
    },
  },`).join('\n')}
} satisfies Record<string, { ms: number; ease: [number, number, number, number]; pose: Pose }>;

export type Mood = keyof typeof MOODS;

const RAD = Math.PI / 180;
/** a shut eye is a thin line: at 0 it would not be drawn at all */
const SHUT = 0.06;
/** how far the drawn body reaches past the sphere its features sit on, seen in perspective */
const LIMB = ${r6(s.limb)};

const lerp = (a: number, b: number, t: number) => {${native ? " 'worklet';" : ''} return a + (b - a) * t; };

function mix<T extends object>(a: T, b: T, t: number): T {${w}
  const out: Record<string, unknown> = {};
  for (const [k, from] of Object.entries(a)) {
    const to = (b as Record<string, unknown>)[k];
    out[k] = Array.isArray(from) ? from.map((v: number, i) => lerp(v, (to as number[])[i], t)) : lerp(from as number, to as number, t);
  }
  return out as T;
}
function mixPose(a: Pose, b: Pose, t: number): Pose {${w}
  return { body: mix(a.body, b.body, t), face: mix(a.face, b.face, t)${s.features.map((f) => `, ${f.key}: mix(a.${f.key}, b.${f.key}, t)`).join('')} };
}

/** where a shape is drawn: its centre, size, roll in radians, and opacity */
type Placed = { x: number; y: number; w: number; h: number; roll: number; alpha: number };

/**
 * A shape on the head. The head is a sphere, so a feature is placed by two angles: turning the
 * head carries it round in an arc, narrows it towards the edge, and hides it behind.
 */
function onHead(f: Feature, head: { x: number; y: number; rx: number; ry: number; kx: number; ky: number; roll: number; yaw: number; pitch: number }, mapped: boolean, open: number): Placed {${w}
  let px = 0, py = 0, sx = 1, sy = 1, seen = 1;
  if (mapped) {
    // the feature's direction from the centre of the sphere, then turned with the head
    const nx = Math.sin(f.yaw * RAD) * Math.cos(f.pitch * RAD), ny = Math.sin(f.pitch * RAD), nz = Math.cos(f.yaw * RAD) * Math.cos(f.pitch * RAD);
    const cy = Math.cos(head.yaw), siy = Math.sin(head.yaw), cp = Math.cos(head.pitch), sp = Math.sin(head.pitch);
    const x = nx * cy + nz * siy, z1 = -nx * siy + nz * cy;
    const y = ny * cp + z1 * sp, z = -ny * sp + z1 * cp;
    const near = ${wide === 0 ? '1' : `${r6(1 - wide)} + ${r6(wide)} * (${far} / (${far} - z))`};
    px = head.rx * x * near; py = head.rx * y * near;
    // squeezed along the line to the centre, by how much it faces away
    const facing = Math.max(z, 0), a = Math.atan2(py, px) - f.roll * RAD, g = Math.cos(2 * a) ** 2;
    sx = (facing + (1 - facing) * Math.sin(a) ** 2 * g) * near;
    sy = (facing + (1 - facing) * Math.cos(a) ** 2 * g) * near;
    const u = Math.min(1, Math.max(0, (z - ${r6(wide / far)}) / 0.14));
    seen = u * u * (3 - 2 * u);
    py *= head.ry / head.rx;
  }
  px += f.x * head.kx; py += f.y * head.ky;
  const c = Math.cos(head.roll), s = Math.sin(head.roll);
  return { x: head.x + px * c - py * s, y: head.y + px * s + py * c, w: f.w * sx, h: f.h * f.open * open * sy, roll: head.roll + f.roll * RAD, alpha: f.alpha * seen };
}

/** Everything on screen for a pose, a look (degrees; right and down are positive) and how open the eyes are. */
export function place(p: Pose, yaw: number, pitch: number, openness: number) {${w}
  const { body, face } = p;
  const turn = (body.yaw + yaw) * RAD, nod = (body.pitch + pitch) * RAD;
  // the body narrows a little as it turns: not physics, but a turning circle looks still without it
  const kx = 1 - ${r3((1 - bodyTurnScale(90, 0).sx))} * Math.abs(Math.sin(turn)), ky = 1 - ${r3((1 - bodyTurnScale(0, 90).sy))} * Math.abs(Math.sin(nod));
  const roll = body.roll * RAD, c = Math.cos(roll), s = Math.sin(roll);
  const ax = face.x * kx - body.pivotX * kx, ay = face.y * ky - body.pivotY * ky;
  const x = body.x + ax * c - ay * s, y = body.y + ax * s + ay * c;
  const rx = body.rx * kx, ry = body.ry * ky, faceRoll = roll + face.roll * RAD;
  const head = { x, y, rx: rx * face.scale, ry: ry * face.scale, kx, ky, roll: faceRoll, yaw: turn + face.yaw * RAD, pitch: nod + face.pitch * RAD };
  return {
    body: { x, y, w: rx * LIMB * 2 * face.sx * body.seen, h: ry * LIMB * 2 * face.sy * body.seen, roll: faceRoll, alpha: body.alpha } as Placed,
${s.features.map((f) => `    ${f.key}: onHead(p.${f.key}, head, ${f.mapped}, ${f.eye ? 'openness' : '1'}),`).join('\n')}
  };
}
${uses('ellipse') ? `
function ellipse(p: Placed): string {${w}
  const rx = p.w / 2, ry = p.h / 2, dx = rx * Math.cos(p.roll), dy = rx * Math.sin(p.roll), arc = \`A \${rx} \${ry} \${p.roll / RAD} 1 0\`;
  return \`M \${p.x - dx} \${p.y - dy} \${arc} \${p.x + dx} \${p.y + dy} \${arc} \${p.x - dx} \${p.y - dy} Z\`;
}
` : ''}${uses('pill') ? `
function pill(p: Placed): string {${w}
  const r = Math.min(p.w, p.h) / 2, c = Math.cos(p.roll), s = Math.sin(p.roll);
  const at = (x: number, y: number) => \`\${p.x + x * c - y * s} \${p.y + x * s + y * c}\`;
  const l = p.w / 2 - r, t = p.h / 2 - r, arc = \`A \${r} \${r} 0 0 1\`;
  return p.h >= p.w
    ? \`M \${at(-r, -t)} \${arc} \${at(r, -t)} L \${at(r, t)} \${arc} \${at(-r, t)} Z\`
    : \`M \${at(l, -r)} \${arc} \${at(l, r)} L \${at(-l, r)} \${arc} \${at(-l, -r)} Z\`;
}
` : ''}${uses('outline') ? `
function drawn(p: Placed, points: number[]): string {${w}
  const c = Math.cos(p.roll), s = Math.sin(p.roll);
  let d = '';
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i] * p.w, y = points[i + 1] * p.h;
    d += \`\${i ? 'L' : 'M'} \${p.x + x * c - y * s} \${p.y + x * s + y * c} \`;
  }
  return \`\${d}Z\`;
}
` : ''}`;

  const pathOf = (f: { key: string; shape: Shape }, scene: string, pose: string) => (f.shape === 'outline' ? `drawn(${scene}.${f.key}, ${pose}.${f.key}.outline)` : `${f.shape}(${scene}.${f.key})`);
  const all = [{ key: 'body', shape: s.body.shape, fill: `colors?.body ?? '${s.body.fill}'` }, ...s.features.map((f) => ({ key: f.key, shape: f.shape, fill: fillOf(f) }))];
  const about = `/**
 * ${s.name.replace(/\*\//g, '* /')} — a live mascot, made with Blooby. This file is yours: nothing here needs Blooby to run.
 *
 *     <Mascot mood=${other.includes('\\') ? `{${other}}` : other} size={200} yaw={20} pitch={-5} />
 *
 * To change how it looks, edit the project and export again; the numbers in MOODS come from there.${others.length ? `\n * Drawn on the face besides the eyes: ${others.map((f) => f.key).join(', ')}.` : ''}
 */`;
  const props = (live: string) => `export type MascotProps = {
  /** which pose; changing it blends from wherever the mascot is now */
  mood?: Mood;
  /** degrees the head is turned: right is positive */
  yaw?: ${live};
  /** degrees the head is tipped: down is positive */
  pitch?: ${live};
  /** 1 is the mood's own eyes, 0 is shut — animate it to blink */
  openness?: ${live};
  /** width, in ${native ? 'points' : 'px'} */
  size?: number;
  colors?: ${colorsType};
  /** what a screen reader says */
  label?: string;
  style?: ${native ? 'StyleProp<ViewStyle>' : 'CSSProperties'};
};`;
  const defaults = `mood = ${first}, yaw = 0, pitch = 0, openness = 1, size = 200, colors, label = ${JSON.stringify(s.name)}, style`;
  const viewBox = `${s.view.x} ${s.view.y} ${s.view.w} ${s.view.h}`, tall = s.view.h === s.view.w ? 'size' : `(size * ${s.view.h}) / ${s.view.w}`;

  if (native) {
    return `${about}
import { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useDerivedValue, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

/** a number, or a shared value — which moves the mascot without rendering the component again */
type Live = number | SharedValue<number>;

${props('Live')}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const read = (v: Live) => { 'worklet'; return typeof v === 'number' ? v : v.get(); };

export function Mascot({ ${defaults} }: MascotProps) {
  const reduced = useReducedMotion();
  const blend = useSharedValue(1);
  const between = useSharedValue<{ from: Pose; to: Pose }>({ from: MOODS[mood].pose, to: MOODS[mood].pose });

  const shown = useRef(mood);

  useEffect(() => {
    if (shown.current === mood) return;
    shown.current = mood;
    const { pose, ms, ease } = MOODS[mood];
    const { from, to } = between.get();
    between.set({ from: mixPose(from, to, blend.get()), to: pose });
    blend.set(0);
    blend.set(reduced ? 1 : withTiming(1, { duration: ms, easing: Easing.bezier(ease[0], ease[1], ease[2], ease[3]) }));
  }, [mood, reduced, between, blend]);

  const pose = useDerivedValue(() => mixPose(between.get().from, between.get().to, blend.get()));
  const scene = useDerivedValue(() => place(pose.get(), read(yaw), read(pitch), Math.max(SHUT, read(openness))));
${all.map((f) => `  const ${f.key}Props = useAnimatedProps(() => ({ d: ${pathOf(f, 'scene.get()', 'pose.get()')}, fillOpacity: scene.get().${f.key}.alpha }));`).join('\n')}

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[{ width: size, height: ${tall} }, style]}>
      <Svg width="100%" height="100%" viewBox="${viewBox}">
${all.map((f) => `        <AnimatedPath animatedProps={${f.key}Props} fill={${f.fill}} />`).join('\n')}
      </Svg>
    </View>
  );
}

${maths}
export default Mascot;
`;
  }

  return `${about}
import { useEffect, useRef, useState, type CSSProperties } from 'react';

${props('number')}

export function Mascot({ ${defaults} }: MascotProps) {
  const pose = usePose(mood);
  const scene = place(pose, yaw, pitch, Math.max(SHUT, openness));
  return (
    <svg role="img" aria-label={label} width={size} height={${tall}} viewBox="${viewBox}" style={style}>
${all.map((f) => `      <path d={${pathOf(f, 'scene', 'pose')}} fill={${f.fill}} fillOpacity={scene.${f.key}.alpha} />`).join('\n')}
    </svg>
  );
}

/** The pose now: blended into each new mood over that mood's own time and easing. */
function usePose(mood: Mood): Pose {
  const [pose, setPose] = useState<Pose>(MOODS[mood].pose);
  const now = useRef(pose);
  useEffect(() => {
    const { pose: to, ms, ease } = MOODS[mood], from = now.current;
    if (from === to) return;
    const show = (p: Pose) => { now.current = p; setPose(p); };
    if (!ms || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { show(to); return; }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const done = Math.min(1, Math.max(0, (t - began) / ms));
      show(done === 1 ? to : mixPose(from, to, bezier(ease[0], ease[1], ease[2], ease[3], done)));
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [mood]);
  return pose;
}

/** a CSS cubic-bezier: the y at x */
function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const at = (a: number, b: number, t: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const t = (lo + hi) / 2; if (at(x1, x2, t) < x) lo = t; else hi = t; }
  return at(y1, y2, (lo + hi) / 2);
}

${maths}
export default Mascot;
`;
}
