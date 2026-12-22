import { transformSync } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { compOf } from '../core/comp';
import { builtinPresets, defaultProject } from '../core/defaults';
import { flattenPath } from '../core/path';
import { buildScene, evaluateRig, type SceneItem } from '../core/scene';
import { asTimeline, type Project } from '../core/types';
import { EditorSession } from '../engine/session';
import { buildLive, poseTime, type LiveOptions } from './live';

/**
 * The generated file is run, not read: compiled, rendered, and its outlines measured against
 * what the engine draws for the same pose, look and eyes.
 */
type Props = { mood?: string; yaw?: number; pitch?: number; openness?: number };
const h = React.createElement;
const shared = <T,>(value: T) => ({ get: () => value });
/** Reanimated, standing still: every worklet is called once, with the values it has. */
const NATIVE: Record<string, unknown> = {
  react: { ...React, useEffect: () => {} },
  'react/jsx-runtime': undefined,
  'react-native': { View: ({ children, accessibilityLabel }: { children: React.ReactNode; accessibilityLabel: string }) => h('div', { 'aria-label': accessibilityLabel }, children) },
  'react-native-svg': { __esModule: true, default: ({ children, viewBox }: { children: React.ReactNode; viewBox: string }) => h('svg', { viewBox }, children), Path: 'path' },
  'react-native-reanimated': {
    __esModule: true,
    default: { createAnimatedComponent: () => ({ animatedProps, fill }: { animatedProps: object; fill: string }) => h('path', { ...animatedProps, fill }) },
    Easing: {}, useReducedMotion: () => false, useSharedValue: shared, withTiming: (v: number) => v,
    useDerivedValue: <T,>(f: () => T) => shared(f()), useAnimatedProps: <T,>(f: () => T) => f(),
  },
};
function load(source: string): (p: Props) => string {
  const { code } = transformSync(source, { loader: 'tsx', format: 'cjs', jsx: 'transform' });
  const module = { exports: {} as { default: React.FC<Props> } };
  // eslint-disable-next-line no-new-func
  new Function('require', 'module', 'exports', 'React', code)((id: string) => NATIVE[id] ?? (id === 'react' ? React : undefined), module, module.exports, React);
  return (p) => renderToStaticMarkup(h(module.exports.default, p));
}
const source = (p: Project, o?: LiveOptions) => new TextDecoder().decode(buildLive(p, o).bytes);

type Box = [number, number, number, number];
const boxOf = (pts: { x: number; y: number }[]): Box => [Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y))];
function drawn(markup: string) {
  return [...markup.matchAll(/<path d="([^"]+)" (?:fill="[^"]*" )?fill-opacity="([^"]+)"/g)].map(([, d, alpha]) => ({ box: boxOf(flattenPath(d, 256)), alpha: Number(alpha) }));
}
function expected(s: SceneItem): Box {
  const a = (s.rotation * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), pts: { x: number; y: number }[] = [];
  if (s.path) for (const q of flattenPath(s.path, 256)) pts.push({ x: q.x * s.w, y: q.y * s.h });
  else for (let i = 0; i < 256; i++) {
    const t = (i / 256) * 2 * Math.PI, r = Math.min(s.w, s.h) / 2;
    pts.push(s.shape === 'ellipse' ? { x: (Math.cos(t) * s.w) / 2, y: (Math.sin(t) * s.h) / 2 }
      : { x: Math.cos(t) * r + Math.sign(Math.cos(t)) * (s.w / 2 - r), y: Math.sin(t) * r + Math.sign(Math.sin(t)) * (s.h / 2 - r) });
  }
  return boxOf(pts.map((q) => ({ x: s.cx + q.x * c - q.y * n, y: s.cy + q.x * n + q.y * c })));
}

/** the furthest any edge of any shape is from where the engine draws it, in composition px */
function worst(p: Project, state: string, render: (q: Props) => string, atMs: number, looks: [number, number, number][]) {
  let off = 0, where = '';
  const rig = evaluateRig(asTimeline(p, p.timelines.find((t) => t.name === state)!.id), atMs);
  for (const [yaw, pitch, openness] of looks) {
    const turned = structuredClone(rig);
    const body = turned.nodes[turned.rootId];
    body.surface.yaw += yaw; body.surface.pitch += pitch;
    for (const n of Object.values(turned.nodes)) if (n.eye) n.eye.openness *= openness;
    const scene = buildScene(turned, compOf(p));
    const paths = drawn(render({ mood: state, yaw, pitch, openness }));
    // the generated file draws the body, then the features by zIndex
    const face = Object.values(turned.nodes).find((n) => n.parentId === turned.rootId && n.kind === 'group' && n.role === 'face' && n.visible);
    const features = Object.values(turned.nodes).filter((n) => n.parentId === (face?.id ?? turned.rootId) && n.visible && (n.kind === 'eye' || n.kind === 'primitive')).sort((a, b) => a.zIndex - b.zIndex);
    expect(paths.length).toBe(1 + features.length);
    [body, ...features].forEach((n, i) => {
      const item = scene.find((s) => s.id === n.id), got = paths[i];
      if (!item || item.color.a < 0.02 || Math.min(item.w, item.h) < 0.5) { if (got.alpha > 0.03 && got.box[2] - got.box[0] > 1) { off = 999; where = `${n.name} should not be seen at ${yaw},${pitch}`; } return; }
      const want = expected(item);
      const d = Math.max(...want.map((v, k) => Math.abs(v - got.box[k])), Math.abs(item.color.a - got.alpha) * 20);
      if (d > off) { off = d; where = `${n.name} at ${yaw},${pitch},${openness}: ${got.box.map((v) => v.toFixed(1))} for ${want.map((v) => v.toFixed(1))}, alpha ${got.alpha} for ${item.color.a}`; }
    });
  }
  return { off, where };
}
const LOOKS: [number, number, number][] = [];
for (const yaw of [-70, -30, 0, 20, 45, 100]) for (const pitch of [-40, 0, 25]) LOOKS.push([yaw, pitch, yaw === 20 ? 0.3 : 1]);

