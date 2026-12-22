import { create } from 'zustand';
import { attachPresetEffects, defaultProject, makeTimeline, uid } from './defaults';
import { isEffectProp, readEffectProp, readProp, writeEffectProp, writeProp } from './props';
import { activeTrackFor, appearanceAt, evaluateRig, fromFrame, lerpAngle, lerpValue, sampleTrack, sceneFrames, valueAt, WORLD } from './scene';
import { makeCurveLayer, makeTextLayer, nextName, writeValue } from './layers';
import { bakeHandles, curveFromPath, curveToPath, type Curve, type CurvePoint } from './curve';
import { onFonts } from './fonts';
import {
  startLayers, addFloaters as addFloatersIn, type FloaterOptions, addMascot as addMascotIn, copyLayers as copyLayersIn, pasteLayers as pasteLayersIn, LAYERS_MARK, type LayerClip, duplicateLayer as duplicateLayerIn, groupLayers as groupLayersIn, removeLayer, reorderLayer as reorderLayerIn,
  saveMascotTemplate as saveMascotTemplateIn, applyScaleAsBase as applyScaleAsBaseIn, setRole as setRoleIn, moveInto as moveIntoIn, showLayerIn as showLayerInIn, ownLayer, pinLimb as pinLimbIn, curveToHose as curveToHoseIn, pinLimbPoint as pinLimbPointIn, setFaceRole as setFaceRoleIn,
  setAppearance as setAppearanceIn, setAttachment as setAttachmentIn, setMorph, topZ, ungroupLayer as ungroupLayerIn,
  type AppearanceRange, type AttachMode, type ReorderTo,
} from './layers';
import { faceOf, laneOf, laneOfMascot, makeFace, mascotOf, type MascotKind } from './mascot';
import { applyEyeAction as applyEyeActionIn, applySquish as applySquishIn } from './squish';
import { applyPose as applyPoseIn } from './poses';
import { presetTargets } from './defaults';
import { textPresetOnto } from './textPresets';
import { compOf } from './comp';
import { naturalOutline } from './path';
import type { MorphMode } from './easing';
import { blockAt, blocksEnd, blockStarts, derivedDuration, insertBlock, mergeTracksForClip, relayoutBlocks } from './timeline';
import { getActiveId, putEntry, setActiveId, uidGallery, type GalleryEntry } from './gallery';
import { fetchCatalog } from './catalog';
import { defaultValues, directTransition, machineOf, nextTransition, slug, type DirectOptions } from './stateMachine';
import { migrateProject, SCHEMA_VERSION } from './migrate';
import { packProject } from './presetRefs';
import type { Block, CurveType, EasingCurve, Emitter, Expression, InputValue, KeyValue, Modifier, Preset, Project, Rig, RigNode, SmCondition, SmInput, SmTransition, TextStyle, Timeline, Track, Transition, Vec2 } from './types';
import { activeTimeline, CAMERA_ID, rigOf, switchTimeline } from './types';
import { film, lengthOf } from '../puppet/frames';

const STORAGE_KEY = 'blooby.project.v1';
const HISTORY_LIMIT = 80;
// a state switch morphs by default (spec: "it should morph") — pass { duration: 0 } to
// opt into an instant cut instead, not the other way around.
const DEFAULT_STATE_TRANSITION_MS = 300;
const DEFAULT_STATE_EASING: EasingCurve = { type: 'preset', name: 'easeInOut' };

/** What a click on the stage does: select and move, pan the view, place a shape, draw a
 *  curve point by point, place text, or turn a mascot's head. */
export type Tool = 'select' | 'hand' | 'shape' | 'pen' | 'text' | 'turn';
/** The right rail's tabs: node (or clip) inspector, eyes, effects, states, copilot, AI apps (MCP). */
export type RailTab = 'node' | 'eyes' | 'fx' | 'states' | 'ai' | 'mcp';

/** The active timeline — every editor action reads/writes through this, never `p.timelines[i]` directly. */
const at = (p: Project): Timeline => activeTimeline(p);

export interface Editor {
  project: Project;
  /** The shared library fetched from Supabase, kept separate from `project.presets` /
   *  `project.expressions` (this file's own embedded lists). Browsing reads both; using
   *  one copies it into the project so a saved file stays self-contained. */
  catalog: Preset[];
  expressionCatalog: Expression[];
  catalogError: string | null;
  selection: string[];
  selectedTrackId: string | null;
  /** the clip currently selected for editing — drives the Effects tab (and future clip
   * inspector) toward "this clip" instead of the whole timeline. Distinct from playhead
   * position: scrubbing through a clip shouldn't silently change what you're editing. */
  selectedBlockId: string | null;
  /** the emitter whose trajectory handles are on the stage, if any */
  selectedEmitterId: string | null;
  /** shape-edit mode: the selected outline's anchors are draggable on the stage. Off, the
   *  stage shows the box and its handles instead — two sets of handles at once fight. */
  editPoints: boolean;
  setEditPoints: (v: boolean) => void;
  playhead: number;
  playing: boolean;
  loop: boolean;
  autoKey: boolean;
  past: Project[];
  future: Project[];
  lastLabel: string;
  lastAt: number;

  /** the timeline active immediately before the last setState/enableState switch — what
   * returnToPreviousState targets. Not undo history; switching states isn't undoable. */
  previousTimelineId: string | null;
  /** a state switch requested with `at` still in the future — checked once per playback
   * frame in App.tsx's tick and fired the instant the playhead reaches it. */
  pendingStateChange: { timelineId: string; atMs: number; durationMs: number; easing: EasingCurve } | null;
  /** an in-progress blended state switch — Stage.tsx (preview only, never export/baking)
   * blends this captured pose toward the new timeline's live animation as it plays out. */
  stateTransition: { fromRig: Rig; durationMs: number; easing: EasingCurve; startedAtMs: number } | null;

