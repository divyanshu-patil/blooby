import { it } from 'vitest';
import { check } from './testkit';
import { migrateProject, SCHEMA_VERSION } from './migrate';
import { defaultProject } from './defaults';
import { machineOf, validateMachine } from './stateMachine';
import { buildDotLottie } from '../export/dotlottie';
import { unzip } from '../export/zip';
import type { Project } from './types';

/**
 * Fixtures here are written out by hand, never built from `defaultProject()` and then
 * broken. That shortcut is what made the original legacy test vacuous: `defaultProject()`
 * now stamps the current `schemaVersion`, so a fixture derived from it claimed to be
 * up to date, every migration was skipped, and the assertions passed against the default
 * project rather than the migrated one. A fixture has to be a shape this build can no
 * longer produce, or it is not testing a migration.
 */

/** v0: one flat animation, before timelines[] and before versioning. */
const v0Flat = () => JSON.parse(JSON.stringify({
  name: 'Old Mascot',
  rig: defaultProject().rig,
  expressions: [], presets: [], fps: 30,
  tracks: [{ id: 'tr1', nodeId: 'body', property: 'transform.rotation', keyframes: [
    { id: 'k1', time: 0, value: 0, easingOut: { type: 'linear' } },
    { id: 'k2', time: 500, value: 15, easingOut: { type: 'linear' } },
  ] }],
  blocks: [{ id: 'b1', presetId: 'p_idle', name: 'Idle', durationMs: 900 }],
  modifiers: [{ id: 'm1', nodeId: 'body', kind: 'float', amount: 100, frequency: 0.6, amplitude: 8 }],
  durationMode: 'custom',
  timelineDurationMs: 900,
  loop: true,
})) as unknown as Project;

/** v1: timelines exist, but the state machine was still derived at export time. */
const v1Timelines = () => JSON.parse(JSON.stringify({
  name: 'Two State Mascot',
  rig: defaultProject().rig,
  expressions: [], presets: [], fps: 30,
  timelines: [
    { id: 'tl_a', name: 'watching', tracks: [], modifiers: [], blocks: [],
      durationMode: 'custom', timelineDurationMs: 1000, loop: false, transitionMs: 450 },
    { id: 'tl_b', name: 'observing', tracks: [], modifiers: [], blocks: [],
      durationMode: 'custom', timelineDurationMs: 800, loop: true },
  ],
  activeTimelineId: 'tl_b',
})) as unknown as Project;

// --- v0 → current --------------------------------------------------------------
{
  const { project, from, applied } = migrateProject(v0Flat());
  it('an unversioned document is recognised as v0', check(from === 0, String(from)));
  it('and every step runs on it', check(applied.length === 18, applied.join(', ')));
  it('it comes out stamped at the current version', check(project.schemaVersion === SCHEMA_VERSION));

  it('the flat animation became exactly one timeline', check(project.timelines.length === 1));
  it('its keyframes came with it', check(project.timelines[0].tracks[0].keyframes.length === 2));
  it('its blocks came with it', check(project.timelines[0].blocks.length === 1));
  it('its effects came with it', check(project.timelines[0].modifiers.length === 1));
  it('its loop flag came with it', check(project.timelines[0].loop === true));
  it('its duration came with it', check(project.timelines[0].timelineDurationMs === 900));
  it('and something is active', check(project.activeTimelineId === project.timelines[0].id));

  const m = machineOf(project);
  it('a state machine was written down', check(!!project.stateMachine));
  it('its id is derived from the project name', check(m.id === 'old-mascot', m.id));
  it('it starts in the only state there is', check(m.initialStateId === project.timelines[0].id));
  it('with no invented inputs', check(m.inputs.length === 0));
  it('and no invented transitions', check(m.transitions.length === 0));
  it('a migrated project has no validation errors', check(
    validateMachine(project).filter((i) => i.level === 'error').length === 0,
    JSON.stringify(validateMachine(project))));
}