it('draws what the engine draws, on both targets, for every look', () => {
  const p = defaultProject();
  p.timelines[0].name = 'Idle';
  for (const target of ['react', 'react-native'] as const) {
    const live = buildLive(p, { target });
    const render = load(new TextDecoder().decode(live.bytes));
    for (const [state, { poseAtMs }] of Object.entries(live.info.moods as Record<string, { poseAtMs: number }>)) {
      const w = worst(p, state, render, poseAtMs, LOOKS);
      expect(w.off, `${target} ${state} ${w.where}`).toBeLessThan(0.5);
    }
  }
});

it('draws the held pose of every built-in', async () => {
  const bad: string[] = [];
  const s = await EditorSession.open(defaultProject());
  await s.invoke('add_timeline', { name: 'Mood' });
  const blank = JSON.stringify(s.project.timelines);
  for (const [i, preset] of builtinPresets().entries()) {
    if (i) await s.invoke('history_undo');
    expect(JSON.stringify(s.project.timelines), `before ${preset.name}`).toBe(blank);
    await s.invoke('add_preset_to_timeline', { preset: preset.name });
    const p = s.project, tl = p.timelines.find((t) => t.id === p.activeTimelineId)!;
    const atMs = poseTime(p, tl);
    // an outline that ripples has no held pose; the export says it leaves that out
    if (p.rig.nodes.body?.effects?.some((e) => e.kind === 'wave' || e.kind === 'jitter')) { expect(buildLive(p).warnings.join()).toMatch(/wave|jitter/); continue; }
    const w = worst(p, tl.name, load(source(p, { target: 'react', poses: { [p.timelines[0].name]: 0, Mood: atMs } })), atMs, LOOKS.filter((_, i) => i % 3 === 0));
    if (w.off >= 0.5) bad.push(`${preset.name} @${atMs}: ${w.off.toFixed(2)} ${w.where}`);
  }
  expect(bad).toEqual([]);
}, 120_000);     // every preset there is, drawn: 12 seconds of work, more on a busy machine

it('says what it leaves out, picks the moment asked for, and refuses what is not there', async () => {
  const s = await EditorSession.open(defaultProject());
  await s.invoke('add_layer', { type: 'hand' });
  const p = structuredClone(s.project);
  p.timelines[0].name = 'Idle "one"';
  p.name = 'A */ name';
  const body = p.rig.nodes[p.rig.rootId];
  body.effects = [{ kind: 'glow', params: {} }];
  body.stroke = { enabled: true, color: { r: 0, g: 0, b: 0, a: 1 }, width: 4 } as typeof body.stroke;
  const live = buildLive(p, { target: 'react', poses: { 'Idle "one"': 120 } });
  expect(live.warnings.join('\n')).toMatch(/Body: glow, its stroke are not in the live component/);
  expect(live.warnings.join('\n')).toMatch(/hand: this layer is not in the live component/i);
  expect(live.info.moods).toEqual({ 'Idle "one"': { poseAtMs: 120 } });
  // a name with quotes or a comment's end in it is still a file that compiles
  expect(load(source(p, { target: 'react' }))({})).toContain('viewBox');
  expect(load(source(p))({})).toContain('viewBox');
  // an eye blinked all the way to 0 is a line, not an eye that is gone
  const Buddy = load(source(p, { target: 'react' }));
  expect(Buddy({ openness: 0 })).toBe(Buddy({ openness: 0.06 }));
  expect(Buddy({ openness: 0 })).not.toBe(Buddy({ openness: 1 }));
  expect(() => buildLive(p, { poses: { Nope: 1 } })).toThrow('There is no state "Nope"');
  expect(() => buildLive({ ...p, rig: { ...p.rig, nodes: {} } })).toThrow('no mascot');
});