  commit: (fn: (p: Project) => void, label?: string) => void;
  /** Sets the project's rule-based character: the whole text of a .bloobypuppet file (guide: puppet). Its canvas becomes the composition. null goes back to the mascot. One undo step. */
  setPuppet: (text: string | null, label?: string) => void;
  /** replace the whole document as ONE undoable step — how a copilot run is reverted or reapplied */
  restoreProject: (p: Project, label?: string) => void;
  railTab: RailTab;
  setRailTab: (t: RailTab) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[]) => void;
  setPlayhead: (t: number) => void;
  setPlaying: (v: boolean) => void;
  toggleAutoKey: () => void;
  setLoop: (loop: boolean) => void;
  selectTrack: (id: string | null) => void;
  selectBlock: (id: string | null) => void;

  setValue: (nodeId: string, property: string, value: KeyValue, label?: string) => void;
  trackFor: (nodeId: string, property: string) => Track | undefined;
  toggleTrack: (nodeId: string, property: string) => void;
  toggleKeyframe: (nodeId: string, property: string) => void;
  addKeyframeNow: (nodeId: string, property: string) => void;
  moveKeyframe: (trackId: string, kfId: string, time: number) => void;
  /** set several keyframes (from a multi-select drag) to explicit absolute times in one
   * undo step — the caller (drag handler) computes each from its own pre-drag time plus
   * a shared delta, so this never compounds across repeated pointermove events. */
  moveKeyframes: (entries: { trackId: string; kfId: string; time: number }[]) => void;
  deleteKeyframe: (trackId: string, kfId: string) => void;
  deleteKeyframes: (ids: { trackId: string; kfId: string }[]) => void;
  setEasing: (trackId: string, kfId: string, easing: EasingCurve) => void;

  addNode: (node: RigNode) => void;
  deleteNode: (id: string) => void;
  updateNode: (id: string, fn: (n: RigNode) => void, label?: string) => void;

  /**
   * Layer operations. Each is one commit — one undo step — over the pure function of the
   * same name in core/layers.ts, which the copilot's tools call too.
   */
  /** on top of everything (a limb keeps its place behind the body); `appearAt` starts it
   *  there on the timeline, which is what pasting at the playhead means */
  addLayer: (node: RigNode | RigNode[], opts?: { appearAt?: number }) => void;
  duplicateLayer: (id: string) => string | null;
  /** the layers `ids` (default: the selection) — a mascot with its parts, keys and clips — as
   *  clipboard text for `pasteLayers`, in this project or another. Changes nothing. */
  copyLayers: (ids?: string[]) => string;
  /** clipboard text from `copyLayers` → NEW layers or mascots in this state, keys and clips
   *  included; a part lands on the same part of the selected mascot. Returns (and selects) the new ids. */
  pasteLayers: (text: string) => string[];
  reorderLayer: (id: string, to: ReorderTo) => void;
  /** world ↔ mascot, keeping the layer where it is on screen */
  setAttachment: (id: string, mode: AttachMode, anchorId?: string) => void;
  groupLayers: (ids: string[]) => void;
  ungroupLayer: (id: string) => void;
  /** in absolute ms; `null` removes every range so the layer is simply always there */
  setAppearance: (nodeId: string, range: AppearanceRange | null, label?: string, entryId?: string) => void;
  setComposition: (patch: Partial<{ width: number; height: number }>) => void;
  /** how the shape keyframe under the playhead becomes the next one */
  setShapeMorph: (nodeId: string, mode: MorphMode, durationMs?: number) => void;
  /**
   * CURRENT → TARGET for one property: a keyframe holding whatever it reads right now at
   * the playhead, and one at `target` after `durationMs`. What "Apply transition" does.
   */
  tweenProperty: (nodeId: string, property: string, target: KeyValue, durationMs: number, easing: EasingCurve) => void;

  /** A new mascot — a look, or a saved one by template id — selected. Returns its body id. */
  addMascot: (kind: MascotKind | { templateId: string }, opts?: { name?: string; x?: number; y?: number }) => string;
  /** Shapes that spring out from behind a mascot and float round it, as a group you can tune together or one by one. Returns the group's id. */
  addFloaters: (opts?: FloaterOptions) => string;
  /** make a layer its mascot's face (any shape or group), or an ordinary layer again */
  setFaceRole: (nodeId: string, on: boolean) => void;
  /** where a node sits in the state editor's graph (a state id, or ANY_STATE) */
  setStateNodePosition: (id: string, at: Vec2) => void;
  /** put every hand and foot of a mascot into a named pose, as keyframes at the playhead when `keyed` */
  applyPose: (mascotId: string, pose: string, keyed: boolean) => void;
  /** bring layers owned by another state into this one, or into every state */
  showLayersIn: (nodeIds: string[], where: 'here' | 'everywhere') => void;
  /** move a layer into another layer (null: the world), keeping it where it is on screen */
  moveInto: (nodeId: string, parentId: string | null) => void;
  /** give a layer a part to play ('' for none) — see core/layers.ts setRole */
  setRole: (nodeId: string, role: string) => void;
  /** bake a mascot's current scale into its size, so scale is 1 again and nothing moves */
  applyScaleAsBase: (mascotId: string) => void;
  /** a face group for a mascot that has none (after its face was deleted), with its eyes and hands */
  addFace: (mascotId: string) => void;
  /** plant a limb's end on the ground where it is now, or lift it without a jump */
  pinLimb: (nodeId: string, on: boolean) => void;
  /** a drawn curve becomes a rubber-hose limb through its start, middle and end — see core/layers.ts */
  curveToHose: (nodeId: string) => void;
  /** pin (or lift) ONE point of a limb — 'a' hip/shoulder, 'b' knee/elbow (or the end of a two-point limb), 'c' ankle/hand — in the world */
  pinLimbPoint: (nodeId: string, key: 'a' | 'b' | 'c', on: boolean) => void;
  /** drop a squish preset onto a layer, starting at the playhead — see core/squish.ts */
  applySquishPreset: (nodeId: string, presetId: string) => void;
  /** a blink, squint or close on these eyes, as openness keyframes from the playhead — see core/squish.ts */
  applyEyeAction: (eyeIds: string[], actionId: string) => void;
  /** a squish preset on several layers at once, in one undo step */
  applySquishTo: (nodeIds: string[], presetId: string) => void;
  saveMascotTemplate: (bodyId: string, name?: string) => void;

  /** A text layer, selected. `at` is a composition point (where the Text tool was clicked). */
  addText: (content?: string, opts?: { at?: Vec2; parentId?: string | null; style?: Partial<TextStyle> }) => string;
  /** A drawn curve from composition points — a pen stroke — selected. Null for under two points. */
  addCurve: (points: CurvePoint[], opts?: { closed?: boolean; type?: CurveType; guide?: boolean }) => string | null;
  /** Typography that is not a keyframable number: the font, alignment, what it follows. */
  setText: (nodeId: string, fn: (t: TextStyle) => void, label?: string) => void;
  /** Reshape a curve by its anchors, written where it shows — a keyframe under autokey. */
  editCurve: (nodeId: string, fn: (c: Curve, type: CurveType) => Curve | null, label?: string) => void;
  /** Smooth, polyline or hand-edited Bézier — switching to Bézier keeps the shape it had. */
  setCurveType: (nodeId: string, type: CurveType) => void;
  /** Bumped whenever a font face arrives, so text is laid out again with its real metrics. */
  fontsVersion: number;
  /** The clip lane the strip shows and presets land in: '' for the first mascot, else a body
   *  id. Selecting a mascot (or any part of one) switches to its lane. */
  activeLane: string;
  setActiveLane: (lane: string) => void;
  /** The stage tool. In the store so the Layers panel's "Curve" can arm the pen. */
  tool: Tool;
  setTool: (tool: Tool) => void;

  loadCatalog: () => Promise<void>;
  /** `mascotId` puts the clip in that mascot's lane, the preset animating that mascot */
  addBlock: (presetId: string, index?: number, mascotId?: string) => void;
  /** the shared engine behind "another timeline from this project" and "a gallery
   * animation" as a clip source (§8/§12/§13) — one copy-tracks-in-as-a-block routine.
   * Only tracks whose nodeId exists in *this* project's rig are ever copied in, which is
   * always every track for a same-project timeline and a safety filter for a gallery one. */
  addClipFrom: (source: { label: string; timeline: Timeline; gallerySource?: Block['gallerySource'] }, index?: number) => void;
  setClipGalleryTimeline: (blockId: string, entry: GalleryEntry, timelineId: string) => void;
  duplicateBlock: (id: string) => void;
  removeBlock: (id: string) => void;
  setBlockDuration: (id: string, ms: number) => void;
  renameBlock: (id: string, name: string) => void;
  setBlockSpeed: (id: string, speed: number) => void;
  setBlockLoop: (id: string, loop: boolean) => void;
  setBlockColor: (id: string, color: string | undefined) => void;
  moveBlock: (id: string, index: number) => void;
  setDurationMode: (mode: 'custom' | 'even') => void;
  setTimelineLoop: (loop: boolean) => void;
  setTimelineDuration: (ms: number) => void;

  setTransition: (afterBlockId: string, patch: Partial<Pick<Transition, 'durationMs' | 'easing'>>) => void;
  removeTransition: (afterBlockId: string) => void;

  /** a new timeline — the base mascot only, or with `copyLayers` a copy of this state's layers (not its animation) */
  addTimeline: (name?: string, opts?: { copyLayers?: boolean }) => void;
  /** a copy of a timeline: its own copy of the layers, and its clips, keys, effects and ranges */
  duplicateTimeline: (id: string) => void;
  renameTimeline: (id: string, name: string) => void;
  deleteTimeline: (id: string) => void;
  setActiveTimeline: (id: string) => void;
  /** the authored blend into a state — what setState uses when given no duration */
  setStateTransition: (id: string, durationMs: number, easing?: EasingCurve) => void;

  /**
   * Programmatic state-machine control (spec §14) — each Timeline is a "state" (matching
   * the dotLottie export, where every timeline already becomes one exported state). The
   * intended public surface: setState for an immediate-or-scheduled switch, enableState as
   * its alias, returnToPreviousState, cancelScheduledState. Matched by name (case-
   * insensitive) or id, so `setState("happy")` reads the way the spec's own examples do.
   * Morphs by default (DEFAULT_STATE_TRANSITION_MS) — pass `{ duration: 0 }` for an
   * instant cut instead; that's the opt-in direction, not the other way around. Also
   * mirrored onto window.blooby for host-app / console use — see main.tsx — so runtime
   * control never requires reaching into editor internals.
   */
  setState: (nameOrId: string, opts?: { at?: number; duration?: number; easing?: EasingCurve }) => void;
  enableState: (nameOrId: string, opts?: { at?: number; duration?: number; easing?: EasingCurve }) => void;
  returnToPreviousState: (opts?: { duration?: number; easing?: EasingCurve }) => void;
  cancelScheduledState: () => void;
  clearStateTransition: () => void;

  /**
   * Live state-machine input values — the editor's own copy of what
   * `stateMachineSetBooleanInput` and friends hold at runtime. Writing one here runs the
   * same transition rules the player runs, so the States panel is a simulator rather
   * than a diagram: flip `isTyping` and the mascot actually changes state.
   */
  inputs: Record<string, InputValue>;
  setInput: (name: string, value: InputValue) => void;
  /** several at once, evaluated once — what <Mascot inputs={{...}} /> does per render */
  setInputs: (values: Record<string, InputValue>) => void;
  /** an Event input: true for exactly one evaluation, then gone */
  fireInput: (name: string) => void;
  /** Drop the live override for one input, or all of them, so the DECLARED default is
   *  what the machine reads again. Deletes the key rather than writing the default into
   *  it — otherwise editing the default later would silently not take effect. */
  resetInputs: (name?: string) => void;

  /** Reuses an input already declared under that name rather than duplicating it (§4) —
   *  returns the name that ended up in the machine either way. */
  addInput: (input: SmInput) => string;
  updateInput: (name: string, patch: Partial<SmInput>) => void;
  removeInput: (name: string) => void;

  addStateTransition: (from: string, to: string, conditions?: SmCondition[]) => void;
  updateStateTransition: (id: string, patch: Partial<Omit<SmTransition, 'id'>>) => void;
  removeStateTransition: (id: string) => void;
  setInitialState: (timelineId: string) => void;
  /**
   * CURRENT → TARGET: a direct transition from the active state (or every state) to the
   * target, on the `state` input, then played straight away in the preview.
   */
  goToState: (targetId: string, opts: DirectOptions) => void;
  setMachineId: (id: string) => void;
  /** Clear the machine — every input and every transition — leaving the states and their
   *  animation work untouched. Undoable, like any other document edit. */
  resetMachine: () => void;
  /** Put a state's own blend (the one `setState` uses) back to the defaults. */
  resetStateTransition: (timelineId: string) => void;

  addModifier: (m: Omit<Modifier, 'id'>) => void;
  updateModifier: (id: string, fn: (m: Modifier) => void) => void;
  removeModifier: (id: string) => void;

  /** Keeps an SVG with the project, so it survives a save and an emitter can point at it. */
  addSvgAsset: (name: string, markup: string, viewBox: string) => string;
  removeSvgAsset: (id: string) => void;

  selectEmitter: (id: string | null) => void;
  addEmitter: (e: Omit<Emitter, 'id'>) => void;
  updateEmitter: (id: string, fn: (e: Emitter) => void) => void;
  removeEmitter: (id: string) => void;

  captureExpression: (name: string) => void;
  renameExpression: (id: string, name: string) => void;
  applyExpression: (expressionId: string, atMs: number, easing?: EasingCurve) => void;
  morphBetween: (fromId: string, toId: string, atMs: number, durationMs: number, easing: EasingCurve) => void;
  savePreset: (name: string, trackIds: string[], durationMs: number) => void;
  renamePreset: (id: string, name: string) => void;
  deletePreset: (id: string) => void;
  /** Overwrite the preset a clip came from with that clip's current keyframes. */
  updatePresetFromBlock: (blockId: string) => void;
  /** keys made on the timeline (not in any clip) that fall inside this clip's span become the clip's own — so "Save to preset" takes them */
  adoptKeysIntoBlock: (blockId: string) => void;
  setPresetColor: (id: string, color: string | undefined) => void;

  /** `galleryId` ties this load to an existing gallery entry — omit it for a project
   * that has never been in the gallery before (an imported file, say) so it gets its
   * own fresh slot instead of overwriting whatever was open. */
  loadProject: (p: Project, galleryId?: string) => void;
  resetProject: () => void;
}

function load(): Project {
  if (!getActiveId()) setActiveId(uidGallery());
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultProject(), ...migrate(JSON.parse(raw)) };
  } catch { /* fall through to a fresh mascot */ }
  return defaultProject();
}

/**
 * Every project arriving from anywhere — localStorage, a file, the gallery, the cloud —
 * comes through here, so `core/migrate.ts` is the single place that knows about older
 * shapes. Merging over `defaultProject()` afterwards backfills fields a migration does
 * not need to reason about (a preset list, an fps), which is why steps can stay small.
 */
