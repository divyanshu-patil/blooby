import { useEffect, useState } from 'react';
import { useEditor, usePlayhead } from '../core/store';
import { cssColor, hexColor, oklchToRgb, readHex, rgbToOklch } from '../core/color';
import { appearanceSpans, valueAt } from '../core/scene';
import { activeTimeline, CAMERA_ID, MODIFIERS, type ColorStop, type LineCap, type LineJoin, type RigNode } from '../core/types';
import { Icon, KeyNav, NumberField, Panel, PropRow } from './bits';
import { ShapeEditor } from './ShapeEditor';
import { ColorPicker } from './ColorPicker';
import { Collapsible } from './Collapsible';
import { RangeBar } from './RangeBar';
import { INK, BONE } from '../core/defaults';
import { compOf } from '../core/comp';
import { mascotLabel, mascotOf, mascotsOf } from '../core/mascot';
import { openComposition } from './CompositionDialog';
import { TextLayoutSection, TextLettersSection, TextPathSection, TextSection } from './TextSections';
import { CurveSection } from './CurveSection';
import { CompositeSection, DepthSection, EffectsSection, GradientSection } from './StyleSections';
import { MascotFollowSection, MascotRigSection, RoleSection, SquishSection } from './MascotSections';
import { attachmentOf, isInside, layerOrder } from '../core/layers';
import { limbPoints } from '../core/limb';
import { blockStarts, fmtSec } from '../core/timeline';
import { EASING_NAMES, easingLabel, namedEasing } from '../core/easing';
import { NUMERIC_PROPS, PROP_LABEL, PROPS } from '../core/props';
import { getEntry, type GalleryEntry } from '../core/gallery';

const SWATCHES: ColorStop[] = [
  BONE, INK,
  { r: 255, g: 255, b: 255, a: 1 },
  { r: 34, g: 51, b: 224, a: 1 },
  { r: 217, g: 64, b: 31, a: 1 },
  { r: 244, g: 183, b: 63, a: 1 },
  { r: 47, g: 158, b: 87, a: 1 },
  { r: 226, g: 128, b: 178, a: 1 },
];

/**
 * A colour, as the fill or the stroke. One control for both, each keyed on its OWN
 * property — `color` for the fill, `stroke.color` for the outline — so "fill blue→pink
 * while the stroke goes black→white" is two independent tracks, interpolated by the same
 * OKLCH lerp every colour in the project goes through.
 */
export function ColorField({ value, onChange, onToggleTrack, keyNavFor, property = 'color', label = 'Fill', compact }: {
  value: ColorStop; onChange: (c: ColorStop) => void; onToggleTrack?: () => void;
  /** the layer whose colour this is, so the stopwatch and chevrons work on it */
  keyNavFor?: string;
  property?: string;
  label?: string;
  /** hide the lightness/chroma/hue dials — just the swatch, opacity and swatches */
  compact?: boolean;
}) {
  const lch = rgbToOklch(value);
  const set = (patch: Partial<typeof lch>) => onChange({ ...oklchToRgb({ ...lch, ...patch }), a: value.a });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      <div className="prop" style={{ gridTemplateColumns: 'min-content 1fr 132px' }}>
        {onToggleTrack && keyNavFor
          ? <KeyNav nodeId={keyNavFor} property={property} onToggle={onToggleTrack} />
          : <span />}
        <label className="prop-label"><span className="t">{label}</span></label>
        <div style={{ display: 'flex', gap: 4, minWidth: 0 }}>
          <ColorPicker value={value} onChange={onChange} label={label} />
          <HexInput value={value} onChange={onChange} label={label} />
        </div>
      </div>
      {!compact && (
        <>
          <div className="prop">
            <span /><label className="prop-label"><span className="t">Lightness</span>
              <input type="range" min={0} max={1} step={0.005} value={lch.l} onChange={(e) => set({ l: +e.target.value })} />
            </label><NumberField value={Math.round(lch.l * 100)} step={1} onChange={(v) => set({ l: v / 100 })} />
          </div>
          <div className="prop">
            <span /><label className="prop-label"><span className="t">Chroma</span>
              <input type="range" min={0} max={0.37} step={0.002} value={lch.c} onChange={(e) => set({ c: +e.target.value })} />
            </label><NumberField value={Math.round(lch.c * 1000) / 10} step={1} onChange={(v) => set({ c: v / 100 })} />
          </div>
          <div className="prop">
            <span /><label className="prop-label"><span className="t">Hue</span>
              <input type="range" min={0} max={360} step={1} value={(lch.h + 360) % 360} onChange={(e) => set({ h: +e.target.value })} />
            </label><NumberField value={Math.round((lch.h + 360) % 360)} step={1} onChange={(v) => set({ h: v })} />
          </div>
        </>
      )}
      <div className="swatches">
        {SWATCHES.map((s, i) => (
          <button key={i} className="sw" style={{ background: cssColor(s) }} aria-label={`${label} swatch ${i + 1}`}
            aria-pressed={hexColor(s) === hexColor(value)} onClick={() => onChange({ ...s, a: value.a })} />
        ))}
      </div>
    </div>
  );
}

/**
 * A colour as text: #RRGGBB, #RGB, or #RRGGBBAA with the alpha carried separately. What you
 * type is kept while it is half-written; a valid value is committed, an invalid one is
 * marked and dropped on blur, so a typo never lands on the layer.
 */
function HexInput({ value, onChange, label }: { value: ColorStop; onChange: (c: ColorStop) => void; label: string }) {
  const shown = hexColor(value).toUpperCase() + (value.a < 1 ? Math.round(value.a * 255).toString(16).padStart(2, '0').toUpperCase() : '');
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : readHex(draft);
  return (
    <input className="txt prop-hex" spellCheck={false} aria-label={`${label} hex`} aria-invalid={draft !== null && !parsed}
      value={draft ?? shown} style={{ flex: 1, minWidth: 0, fontFamily: 'var(--mono, ui-monospace, monospace)', textTransform: 'uppercase' }}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        setDraft(e.target.value);
        const c = readHex(e.target.value);
        if (c) onChange(c.a === undefined ? { ...c, a: value.a } : c as ColorStop);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }} />
  );
}

