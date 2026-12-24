import { create } from 'zustand';
import { useEditor } from '../../core/store';
import { compile } from '../compile';
import { print, type Part, type Puppet, type Value } from '../doc';
import { baseOf, bothOf, setPose, tidyWeights, trackValue, writeKey } from '../edit';
import { film } from '../frames';
import type { Doc, St } from '../runtime';
import type { ShapeKind } from '../shape';

/** What the character Studio is showing. The character itself is `project.puppet`, one text, in the editor's own store and history. */

export type Page = 'draw' | 'rig' | 'animate' | 'states' | 'deliver';
export type Tool = 'select' | 'pen' | 'hand' | 'pin' | 'bone' | 'bind' | ShapeKind;
/** which clip or pose the Animate page is writing to */
export interface Target { kind: 'clip' | 'pose'; name: string }
/** a key in the timeline */
export interface KeyRef { target: string; prop: string; t: number }

interface Ui {
  page: Page; tool: Tool;
  /** ids of parts, the far side of a pair included */
  sel: string[];
  /** editing the points of the selected outline; and which point */
  points: boolean; node: number | null;
  /** showing how much each bone has of the points of the selected outline; and which of them are picked */
  weights: boolean; pts: number[];
  /** which of a part's shapes is on the stage while drawing: its own, or another by name */
  variant: string | null;
  /** what is said of one side of a pair is said of both */
  both: boolean;
  on: Target | null; at: number; /** how often a looping clip has been round, so what trails does not start again */ turns: number; playing: boolean; keys: KeyRef[]; graph: boolean; onion: boolean;
  live: boolean; bones: boolean;
  /** the state or the change between states being looked at */
  pick: { kind: 'state' | 'move'; layer: number; i: number } | null;
  zoom: number | null; pan: [number, number];
}
export const useStudio = create<Ui>(() => ({
  page: 'draw', tool: 'select', sel: [], points: false, node: null, weights: false, pts: [], variant: null, both: true, on: null, at: 0, turns: 0, playing: false, keys: [], graph: false, onion: false, live: false, bones: true, pick: null, zoom: null, pan: [0, 0],
}));
export const ui = (patch: Partial<Ui>) => useStudio.setState(patch);
export const select = (sel: string[]) => { const had = useStudio.getState().sel; if (sel.join() !== had.join()) ui({ sel, points: false, node: null, weights: false, pts: [], variant: null }); };

/** To a page. Rigging and animating start with something in hand, so there is a handle to drag: the whole character, unless a part is picked. */
export const goTo = (page: Page) => { const s = useStudio.getState(), root = current().parts.find((x) => !x.parent); ui({ page, playing: false, tool: 'select', points: false, weights: false, pts: [], ...((page === 'rig' || page === 'animate') && !s.sel.length && root ? { sel: [root.id] } : {}) }); };

export const usePuppet = () => { useEditor((s) => s.fontsVersion); return film(useEditor((s) => s.project.puppet ?? '')); };
export const current = () => film(useEditor.getState().project.puppet ?? '').puppet;
/** One change to the character: one step of undo, or part of the last one when the label is the same. */
export function edit<T>(fn: (p: Puppet) => T, label = '', from: Puppet = current()): T {
  const p = structuredClone(from), out = fn(p);
  tidyWeights(p);
  useEditor.getState().setPuppet(print(p), label);
  return out;
}

/** The first selected part, and which side of a pair it is. */
export const useSelected = () => { const { puppet } = usePuppet(), id = useStudio((s) => s.sel[0]); return baseOf(puppet, id); };

export const firstTarget = (p: Puppet): Target | null => (p.clips[0] ? { kind: 'clip', name: p.clips[0].name } : p.poses[0] ? { kind: 'pose', name: p.poses[0].name } : null);
export const targetOf = (p: Puppet, on: Target | null): Target | null => (on && p[on.kind === 'clip' ? 'clips' : 'poses'].some((x) => x.name === on.name) ? on : firstTarget(p));
/** the pose a clip is seen with: that of the first state that plays it */
const posesWith = (p: Puppet, clip: string) => p.layers.flatMap((l) => l.states).find((s) => s.play?.includes(clip))?.pose;