function migrate(raw: Project): Project {
  const { project, from, applied, fromFuture } = migrateProject(raw);
  if (fromFuture) {
    console.warn(`[blooby] This project was saved by a newer version (schema ${from}, this build reads ${SCHEMA_VERSION}). Opening it read as far as this build understands; saving may drop what it does not.`);
  } else if (applied.length) {
    console.info(`[blooby] Upgraded project from schema ${from}: ${applied.join(', ')}.`);
  }
  return project;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function autosave(p: Project) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    // built-in presets go down as references, which is most of the bytes (core/presetRefs.ts)
    const packed = packProject(p);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(packed)); } catch { /* quota — the export button still works */ }
    // mirror into whichever gallery entry is currently open, so "New clip" always has
    // somewhere safe to come back to without a separate explicit save step
    const id = getActiveId();
    if (id) putEntry({ id, name: p.name, updatedAt: Date.now(), project: packed }).catch(() => { /* IndexedDB unavailable — local/session work still stands */ });
  }, 400);
}

/** `name`, or `name 2` / `name 3` / … if it's already taken — never a silent collision
 * between two captured poses or two presets sharing a label. */
export function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Snapshot values of every property that any expression could touch. */
export function snapshotKey(nodeId: string, property: string) { return `${nodeId}.${property}`; }
export function splitKey(key: string): [string, string] {
  const i = key.indexOf('.');
  return [key.slice(0, i), key.slice(i + 1)];
}


/**
 * Reading and writing a value without caring where it lives.
 *
 * A property path either addresses a rig node (or the camera) or an effect on the active
 * timeline. Everything above this line — autokey, the stopwatch, undo, the timeline lanes
 * — is written against nodeId+path and works unchanged for either, which is the whole
 * reason effects became animatable in one pass instead of growing a parallel system.
 */
const read = (p: Project, rig: Rig, nodeId: string, path: string): KeyValue | undefined =>
  isEffectProp(path) ? readEffectProp(activeTimeline(p), nodeId, path) : readProp(rig, nodeId, path);

const write = (p: Project, nodeId: string, path: string, v: KeyValue): void => {
  if (isEffectProp(path)) writeEffectProp(activeTimeline(p), nodeId, path, v as number);
  else writeProp(p.rig, nodeId, path, v);
};


/**
 * The effects that belong with a stretch of a timeline, as a preset carries them.
 *
 * A preset is "the animation", not "the keyframes": Sleepy without its zzz is a mascot
 * with its eyes shut. savePreset only ever copied tracks, so every preset a user made
 * lost its emitters and modifiers — and since publishing sends that object as-is, the
 * community queue was full of presets with nothing to preview.
 *
 * `startMs`/`endMs` are relative to the effect's own scope, so a clip-scoped one already
 * uses the origin the preset wants and a global one has to be rebased off the span.
 */
function effectsFor<T extends { blockId?: string; startMs?: number; endMs?: number }>(
  all: T[], blockIds: Set<string>, start: number, durationMs: number,
): Omit<T, 'id' | 'blockId'>[] {
  const out: Omit<T, 'id' | 'blockId'>[] = [];
  for (const fx of all) {
    if (fx.blockId) {
      if (!blockIds.has(fx.blockId)) continue;
      const { id, blockId, ...rest } = fx as T & { id?: string };
      void id; void blockId;
      out.push(rest as Omit<T, 'id' | 'blockId'>);
      continue;
    }
    // global: keep it only if it actually overlaps the span being saved, then rebase
    const from = fx.startMs ?? 0;
    const to = fx.endMs ?? Infinity;
    if (to <= start || from >= start + durationMs) continue;
    const { id, blockId, ...rest } = fx as T & { id?: string };
    void id; void blockId;
    out.push({
      ...(rest as Omit<T, 'id' | 'blockId'>),
      startMs: Math.max(0, from - start),
      ...(fx.endMs === undefined ? {} : { endMs: Math.min(durationMs, to - start) }),
    });
  }
  return out;
}

/**
 * The layers a stretch of the timeline uses, as a preset carries them — and when each is on screen.
 *
 * A preset that copied only tracks came out as "the face and the eyes": the arm it waved, the
 * sticker it showed, the curve it drew were all left behind, and publishing sent that as-is.
 * Everything that is not part of every mascot (a body, its face group, its eyes) and that the
 * span animates or shows goes with it, parents included, each ranged to where it was on screen.
 */
function layersFor(p: Project, tl: Timeline, trackNodeIds: string[], blockIds: Set<string>, start: number, durationMs: number) {
  const core = (n: RigNode) => n.kind === 'body' || n.kind === 'eye' || n.role === 'face';
  const wanted = new Set<string>(trackNodeIds);
  for (const m of effectsFor(tl.modifiers, blockIds, start, durationMs)) wanted.add(m.nodeId);
  for (const e of effectsFor(tl.emitters ?? [], blockIds, start, durationMs)) for (const id of [e.from.nodeId, e.to.nodeId, e.attract?.nodeId]) if (id) wanted.add(id);
  // shown during the span, animated or not
  const samples = [0, 0.25, 0.5, 0.75, 1].map((f) => start + f * durationMs);
  for (const n of Object.values(p.rig.nodes)) if (!core(n) && samples.some((t) => appearanceAt(tl, n, t) > 0)) wanted.add(n.id);
  const nodes = new Map<string, RigNode>();
  const add = (id: string | null | undefined) => {
    const n = id ? p.rig.nodes[id] : undefined;
    if (!n || core(n) || nodes.has(n.id)) return;
    nodes.set(n.id, n);
    add(n.parentId);
    add(n.mask?.nodeId);
    add(n.text?.path?.nodeId);
  };
  for (const id of wanted) if (id !== CAMERA_ID) add(id);
  const layers = [...nodes.values()].map((n) => ({ ...structuredClone(n), ranged: true }));
  const appearances = layers.flatMap((n) => {
    const own = effectsFor((tl.appearances ?? []).filter((a) => a.nodeId === n.id), blockIds, start, durationMs);
    // a layer that was simply always there is there for the whole clip
    return own.length ? own : [{ nodeId: n.id, startMs: 0, endMs: durationMs }];
  });
  return { layers, appearances };
}