// --- v1 → current --------------------------------------------------------------
{
  const { project, from, applied } = migrateProject(v1Timelines());
  it('a v1-shaped document is also v0 to us, since it never said', check(from === 0));
  it('but the timelines step is a no-op on it', check(
    project.timelines.length === 2 && project.timelines[0].name === 'watching'));
  it('the state machine step still runs', check(applied.includes('state machine')));

  const m = machineOf(project);
  it('every existing state is preserved', check(
    project.timelines.map((t) => t.name).join() === 'watching,observing'));
  it('an authored per-state blend is preserved', check(project.timelines[0].transitionMs === 450));
  it('a looping state stays looping', check(project.timelines[1].loop === true));
  it('the machine starts at the FIRST state, not whichever was last open', check(
    m.initialStateId === 'tl_a', String(m.initialStateId)));
  it('and the editor’s own active timeline is left alone', check(project.activeTimelineId === 'tl_b'));
}

// --- v2 → v3: freeform layers ---------------------------------------------------
/**
 * A v2 document, written out: a mapped sticker carrying a flatOffset the old renderer
 * never drew, and a track on it. Opening it must not move anything that did not move.
 */
const v2Sticker = () => JSON.parse(JSON.stringify({
  name: 'Sticker', schemaVersion: 2, fps: 30, expressions: [], presets: [],
  rig: {
    id: 'r', rootId: 'body', camera: { fov: 28, distance: 6, offset: { x: 0, y: 0 } },
    nodes: {
      body: { id: 'body', name: 'Body', kind: 'body', parentId: null, surface: { yaw: 0, pitch: 0, mapped: false, flatOffset: { x: 12, y: 0 } },
        transform: { scale: { x: 1, y: 1 }, rotation: 0 }, size: { x: 148, y: 148 }, color: { r: 242, g: 239, b: 233, a: 1 }, visible: true, zIndex: 0 },
      dot: { id: 'dot', name: 'Dot', kind: 'primitive', parentId: 'body', surface: { yaw: 10, pitch: -20, mapped: true, flatOffset: { x: 40, y: 40 } },
        transform: { scale: { x: 1, y: 1 }, rotation: 0 }, size: { x: 20, y: 20 }, color: { r: 0, g: 0, b: 0, a: 1 }, visible: true, zIndex: 1, primitive: { shape: 'circle' } },
    },
  },
  timelines: [{ id: 'tl', name: 'Idle', modifiers: [], blocks: [], durationMode: 'custom', timelineDurationMs: 1000, loop: false, tracks: [
    { id: 'a', nodeId: 'dot', property: 'flatOffset.x', keyframes: [{ id: 'k', time: 0, value: 30, easingOut: { type: 'linear' } }] },
    { id: 'b', nodeId: 'body', property: 'flatOffset.y', keyframes: [{ id: 'k2', time: 0, value: 5, easingOut: { type: 'linear' } }] },
  ] }],
  activeTimelineId: 'tl',
  stateMachine: { id: 'sticker', initialStateId: 'tl', inputs: [], transitions: [] },
})) as unknown as Project;
{
  const { project, from, applied } = migrateProject(v2Sticker());
  it('a v2 document runs only the steps after it', check(from === 2 && applied.join() === 'freeform layers,showcase presets,several mascots,mascot and text presets,faces,app screen presets,cinematic presets,app mascot kit,each timeline keeps its own layers,cartoon and character presets,built-in presets are stored by reference,the body can be a blob,sailors presets,whole-clip ranges stay whole,thanks preset and floating shapes,rule-based characters', applied.join()));
  it('its composition is pinned at the size it always rendered at', check(project.composition?.width === 720 && project.composition?.height === 720));
  it('a never-drawn offset on a mapped layer is dropped', check(project.rig.nodes.dot.surface.flatOffset === undefined));
  it('and so is its track', check(!project.timelines[0].tracks.some((t) => t.nodeId === 'dot')));
  it('while the body, which is not mapped, keeps its real position and its track', check(
    project.rig.nodes.body.surface.flatOffset?.x === 12 && project.timelines[0].tracks.some((t) => t.nodeId === 'body')));
  it('and the sphere placement is untouched', check(project.rig.nodes.dot.surface.yaw === 10 && project.rig.nodes.dot.surface.pitch === -20));
}