/** Every node in the selection, batch-edited together — scale, roll, colour, nothing that only makes sense for one. */
function MultiNodeInspector({ ids }: { ids: string[] }) {
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const setValue = useEditor((s) => s.setValue);
  const toggleKeyframe = useEditor((s) => s.toggleKeyframe);
  const select = useEditor((s) => s.select);

  const nodes = ids.map((i) => project.rig.nodes[i]).filter((n): n is NonNullable<typeof n> => !!n);
  const names = nodes.map((n) => n.name).join(', ');
  const colorNow = valueAt(project, ids[0], 'color', playhead) as ColorStop;

  return (
    <Panel title={`${nodes.length} layers`} actions={<span className="tag">{names.slice(0, 28)}{names.length > 28 ? '…' : ''}</span>}>
      <p className="hint">Editing {nodes.length} layers together — every change here applies to all of them, in one undo step.</p>
      <div className="divider" />
      <PropRow nodeId={ids} property="transform.scale.x" />
      <PropRow nodeId={ids} property="transform.scale.y" />
      <PropRow nodeId={ids} property="transform.rotation" />
      <PropRow nodeId={ids} property="opacity" />
      {nodes.every((n) => n.kind !== 'body') && <PropRow nodeId={ids} property="transform.length" />}
      {nodes.every((n) => n.kind === 'eye') && <PropRow nodeId={ids} property="eye.openness" />}
      <PropRow nodeId={ids} property="visible" />

      <div className="divider" />
      <ColorField value={colorNow ?? nodes[0].color} keyNavFor={ids[0]}
        onToggleTrack={() => { for (const i of ids) toggleKeyframe(i, 'color'); }}
        onChange={(c) => { for (const i of ids) setValue(i, 'color', c, 'multi.color'); }} />

      <div className="divider" />
      <button className="btn sm" onClick={() => select([ids[0]])}>Just select {nodes[0]?.name}</button>
    </Panel>
  );
}

/**
 * One layer, in sections. The ones you reach for constantly — Transform, Shape, Fill —
 * open by default; the rest remember whether you left them open. Every number is a
 * PropRow: stopwatch, slider and typed value, the one way a property is ever edited.
 */
export function NodeInspector() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const updateNode = useEditor((s) => s.updateNode);

  if (selection.length > 1) return <MultiNodeInspector ids={selection} />;
  const id = selection[0];
  const node = id ? project.rig.nodes[id] : undefined;
  if (!node) return <NothingSelected />;

  const isRoot = node.id === project.rig.rootId;
  // every mascot is a body; the first one is the rig's root
  const mascot = node.kind === 'body';
  const text = node.kind === 'text' && !!node.text;
  const curve = !!node.curve;
  const drawsPaint = node.kind !== 'group';
  const tag = mascot ? 'mascot' : text ? 'text' : curve ? 'curve' : node.kind === 'svgLayer' ? 'svg' : node.kind;

  return (
    <div className="insp">
      <div className="insp-head">
        <input className="txt" value={mascot ? mascotLabel(project.rig, node) : node.name} aria-label={mascot ? 'Mascot name' : 'Layer name'}
          onChange={(e) => updateNode(node.id, (n) => { n.name = e.target.value; }, `name.${node.id}`)} />
        <span className="tag">{tag}</span>
      </div>

      {/* Like every design tool: where it is and its colour first, then what it is made of,
          its outline, then how it looks. Everything else is one fold down, under More. */}
      <Collapsible title="Transform" storageKey="insp-transform">
        <TransformSection node={node} isRoot={mascot} />
      </Collapsible>
      {drawsPaint && (
        <Collapsible title="Fill" storageKey={curve ? 'insp-curve-fill' : 'insp-fill'} defaultOpen={!curve}>
          <FillSection node={node} />
        </Collapsible>
      )}
      {text && (
        <>
          <Collapsible title="Text" storageKey="insp-text"><TextSection node={node} /></Collapsible>
          <Collapsible title="Layout" storageKey="insp-text-layout"><TextLayoutSection node={node} /></Collapsible>
        </>
      )}
      {curve && <Collapsible title="Curve" storageKey="insp-curve"><CurveSection node={node} /></Collapsible>}
      {mascot && <Collapsible title="Rig" storageKey="insp-rig"><MascotRigSection node={node} /></Collapsible>}
      {mascot && <Collapsible title="Squish" storageKey="insp-squish"><SquishSection node={node} /></Collapsible>}
      {node.kind === 'limb' && (
        <Collapsible title={node.limb?.type === 'leg' ? 'Leg' : 'Hand'} storageKey="insp-limb">
          <LimbSection node={node} />
        </Collapsible>
      )}
      {node.kind !== 'limb' && node.kind !== 'group' && !text && !curve && (
        <Collapsible title={mascot ? 'Look' : 'Shape'} storageKey="insp-shape">
          <ShapeEditor node={node} />
        </Collapsible>
      )}
      {drawsPaint && (
        <Collapsible title="Stroke" storageKey={curve ? 'insp-curve-stroke' : 'insp-stroke'} defaultOpen={curve}>
          <StrokeSection node={node} />
        </Collapsible>
      )}
      {activeTimeline(project).modifiers.some((m) => m.kind === 'ring' && m.nodeId === node.parentId) && (
        <Collapsible title="In the floating ring" storageKey="insp-ring">
          {node.ring ? RING_ROWS.map((p) => <PropRow key={p} nodeId={node.id} property={p} />)
            : <button className="btn sm" title="Its own distance, spin, delay and spring, on top of the ring's"
              onClick={() => useEditor.getState().setValue(node.id, 'ring.distance', 1)}>Give it its own motion</button>}
          <p className="hint" style={{ margin: 0 }}>Times what the whole ring does: 1 is the same as the rest. Select the group to change them all.</p>
        </Collapsible>
      )}
      <Collapsible title="Effects" badge={node.effects?.length || undefined} storageKey={node.kind === 'group' ? 'insp-effects-g' : 'insp-effects'} defaultOpen={!!node.effects?.length}>
        <EffectsSection node={node} />
      </Collapsible>
      <Collapsible title="More options" storageKey="insp-more" defaultOpen={false}
        badge={[node.blend || node.mask ? 1 : 0, node.gradient ? 1 : 0, node.depth ? 1 : 0].reduce((a, b) => a + b, 0) || undefined}>
        <p className="hint" style={{ margin: 0 }}>Less-used settings — each folds open on its own.</p>
        {(node.kind === 'primitive' || node.kind === 'group' || node.kind === 'svgLayer') && !curve && (
          <Collapsible title="Role" storageKey="insp-role" defaultOpen={node.role === 'face'}><RoleSection node={node} /></Collapsible>
        )}
        {!mascot && node.kind !== 'limb' && node.kind !== 'eye' && (
          <Collapsible title="Squish" storageKey="insp-squish-more" defaultOpen={false}><SquishSection node={node} /></Collapsible>
        )}
        {text && <Collapsible title="Text on a path" storageKey="insp-text-path" defaultOpen={false}><TextPathSection node={node} /></Collapsible>}
        {text && <Collapsible title="Letters" storageKey="insp-letters" defaultOpen={false}><TextLettersSection node={node} /></Collapsible>}
        {drawsPaint && node.kind !== 'limb' && node.kind !== 'text' && (
          <Collapsible title="Gradient" storageKey="insp-gradient" defaultOpen={!!node.gradient}><GradientSection node={node} /></Collapsible>
        )}
        <Collapsible title="Compositing" storageKey="insp-composite" defaultOpen={!!node.blend || !!node.mask}><CompositeSection node={node} /></Collapsible>
        {node.kind !== 'limb' && (
          <Collapsible title="3D" storageKey="insp-depth" defaultOpen={!!node.depth}><DepthSection node={node} /></Collapsible>
        )}
        {mascot && (
          <Collapsible title="Follow another mascot" storageKey="insp-follow" defaultOpen={!!node.parentId}>
            <MascotFollowSection node={node} />
          </Collapsible>
        )}
        {!mascot && node.kind !== 'eye' && node.kind !== 'limb' && (
          <Collapsible title="Attachment" storageKey="insp-attach" defaultOpen={false}>
            <AttachmentSection node={node} />
          </Collapsible>
        )}
        {!isRoot && (
          <Collapsible title="When it is on screen" storageKey="insp-appear" defaultOpen={false}>
            <AppearanceSection node={node} />
          </Collapsible>
        )}
        <Collapsible title="Its keyframes" storageKey="insp-anim" defaultOpen={false}>
          <AnimationSection node={node} />
        </Collapsible>
        <Collapsible title="Tween to another state" storageKey="insp-state" defaultOpen={false}>
          <TweenToTarget node={node} />
        </Collapsible>
      </Collapsible>
    </div>
  );
}