export const useEditor = create<Editor>((set, get) => ({
  project: load(),
  catalog: [],
  expressionCatalog: [],
  catalogError: null,
  selection: [],
  selectedTrackId: null,
  selectedBlockId: null,
  selectedEmitterId: null,
  editPoints: false,
  setEditPoints: (editPoints) => set({ editPoints }),
  playhead: 0,
  playing: false,
  loop: true,
  autoKey: false,
  past: [],
  future: [],
  lastLabel: '',
  lastAt: 0,
  previousTimelineId: null,
  pendingStateChange: null,
  stateTransition: null,
  inputs: {},

  commit(fn, label = '') {
    const { project, past, lastLabel, lastAt } = get();
    const now = Date.now();
    // a slider drag is one undo step, not two hundred
    const coalesce = label !== '' && label === lastLabel && now - lastAt < 700;
    const next = structuredClone(project);
    fn(next);
    at(next).timelineDurationMs = derivedDuration(at(next));
    autosave(next);
    set({
      project: next,
      past: coalesce ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      lastLabel: label,
      lastAt: now,
    });
  },

  // the text is all that changes, so nothing is copied: a drag writes it sixty times a second
  setPuppet(text, label = '') {
    const { project, past, lastLabel, lastAt } = get(), now = Date.now(), next = { ...project };
    if (text === null) delete next.puppet;
    else {
      next.puppet = text;
      fitCharacter(next);
    }
    autosave(next);
    set({ project: next, past: label !== '' && label === lastLabel && now - lastAt < 700 ? past : [...past, project].slice(-HISTORY_LIMIT), future: [], lastLabel: label, lastAt: now });
  },

  restoreProject(p, label = 'restore') {
    const { project, past } = get();
    autosave(p);
    set({ project: p, past: [...past, project].slice(-HISTORY_LIMIT), future: [], lastLabel: label, lastAt: Date.now(),
      selection: get().selection.filter((id) => p.rig.nodes[id]) });
  },
  railTab: 'node',
  setRailTab: (railTab) => set({ railTab }),

  undo() {
    const { past, future, project } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    autosave(prev);
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], lastLabel: '' });
  },
  redo() {
    const { past, future, project } = get();
    if (!future.length) return;
    autosave(future[0]);
    set({ project: future[0], past: [...past, project], future: future.slice(1), lastLabel: '' });
  },

  // a new selection starts out of point-edit mode: the anchors belong to one outline — and
  // on the lane of the mascot it belongs to, so the next preset lands on that mascot
  select: (selection) => set((s) => {
    const m = mascotOf(s.project.rig, selection[0]);
    return { selection, editPoints: false, ...(m ? { activeLane: laneOfMascot(s.project.rig, m.id) } : {}) };
  }),
  activeLane: '',
  setActiveLane: (activeLane) => set({ activeLane }),
  tool: 'select',
  setTool: (tool) => set({ tool, editPoints: false }),
  setPlayhead: (t) => set({ playhead: Math.max(0, t) }),
  setPlaying: (playing) => set({ playing }),
  setLoop: (loop) => set({ loop }),
  toggleAutoKey: () => set({ autoKey: !get().autoKey }),
  selectTrack: (selectedTrackId) => set({ selectedTrackId }),
  selectBlock: (selectedBlockId) => set({ selectedBlockId }),

  trackFor(nodeId, property) {
    const { project, playhead } = get();
    return activeTrackFor(at(project), nodeId, property, playhead, project.rig);
  },

  setValue(nodeId, property, value, label) {
    const { autoKey, playhead } = get();
    const existing = get().trackFor(nodeId, property);
    get().commit((p) => {
      const track = existing && at(p).tracks.find((t) => t.id === existing.id);
      if (track) {
        upsertKeyframe(track, playhead, value);
      } else if (autoKey) {
        // scoped to whichever clip the playhead is in (a proper clip override, per spec
        // §15) — never a global track, or it would leak into every other clip that
        // doesn't animate this property, including a brand-new one added later.
        const t: Track = { id: uid('t'), nodeId, property, keyframes: [], blockId: blockAt(at(p), playhead, laneOf(p.rig, at(p), nodeId))?.id };
        upsertKeyframe(t, playhead, value);
        at(p).tracks.push(t);
      } else {
        write(p, nodeId, property, value);
      }
    }, label ?? `${nodeId}.${property}${existing ? '.kf' : ''}`);
  },

  /**
   * The stopwatch: is there a keyframe at the playhead, and put one there or take it away.
   *
   * It used to mean "this property has a track at all", which stayed lit after the
   * playhead moved off the keyframe and turned an innocent-looking second click into
   * "delete every keyframe on this property". Now it means exactly what it looks like.
   */
  toggleKeyframe(nodeId, property) {
    const { playhead, project } = get();
    const track = activeTrackFor(activeTimeline(project), nodeId, property, playhead, project.rig);
    // 1ms, matching writeKeyframe's own idea of "the same keyframe"
    const here = track?.keyframes.find((k) => Math.abs(k.time - playhead) < 1);
    if (!track || !here) { get().addKeyframeNow(nodeId, property); return; }

    get().commit((p) => {
      const t = at(p).tracks.find((x) => x.id === track.id)!; // p is a copy of the project `track` came from
      t.keyframes = t.keyframes.filter((k) => k.id !== here.id);
      if (t.keyframes.length) return;
      // the last one: bake the value back down so removing a keyframe never moves the
      // mascot, then drop the empty track rather than leave a blank lane on the strip
      write(p, nodeId, property, sampleTrack(track, playhead)!); // it has the key `here`
      at(p).tracks = at(p).tracks.filter((x) => x.id !== t.id);
    });
  },

  toggleTrack(nodeId, property) {
    const existing = get().trackFor(nodeId, property);
    const { playhead } = get();
    get().commit((p) => {
      if (existing) {
        // bake the value at the playhead back down so the pose doesn't jump
        const v = sampleTrack(existing, playhead);
        if (v !== undefined) write(p, nodeId, property, v);
        at(p).tracks = at(p).tracks.filter((t) => t.id !== existing.id);
      } else {
        const v = read(p, p.rig, nodeId, property);
        if (v === undefined) return;
        // same clip-scoping as setValue's autoKey branch — see its comment
        at(p).tracks.push({ id: uid('t'), nodeId, property, blockId: blockAt(at(p), playhead, laneOf(p.rig, at(p), nodeId))?.id, keyframes: [{ id: uid('k'), time: playhead, value: v, easingOut: { type: 'preset', name: 'easeInOut' } }] });
      }
    });
  },

  addKeyframeNow(nodeId, property) {
    const { playhead, project } = get();
    const rig = evaluateRig(project, playhead);
    // a layer still drawing its plain ellipse or stadium has no outline to key yet — key
    // the one it is visibly drawing, so its first keyframe is its real resting shape
    const node = rig.nodes[nodeId];
    const v = read(project, rig, nodeId, property)
      ?? (property === 'shape.path' && node && node.kind !== 'limb' && !node.svg?.paths ? naturalOutline(node) : undefined);
    if (v === undefined) return;
    // writeKeyframe rather than a hand-rolled push: it scopes the new track to whichever
    // clip the playhead is in, and that is the scope activeTrackFor — and therefore the
    // renderer, and the stopwatch — can actually see. This used to create a GLOBAL track,
    // which inside a clip is invisible: the keyframe existed and did nothing. It also
    // grabbed the first track for the property regardless of which clip owned it.
    get().commit((p) => { writeKeyframe(p, nodeId, property, playhead, v, { type: 'preset', name: 'easeInOut' }); });
  },

  moveKeyframe(trackId, kfId, time) {
    get().commit((p) => {
      const t = at(p).tracks.find((x) => x.id === trackId);
      const k = t?.keyframes.find((x) => x.id === kfId);
      if (!k || !t) return;
      k.time = Math.max(0, Math.round(time));
      t.keyframes.sort((a, b) => a.time - b.time);
    }, `move.${kfId}`);
  },

  moveKeyframes(entries) {
    if (!entries.length) return;
    get().commit((p) => {
      const tl = at(p);
      const touched = new Set<string>();
      for (const { trackId, kfId, time } of entries) {
        const t = tl.tracks.find((x) => x.id === trackId);
        const k = t?.keyframes.find((x) => x.id === kfId);
        if (k) { k.time = Math.max(0, Math.round(time)); touched.add(trackId); }
      }
      for (const trackId of touched) tl.tracks.find((x) => x.id === trackId)?.keyframes.sort((a, b) => a.time - b.time);
    }, `movemulti.${entries.map((i) => i.kfId).join(',')}`);
  },

  deleteKeyframe(trackId, kfId) {
    get().commit((p) => {
      const t = at(p).tracks.find((x) => x.id === trackId);
      if (!t) return;
      // a bounce's generated points go with the key they belong to
      t.keyframes = t.keyframes.filter((k) => k.id !== kfId && k.bakedFrom !== kfId);
      if (!t.keyframes.length) at(p).tracks = at(p).tracks.filter((x) => x.id !== trackId);
    });
  },

  deleteKeyframes(ids) {
    if (!ids.length) return;
    get().commit((p) => {
      const tl = at(p);
      const byTrack = new Map<string, Set<string>>();
      for (const { trackId, kfId } of ids) {
        if (!byTrack.has(trackId)) byTrack.set(trackId, new Set());
        byTrack.get(trackId)!.add(kfId);
      }
      for (const [trackId, kfIds] of byTrack) {
        const t = tl.tracks.find((x) => x.id === trackId);
        if (!t) continue;
        t.keyframes = t.keyframes.filter((k) => !kfIds.has(k.id) && !(k.bakedFrom && kfIds.has(k.bakedFrom)));
      }
      tl.tracks = tl.tracks.filter((t) => t.keyframes.length);
    });
  },

  setEasing(trackId, kfId, easing) {
    get().commit((p) => {
      const t = at(p).tracks.find((x) => x.id === trackId);
      if (t) setEasingIn(t, kfId, easing);
    }, `ease.${kfId}`);
  },

  addNode(node) {
    get().commit((p) => { p.rig.nodes[node.id] = node; });
    set({ selection: [node.id] });
  },

  deleteNode(id) {
    const { playhead } = get();
    get().commit((p) => { removeLayer(p, id, playhead); });
    set({ selection: get().selection.filter((s) => get().project.rig.nodes[s]) });
  },

  updateNode(id, fn, label) {
    get().commit((p) => { const n = p.rig.nodes[id]; if (n) fn(n); }, label);
  },

  addLayer(node, opts) {
    const nodes = Array.isArray(node) ? node : [node];
    if (!nodes.length) return;
    get().commit((p) => {
      for (const src of nodes) {
        const n = structuredClone(src);
        if (n.parentId !== null && !p.rig.nodes[n.parentId]) n.parentId = p.rig.rootId;
        // a limb tucks just behind its own mascot's body — behind the first mascot's only
        // when it belongs to the first mascot
        const owner = n.kind === 'limb' ? mascotOf(p.rig, n.parentId) : undefined;
        if (n.kind !== 'limb') n.zIndex = topZ(p.rig);
        else if (owner && owner.id !== p.rig.rootId) n.zIndex = owner.zIndex - 0.5 + n.zIndex * 0.01;
        p.rig.nodes[n.id] = n;
        if (opts?.appearAt && opts.appearAt > 0) setAppearanceIn(p, n.id, { startMs: opts.appearAt }, opts.appearAt);
        ownLayer(p, n.id);
      }
    });
    set({ selection: nodes.map((n) => n.id), selectedBlockId: null });
  },

  duplicateLayer(id) {
    let made: string | null = null;
    get().commit((p) => { made = duplicateLayerIn(p, id); });
    if (made) set({ selection: [made] });
    return made;
  },

  copyLayers(ids) {
    const clip = copyLayersIn(get().project, ids ?? get().selection);
    return clip ? LAYERS_MARK + JSON.stringify(clip) : '';
  },

  pasteLayers(text) {
    if (!text.startsWith(LAYERS_MARK)) return [];
    let clip: LayerClip;
    try { clip = JSON.parse(text.slice(LAYERS_MARK.length)); } catch { return []; }
    let made: string[] = [];
    const onto = get().selection[0];
    get().commit((p) => { made = pasteLayersIn(p, clip, onto); }, 'paste layers');
    if (made.length) set({ selection: made, selectedBlockId: null });
    return made;
  },

  reorderLayer(id, to) { get().commit((p) => reorderLayerIn(p, id, to)); },

  setAttachment(id, mode, anchorId) {
    const { playhead } = get();
    get().commit((p) => { setAttachmentIn(p, id, mode, anchorId, playhead); });
  },

  groupLayers(ids) {
    const { playhead } = get();
    let g: string | null = null;
    get().commit((p) => { g = groupLayersIn(p, ids, playhead); });
    if (g) set({ selection: [g] });
  },

  ungroupLayer(id) {
    const { playhead } = get();
    get().commit((p) => ungroupLayerIn(p, id, playhead));
    set({ selection: [] });
  },

  setAppearance(nodeId, range, label, entryId) {
    const { playhead } = get();
    get().commit((p) => setAppearanceIn(p, nodeId, range, playhead, entryId), label ?? `appear.${nodeId}`);
  },

  setComposition(patch) {
    get().commit((p) => { p.composition = compOf({ composition: { ...compOf(p), ...patch } }); }, 'comp');
  },

  setShapeMorph(nodeId, mode, durationMs) {
    const { playhead } = get();
    get().commit((p) => { setMorph(p, nodeId, playhead, mode, durationMs); }, `morph.${nodeId}`);
  },

  tweenProperty(nodeId, property, target, durationMs, easing) {
    const { project, playhead } = get();
    const from = valueAt(project, nodeId, property, playhead);
    if (from === undefined) return;
    get().commit((p) => {
      writeKeyframe(p, nodeId, property, playhead, from, easing);
      writeKeyframe(p, nodeId, property, playhead + Math.max(20, durationMs), target, easing);
    });
  },

  async loadCatalog() {
    try {
      const { presets, expressions } = await fetchCatalog();
      set({ catalog: presets, expressionCatalog: expressions, catalogError: null });
    } catch (e) {
      // deliberately NOT a silent fall back to the builtins: with a backend configured,
      // a library that quietly looks empty is worse than one that says it failed
      set({ catalogError: e instanceof Error ? e.message : String(e) });
    }
  },

  addMascot(kind, opts) {
    let id = '';
    get().commit((p) => {
      const tpl = typeof kind === 'string' ? kind : p.mascotTemplates?.find((t) => t.id === kind.templateId);
      if (tpl) id = addMascotIn(p, tpl, opts);
    });
    if (id) set({ selection: [id], selectedBlockId: null });
    return id;
  },

  addFloaters(opts) {
    let id = '';
    get().commit((p) => { id = addFloatersIn(p, opts); });
    set({ selection: [id] });
    return id;
  },

  setFaceRole(nodeId, on) {
    const { playhead } = get();
    get().commit((p) => { setFaceRoleIn(p, nodeId, on, playhead); });
  },

  setStateNodePosition(id, at) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      m.layout = { ...m.layout, [id]: { x: Math.round(at.x), y: Math.round(at.y) } };
    }, `smlayout.${id}`);
  },

  applyPose(mascotId, pose, keyed) {
    const { playhead } = get();
    get().commit((p) => { applyPoseIn(p, mascotId, pose, playhead, keyed); }, `pose.${mascotId}.${pose}`);
  },

  showLayersIn(nodeIds, where) {
    get().commit((p) => { for (const id of nodeIds) showLayerInIn(p, id, where); }, `show.${where}`);
  },

  moveInto(nodeId, parentId) {
    const { playhead } = get();
    get().commit((p) => { moveIntoIn(p, nodeId, parentId, playhead); }, `parent.${nodeId}`);
  },

  setRole(nodeId, role) {
    const { playhead } = get();
    get().commit((p) => { setRoleIn(p, nodeId, role, playhead); }, `role.${nodeId}`);
  },

  applyScaleAsBase(mascotId) {
    const { playhead } = get();
    get().commit((p) => { applyScaleAsBaseIn(p, mascotId, playhead); }, `bake.${mascotId}`);
  },

  addFace(mascotId) {
    const { project, playhead } = get();
    if (project.rig.nodes[mascotId]?.kind !== 'body' || faceOf(project.rig, mascotId)) return;
    const id = project.rig.nodes[`${mascotId}.face`] ? uid('face') : `${mascotId}.face`;
    get().commit((p) => {
      const face = { ...makeFace(id, mascotId), zIndex: p.rig.nodes[mascotId].zIndex + 0.5 };
      delete face.role;   // setFaceRole gives it the role, and the eyes with it
      p.rig.nodes[id] = face;
      setFaceRoleIn(p, id, true, playhead);
    });
    set({ selection: [id] });
  },

  pinLimbPoint(nodeId, key, on) {
    const { playhead } = get();
    get().commit((p) => { pinLimbPointIn(p, nodeId, key, on, playhead); }, `pinpt.${nodeId}.${key}`);
  },

  curveToHose(nodeId) {
    get().commit((p) => { curveToHoseIn(p, nodeId); });
  },

  pinLimb(nodeId, on) {
    const { playhead } = get();
    get().commit((p) => { pinLimbIn(p, nodeId, on, playhead); });
  },

  applyEyeAction(eyeIds, actionId) {
    const { playhead } = get();
    get().commit((p) => { applyEyeActionIn(p, eyeIds, actionId, playhead); });
  },

  applySquishTo(nodeIds, presetId) {
    const { playhead } = get();
    get().commit((p) => { for (const id of nodeIds) applySquishIn(p, id, presetId, playhead); });
  },

  applySquishPreset(nodeId, presetId) {
    const { playhead } = get();
    get().commit((p) => { applySquishIn(p, nodeId, presetId, playhead); });
  },

  saveMascotTemplate(bodyId, name) {
    get().commit((p) => { saveMascotTemplateIn(p, bodyId, name); });
  },

  fontsVersion: 0,

  addText(content = 'Type something', opts = {}) {
    const { project, playhead } = get();
    const parentId = opts.parentId ?? null;
    let over: Partial<RigNode> = parentId ? { parentId } : {};
    if (opts.at) {
      // where it was clicked, in the frame it will live in
      const frame = sceneFrames(evaluateRig(project, playhead), compOf(project)).get(parentId ?? WORLD);
      const local = frame ? fromFrame(frame, opts.at) : null;
      if (local) over = { ...over, surface: { yaw: 0, pitch: 0, mapped: false, flatOffset: { x: Math.round(local.x * 100) / 100, y: Math.round(local.y * 100) / 100 } } };
    }
    const node = makeTextLayer(content, over, opts.style);
    get().addLayer(node);
    return node.id;
  },

  addCurve(points, opts = {}) {
    const { project, playhead } = get();
    const world = sceneFrames(evaluateRig(project, playhead), compOf(project)).get(WORLD);
    if (!world) return null;
    // handles are offsets, and the world frame is 1:1, so only the anchors move
    const local = points.map((pt) => ({ ...pt, ...fromFrame(world, pt) }));
    const node = makeCurveLayer(local, { ...opts, name: nextName(project.rig, 'Curve') });
    if (!node) return null;
    get().addLayer(node);
    return node.id;
  },

  setText(nodeId, fn, label) {
    get().commit((p) => { const t = p.rig.nodes[nodeId]?.text; if (t) fn(t); }, label ?? `text.${nodeId}`);
  },

  editCurve(nodeId, fn, label) {
    const { project, playhead } = get();
    const node = project.rig.nodes[nodeId];
    if (!node) return;
    // the outline as it stands under the playhead, animated or not
    const shown = valueAt(project, nodeId, 'shape.path', playhead);
    const c = curveFromPath(typeof shown === 'string' ? shown : node.shapePath);
    if (!c) return;
    const type = node.curve?.type ?? 'bezier';
    const next = fn(c, type);
    const d = next && curveToPath(next, type);
    if (d) get().setValue(nodeId, 'shape.path', d, label ?? `curve.${nodeId}`);
  },

  setCurveType(nodeId, type) {
    const { project, playhead } = get();
    const node = project.rig.nodes[nodeId];
    const shown = node && valueAt(project, nodeId, 'shape.path', playhead);
    const c = node && curveFromPath(typeof shown === 'string' ? shown : node.shapePath);
    if (!node || !c) return;
    const from = node.curve?.type ?? 'bezier';
    // into Bézier, the handles it draws with become handles you can drag — nothing moves
    const kept = type === 'bezier' && from !== 'bezier' ? bakeHandles(c, from) : c;
    get().commit((p) => {
      p.rig.nodes[nodeId].curve = { type }; // p is a copy of the project `node` came from
      writeValue(p, nodeId, 'shape.path', curveToPath(kept, type), playhead);
    }, `curvetype.${nodeId}`);
  },

  addBlock(presetId, index, mascotId) {
    const { project, catalog } = get();
    const own = project.presets.find((p) => p.id === presetId);
    const preset = own ?? catalog.find((p) => p.id === presetId);
    if (!preset) return;
    const blockId = uid('b');
    // the first mascot's lane has no id; any other is named by its body
    const lane = mascotId && mascotId !== project.rig.rootId && project.rig.nodes[mascotId]?.kind === 'body' ? mascotId : undefined;
    const at0 = index ?? at(project).blocks.length;
    // a text preset whose words are straight plays on the selected text, not a copy of its own
    const picked = project.rig.nodes[get().selection[0] ?? ''];
    const played = (picked && textPresetOnto(preset, picked)) || preset;
    get().commit((p) => {
      const tl = at(p);
      // a catalogue preset becomes part of the file the moment it is used, so the saved
      // project keeps working offline and blockSampleTime can still find its natural span
      if (!own) p.presets = [...p.presets, preset];
      const block: Block = { id: blockId, presetId, name: preset.name, durationMs: preset.durationMs, ...(lane ? { mascotId: lane } : {}) };
      // where everything the preset names lands on this mascot — decided before its layers
      // arrive, so a part the mascot already has is reused rather than doubled
      const to = presetTargets(p.rig, played, lane);
      const start = insertBlock(tl, block, at0);
      for (const t of played.tracks) {
        tl.tracks.push({
          id: uid('t'), nodeId: to(t.nodeId), property: t.property, blockId,
          keyframes: t.keyframes.map((k) => ({ ...k, id: uid('k'), time: k.time + start })),
        });
      }
      // with the rig, so a preset that brings its own layers (an arm, a sticker) adds them
      attachPresetEffects(tl, played, blockId, p.rig, lane);
      tl.timelineDurationMs = derivedDuration(tl);
    });
  },

  addClipFrom(source, index) {
    const { project } = get();
    const blockId = uid('b');
    const at0 = index ?? at(project).blocks.length;
    const durationMs = Math.max(200, Math.round(source.timeline.timelineDurationMs));
    // a same-project timeline is trivially all-valid (same rig); a gallery timeline's rig
    // can differ, so this doubles as that safety filter — tracks for a node this rig
    // doesn't have just don't come along, rather than referencing nothing.
    const validIds = new Set(Object.keys(project.rig.nodes));
    get().commit((p) => {
      const tl = at(p);
      const block: Block = { id: blockId, presetId: '', name: source.label, durationMs, gallerySource: source.gallerySource };
      const start = insertBlock(tl, block, at0);
      tl.tracks.push(...mergeTracksForClip(source.timeline.tracks, validIds, blockId, start, () => uid('t')));
      tl.timelineDurationMs = derivedDuration(tl);
    });
    set({ selectedBlockId: blockId });
  },

  setClipGalleryTimeline(blockId, entry, timelineId) {
    const timeline = entry.project.timelines.find((t) => t.id === timelineId);
    if (!timeline) return;
    const { project } = get();
    const validIds = new Set(Object.keys(project.rig.nodes));
    get().commit((p) => {
      const tl = at(p);
      const block = tl.blocks.find((b) => b.id === blockId);
      if (!block?.gallerySource) return;
      block.gallerySource = { ...block.gallerySource, timelineId, timelineName: timeline.name };
      // replace this clip's tracks wholesale — same "instance, not a live link" contract
      // as everything else here: re-pointing to a different source timeline re-copies it,
      // it doesn't start following that timeline's future edits.
      tl.tracks = tl.tracks.filter((t) => t.blockId !== blockId);
      const idx = tl.blocks.findIndex((b) => b.id === blockId);
      const start = blockStarts(tl)[idx];
      tl.tracks.push(...mergeTracksForClip(timeline.tracks, validIds, blockId, start, () => uid('t')));
    });
  },

  duplicateBlock(id) {
    const { project } = get();
    const tl = at(project);
    const idx = tl.blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const original = tl.blocks[idx];
    const ownTracks = tl.tracks.filter((t) => t.blockId === id);
    const ownMods = tl.modifiers.filter((m) => m.blockId === id);
    const newId = uid('b');
    get().commit((p) => {
      const tl2 = at(p);
      // open a duration-sized gap right after the original, in its own lane, for the copy
      insertBlock(tl2, { ...original, id: newId }, idx + 1);
      // the copy's own keyframes land exactly one clip-duration after the original's —
      // same offset-within-block, translated forward by durationMs (no window lookup
      // needed since it's landing immediately adjacent, not somewhere arbitrary)
      for (const t of ownTracks) {
        tl2.tracks.push({
          ...t, id: uid('t'), blockId: newId,
          keyframes: t.keyframes.map((k) => ({ ...k, id: uid('k'), time: k.time + original.durationMs })),
        });
      }
      for (const m of ownMods) tl2.modifiers.push({ ...m, id: uid('m'), blockId: newId });
      tl2.timelineDurationMs = derivedDuration(tl2);
    });
    set({ selectedBlockId: newId });
  },

  removeBlock(id) {
    get().commit((p) => {
      const tl = at(p);
      tl.tracks = tl.tracks.filter((t) => t.blockId !== id);
      relayoutBlocks(tl, tl.blocks.filter((b) => b.id !== id));
    });
    if (get().selectedBlockId === id) set({ selectedBlockId: null });
  },

  setBlockDuration(id, ms) {
    get().commit((p) => {
      const tl = at(p);
      relayoutBlocks(tl, tl.blocks.map((b) => (b.id === id ? { ...b, durationMs: Math.max(60, Math.round(ms)) } : b)));
    }, `dur.${id}`);
  },

  renameBlock(id, name) {
    get().commit((p) => { const b = at(p).blocks.find((x) => x.id === id); if (b && name.trim()) b.name = name.trim(); }, `bname.${id}`);
  },

  setBlockSpeed(id, speed) {
    get().commit((p) => {
      const b = at(p).blocks.find((x) => x.id === id);
      if (b) b.speed = Math.max(0.1, Math.round(speed * 100) / 100);
    }, `speed.${id}`);
  },

  setBlockLoop(id, loop) {
    get().commit((p) => {
      const b = at(p).blocks.find((x) => x.id === id);
      if (b) b.loop = loop;
    });
  },

  setBlockColor(id, color) {
    get().commit((p) => {
      const b = at(p).blocks.find((x) => x.id === id);
      if (b) b.color = color;
    });
  },

  setTransition(afterBlockId, patch) {
    get().commit((p) => {
      const tl = at(p);
      const list = tl.transitions ?? (tl.transitions = []);
      const existing = list.find((x) => x.afterBlockId === afterBlockId);
      if (existing) Object.assign(existing, patch);
      else list.push({ id: uid('x'), afterBlockId, durationMs: 300, easing: { type: 'preset', name: 'easeInOut' }, ...patch });
    });
  },

  removeTransition(afterBlockId) {
    get().commit((p) => {
      const tl = at(p);
      if (tl.transitions) tl.transitions = tl.transitions.filter((x) => x.afterBlockId !== afterBlockId);
    });
  },

  moveBlock(id, index) {
    get().commit((p) => {
      const tl = at(p);
      const from = tl.blocks.findIndex((b) => b.id === id);
      if (from < 0) return;
      const next = [...tl.blocks];
      const [b] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(next.length, index)), 0, b);
      relayoutBlocks(tl, next);
    });
  },

  setDurationMode(m) {
    get().commit((p) => {
      const tl = at(p);
      tl.durationMode = m;
      if (m === 'even' && tl.blocks.length) {
        const even = Math.round(tl.blocks.reduce((s, b) => s + b.durationMs, 0) / tl.blocks.length);
        relayoutBlocks(tl, tl.blocks.map((b) => ({ ...b, durationMs: even })));
      }
    });
  },

  setTimelineLoop(v) {
    get().commit((p) => { at(p).loop = v; }, 'timelineloop');
  },

  setTimelineDuration(ms) {
    get().commit((p) => {
      const tl = at(p);
      // never shorter than the blocks actually tiled on the strip — they'd overlap or
      // get clipped, and block duration already has its own explicit control.
      const floor = blocksEnd(tl);
      const next = Math.max(200, floor, Math.round(ms));
      // shrinking must not silently drop animation: clamp every keyframe past the new
      // end back onto it instead (keeps the keyframe, just moves it — nothing deleted).
      for (const track of tl.tracks) {
        for (const k of track.keyframes) if (k.time > next) k.time = next;
        track.keyframes.sort((a, b) => a.time - b.time);
      }
      tl.durationOverrideMs = next;
    }, 'tldur');
  },

  addTimeline(name, opts) {
    const { project } = get();
    const base = name?.trim() || `Timeline ${project.timelines.length + 1}`;
    const tl = makeTimeline(uniqueName(base, project.timelines.map((t) => t.name)));
    // a new timeline starts with the base mascot only; copyLayers brings every layer along
    startLayers(project, tl, !!opts?.copyLayers);
    get().commit((p) => { p.timelines.push(tl); switchTimeline(p, tl.id); });
    // the same reset switching to an existing timeline does. Without it a clip and an
    // emitter from the OLD timeline stayed selected, so the clip inspector described
    // something not on screen and a new effect got scoped to a block that is not here.
    set({ selection: [], playhead: 0, selectedBlockId: null, selectedEmitterId: null, selectedTrackId: null });
  },

  duplicateTimeline(id) {
    const { project } = get();
    const src = project.timelines.find((t) => t.id === id);
    if (!src) return;
    const copy: Timeline = {
      ...structuredClone(src), id: uid('tl'), name: uniqueName(`${src.name} copy`, project.timelines.map((t) => t.name)),
      rig: structuredClone(rigOf(project, src)),
    };
    get().commit((p) => { p.timelines.splice(p.timelines.indexOf(p.timelines.find((t) => t.id === id)!) + 1, 0, copy); switchTimeline(p, copy.id); });
    set({ selection: [], playhead: 0, selectedBlockId: null, selectedEmitterId: null, selectedTrackId: null });
  },

  renameTimeline(id, name) {
    get().commit((p) => {
      const tl = p.timelines.find((t) => t.id === id);
      if (tl && name.trim()) tl.name = uniqueName(name.trim(), p.timelines.filter((t) => t.id !== id).map((t) => t.name));
    }, `tlname.${id}`);
  },

  deleteTimeline(id) {
    const { project } = get();
    if (project.timelines.length <= 1) return; // always at least one
    get().commit((p) => {
      // leaving the deleted state first brings the next one's own layers out
      if (p.activeTimelineId === id) switchTimeline(p, p.timelines.find((t) => t.id !== id)!.id);
      p.timelines = p.timelines.filter((t) => t.id !== id);
      // an edge into or out of a state that no longer exists is a broken transition —
      // dropped here rather than left for validation to complain about forever
      const m = p.stateMachine;
      if (m) {
        m.transitions = m.transitions.filter((t) => t.from !== id && t.to !== id);
        if (m.initialStateId === id) m.initialStateId = p.timelines[0].id;
      }
    });
    set({ selection: [], playhead: 0, selectedBlockId: null });
  },

  setStateTransition(id, durationMs, easing) {
    get().commit((p) => {
      const tl = p.timelines.find((t) => t.id === id);
      if (!tl) return;
      tl.transitionMs = Math.max(0, durationMs);
      if (easing) tl.transitionEasing = easing;
    }, `transition.${id}`);
  },

  setActiveTimeline(id) {
    const { project } = get();
    if (!project.timelines.some((t) => t.id === id)) return;
    const prevId = project.activeTimelineId;
    get().commit((p) => { switchTimeline(p, id); });
    // tracked here too (not just setState) so returnToPreviousState reflects a manual
    // tab click the same as a programmatic switch — "previous" means whatever was active
    // right before this one, regardless of which path changed it.
    set({ selection: [], playhead: 0, selectedBlockId: null, selectedEmitterId: null, previousTimelineId: prevId });
  },

  setState(nameOrId, opts) {
    const { project, playhead } = get();
    const target = project.timelines.find((t) => t.id === nameOrId)
      ?? project.timelines.find((t) => t.name.toLowerCase() === nameOrId.toLowerCase());
    if (!target || target.id === project.activeTimelineId) return;

    // "at" in the future schedules it — App.tsx's playback tick fires it the instant the
    // playhead reaches that point. "at" already passed (or omitted) switches right now.
    if (opts?.at !== undefined && opts.at > playhead) {
      set({ pendingStateChange: { timelineId: target.id, atMs: opts.at, durationMs: opts.duration ?? target.transitionMs ?? DEFAULT_STATE_TRANSITION_MS, easing: opts.easing ?? target.transitionEasing ?? DEFAULT_STATE_EASING } });
      return;
    }
    // an explicit duration wins, then the target state's own authored blend, then the
    // generic default — so `setState('happy')` from a host page honours how it was authored
    const durationMs = opts?.duration ?? target.transitionMs ?? DEFAULT_STATE_TRANSITION_MS;
    const easing = opts?.easing ?? target.transitionEasing ?? DEFAULT_STATE_EASING;
    // capture the *actually evaluated* outgoing pose before switching — not just its last
    // raw keyframe — same principle the clip-transition blend uses one level down.
    const fromRig = durationMs > 0 ? evaluateRig(project, playhead) : null;
    const prevId = project.activeTimelineId;
    get().commit((p) => { switchTimeline(p, target.id); });
    set({
      selection: [], playhead: 0, selectedBlockId: null, selectedEmitterId: null, pendingStateChange: null,
      previousTimelineId: prevId,
      stateTransition: fromRig ? { fromRig, durationMs, easing, startedAtMs: performance.now() } : null,
    });
  },

  // spec's two example call shapes (setState / enableState) are the same operation here —
  // scheduling and blending are both just optional fields on the same `opts` bag.
  enableState(nameOrId, opts) { get().setState(nameOrId, opts); },

  returnToPreviousState(opts) {
    const prev = get().previousTimelineId;
    if (prev) get().setState(prev, opts);
  },

  cancelScheduledState() { set({ pendingStateChange: null }); },
  clearStateTransition() { set({ stateTransition: null }); },

  /**
   * Set inputs, then let the machine decide the state — never the other way around.
   *
   * This is the whole §10 contract in one function: the app writes an input, the
   * transition conditions are evaluated exactly as the player evaluates them, and
   * whatever state that lands on becomes active with its own authored blend. Nothing
   * calls `setState` for an animation that a transition already covers.
   *
   * Chained edges settle in one pass (A→B→C where both hold), capped so a cycle whose
   * conditions are all permanently true cannot spin the editor.
   */
  setInputs(values) {
    const merged = { ...get().inputs, ...values };
    set({ inputs: merged });
    const { project } = get();
    const live = { ...defaultValues(project), ...merged };
    for (let hop = 0; hop < project.timelines.length + 1; hop++) {
      const from = get().project.activeTimelineId;
      const t = nextTransition(get().project, from, live);
      if (!t || t.to === from) break;
      get().setState(t.to, { duration: t.durationMs, easing: t.easing });
    }
  },
  setInput(name, value) { get().setInputs({ [name]: value }); },

  // an Event is true for exactly one evaluation — a standing `true` would re-fire its
  // guard on every later input write, which is not what "fired" means anywhere.
  fireInput(name) {
    get().setInputs({ [name]: true });
    get().resetInputs(name);
  },

  resetInputs(name) {
    if (name === undefined) { set({ inputs: {} }); return; }
    const { [name]: gone, ...rest } = get().inputs;
    void gone;
    set({ inputs: rest });
  },

  addInput(input) {
    const name = input.name.trim();
    if (!name) return '';
    // §4: the same input name is one input. Creating "isTyping" when it exists reuses it
    // rather than shadowing it with a second declaration the export would emit twice.
    const existing = machineOf(get().project).inputs.find((i) => i.name === name);
    if (existing) return existing.name;
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      m.inputs.push({ ...input, name });
    });
    return name;
  },

  updateInput(name, patch) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      const i = m.inputs.find((x) => x.name === name);
      if (!i) return;
      const renamed = patch.name?.trim();
      // a rename has to carry every condition with it, or the machine silently stops
      // transitioning — the exact failure mode validation exists to prevent
      if (renamed && renamed !== name && !m.inputs.some((x) => x.name === renamed)) {
        for (const t of m.transitions) for (const c of t.conditions) if (c.input === name) c.input = renamed;
        i.name = renamed;
      }
      if (patch.type && patch.type !== i.type) {
        i.type = patch.type;
        i.value = patch.value ?? (patch.type === 'Boolean' ? false : patch.type === 'Numeric' ? 0 : patch.type === 'String' ? '' : undefined);
        // conditions written against the old type are now invalid operators/values;
        // reset them to the new type's first legal shape instead of leaving a broken file
        for (const t of m.transitions) {
          for (const c of t.conditions) {
            if (c.input !== i.name) continue;
            c.operator = patch.type === 'Event' ? 'Fired' : 'Equal';
            c.value = i.value;
          }
        }
      } else if (patch.value !== undefined) i.value = patch.value;
      if (patch.description !== undefined) i.description = patch.description;
    }, `input.${name}`);
  },

  removeInput(name) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      m.inputs = m.inputs.filter((i) => i.name !== name);
      // conditions on a deleted input would export as guards the engine can never satisfy
      for (const t of m.transitions) t.conditions = t.conditions.filter((c) => c.input !== name);
      m.transitions = m.transitions.filter((t) => t.conditions.length > 0);
    });
    get().resetInputs(name);
  },

  addStateTransition(from, to, conditions) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      const first = m.inputs[0];
      m.transitions.push({
        id: uid('sm'),
        from, to,
        conditions: conditions ?? (first
          ? [{ input: first.name, operator: first.type === 'Event' ? 'Fired' : 'Equal', value: first.value }]
          : []),
        logic: 'AND',
        durationMs: p.timelines.find((t) => t.id === to)?.transitionMs ?? 300,
      });
    });
  },

  updateStateTransition(id, patch) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      const t = m.transitions.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    }, `smtr.${id}`);
  },

  removeStateTransition(id) {
    get().commit((p) => {
      const m = (p.stateMachine ??= machineOf(p));
      m.transitions = m.transitions.filter((t) => t.id !== id);
    });
  },

  setInitialState(timelineId) {
    get().commit((p) => { (p.stateMachine ??= machineOf(p)).initialStateId = timelineId; });
  },

  goToState(targetId, opts) {
    const from = get().project.activeTimelineId;
    let fired: { input: string; value: InputValue } | null = null;
    get().commit((p) => { fired = directTransition(p, from, targetId, opts); });
    // drive it: set the input and let the machine take the edge it now has, exactly as the
    // player would — so what the button does IS what the exported file does
    if (fired) get().setInput((fired as { input: string }).input, (fired as { value: InputValue }).value);
  },

  setMachineId(id) {
    get().commit((p) => { (p.stateMachine ??= machineOf(p)).id = slug(id) || 'blooby'; }, 'smid');
  },

  resetMachine() {
    get().commit((p) => {
      p.stateMachine = { id: slug(p.name) || 'blooby', initialStateId: p.timelines[0].id, inputs: [], transitions: [] };
    });
    // live overrides describe inputs that no longer exist
    set({ inputs: {} });
  },

  resetStateTransition(timelineId) {
    get().commit((p) => {
      const tl = p.timelines.find((t) => t.id === timelineId);
      if (!tl) return;
      // deleted, not written back as 300/easeInOut — an absent field is what "default"
      // means everywhere else that reads it, and it keeps the saved file smaller
      delete tl.transitionMs;
      delete tl.transitionEasing;
    });
  },

  /**
   * A global effect is bounded to the strip as it stands when you add it.
   *
   * Otherwise inserting a preset afterwards silently drops it under a shake nobody asked
   * to extend over it. The range is visible and draggable, so widening it back is one
   * gesture — the default just stops being a surprise.
   */
  addModifier(m) {
    get().commit((p) => {
      const tl = at(p);
      tl.modifiers.push({ ...boundToStrip(tl, m), id: uid('m') });
    });
  },
  updateModifier(id, fn) { get().commit((p) => { const m = at(p).modifiers.find((x) => x.id === id); if (m) fn(m); }, `mod.${id}`); },
  removeModifier(id) { get().commit((p) => { at(p).modifiers = at(p).modifiers.filter((m) => m.id !== id); }); },

  // `emitters` is optional on Timeline so old projects load untouched — every write has
  // to seed the array rather than assume it
  addSvgAsset(name, markup, viewBox) {
    const id = uid('svg');
    get().commit((p) => { (p.svgAssets ??= []).push({ id, name, markup, viewBox }); });
    return id;
  },
  removeSvgAsset(id) {
    get().commit((p) => {
      if (p.svgAssets) p.svgAssets = p.svgAssets.filter((a) => a.id !== id);
      // an emitter pointing at a deleted asset would render nothing and look broken;
      // drop back to its glyphs, which it still has
      for (const tl of p.timelines) for (const e of tl.emitters ?? []) if (e.svgAssetId === id) { delete e.svgAssetId; delete e.svg; }
    });
  },

  selectEmitter(id) { set({ selectedEmitterId: id }); },
  addEmitter(e) {
    const id = uid('e');
    get().commit((p) => {
      const tl = at(p);
      (tl.emitters ??= []).push({ ...boundToStrip(tl, e), id });
    });
    // select it, so its trajectory handles are on the stage the moment it exists —
    // otherwise a new emitter is a row of numbers with nothing to aim
    set({ selectedEmitterId: id });
  },
  updateEmitter(id, fn) { get().commit((p) => { const e = at(p).emitters?.find((x) => x.id === id); if (e) fn(e); }, `emit.${id}`); },
  removeEmitter(id) {
    get().commit((p) => { const tl = at(p); if (tl.emitters) tl.emitters = tl.emitters.filter((e) => e.id !== id); });
    if (get().selectedEmitterId === id) set({ selectedEmitterId: null });
  },

  captureExpression(name) {
    const { project, playhead } = get();
    const rig = evaluateRig(project, playhead);
    const snapshot: Record<string, KeyValue> = {};
    for (const node of Object.values(rig.nodes)) {
      for (const prop of ['surface.yaw', 'surface.pitch', 'transform.scale.x', 'transform.scale.y', 'transform.rotation', 'transform.length', 'eye.openness', 'eye.distanceFromCenter', 'color']) {
        const v = readProp(rig, node.id, prop);
        if (v !== undefined) snapshot[snapshotKey(node.id, prop)] = v;
      }
    }
    for (const prop of ['camera.fov', 'camera.distance']) snapshot[snapshotKey(CAMERA_ID, prop)] = readProp(rig, CAMERA_ID, prop)!;
    get().commit((p) => {
      const unique = uniqueName(name, p.expressions.map((e) => e.name));
      p.expressions.push({ id: uid('x'), name: unique, snapshot });
    });
  },

  renameExpression(id, name) {
    get().commit((p) => {
      const x = p.expressions.find((e) => e.id === id);
      if (x && name.trim()) x.name = uniqueName(name.trim(), p.expressions.filter((e) => e.id !== id).map((e) => e.name));
    }, `xname.${id}`);
  },

  applyExpression(expressionId, atMs, easing = { type: 'preset', name: 'easeInOut' }) {
    get().commit((p) => {
      const x = p.expressions.find((e) => e.id === expressionId);
      if (!x) return;
      for (const [key, value] of Object.entries(x.snapshot)) {
        const [nodeId, property] = splitKey(key);
        if (nodeId !== CAMERA_ID && !p.rig.nodes[nodeId]) continue;
        writeKeyframe(p, nodeId, property, atMs, value, easing);
      }
    });
  },

  morphBetween(fromId, toId, atMs, durationMs, easing) {
    get().commit((p) => {
      const a = p.expressions.find((e) => e.id === fromId);
      const b = p.expressions.find((e) => e.id === toId);
      if (!a || !b) return;
      for (const [key, to] of Object.entries(b.snapshot)) {
        const from = a.snapshot[key];
        if (from === undefined) continue;
        if (JSON.stringify(from) === JSON.stringify(to)) continue; // only what actually differs
        const [nodeId, property] = splitKey(key);
        if (nodeId !== CAMERA_ID && !p.rig.nodes[nodeId]) continue;
        const isAngle = property.endsWith('rotation') || property.includes('yaw') || property.includes('pitch');
        const end = isAngle && typeof from === 'number' && typeof to === 'number'
          ? lerpAngle(from, to, 1)
          : lerpValue(from, to, 1);
        writeKeyframe(p, nodeId, property, atMs, from, easing);
        writeKeyframe(p, nodeId, property, atMs + durationMs, end, easing);
      }
    });
  },

  savePreset(name, trackIds, durationMs) {
    get().commit((p) => {
      const picked = at(p).tracks.filter((t) => trackIds.includes(t.id));
      if (!picked.length) return;
      const start = Math.min(...picked.flatMap((t) => t.keyframes.map((k) => k.time)));
      const tl = at(p);
      const blockIds = new Set(picked.map((t) => t.blockId).filter((x): x is string => !!x));
      const preset: Preset = {
        id: uid('p'), name: uniqueName(name, p.presets.map((x) => x.name)), source: 'custom', durationMs,
        tracks: picked.map((t) => ({ id: uid('t'), nodeId: t.nodeId, property: t.property, keyframes: t.keyframes.map((k) => ({ ...k, id: uid('k'), time: k.time - start })) })),
        modifiers: effectsFor(tl.modifiers, blockIds, start, durationMs),
        emitters: effectsFor(tl.emitters ?? [], blockIds, start, durationMs),
        ...layersFor(p, tl, picked.map((t) => t.nodeId), blockIds, start, durationMs),
      };
      p.presets.push(preset);
    });
  },

  /**
   * Editing a preset, the only way that makes sense in a keyframe editor: place it as a
   * clip, tweak it on the strip where you can see it, then save the clip back over it.
   *
   * Clips already on the strip keep the copy they were added with — a preset is a
   * template, not a live link — so this changes what future placements look like.
   */
  updatePresetFromBlock(blockId) {
    get().commit((p) => {
      const tl = at(p);
      const i = tl.blocks.findIndex((b) => b.id === blockId);
      const block = tl.blocks[i];
      const preset = block?.presetId ? p.presets.find((x) => x.id === block.presetId) : undefined;
      if (!preset) return;
      const start = blockStarts(tl)[i];
      preset.durationMs = block.durationMs;
      preset.tracks = tl.tracks.filter((t) => t.blockId === blockId).map((t) => ({
        id: uid('t'), nodeId: t.nodeId, property: t.property,
        keyframes: t.keyframes.map((k) => ({ ...k, id: uid('k'), time: k.time - start })),
      }));
      const only = new Set([blockId]);
      preset.modifiers = effectsFor(tl.modifiers, only, start, block.durationMs);
      preset.emitters = effectsFor(tl.emitters ?? [], only, start, block.durationMs);
      Object.assign(preset, layersFor(p, tl, preset.tracks.map((t) => t.nodeId), only, start, block.durationMs));
    });
  },

  adoptKeysIntoBlock(blockId) {
    get().commit((p) => {
      const tl = at(p);
      const i = tl.blocks.findIndex((b) => b.id === blockId);
      if (i < 0) return;
      const start = blockStarts(tl)[i], end = start + tl.blocks[i].durationMs;
      for (const loose of tl.tracks.filter((t) => !t.blockId)) {
        const inside = loose.keyframes.filter((k) => k.time >= start && k.time <= end);
        if (!inside.length) continue;
        let own = tl.tracks.find((t) => t.blockId === blockId && t.nodeId === loose.nodeId && t.property === loose.property);
        if (!own) { own = { id: uid('t'), nodeId: loose.nodeId, property: loose.property, blockId, keyframes: [] }; tl.tracks.push(own); }
        const times = new Set(inside.map((k) => k.time));
        own.keyframes = [...own.keyframes.filter((k) => !times.has(k.time)), ...inside].sort((a, b) => a.time - b.time);
        loose.keyframes = loose.keyframes.filter((k) => !inside.includes(k));
      }
      tl.tracks = tl.tracks.filter((t) => t.blockId || t.keyframes.length);
    }, 'move keys into clip');
  },

  renamePreset(id, name) {
    get().commit((p) => {
      const x = p.presets.find((e) => e.id === id);
      if (x && name.trim()) x.name = uniqueName(name.trim(), p.presets.filter((e) => e.id !== id).map((e) => e.name));
    }, `pname.${id}`);
  },

  /**
   * Clips already on the strip keep working: they hold their own copy of the keyframes,
   * and only the little `presetId` backreference goes stale. So this cannot orphan
   * animation — it removes the template, not what was made from it.
   */
  deletePreset(id) {
    get().commit((p) => { p.presets = p.presets.filter((x) => x.id !== id); });
  },

  setPresetColor(id, color) {
    get().commit((p) => { const x = p.presets.find((e) => e.id === id); if (x) x.color = color; });
  },

  loadProject(p, galleryId) {
    const next = { ...defaultProject(), ...migrate(p) };
    if (next.puppet !== undefined) fitCharacter(next);
    setActiveId(galleryId ?? uidGallery());
    autosave(next);
    set({ project: next, past: [], future: [], selection: [], playhead: 0, selectedBlockId: null, selectedEmitterId: null, selectedTrackId: null, inputs: {}, previousTimelineId: null, pendingStateChange: null, stateTransition: null, activeLane: '' });
  },
  resetProject() { get().loadProject(defaultProject()); },
}));