// --- v3 → v4: showcase presets ----------------------------------------------------
/** A v3 document with the library it was saved with — before the showcase presets. */
const v3Library = () => JSON.parse(JSON.stringify({
  name: 'Library', schemaVersion: 3, fps: 30, expressions: [], composition: { width: 720, height: 720 },
  presets: [
    { id: 'p_idle', name: 'Idle', source: 'builtin', durationMs: 900, tracks: [], modifiers: [] },
    { id: 'p_hii', name: 'My own Hii', source: 'custom', durationMs: 500, tracks: [], modifiers: [] },
  ],
})) as unknown as Project;
{
  const { project, applied } = migrateProject(v3Library());
  const ids = project.presets.map((x) => x.id);
  it('a v3 document runs only the steps after it', check(applied.join() === 'showcase presets,several mascots,mascot and text presets,faces,app screen presets,cinematic presets,app mascot kit,each timeline keeps its own layers,cartoon and character presets,built-in presets are stored by reference,the body can be a blob,sailors presets,whole-clip ranges stay whole,thanks preset and floating shapes,rule-based characters', applied.join()));
  it('the showcase presets it lacked are added, first in the library', check(
    ids.slice(0, 6).join() === 'p_shapeshift,p_sticker,p_peek,p_newshape,p_dance,p_reveal', ids.join()));
  it('one it already had is kept as it was, not doubled', check(
    ids.filter((i) => i === 'p_hii').length === 1 && project.presets.find((x) => x.id === 'p_hii')?.name === 'My own Hii'));
  it('and its own presets are still there', check(ids.includes('p_idle')));
  const deleted = { ...project, presets: project.presets.filter((x) => x.id !== 'p_peek') };
  const again = migrateProject(JSON.parse(JSON.stringify(deleted)) as Project).project;
  it('a showcase preset deleted after the upgrade stays deleted', check(!again.presets.some((x) => x.id === 'p_peek')));
}

// --- v4 → v5: several mascots -----------------------------------------------------
/**
 * A v4 document whose body is hidden. The body's eye used to hide only its own drawing, so
 * the eyes floated; a mascot's eye now hides the whole mascot. The file must keep looking
 * as it did — eyes and all — and a visible body must be left exactly alone.
 */
const v4Hidden = (visible: boolean) => JSON.parse(JSON.stringify({
  name: 'Ghost', schemaVersion: 4, fps: 30, expressions: [], presets: [], composition: { width: 720, height: 720 },
  rig: {
    id: 'r', rootId: 'body', camera: { fov: 28, distance: 6, offset: { x: 0, y: 0 } },
    nodes: {
      body: { id: 'body', name: 'Body', kind: 'body', parentId: null, surface: { yaw: 0, pitch: 0, mapped: false },
        transform: { scale: { x: 1, y: 1 }, rotation: 0 }, size: { x: 148, y: 148 }, color: { r: 242, g: 239, b: 233, a: 1 }, visible, zIndex: 0,
        stroke: { enabled: true, width: 3 } },
      eyeL: { id: 'eyeL', name: 'Left eye', kind: 'eye', parentId: 'body', surface: { yaw: -21, pitch: -4, mapped: true },
        transform: { scale: { x: 1, y: 1 }, rotation: 0, length: 1.55 }, size: { x: 38, y: 38 }, color: { r: 20, g: 19, b: 24, a: 1 }, visible: true, zIndex: 1,
        eye: { linkedToId: null, openness: 1, distanceFromCenter: -21 } },
    },
  },
  timelines: [{ id: 'tl', name: 'Idle', tracks: [], modifiers: [], blocks: [], durationMode: 'custom', timelineDurationMs: 1000, loop: false }],
  activeTimelineId: 'tl',
})) as unknown as Project;
{
  const hidden = migrateProject(v4Hidden(false));
  it('a v4 document runs only the steps after it', check(hidden.applied.join() === 'several mascots,mascot and text presets,faces,app screen presets,cinematic presets,app mascot kit,each timeline keeps its own layers,cartoon and character presets,built-in presets are stored by reference,the body can be a blob,sailors presets,whole-clip ranges stay whole,thanks preset and floating shapes,rule-based characters', hidden.applied.join()));
  const b = hidden.project.rig.nodes.body;
  it('a hidden body becomes an unpainted one, so its eyes still show', check(b.visible === true && b.fill?.enabled === false && b.stroke?.enabled === false));
  const shown = migrateProject(v4Hidden(true)).project.rig.nodes.body;
  it('a visible body is left exactly as it was', check(shown.fill === undefined && shown.stroke?.enabled === true));
}