/**
 * The character as a page shows it: at rest while it is drawn and rigged — nothing playing, nothing
 * moving by itself — and one clip or one pose while it is animated.
 */
export function scene(p: Puppet, page: Page, on: Target | null, sel?: string, variant?: string | null): Doc {
  if (page === 'animate') return compile({ ...p, blink: undefined, parts: p.parts.map((x) => ({ ...x, blink: undefined })), layers: on ? [{ name: 'main', states: [on.kind === 'clip' ? { name: on.name, play: [on.name], pose: posesWith(p, on.name) } : { name: on.name, pose: [on.name] }], moves: [] }] : [] });
  return compile({ ...p, blink: undefined, layers: [], poses: [], clips: [], parts: p.parts.map((x) => ({ ...x, move: undefined, ...(variant && x.id === sel && x.variants?.[variant] ? { shape: x.variants[variant], variants: undefined } : {}) })) });
}

export const indexOf = (d: Doc, id: string) => d.parts.findIndex((q) => q.id === id);
/** the matrix a part's place is said in */
export const parentMatrix = (d: Doc, st: St, i: number) => (d.parts[i].p < 0 ? [1, 0, 0, 1, d.w / 2, d.h / 2] : st.m[d.parts[i].p]);
/** back through a matrix; `turn` only leaves out where it is, for a distance */
export const undo = (m: number[], x: number, y: number, turn = false): [number, number] => { const det = m[0] * m[3] - m[1] * m[2] || 1e-6, a = x - (turn ? 0 : m[4]), b = y - (turn ? 0 : m[5]); return [(m[3] * a - m[2] * b) / det, (m[0] * b - m[1] * a) / det]; };
export const round = (v: number, step = 0.1) => { const k = Math.round(1 / step); return Math.round(v * k) / k || 0; };

// ---------------------------------------------------------------------------
// what the Animate page writes

/** what a change to a part is said of: it, or it and its pair */
export function sayTo(p: Puppet, id: string, both: boolean): string { const b = baseOf(p, id); return b?.other && both ? bothOf(p, b.part.id, b.mirrored ? id : b.other) : id; }
/** the tracks or settings that move a part here, the ones said of a group of parts included */
export function valueOn(p: Puppet, on: Target | null, target: string, prop: string, at: number): Value | undefined {
  if (!on) return undefined;
  if (on.kind === 'pose') return p.poses.find((x) => x.name === on.name)?.set.find((s) => s.target === target && s.prop === prop)?.value;
  const t = p.clips.find((c) => c.name === on.name)?.tracks.find((x) => x.target === target && x.prop === prop);
  return t && trackValue(t, at);
}
export function say(p: Puppet, on: Target, target: string, prop: string, at: number, v: Value) { if (on.kind === 'pose') setPose(p, on.name, target, prop, v); else writeKey(p, on.name, target, prop, at, v); }

/** the playhead for panels: exact when stopped, eight times a second while it plays */
export const usePlayTime = () => useStudio((s) => (s.playing ? Math.floor(s.at / 125) * 125 : s.at));
export const isLive = (s: Ui) => s.live || s.page === 'states' || s.page === 'deliver';
export type { Part };

/** the look and the turn, which clips and poses move as if they were a part */
export const GAZE: Record<string, { x: string; y: string; help: string }> = {
  look: { x: 'Gaze X', y: 'Gaze Y', help: '-1 to 1. Everything that goes with the gaze goes with it, on top of what the pointer does' },
  turn: { x: 'Turn X', y: 'Turn Y', help: 'The whole of it turned like a card: 1 is a quarter turn, 4 goes round once' },
};