function TransformSection({ node, isRoot }: { node: RigNode; isRoot: boolean }) {
  return (
    <>
      {isRoot ? (
        <>
          <PropRow nodeId={node.id} property="flatOffset.x" label="Position X" />
          <PropRow nodeId={node.id} property="flatOffset.y" label="Position Y" />
          <PropRow nodeId={node.id} property="surface.yaw" label="Head yaw" />
          <PropRow nodeId={node.id} property="surface.pitch" label="Head pitch" />
        </>
      ) : node.kind === 'limb' ? null : node.role === 'face' ? (
        <>
          <PropRow nodeId={node.id} property="flatOffset.x" label="Position X" />
          <PropRow nodeId={node.id} property="flatOffset.y" label="Position Y" />
          <PropRow nodeId={node.id} property="surface.yaw" label="Look yaw" />
          <PropRow nodeId={node.id} property="surface.pitch" label="Look pitch" />
        </>
      ) : node.surface.mapped ? (
        <>
          <PropRow nodeId={node.id} property="surface.yaw" />
          <PropRow nodeId={node.id} property="surface.pitch" />
        </>
      ) : (
        <>
          <PropRow nodeId={node.id} property="flatOffset.x" label="Position X" />
          <PropRow nodeId={node.id} property="flatOffset.y" label="Position Y" />
        </>
      )}
      <ScaleRows node={node} isRoot={isRoot} />
      {node.kind !== 'limb' && <PropRow nodeId={node.id} property="transform.rotation" label={isRoot ? 'Roll' : 'Rotation'} />}
      <PropRow nodeId={node.id} property="opacity" />
      <PropRow nodeId={node.id} property="visible" label="Presence" />
      {node.kind !== 'limb' && (
        <Collapsible title="Anchor" storageKey="insp-anchor" defaultOpen={false}>
          <PropRow nodeId={node.id} property="anchor.x" />
          <PropRow nodeId={node.id} property="anchor.y" />
          <p className="hint">What it turns, scales and squishes around. Drag the crosshair on the stage, or type it here.</p>
        </Collapsible>
      )}
      {node.kind !== 'limb' && node.kind !== 'group' && node.kind !== 'text' && !node.curve && (
        <Collapsible title="Size" storageKey="insp-size" defaultOpen={false}>
          {node.kind !== 'body' && <PropRow nodeId={node.id} property="transform.length" />}
          <PropRow nodeId={node.id} property="size.x" label={isRoot ? 'Radius' : 'Width'} />
          {!isRoot && <PropRow nodeId={node.id} property="size.y" label="Height" />}
        </Collapsible>
      )}
      {node.kind === 'body' && <BlobRows node={node} />}
    </>
  );
}

/**
 * The body's blobbiness, and which blob it is.
 *
 * Blobbiness is an ordinary animatable property, so it keyframes like anything else and
 * the body morphs between shapes. The seed is not: it chooses WHICH irregular outline,
 * and interpolating it would slide the body through every shape in between rather than
 * between two. Shuffle is how you pick one.
 */
function BlobRows({ node }: { node: RigNode }) {
  const setValue = useEditor((s) => s.setValue);
  const amount = node.blob?.amount ?? 0;
  return (
    <Collapsible title="Shape" storageKey="insp-blob" defaultOpen={amount > 0}>
      <PropRow nodeId={node.id} property="blob.amount" />
      <PropRow nodeId={node.id} property="blob.seed" />
      <div className="row" style={{ gap: 4 }}>
        <span className="spacer" />
        {/* setValue, not updateNode: once Variation is animated a shuffle has to land on
            the track like any other edit, or it would write a base pose nothing reads */}
        <button className="btn ghost sm" disabled={amount <= 0}
          title={amount > 0 ? 'Jump somewhere else on the dial — a different shape, same amount of it' : 'Turn Blobbiness up first'}
          onClick={() => setValue(node.id, 'blob.seed', Math.round(Math.random() * 10000) / 100, 'Shuffle body shape')}>
          Shuffle
        </button>
      </div>
      <p className="hint">
        Blobbiness is how far off round; Variation is which shape. Both keyframe — hold
        Blobbiness and animate Variation and the body morphs from one shape into another.
        At Blobbiness 0 the body is a plain ellipse and adds nothing to an export.
      </p>
    </Collapsible>
  );
}