// a face arriving changes how text is laid out, and nothing else would tell React
onFonts(() => useEditor.setState((s) => ({ fontsVersion: s.fontsVersion + 1 })));

/** The canvas and the length of a project are its character's. */
function fitCharacter(p: Project) {
  const { puppet } = film(p.puppet!), ms = lengthOf(puppet, {});
  p.composition = { width: puppet.size[0], height: puppet.size[1] };
  if (activeTimeline(p).timelineDurationMs !== ms) p.timelines = p.timelines.map((t) => (t.id === p.activeTimelineId ? { ...t, timelineDurationMs: ms } : t));
}

function upsertKeyframe(track: Track, time: number, value: KeyValue) {
  const existing = track.keyframes.find((k) => Math.abs(k.time - time) < 1);
  if (existing) { existing.value = value; return; }
  track.keyframes.push({ id: uid('k'), time, value, easingOut: { type: 'preset', name: 'easeInOut' } });
  track.keyframes.sort((a, b) => a.time - b.time);
}

/**
 * Where a new global effect stops.
 *
 * The end of the tiled clips, not the timeline's duration: `derivedDuration` pads 200ms
 * past the last keyframe, and a clip appended afterwards starts at `blocksEnd` — inside
 * that padding. Bounding to the padded figure therefore still let the effect reach over
 * the very next clip, which is the thing this exists to prevent.
 */