// --- idempotence and the future ------------------------------------------------
{
  const once = migrateProject(v0Flat()).project;
  const twice = migrateProject(JSON.parse(JSON.stringify(once)) as Project);
  it('a migrated project reports the current version on reload', check(twice.from === SCHEMA_VERSION, String(twice.from)));
  it('so no step runs a second time', check(twice.applied.length === 0, twice.applied.join()));
  it('and the document is byte-identical after a second pass', check(
    JSON.stringify(twice.project) === JSON.stringify(once)));
  it('keeping its own machine id rather than re-deriving it', check(
    machineOf(twice.project).id === 'old-mascot'));

  // a machine the user then edited must survive a reload untouched
  const edited = JSON.parse(JSON.stringify(once)) as Project;
  edited.stateMachine = { id: 'kept', initialStateId: edited.timelines[0].id, inputs: [{ name: 'isTyping', type: 'Boolean', value: false }], transitions: [] };
  const reloaded = migrateProject(edited).project;
  it('an existing machine is never overwritten by the migration', check(
    machineOf(reloaded).id === 'kept' && machineOf(reloaded).inputs.length === 1));

  const future = { ...defaultProject(), schemaVersion: SCHEMA_VERSION + 5 } as Project;
  const res = migrateProject(future);
  it('a file from a newer build is flagged, not mangled', check(res.fromFuture === true));
  it('and no step is run over it', check(res.applied.length === 0));
  it('and its version stamp is left as it was', check(res.project.schemaVersion === SCHEMA_VERSION + 5));
}

// --- the point of all this: an old project exports on the new exporter ----------
{
  const project = migrateProject(v1Timelines()).project;
  const { blob, animations } = await buildDotLottie(project, { background: null });
  const files = await unzip(new Uint8Array(await blob.arrayBuffer()) as Uint8Array<ArrayBuffer>);
  const machine = JSON.parse(new TextDecoder().decode(files.get('s/two-state-mascot.json')!));

  it('a pre-state-machine project still exports a .lottie', check(files.has('manifest.json')));
  // both old timelines become segments of ONE composition, which is what lets a Tweened
  // transition morph between them at all — see export/strip.ts
  it('with its timelines merged into one composition', check(animations.length === 1, animations.join()));
  it('and both states pointing into it by marker name', check(
    machine.states.every((s: { animation: string; segment: unknown }) =>
      s.animation === animations[0] && typeof s.segment === 'string'),
    JSON.stringify(machine.states.map((s: { segment: unknown }) => s.segment))));
  it('and a real state machine file', check(!!machine.states, [...files.keys()].join()));
  it('whose states are the old timelines', check(
    machine.states.map((s: { name: string }) => s.name).join() === 'watching,observing'));
  it('starting where the migration said', check(machine.initial === 'watching'));
  it('with no fabricated auto-advance edges', check(
    machine.states.every((s: { transitions: unknown[] }) => s.transitions.length === 0)));
  it('and no leftover OnComplete interactions from the old exporter', check(
    !JSON.stringify(machine).includes('OnComplete')));
}

// --- a partial document, which is what the cloud path actually hands us ----------
/**
 * A brand-new cloud project is seeded server-side as a bare `{}` — the API's
 * `create()` does `dto.project ?? {}` — and migrations run BEFORE `defaultProject()` is
 * merged over the top. So a step reading `p.name` gets undefined, and the editor threw
 * "Cannot read properties of undefined (reading 'toLowerCase')" on every new project.
 *
 * Every field is fair game to be missing, so every field gets tried.
 */
{
  const survives = (seed: object) => {
    const p = { ...defaultProject(), ...migrateProject(structuredClone(seed) as Project).project };
    validateMachine(p);
    void buildDotLottie(p, { background: null });
    return p;
  };

  it('an empty object migrates, opens and exports', check(!!survives({})));
  it('and comes out with the default name and a state to be in', check(
    survives({}).timelines.length === 1 && !!survives({}).name));
  it('a machine id falls back rather than throwing on a nameless project', check(
    machineOf(survives({})).id === 'blooby', machineOf(survives({})).id));
  it('a name with no timelines is fine', check(survives({ name: 'Mine' }).timelines.length === 1));
  it('an empty timelines array is fine', check(survives({ timelines: [] }).timelines.length === 1));
  it('and the name still drives the id when there IS one', check(
    machineOf(survives({ name: 'Mine' })).id === 'mine'));

  // whichever field goes missing, nothing on the open path may throw
  const full = defaultProject() as unknown as Record<string, unknown>;
  const broke = Object.keys(full).filter((key) => {
    const seed = structuredClone(full);
    delete seed[key];
    try { survives(seed); return false; } catch { return true; }
  });
  it('no single missing top-level field breaks opening a project', check(!broke.length, broke.join(', ')));
}