/** Scale X and Y, linked or not (remembered in this browser), and for a mascot one Size dial
 *  plus "Apply as base size": bake the scale into the real size and start again from 1. */
function ScaleRows({ node, isRoot }: { node: RigNode; isRoot: boolean }) {
  const [linked, setLinked] = useState(() => { try { return localStorage.getItem('blooby.linkScale') !== '0'; } catch { return true; } });
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const applyScaleAsBase = useEditor((s) => s.applyScaleAsBase);
  const toggle = () => { const v = !linked; setLinked(v); try { localStorage.setItem('blooby.linkScale', v ? '1' : '0'); } catch { /* private mode */ } };
  const sx = valueAt(project, node.id, 'transform.scale.x', playhead) as number;
  const sy = valueAt(project, node.id, 'transform.scale.y', playhead) as number;
  const scaled = Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3;
  return (
    <>
      <PropRow nodeId={node.id} property="transform.scale.x" linkTo={linked ? 'transform.scale.y' : undefined} />
      <PropRow nodeId={node.id} property="transform.scale.y" linkTo={linked ? 'transform.scale.x' : undefined} />
      <div className="row" style={{ gap: 4 }}>
        <button className="btn ghost sm" aria-pressed={linked} title={linked ? 'X and Y move together, keeping their ratio' : 'X and Y move separately'}
          onClick={toggle}>{linked ? '🔗 Linked' : '⛓️‍💥 Unlinked'}</button>
        <span className="spacer" />
        {isRoot && node.kind === 'body' && (
          <button className="btn sm" disabled={!scaled}
            title={scaled ? `Make ${Math.round(sx * 100)}% × ${Math.round(sy * 100)}% the mascot's real size, so scale starts from 1 again — nothing moves` : 'Scale the mascot first'}
            onClick={() => applyScaleAsBase(node.id)}>Apply as base size</button>
        )}
      </div>
    </>
  );
}

function FillSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const setValue = useEditor((s) => s.setValue);
  const toggleKeyframe = useEditor((s) => s.toggleKeyframe);
  const colorNow = valueAt(project, node.id, 'color', playhead) as ColorStop;
  const on = (valueAt(project, node.id, 'fill.enabled', playhead) as number) >= 0.5;
  return (
    <>
      <OnOff nodeId={node.id} property="fill.enabled" on={on} label="Fill" />
      {on && (
        <>
          <ColorField value={colorNow ?? node.color} keyNavFor={node.id} compact={node.kind === 'limb'}
            onToggleTrack={() => toggleKeyframe(node.id, 'color')}
            onChange={(c) => setValue(node.id, 'color', c, `color.${node.id}`)} />
          <PropRow nodeId={node.id} property="fill.opacity" label="Opacity" />
        </>
      )}
    </>
  );
}

const CAPS: LineCap[] = ['butt', 'round', 'square'];
const JOINS: LineJoin[] = ['miter', 'round', 'bevel'];

function StrokeSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const setValue = useEditor((s) => s.setValue);
  const toggleKeyframe = useEditor((s) => s.toggleKeyframe);
  const updateNode = useEditor((s) => s.updateNode);
  const on = (valueAt(project, node.id, 'stroke.enabled', playhead) as number) >= 0.5;
  const colorNow = valueAt(project, node.id, 'stroke.color', playhead) as ColorStop;
  return (
    <>
      <OnOff nodeId={node.id} property="stroke.enabled" on={on} label="Stroke" />
      {on && (
        <>
          <ColorField value={colorNow} keyNavFor={node.id} property="stroke.color" label="Colour" compact
            onToggleTrack={() => toggleKeyframe(node.id, 'stroke.color')}
            onChange={(c) => setValue(node.id, 'stroke.color', c, `scolor.${node.id}`)} />
          <PropRow nodeId={node.id} property="stroke.width" label="Width" />
          <PropRow nodeId={node.id} property="stroke.opacity" label="Opacity" />
          <div className="row">
            <span className="prop-label" style={{ width: 40 }}>Cap</span>
            <div className="seg">
              {CAPS.map((c) => <button key={c} aria-pressed={(node.stroke?.lineCap ?? 'round') === c}
                onClick={() => updateNode(node.id, (n) => { n.stroke = { ...n.stroke, lineCap: c }; })}>{c}</button>)}
            </div>
          </div>
          <div className="row">
            <span className="prop-label" style={{ width: 40 }}>Join</span>
            <div className="seg">
              {JOINS.map((j) => <button key={j} aria-pressed={(node.stroke?.lineJoin ?? 'round') === j}
                onClick={() => updateNode(node.id, (n) => { n.stroke = { ...n.stroke, lineJoin: j }; })}>{j}</button>)}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** An animatable switch: writes 0/1 through setValue, so it keys like anything else. */
function OnOff({ nodeId, property, on, label }: { nodeId: string; property: string; on: boolean; label: string }) {
  const setValue = useEditor((s) => s.setValue);
  const toggleKeyframe = useEditor((s) => s.toggleKeyframe);
  return (
    <div className="prop">
      <KeyNav nodeId={nodeId} property={property} onToggle={() => toggleKeyframe(nodeId, property)} />
      <span className="prop-label"><span className="t">{label}</span></span>
      <div className="seg" style={{ justifySelf: 'end' }}>
        <button aria-pressed={on} onClick={() => setValue(nodeId, property, 1, `${property}.${nodeId}`)}>On</button>
        <button aria-pressed={!on} onClick={() => setValue(nodeId, property, 0, `${property}.${nodeId}`)}>Off</button>
      </div>
    </div>
  );
}

/**
 * World or mascot, and where on the mascot. Switching keeps the layer where it is on
 * screen — core/layers.ts re-expresses its position in the new frame rather than reusing
 * numbers that meant something else in the old one.
 */
function AttachmentSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const setAttachment = useEditor((s) => s.setAttachment);
  const mode = attachmentOf(node);
  const rig = project.rig;
  const anchors = Object.values(rig.nodes).filter((n) => n.id !== node.id && !isInside(rig, n.id, node.id) && n.kind !== 'limb' && n.kind !== 'svgLayer');
  return (
    <>
      <div className="row">
        <div className="seg" style={{ flex: 1 }}>
          <button style={{ flex: 1 }} aria-pressed={mode === 'world'} title="Stays in composition space when the mascot moves"
            onClick={() => setAttachment(node.id, 'world')}>World</button>
          <button style={{ flex: 1 }} aria-pressed={mode === 'mascot'} title="Follows the mascot — its moves, turns and squash"
            onClick={() => setAttachment(node.id, 'mascot')}>Mascot</button>
        </div>
      </div>
      {mode === 'mascot' && (
        <>
          <div className="row">
            <span className="prop-label" style={{ width: 52 }}>Anchor</span>
            <select className="sel" style={{ flex: 1 }} value={node.parentId ?? ''}
              onChange={(e) => setAttachment(node.id, 'mascot', e.target.value)}>
              {anchors.map((n) => <option key={n.id} value={n.id}>{n.id === rig.rootId ? 'Head (body)' : n.name}</option>)}
            </select>
          </div>
          {node.surface.mapped && (
            <>
              <PropRow nodeId={node.id} property="surface.yaw" />
              <PropRow nodeId={node.id} property="surface.pitch" />
            </>
          )}
          <PropRow nodeId={node.id} property="flatOffset.x" label="Offset X" />
          <PropRow nodeId={node.id} property="flatOffset.y" label="Offset Y" />
          <p className="hint">{node.surface.mapped
            ? 'On the surface: yaw and pitch carry it round the head, and it hides past the rim.'
            : 'Off the silhouette, so it rides along as a flat offset. Drag it over the head to put it on the surface.'}</p>
        </>
      )}
    </>
  );
}

/**
 * When the layer is on screen. A range decides whether it EXISTS; its opacity keyframes
 * decide how it looks while it does, and the fades soften the range's own edges.
 */
function AppearanceSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const setAppearance = useEditor((s) => s.setAppearance);
  const updateNode = useEditor((s) => s.updateNode);
  const tl = activeTimeline(project);
  const spans = appearanceSpans(tl, node.id);
  const span = spans.find((s) => playhead >= s.from && playhead <= s.to) ?? spans[0];
  const duration = tl.timelineDurationMs;
  const snaps = [playhead, ...blockStarts(tl), ...tl.tracks.flatMap((t) => t.keyframes.map((k) => k.time))];
  return (
    <>
      <RangeBar spanMs={duration} startMs={span?.from} endMs={span?.to} label="On screen" snaps={snaps}
        onChange={(s, e) => (s === undefined && e === undefined
          ? setAppearance(node.id, null)
          : setAppearance(node.id, { startMs: s ?? 0, endMs: e }))} />
      <div className="row">
        <span className="prop-label" style={{ width: 34 }}>Start</span>
        <NumberField value={Math.round(span?.from ?? 0)} step={10} onChange={(v) => setAppearance(node.id, { startMs: Math.max(0, v), endMs: span?.to ?? duration })} />
        <span className="prop-label" style={{ width: 28, marginLeft: 6 }}>End</span>
        <NumberField value={Math.round(span?.to ?? duration)} step={10} onChange={(v) => setAppearance(node.id, { startMs: span?.from ?? 0, endMs: Math.min(duration, v) })} />
      </div>
      <div className="row">
        <span className="prop-label" style={{ width: 34 }}>Fade in</span>
        <NumberField value={span?.entry.fadeInMs ?? 0} step={10} onChange={(v) => setAppearance(node.id, { startMs: span?.from ?? 0, endMs: span?.to ?? duration, fadeInMs: v })} />
        <span className="prop-label" style={{ width: 28, marginLeft: 6 }}>Out</span>
        <NumberField value={span?.entry.fadeOutMs ?? 0} step={10} onChange={(v) => setAppearance(node.id, { startMs: span?.from ?? 0, endMs: span?.to ?? duration, fadeOutMs: v })} />
      </div>
      <label className="hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        title="With this on, the layer is hidden in any state (timeline) that does not give it a range of its own">
        <input type="checkbox" checked={!!node.ranged} onChange={(e) => updateNode(node.id, (n) => { n.ranged = e.target.checked; })} />
        Only inside its ranges, in every state
      </label>
      <p className="hint">{spans.length ? `${spans.length > 1 ? `${spans.length} ranges on this timeline · ` : ''}${fmtSec(span!.from)} → ${fmtSec(span!.to)}` : 'Always on screen. Drag the bar to give it a range.'}</p>
    </>
  );
}

const RING_ROWS = Object.keys(PROPS).filter((p) => p.startsWith('ring.'));

/** What is animating this layer, at a glance — and where to go to change it. */
function AnimationSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const tl = activeTimeline(project);
  const tracks = tl.tracks.filter((t) => t.nodeId === node.id);
  const mods = tl.modifiers.filter((m) => m.nodeId === node.id);
  if (!tracks.length && !mods.length) return <p className="hint" style={{ margin: 0 }}>Nothing animates this layer yet. Click any stopwatch to key a property.</p>;
  return (
    <div className="anim-list">
      {tracks.map((t) => (
        <button key={t.id} className="anim-row" title="Jump to its first keyframe" onClick={() => setPlayhead(t.keyframes[0]?.time ?? 0)}>
          <span>{PROP_LABEL[t.property] ?? t.property}</span>
          <span className="hint">{t.keyframes.length} key{t.keyframes.length === 1 ? '' : 's'} · {easingLabel(t.keyframes[0]?.easingOut ?? { type: 'linear' })}</span>
        </button>
      ))}
      {mods.map((m) => (
        <div key={m.id} className="anim-row"><span>{MODIFIERS[m.kind].label}</span><span className="hint">{m.frequency} Hz · Effects tab</span></div>
      ))}
    </div>
  );
}

/**
 * CURRENT → TARGET for one property, in one click: the value it reads right now, where
 * you want it, how long and on what curve. Writes two keyframes — never a chain through
 * whatever states lie between.
 */