function boundToStrip<T extends { blockId?: string; endMs?: number }>(tl: Timeline, e: T): T {
  if (e.blockId || e.endMs !== undefined) return e;
  return { ...e, endMs: Math.round(blocksEnd(tl) || tl.timelineDurationMs) };
}

export function writeKeyframe(p: Project, nodeId: string, property: string, time: number, value: KeyValue, easing: EasingCurve) {
  const tl = at(p);
  let track = activeTrackFor(tl, nodeId, property, time, p.rig);
  if (!track) {
    // scoped to whichever clip of this layer's lane `time` falls in (a clip override, not
    // a global track that would leak into every other clip) — undefined blockId (global)
    // only when that lane has no blocks at all, the pre-clip free-keyframe workflow.
    const owner = blockAt(tl, time, laneOf(p.rig, tl, nodeId));
    track = { id: uid('t'), nodeId, property, keyframes: [], blockId: owner?.id };
    tl.tracks.push(track);
    // A brand-new track with one keyframe is constant *everywhere within its own scope*
    // (sampleTrack's length===1 case), so writing a target value at t>anchor would
    // retroactively apply it before that too. Anchor at the clip's own start (absolute 0
    // for a global track) so only the segment from `time` onward actually changes, and
    // the anchor stays inside the same clip it's anchoring.
    const anchorAt = owner ? blockStarts(tl)[tl.blocks.indexOf(owner)] : 0;
    if (time > anchorAt + 1) {
      const base = read(p, p.rig, nodeId, property);
      if (base !== undefined) track.keyframes.push({ id: uid('k'), time: anchorAt, value: base, easingOut: { type: 'linear' } });
    }
  }
  const k = track.keyframes.find((x) => Math.abs(x.time - time) < 1);
  if (k) { k.value = value; k.easingOut = easing; return; }
  track.keyframes.push({ id: uid('k'), time, value, easingOut: easing });
  track.keyframes.sort((a, b) => a.time - b.time);
}