// --- v10 → 11: each timeline keeps its own layers --------------------------------------
{
  const p = defaultProject();
  const idle = p.timelines[0];
  p.timelines.push({ ...structuredClone(idle), id: 'tl_other', name: 'Other' });
  p.schemaVersion = 10;
  const { project } = migrateProject(p);
  const other = project.timelines.find((t) => t.id === 'tl_other')!;
  it('an older project gives every inactive timeline its own copy of the shared layers', check(!!other.rig && Object.keys(other.rig.nodes).join() === Object.keys(project.rig.nodes).join() && other.rig !== project.rig));
  it('and the active timeline keeps the live rig', check(!project.timelines[0].rig));
}

// --- v16: a range that was the whole clip stays the whole clip -------------------------
{
  const doc = {
    schemaVersion: 15, presets: [],
    timelines: [{
      id: 't', name: 'x', tracks: [], modifiers: [], durationMode: 'custom', timelineDurationMs: 4121, loop: false,
      blocks: [{ id: 'b', presetId: 'p', name: 'p', durationMs: 2000 }],
      appearances: [
        { id: 'whole', nodeId: 'hat', startMs: 0, endMs: 4121 },
        { id: 'part', nodeId: 'hat', startMs: 500, endMs: 1200 },
        { id: 'clip', nodeId: 'hat', blockId: 'b', startMs: 0, endMs: 2000 },
      ],
    }],
  } as unknown as Project;
  const out = migrateProject(doc).project.timelines[0].appearances!;
  const byId = (id: string) => out.find((a) => a.id === id)!;
  it('a timeline-long range becomes open-ended', check(byId('whole').startMs === undefined && byId('whole').endMs === undefined, JSON.stringify(byId('whole'))));
  it('a range inside the timeline keeps its numbers', check(byId('part').startMs === 500 && byId('part').endMs === 1200));
  it('and a clip-long range is open-ended within its clip', check(byId('clip').startMs === undefined && byId('clip').endMs === undefined, JSON.stringify(byId('clip'))));
}