function TweenToTarget({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const playhead = usePlayhead();
  const tweenProperty = useEditor((s) => s.tweenProperty);
  const choices = NUMERIC_PROPS.filter((p) => PROPS[p].on === 'node' && typeof valueAt(project, node.id, p, playhead) === 'number');
  const [prop, setProp] = useState(choices.includes('transform.scale.x') ? 'transform.scale.x' : choices[0]);
  const current = valueAt(project, node.id, prop, playhead) as number;
  const [target, setTarget] = useState<number | null>(null);
  const [dur, setDur] = useState(300);
  const [ease, setEase] = useState<string>('easeOut');
  if (!choices.length) return null;
  const goal = target ?? current;
  return (
    <>
      <div className="row">
        <select className="sel" style={{ flex: 1, minWidth: 0 }} value={prop} aria-label="Property"
          onChange={(e) => { setProp(e.target.value); setTarget(null); }}>
          {choices.map((p) => <option key={p} value={p}>{PROP_LABEL[p]}</option>)}
        </select>
      </div>
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Current</span><span className="tc">{fmtVal(current)}</span></div>
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Target</span>
        <NumberField value={goal} step={PROPS[prop].range?.[2] ?? 0.01} onChange={setTarget} /></div>
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Duration</span>
        <NumberField value={dur} step={10} onChange={(v) => setDur(Math.max(20, Math.round(v)))} /><span className="hint">ms</span></div>
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Easing</span>
        <select className="sel" value={ease} onChange={(e) => setEase(e.target.value)}>
          {EASING_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select></div>
      <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} disabled={goal === current}
        title={`Key ${fmtVal(current)} here and ${fmtVal(goal)} ${dur}ms later`}
        onClick={() => { tweenProperty(node.id, prop, goal, dur, namedEasing(ease)); setTarget(null); }}>
        Apply transition
      </button>
    </>
  );
}

const fmtVal = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

/**
 * Nothing selected: say how to select something, and show the canvas at a glance — its
 * settings live in their own dialog now, because they belong to no layer.
 */
function NothingSelected() {
  const project = useEditor((s) => s.project);
  const setTab = useEditor((s) => s.setRailTab);
  const select = useEditor((s) => s.select);
  const c = compOf(project);
  const k = 30 / Math.max(c.width, c.height);
  return (
    <Panel title="Design">
      {/* a beginner's first look at the rail: what to do next, as things to press */}
      <div className="getting-started">
        <strong>Nothing selected yet</strong>
        <span>Click your mascot or any layer on the stage to change how it looks and moves.</span>
        <div className="gs-steps">
          <button className="gs-step" onClick={() => select([project.rig.rootId])}>
            <Icon name="mascot" size={18} /><span><b>Select the mascot</b><small>Move, turn and squish it</small></span>
          </button>
          <button className="gs-step" data-tour="gs-presets" onClick={() => document.querySelector('[data-tour="rail-left"] .chips')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            <Icon name="play" size={18} /><span><b>Add a preset</b><small>A ready-made animation, in one click</small></span>
          </button>
          <button className="gs-step" onClick={() => setTab('ai')}>
            <Icon name="sparkle" size={18} /><span><b>Ask the copilot</b><small>Describe the motion in words</small></span>
          </button>
        </div>
      </div>
      <button className="comp-summary" onClick={openComposition} title="Size, frame rate, length and backdrop">
        <span className="comp-frame-box"><span className="comp-frame" style={{ width: Math.max(6, c.width * k), height: Math.max(6, c.height * k) }} /></span>
        <span className="comp-summary-text">
          <strong>{c.width} × {c.height}</strong>
          <span>{project.fps} fps · {(activeTimeline(project).timelineDurationMs / 1000).toFixed(1)} s</span>
        </span>
        <span className="comp-summary-go">Composition…</span>
      </button>
    </Panel>
  );
}

/**
 * The limb: its two or three points, and the dials that shape what is drawn between
 * them. The points are also draggable on the stage — exactly those, never a Bézier.
 */
function LimbSection({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const pinLimb = useEditor((s) => s.pinLimb);
  const pinLimbPoint = useEditor((s) => s.pinLimbPoint);
  const playhead = usePlayhead();
  const updateNode = useEditor((s) => s.updateNode);
  const l = node.limb;
  if (!l) return null;
  const hose = valueAt(project, node.id, 'limb.hose', playhead) as number;
  const joint = l.type === 'leg' ? 'Knee' : 'Elbow';
  const labels: Record<string, [string, string]> = l.type === 'leg'
    ? l.c ? { a: ['Hip X', 'Hip Y'], b: ['Knee X', 'Knee Y'], c: ['Ankle X', 'Ankle Y'] }
          : { a: ['Hip X', 'Hip Y'], b: ['Ankle X', 'Ankle Y'] }
    : l.c ? { a: ['Shoulder X', 'Shoulder Y'], b: ['Elbow X', 'Elbow Y'], c: ['Hand X', 'Hand Y'] }
          : { a: ['Shoulder X', 'Shoulder Y'], b: ['Hand X', 'Hand Y'] };
  return (
    <>
      <OnOffHose nodeId={node.id} on={hose >= 0.5} />
      <LimbAttach node={node} />
      <div className="row">
        <span className="prop-label" style={{ flex: 1 }}>{l.type === 'leg' ? 'Foot' : 'Hand'}</span>
        <button className="btn sm" aria-pressed={!!l.pin}
          title={l.pin ? 'Let it follow the body again, from where it stands' : 'Plant it where it is: the body moves, it stays'}
          onClick={() => pinLimb(node.id, !l.pin)}>{l.pin ? 'Unpin' : l.type === 'leg' ? 'Pin to ground' : 'Pin in place'}</button>
      </div>
      <PropRow nodeId={node.id} property="limb.length" />
      <PropRow nodeId={node.id} property="limb.thickness" />
      <PropRow nodeId={node.id} property="limb.bend" />
      <PropRow nodeId={node.id} property="limb.roundness" />
      <PropRow nodeId={node.id} property="limb.taper" />
      <div className="row">
            <span className="prop-label" style={{ width: 52 }}>{joint}</span>
            <button className="btn sm" aria-pressed={!!l.c}
              onClick={() => {
                const update = (n: RigNode) => {
                  const limb = { ...n.limb! };
                  if (limb.c) {
                    limb.b = limb.c;
                    limb.c = undefined;
                  } else {
                    limb.c = limb.b;
                    limb.b = { x: (limb.a.x + limb.c.x) / 2, y: (limb.a.y + limb.c.y) / 2 };
                  }
                  n.limb = limb;
                };
                updateNode(node.id, update, `limb.knee.${node.id}`);
              }}>
              {l.c ? `Remove ${joint}` : `Add ${joint}`}
            </button>
          </div>
      {l.type === 'leg' && (
        <>
          <div className="divider" />
          <PropRow nodeId={node.id} property="limb.foot.angle" />
          <PropRow nodeId={node.id} property="limb.foot.length" />
          <PropRow nodeId={node.id} property="limb.foot.width" />
        </>
      )}
      <Collapsible title={`Points · ${limbPoints(l).length}`} storageKey="insp-limbpts" defaultOpen={false}>
        {limbPoints(l).flatMap((k, i, keys) => {
          const on = i === keys.length - 1 ? !!l.pin : !!l.pins?.[k];
          const name = labels[k][0].replace(/ X$/, '');
          return [
            <div key={`${k}pin`} className="row">
              <span className="prop-label" style={{ flex: 1 }}>{name}</span>
              <button className="btn ghost sm icon" aria-pressed={on} title={on ? `Unpin the ${name.toLowerCase()}` : `Pin the ${name.toLowerCase()} in the world — it stays while the body moves; the limb stretches to reach it`}
                onClick={() => pinLimbPoint(node.id, k, !on)}><Icon name="pin" size={13} /></button>
            </div>,
            // pinned, the point is where its pin is — so the pin is what gets keyed, and how hard
            // it holds is keyed too: eased 1 → 0 a planted foot lifts off smoothly
            ...(on ? [
              <PropRow key={`${k}pon`} nodeId={node.id} property={`limb.pin.${k}.on`} label="Held" />,
              <PropRow key={`${k}px`} nodeId={node.id} property={`limb.pin.${k}.x`} label="Pin X" />,
              <PropRow key={`${k}py`} nodeId={node.id} property={`limb.pin.${k}.y`} label="Pin Y" />,
            ] : [
              <PropRow key={`${k}x`} nodeId={node.id} property={`limb.${k}.x`} label={labels[k][0]} />,
              <PropRow key={`${k}y`} nodeId={node.id} property={`limb.${k}.y`} label={labels[k][1]} />,
            ]),
          ];
        })}
      </Collapsible>
      <p className="hint">Drag the {limbPoints(l).length} points on the stage — {l.type === 'leg' ? 'hip, knee and ankle' : 'shoulder and hand'}. They ride the body.</p>
    </>
  );
}

/**
 * What a limb's points ride: any part of any mascot — the body, the face, an eye, a shape on
 * it — or the world. The shoulder or hip then moves with that part; nothing jumps when it is
 * changed, because the points are re-expressed in the new part's frame.
 */
function LimbAttach({ node }: { node: RigNode }) {
  const project = useEditor((s) => s.project);
  const moveInto = useEditor((s) => s.moveInto);
  const rig = project.rig;
  const parts = layerOrder(rig).filter((n) => n.id !== node.id && n.kind !== 'limb' && n.kind !== 'text' && !n.curve && (n.kind === 'body' || mascotOf(rig, n.id)));
  const label = (n: RigNode) => {
    const m = mascotOf(rig, n.id);
    const many = mascotsOf(rig).length > 1;
    return n.kind === 'body' ? mascotLabel(rig, n) : `${many && m ? `${mascotLabel(rig, m)} / ` : ''}${n.name}`;
  };
  return (
    <div className="row">
      <span className="prop-label" style={{ flex: 1 }} title="The part its shoulder or hip rides — it moves with that part">Attached to</span>
      <select className="sel" style={{ maxWidth: 150 }} aria-label="Attached to" value={node.parentId ?? ''}
        onChange={(e) => moveInto(node.id, e.target.value || null)}>
        <option value="">World</option>
        {parts.map((n) => <option key={n.id} value={n.id}>{label(n)}</option>)}
      </select>
    </div>
  );
}

function OnOffHose({ nodeId, on }: { nodeId: string; on: boolean }) {
  return <OnOff nodeId={nodeId} property="limb.hose" on={on} label="Rubber hose" />;
}

/**
 * "Select a clip → inspector shows clip controls" (spec §17) — the same Node-tab slot
 * NodeInspector occupies, switched by App.tsx whenever a clip is selected on the timeline
 * instead of a layer. Source/duration/start/speed/loop/effects/transition, per §8 step 3.
 */
export function ClipInspector() {
  const project = useEditor((s) => s.project);
  const selectedBlockId = useEditor((s) => s.selectedBlockId);
  const renameBlock = useEditor((s) => s.renameBlock);
  const setBlockDuration = useEditor((s) => s.setBlockDuration);
  const setBlockSpeed = useEditor((s) => s.setBlockSpeed);
  const setBlockLoop = useEditor((s) => s.setBlockLoop);
  const removeBlock = useEditor((s) => s.removeBlock);
  const duplicateBlock = useEditor((s) => s.duplicateBlock);
  const updatePresetFromBlock = useEditor((s) => s.updatePresetFromBlock);
  const adoptKeysIntoBlock = useEditor((s) => s.adoptKeysIntoBlock);
  const selectBlock = useEditor((s) => s.selectBlock);
  const setClipGalleryTimeline = useEditor((s) => s.setClipGalleryTimeline);

  const tl = activeTimeline(project);
  const index = tl.blocks.findIndex((b) => b.id === selectedBlockId);
  const block = tl.blocks[index];

  // for a gallery-sourced clip, the timeline picker's options come from the gallery entry
  // itself — fetched once per clip selection, not carried in the (lightweight) block data.
  const [galleryEntry, setGalleryEntry] = useState<GalleryEntry | null>(null);
  const [savedPreset, setSavedPreset] = useState(false);
  useEffect(() => {
    setGalleryEntry(null);
    if (block?.gallerySource) getEntry(block.gallerySource.galleryId).then((e) => setGalleryEntry(e ?? null));
  }, [block?.gallerySource?.galleryId, block?.id]);

  if (!block) return null;

  const preset = project.presets.find((p) => p.id === block.presetId);
  const startMs = blockStarts(tl)[index];
  const effectCount = tl.modifiers.filter((m) => m.blockId === block.id).length;
  // keys made straight on the timeline that sit inside this clip — not part of it until adopted
  const looseKeys = tl.tracks.filter((t) => !t.blockId).reduce((n, t) => n + t.keyframes.filter((k) => k.time >= startMs && k.time <= startMs + block.durationMs).length, 0);
  const transitionIn = tl.transitions?.find((x) => x.afterBlockId === tl.blocks[index - 1]?.id);
  const transitionOut = tl.transitions?.find((x) => x.afterBlockId === block.id);

  return (
    <Panel title="Clip" actions={<span className="tag">clip {index + 1} of {tl.blocks.length}</span>}>
      <input className="txt" value={block.name} aria-label="Clip name"
        onChange={(e) => renameBlock(block.id, e.target.value)} />

      <div className="divider" />
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Source</span>
        {block.gallerySource ? (
          <span className="tag" title="A gallery animation's timeline, copied in as this clip's own instance — editing this clip never touches the gallery item">
            {block.gallerySource.galleryName} · {block.gallerySource.timelineName}
          </span>
        ) : (
          <span className="tag" title="The reusable preset this clip is an instance of — editing this clip never changes it">
            {preset?.name ?? (block.presetId || 'clip')}
          </span>
        )}
      </div>
      {block.gallerySource && galleryEntry && galleryEntry.project.timelines.length > 1 && (
        <div className="row"><span className="prop-label" style={{ flex: 1 }}>Timeline</span>
          <select className="sel" value={block.gallerySource.timelineId}
            onChange={(e) => setClipGalleryTimeline(block.id, galleryEntry, e.target.value)}>
            {galleryEntry.project.timelines.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      )}
      <div className="row"><span className="prop-label" style={{ flex: 1 }}>Start</span>
        <span className="hint">{fmtSec(startMs)} — set by clip order, drag to reorder</span>
      </div>
      <div className="prop">
        <span /><label className="prop-label"><span className="t">Duration</span>
          <input type="range" min={0.06} max={8} step={0.02} value={block.durationMs / 1000}
            onChange={(e) => setBlockDuration(block.id, +e.target.value * 1000)} />
        </label>
        <NumberField value={block.durationMs / 1000} step={0.1} onChange={(v) => setBlockDuration(block.id, Math.max(60, v * 1000))} />
      </div>
      <div className="prop">
        <span /><label className="prop-label"><span className="t">Speed</span>
          <input type="range" min={0.1} max={4} step={0.05} value={block.speed ?? 1}
            onChange={(e) => setBlockSpeed(block.id, +e.target.value)} />
        </label>
        <NumberField value={block.speed ?? 1} step={0.1} onChange={(v) => setBlockSpeed(block.id, v)} />
      </div>
      <div className="row">
        <span className="prop-label" style={{ flex: 1 }} title="Repeats this clip's own animation to fill its duration, instead of holding the last pose">Loop</span>
        <button className="btn sm" aria-pressed={!!block.loop} onClick={() => setBlockLoop(block.id, !block.loop)}>
          {block.loop ? 'Loops' : 'Once'}
        </button>
      </div>

      <div className="divider" />
      <div className="row">
        <span className="prop-label" style={{ flex: 1 }}>Effects</span>
        <span className="hint">{effectCount ? `${effectCount} on this clip — see Effects tab` : 'none — add from the Effects tab'}</span>
      </div>
      <div className="row">
        <span className="prop-label" style={{ flex: 1 }}>Transition in</span>
        <span className="hint">{transitionIn ? `${easingLabel(transitionIn.easing)} · ${(transitionIn.durationMs / 1000).toFixed(2)}s` : 'none'}</span>
      </div>
      <div className="row">
        <span className="prop-label" style={{ flex: 1 }}>Transition out</span>
        <span className="hint">{transitionOut ? `${easingLabel(transitionOut.easing)} · ${(transitionOut.durationMs / 1000).toFixed(2)}s` : 'none'}</span>
      </div>
      <p className="hint">Edit transitions from the ◆ / › connector between clips on the strip.</p>

      {looseKeys > 0 && (
        <>
          <div className="divider" />
          <p className="hint">{looseKeys} keyframe{looseKeys === 1 ? '' : 's'} on the timeline fall inside this clip but are not part of it{preset ? `, so "Save to preset" would leave ${looseKeys === 1 ? 'it' : 'them'} out` : ''}.</p>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} title="Make those keyframes this clip's own: they move and loop with it, and save into its preset"
            onClick={() => adoptKeysIntoBlock(block.id)}>Move {looseKeys === 1 ? 'it' : 'them'} into this clip</button>
        </>
      )}

      <div className="divider" />
      <div className="row">
        <button className="btn sm" onClick={() => selectBlock(null)}>Done editing this clip</button>
        <span className="spacer" />
        {preset && (
          <button className="btn ghost sm" title={`Overwrite the "${preset.name}" preset with this clip's keyframes and length`}
            onClick={() => { updatePresetFromBlock(block.id); setSavedPreset(true); setTimeout(() => setSavedPreset(false), 1500); }}>
            {savedPreset ? 'Saved' : 'Save to preset'}
          </button>
        )}
        <button className="btn ghost sm" title="Insert a copy right after this clip — its own instance, edits here don't affect it"
          onClick={() => duplicateBlock(block.id)}>Duplicate</button>
        <button className="btn ghost sm" onClick={() => removeBlock(block.id)}>Remove clip</button>
      </div>
    </Panel>
  );
}

/** `bare` drops the panel chrome, for when it is already inside a collapsible section. */
export function CameraPanel({ bare }: { bare?: boolean } = {}) {
  const rows = (
    <>
      <PropRow nodeId={CAMERA_ID} property="camera.fov" />
      <PropRow nodeId={CAMERA_ID} property="camera.distance" />
      <PropRow nodeId={CAMERA_ID} property="camera.offset.x" />
      <PropRow nodeId={CAMERA_ID} property="camera.offset.y" />
      <PropRow nodeId={CAMERA_ID} property="camera.zoom" />
      <p className="hint">Perspective 0° is orthographic — features slide flat across the face. Open it up and the near side swells while the rim hides behind the silhouette.</p>
    </>
  );
  return bare ? rows : <Panel title="Camera">{rows}</Panel>;
}