/** All keyframe times on the given tracks, deduped — for the prev/next chevrons. */
export function keyframeTimes(tracks: Track[]): number[] {
  const s = new Set<number>();
  for (const t of tracks) for (const k of t.keyframes) s.add(Math.round(k.time));
  return [...s].sort((a, b) => a - b);
}

export { activeTimeline };
export type { Expression, Modifier, Preset, Project, Timeline, Track };

/**
 * Bounce and Elastic as KEYFRAMES, not as a formula hidden in one segment.
 *
 * Their motion goes past the next key and back several times; drawn as one curve with two
 * bezier handles it could not be shaped, and the handles lied about it. So picking one puts
 * a key at every contact and every peak — each an ordinary key with easeIn into a contact
 * and easeOut out of it (a bounce is parabolas), or easeInOut between an elastic's swings —
 * which the graph shows and anyone can drag. Picking any other easing on that key takes the
 * generated keys away again. Peaks within 2% of the target are left out.
 */
const BAKED: Record<'bounce' | 'elastic', { u: number; e: number; ease: 'easeIn' | 'easeOut' | 'easeInOut' }[]> = {
  // [where along the segment, how far to the target, easing leaving that point]
  bounce: [
    { u: 1 / 2.75, e: 1, ease: 'easeOut' }, { u: 1.5 / 2.75, e: 0.75, ease: 'easeIn' },
    { u: 2 / 2.75, e: 1, ease: 'easeOut' }, { u: 2.25 / 2.75, e: 0.9375, ease: 'easeIn' },
    { u: 2.5 / 2.75, e: 1, ease: 'easeOut' },
  ],
  elastic: [
    { u: 0.15, e: 1.354, ease: 'easeInOut' }, { u: 0.3, e: 0.875, ease: 'easeInOut' }, { u: 0.45, e: 1.044, ease: 'easeInOut' },
  ],
};