// --- steps on the shapes of file nobody makes any more ------------------------------------------
{
  // hand-written at a given version, so only the steps after it run
  const at = (schemaVersion: number, extra: Record<string, unknown> = {}) => JSON.parse(JSON.stringify({
    schemaVersion, name: 'old', rig: defaultProject().rig, presets: [], expressions: [], timelines: [], ...extra,
  })) as unknown as Project;
  const track = (nodeId: string, property: string) => ({ id: nodeId + property, nodeId, property, keyframes: [] });

  // 3: stale offsets of mapped layers go, wherever they are, whatever else the file lacks
  const rig = defaultProject().rig;
  const mappedId = Object.values(rig.nodes).find((n) => n.surface?.mapped)!.id;
  const f3 = at(2, {
    timelines: [null, { id: 'empty' }, { id: 'tl', tracks: [track(mappedId, 'flatOffset.x'), track(mappedId, 'transform.rotation')] }],
    presets: [null, { id: 'bare' }, { id: 'pr', tracks: [track(mappedId, 'flatOffset.y')] }],
  });
  const m3 = migrateProject(f3).project;
  it('stale offsets are dropped from timelines and presets; ragged entries survive', check(
    m3.timelines[2].tracks.length === 1 && m3.timelines[2].tracks[0].property === 'transform.rotation'
    && m3.presets.find((x) => x.id === 'pr')!.tracks.length === 0 && m3.presets.some((x) => x.id === 'bare'),
  ));

  // 5: a hidden body with and without a stroke; a template that is not a list of nodes
  const hidden = (stroke: boolean) => {
    const r = defaultProject().rig;
    r.nodes[r.rootId].visible = false;
    if (!stroke) delete r.nodes[r.rootId].stroke; else r.nodes[r.rootId].stroke = { color: { r: 0, g: 0, b: 0, a: 1 }, width: 2, enabled: true } as never;
    return r;
  };
  const h1 = migrateProject(at(4, { rig: hidden(true) })).project.rig;
  const h2 = migrateProject(at(4, { rig: hidden(false), mascotTemplates: [{ id: 't', name: 't' }, null] })).project;
  it('a hidden body stays unpainted whether or not it had a stroke', check(h1.nodes[h1.rootId].visible === true && h1.nodes[h1.rootId].stroke!.enabled === false && h2.rig.nodes[h2.rig.rootId].fill!.enabled === false));
  it('a template without nodes is left alone', check(h2.mascotTemplates!.length === 2));

  // 9, 10, 12: preset steps on a library with none of the built-ins in it
  const empty = migrateProject(at(8, { presets: [] })).project;
  it('the cinematic, kit and character presets are appended to an empty library', check(empty.presets.length > 30));

  // 11: the active timeline is the first when the id names nothing
  const tls = [{ id: 'a', name: 'a', tracks: [], blocks: [], modifiers: [] }, { id: 'b', name: 'b', tracks: [], blocks: [], modifiers: [] }];
  const m11 = migrateProject(at(10, { timelines: tls, activeTimelineId: 'nope' })).project;
  it('the first timeline is active when none is named; the others get their own layers', check(!m11.timelines[0].rig && !!m11.timelines[1].rig));

  // 16: ranges on clips that are not there, or on a file with no durations
  const m16 = migrateProject(at(15, {
    timelines: [{ id: 'a', name: 'a', tracks: [], modifiers: [], blocks: 'none', appearances: [null, { id: 'x', blockId: 'gone', startMs: 0, endMs: 100 }, { id: 'y', startMs: 0, endMs: 100 }, { id: 'z', startMs: 0, endMs: 100 }], timelineDurationMs: 100 }],
  })).project;
  it('a range on a missing clip is left as it is; one on the timeline is opened', check(m16.timelines[0].appearances![1].endMs === 100 && m16.timelines[0].appearances![2].endMs === undefined));
  it('step 18 keeps a puppet that is text, and nothing else by that name', check(migrateProject(at(17, { puppet: 'puppet x 100' } as never)).project.puppet === 'puppet x 100' && !('puppet' in migrateProject(at(17, { puppet: { a: 1 } } as never)).project)));
  const m17 = (presets: unknown[]) => migrateProject(at(16, { presets } as never)).project.presets.map((x) => x.id);
  it('step 17 brings the Thanks presets, before Cartoon and only once', check(m17([{ id: 'x' }, { id: 'p_cartoon' }]).join() === 'x,p_cr_thanks,p_cr_thanks_loop,p_cartoon' && m17([{ id: 'p_cr_thanks' }]).length === 2, m17([{ id: 'x' }, { id: 'p_cartoon' }]).join()));
  it('timelines that are not a list are ignored', check(migrateProject(at(15, { timelines: 'x' })).applied.length === 3));
}
{
  const base = (schemaVersion: number, extra: Record<string, unknown> = {}) => JSON.parse(JSON.stringify({ schemaVersion, name: 'old', rig: defaultProject().rig, ...extra })) as unknown as Project;
  const bare = migrateProject(base(2)).project;
  it('a file with no timelines and no presets at step 3 still migrates', check(bare.schemaVersion === SCHEMA_VERSION && bare.composition!.width === 720));
  const body = { ...defaultProject().rig.nodes.body };
  const eye = { ...defaultProject().rig.nodes.eyeL, parentId: 'body' };
  delete (body as { role?: string }).role;
  const tpl = migrateProject(base(5, { presets: [], mascotTemplates: [{ id: 't', name: 't', nodes: [null, body, eye] }] })).project;
  it('a saved mascot template gets its face', check(tpl.mascotTemplates![0].nodes.some((n) => n.role === 'face')));
  it('text and app presets are appended to an empty library at step 8', check(migrateProject(base(7, { presets: [] })).project.presets.length > 20));
}