export function setEasingIn(track: Track, kfId: string, easing: EasingCurve): void {
  track.keyframes = track.keyframes.filter((k) => k.bakedFrom !== kfId);
  const i = track.keyframes.findIndex((k) => k.id === kfId);
  const a = track.keyframes[i], b = track.keyframes[i + 1];
  if (!a) return;
  delete a.bakedAs;
  const name = easing.type === 'preset' && (easing.name === 'bounce' || easing.name === 'elastic') ? easing.name : null;
  const bakeable = name && b && typeof a.value !== 'string' && typeof b.value !== 'string' && b.time - a.time > 60;
  if (!bakeable) { a.easingOut = easing; return; }
  const points = BAKED[name];
  a.easingOut = { type: 'preset', name: name === 'bounce' ? 'easeIn' : 'easeOut' };
  a.bakedAs = name;
  for (const pt of points) {
    track.keyframes.push({
      id: uid('k'), time: Math.round(a.time + (b.time - a.time) * pt.u), value: lerpValue(a.value, b.value, pt.e),
      easingOut: { type: 'preset', name: pt.ease }, bakedFrom: a.id,
    });
  }
  track.keyframes.sort((x, y) => x.time - y.time);
}

/**
 * The playhead as a panel should see it: exact while paused or scrubbing, stepped to an
 * eighth of a second while playing. Nobody reads a column of numbers at 60fps, and
 * re-rendering every panel at that rate was what made a busy project stutter. The stage
 * and the timeline's own playhead line still read it live.
 */
export const panelTime = (s: { playing: boolean; playhead: number }) =>
  s.playing ? Math.floor(s.playhead / 125) * 125 : s.playhead;
export const usePlayhead = () => useEditor(panelTime);
