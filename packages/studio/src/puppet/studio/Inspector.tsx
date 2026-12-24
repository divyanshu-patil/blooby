import { useState, type ReactNode } from 'react';
import { Icon, NumberField } from '../../ui/bits';
import { BLENDS, getKey, names, NUMERIC, ownHand, PROPS, readTest, RULES, setKey, type Clip, type Paint, type Part, type Puppet, type Value, POINTER } from '../doc';
import { baseOf, freeId, freeName, partOf, renamePart, renameShape, stretchClip, under, writeKey } from '../edit';
import { toPen } from '../import';
import { POPULAR_FONTS } from '../../core/fonts';
import { FONT, SHAPES, shapeNodes, type Shape, type ShapeKind } from '../shape';
import { Color, Ease, Num, Palette, Pick, Section, Spring, Word } from './controls';
import { GAZE, type Target, edit, say, sayTo, select, targetOf, ui, usePlayTime, usePuppet, useSelected, useStudio, valueOn } from './state';
import { PinIcon, putShape, shapeOf } from './Viewer';
import { addReach, BoneSection, Reach, SkinSection } from './Bones';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** changes the selected part; the same control twice is one step of undo */
const change = (id: string) => (fn: (x: Part, p: Puppet) => void, label = '') => edit((p) => fn(partOf(p, id)!, p), label && `${id}.${label}`);

function Head({ part }: { part: Part }) {
  const set = change(part.id);
  return <div className="px-head">
    <Word title="Its name, in rules, poses and clips" value={part.id} onChange={(v) => select([edit((p) => renamePart(p, part.id, v))])} />
    <button className="px-mini" aria-pressed={!!part.twin} title={part.twin ? `Mirrored on the other side as ${part.twin}. Press to have just this one` : 'The same on the other side, with everything on it, moving as a mirror image'}
      onClick={() => set((x, p) => {
        if (x.twin) { delete x.twin; return; }
        const other = (id: string) => freeId(p, /L$/.test(id) ? id.replace(/L$/, 'R') : `${id}R`), family = [x, ...under(p, x.id)];
        x.twin = other(x.id);
        // the far arm wants a hand of its own to reach for
        for (const y of family) { const t = partOf(p, y.ik?.part); if (t && !t.twin && !family.includes(t) && !p.parts.some((q) => q.twin && under(p, q.id).includes(t))) t.twin = other(t.id); }
      })}>⇋ Mirror</button>
  </div>;
}

// ---------------------------------------------------------------------------
// Draw

const PARAMS: Partial<Record<keyof Shape, { label: string; title: string; min: number; max: number; step: number; rest?: number }>> = {
  n: { label: 'Count', title: 'Points, petals, sides or waves', min: 2, max: 24, step: 1 }, depth: { label: 'Depth', title: 'How far in the dips go', min: 0, max: 0.95, step: 0.01 },
  smooth: { label: 'Smoothing', title: 'How gradually a corner starts to turn, as in an app icon', min: 0, max: 1, step: 0.05 },
  from: { label: 'From', title: 'Degrees from the top: where the drawn part begins', min: 0, max: 360, step: 1 }, to: { label: 'To', title: 'Degrees from the top: where it ends', min: 0, max: 360, step: 1, rest: 360 }, hole: { label: 'Hole', title: 'Opens the middle, to make a ring', min: 0, max: 0.95, step: 0.01 },
  wobble: { label: 'Uneven', title: 'How far from round', min: 0, max: 0.5, step: 0.01 }, seed: { label: 'Which', title: 'Another one like it', min: 1, max: 60, step: 1 },
  weight: { label: 'Weight', title: 'How heavy the letters are', min: 100, max: 900, step: 100, rest: 600 }, gap: { label: 'Spacing', title: 'Space added between letters', min: -20, max: 60, step: 0.5 },
  length: { label: 'Length', title: 'Always this long: it bows out when the ends are close', min: 10, max: 400, step: 1, rest: 90 }, elbow: { label: 'Elbow', title: '0 bows evenly, like rubber; 1 turns in the middle, like an arm', min: 0, max: 1, step: 0.05 },
};
const BENDS: [keyof Shape, string, string, number, number, number][] = [['taper', 'Taper', 'Wider at one end than the other', -0.9, 0.9, 0.01], ['bend', 'Bend', 'Curves the whole of it, down in the middle or up', -80, 80, 1], ['lean', 'Lean', 'The top goes over to one side', -80, 80, 1]];

function ShapeSection({ part }: { part: Part }) {
  const variant = useStudio((s) => s.variant), points = useStudio((s) => s.points), { puppet } = usePuppet(), set = change(part.id), shape = shapeOf(part, variant), [each, setEach] = useState(false);
  const put = (fn: (s: Shape) => void, label = '') => edit((p) => { const s = structuredClone(shapeOf(partOf(p, part.id)!, variant)!); fn(s); putShape(p, part.id, variant, s); }, label && `${part.id}.${variant ?? ''}.${label}`);
  if (!shape) return null;
  const info = SHAPES[shape.kind], sized = !['pen', 'path', 'hose'].includes(shape.kind), r = shape.r ?? [0], corners = shape.kind === 'rect' ? ['Top left', 'Top right', 'Bottom right', 'Bottom left'] : shape.kind === 'star' ? ['Tips', 'Dips'] : ['Corners'];
  const variants = Object.keys(part.variants ?? {});
  return <Section title="Shape" id="shape">
    {/* its other shapes: the ones a clip or a pose can turn it into */}
    <div className="px-chips" role="group" aria-label="Its shapes">
      <button aria-pressed={!variant} title="How it is at rest" onClick={() => ui({ variant: null, points: false })}>{info.label}</button>
      {variants.map((v) => <button key={v} aria-pressed={variant === v} title="Another shape it can turn into" onClick={() => ui({ variant: v, points: false })}>{v}</button>)}
      <button title="Another shape for it to turn into, starting from this one" onClick={() => { const name = freeName(variants.map((n) => ({ name: n })), 'other'); set((x) => { (x.variants ??= {})[name] = structuredClone(shape); }); ui({ variant: name }); }}>+ Turns into…</button>
      {variant && <button title={`Take ${variant} away`} onClick={() => { set((x) => { delete x.variants![variant]; if (!Object.keys(x.variants!).length) delete x.variants; }); ui({ variant: null }); }}><Icon name="trash" size={12} /></button>}
    </div>
    {variant && <Word label="Called" title="The name a pose or a clip asks for it by" value={variant} onChange={(v) => ui({ variant: edit((p) => renameShape(p, part.id, variant, v)) })} />}
    <Pick label="Kind" title={info.help} value={shape.kind} options={Object.entries(SHAPES).filter(([k]) => k === shape.kind || !['pen', 'path', 'hose'].includes(k)).map(([k, i]) => [k, i.label])}
      onChange={(k) => { const to = SHAPES[k as ShapeKind]; ui({ points: false }); put((s) => { const h = to.h !== undefined && s.h > s.w / 2 ? to.h : s.h || 40, keep: Shape = { kind: k as ShapeKind, w: k === 'text' ? h : s.w, h, ...structuredClone(to.init ?? {}) }; for (const key of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[key]; Object.assign(s, keep); }); }} />
    {sized && <div className="px-two"><Num label="W" title="Width" value={shape.w} onChange={(v) => put((s) => { s.w = v; }, 'w')} /><Num label="H" title="Height" value={shape.h} onChange={(v) => put((s) => { s.h = v; }, 'h')} /></div>}
    {shape.kind === 'text' && <><Word label="Words" title="What it says. \n starts a new line" value={shape.words ?? ''} onChange={(v) => put((s) => { s.words = v.replace(/"/g, '”') || ' '; })} />
      <Pick label="Font" title="Any Google font; the drawing is outlines, so your app does not need it" value={shape.font ?? FONT} options={[...new Set([shape.font ?? FONT, ...POPULAR_FONTS])]} onChange={(v) => put((s) => { s.font = v; })} /></>}
    {info.params.includes('r') && <>
      {(!each || corners.length === 1) && shape.kind !== 'star' ? <Num label="Radius" title="How round the corners are. They give way to each other on a short side" min={0} max={Math.max(20, Math.round(Math.min(shape.w, shape.h) / 2))} value={r[0]} onChange={(v) => put((s) => { s.r = [v]; }, 'r')} />
        : <div className="px-two">{corners.map((c, i) => <Num key={c} label={c} title={`${c}: corner radius`} min={undefined} value={r[i] ?? r[0]} onChange={(v) => put((s) => { const all = corners.map((_, j) => s.r?.[j] ?? s.r?.[0] ?? 0); all[i] = Math.max(0, v); s.r = all; }, `r${i}`)} />)}</div>}
      {shape.kind === 'rect' && <button className="px-link" title="A radius for each corner" onClick={() => setEach(!each)}>{each ? 'One radius for all' : 'Each corner'}</button>}
    </>}
    {info.params.map((k) => { const q = PARAMS[k]; return q ? <Num key={k} {...q} value={Number(shape[k] ?? q.rest ?? 0)} onChange={(v) => put((s) => { if (v === (q.rest ?? NaN)) delete s[k]; else (s as unknown as Record<string, number>)[k] = v; }, k)} /> : null; })}
    {shape.kind === 'hose' && <>
      <Pick label="Reaches" title="The part at its other end" value={shape.target ?? ''} options={names(puppet).map((x) => x.id).filter((id) => id !== part.id)} onChange={(v) => put((s) => { s.target = v; })} />
      <Pick label="Bends" title="Which way it bows" value={String(shape.side ?? 1)} options={[['1', 'One way'], ['-1', 'The other'], ['2', 'Like a left arm'], ['-2', 'Like a right arm']]} onChange={(v) => put((s) => { s.side = Number(v); })} />
      <div className="px-two">{['Start', 'End'].map((c, i) => <Num key={c} label={c} title={`How thick it is at its ${c.toLowerCase()}: then it has a fill instead of a line. 0 for a line`} min={0} max={200} value={shape.thick?.[i] ?? 0} onChange={(v) => put((s) => { const t: [number, number] = s.thick ? [...s.thick] : [v, v]; t[i] = v; if (t[0] + t[1] > 0) s.thick = t; else delete s.thick; }, `thick${i}`)} />)}</div>
    </>}
    {shape.kind !== 'hose' && BENDS.map(([k, label, title, min, max, step]) => <Num key={k} label={label} title={title} min={min} max={max} step={step} value={Number(shape[k] ?? 0)} onChange={(v) => put((s) => { if (v) (s as unknown as Record<string, number>)[k] = v; else delete s[k]; }, k)} />)}
    {shape.kind !== 'hose' && <div className="px-chips">
      <button aria-pressed={points} title="Its outline as points and handles to drag, like a pen path" onClick={() => { if (points) return ui({ points: false, node: null }); if (shape.kind !== 'pen' || toPen(shape) !== shape) put((s) => { const to = toPen(s); for (const key of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[key]; Object.assign(s, to); }); select([part.id]); ui({ points: true, variant, tool: 'select', page: 'draw', live: false }); }}><Icon name="points" size={13} />{points ? 'Done' : 'Edit points'}</button>
      <button aria-pressed={!!shape.flip} title="The other way round" onClick={() => put((s) => { if (s.flip) delete s.flip; else s.flip = true; })}>Flip</button>
      {shapeNodes(shape) && !['arc', 'wave', 'line'].includes(shape.kind) && <button aria-pressed={!!shape.open} title="A line with two ends, or closed" onClick={() => put((s) => { if (s.open) delete s.open; else s.open = true; })}>Open</button>}
    </div>}
  </Section>;
}

function Fill({ value, onChange }: { value: Paint | undefined; onChange: (v: Paint | undefined, label?: string) => void }) {
  const kind = !value ? 'none' : value.linear ? 'linear' : value.radial ? 'radial' : 'color', stops = value?.linear?.stops ?? value?.radial ?? [], first = value?.color ?? stops[0] ?? '#fbbf79', second = stops[1] ?? '#ffffff';
  const to = (list: string[], label?: string) => onChange(value?.linear ? { linear: { ...value.linear, stops: list } } : { radial: list }, label);
  return <>
    <Pick label="Fill" title="What is inside its outline" value={kind} options={[['none', 'Nothing'], ['color', 'Colour'], ['linear', 'Gradient'], ['radial', 'Round gradient']]} onChange={(k) => onChange(k === 'none' ? undefined : k === 'color' ? { color: first } : k === 'linear' ? { linear: { angle: 180, stops: [first, second] } } : { radial: [first, second] })} />
    {kind === 'color' && <div className="px-f"><span>Colour</span><Color label="Fill" value={first} onChange={(v) => onChange({ color: v }, 'fill')} /></div>}
    {stops.map((c, i) => <div key={i} className="px-f"><span>{i ? (i === stops.length - 1 ? 'To' : 'Through') : 'From'}</span><Color label={`Stop ${i + 1}`} value={c} onChange={(v) => to(stops.map((x, j) => (j === i ? v : x)), `stop${i}`)} />{stops.length > 2 && <button className="px-mini" title="Take this colour out" aria-label="Remove" onClick={() => to(stops.filter((_, j) => j !== i))}><Icon name="close" size={12} /></button>}</div>)}
    {stops.length > 0 && stops.length < 6 && <button className="px-link" title="One more colour on the way" onClick={() => to([...stops, stops.at(-1)!])}>Another colour</button>}
    {value?.linear && <Num label="Angle" title="Degrees: 0 goes up, 90 to the right" min={0} max={360} value={value.linear.angle} onChange={(v) => onChange({ linear: { ...value.linear!, angle: v } }, 'angle')} />}
  </>;
}

/** What a pin does: goes with the shape it is in, or stays on something else while that shape moves. */
function PinSection({ part }: { part: Part }) {
  const { puppet } = usePuppet(), set = change(part.id), others = names(puppet).filter((x) => x.id !== part.id && x.id !== part.parent && !puppet.parts.some((y) => y.id === x.id && y.pin)).map((x) => x.id);
  return <Section title="Pin" id="pin">
    <Pick label="Goes with" title="What this point stays on. Another part holds it still there, and the outline stretches between the two" value={part.on ?? ''} options={[['', `${part.parent}, the shape it is in`], ...others]} onChange={(v) => set((x) => setKey(x, 'on', v || null))} />
    <p className="px-note">{part.on ? `This point of ${part.parent} stays on ${part.on}, whatever ${part.parent} does.` : `Give it a rule, or move it on the Animate page: ${part.parent} stretches after it.`}</p>
  </Section>;
}
/** The points a shape is held and pulled by. */
function PinList({ part }: { part: Part }) {
  const { puppet } = usePuppet(), pins = puppet.parts.filter((x) => x.pin && x.parent === part.id);
  return <Section title="Pins" id="pins">
    {pins.map((x) => <button key={x.id} className="px-link" title="Pick this pin" onClick={() => select([x.id])}>{x.id}{x.on ? `, held to ${x.on}` : ''}</button>)}
    <button className="px-add-btn" title="Click points of the shape on the stage (N)" onClick={() => ui({ tool: 'pin', points: false, live: false })}><PinIcon size={15} />Pin a point</button>
    {!pins.length && <p className="px-note">Points of its outline that can be held still, trail behind or be animated, so it stretches instead of moving as one piece.</p>}
  </Section>;
}

function LookSections({ part }: { part: Part }) {
  const { puppet } = usePuppet(), set = change(part.id), others = names(puppet).map((x) => x.id).filter((id) => id !== part.id);
  const put = (k: string, v: string | null, label?: string) => set((x) => setKey(x, k, v), label ?? k);
  const place: [string, string, number, (v: number) => void, number?][] = [['X', 'Across from the middle of what it is attached to', part.at[0], (v) => set((x) => { x.at = [v, x.at[1]]; }, 'x')], ['Y', 'Down from the middle of what it is attached to', part.at[1], (v) => set((x) => { x.at = [x.at[0], v]; }, 'y')]];
  return <>
    <Section title="Place" id="place">
      <div className="px-two">{place.map(([l, t, v, f]) => <Num key={l} label={l} title={t} value={v} onChange={f} />)}
        {!part.pin && !part.bone && <><Num label="Turn" title="Degrees, about its joint" value={part.rot ?? 0} onChange={(v) => put('rot', v ? String(v) : null)} />
        <Num label="Scale" title="Times its size, with everything on it" step={0.01} value={part.s?.[0] ?? 1} onChange={(v) => put('s', v === 1 ? null : String(v))} />
        <Num label="Joint X" title="Where it turns, scales and swings about, across from its own middle" value={part.pivot?.[0] ?? 0} onChange={(v) => set((x) => { x.pivot = [v, x.pivot?.[1] ?? 0]; if (!v && !x.pivot[1]) delete x.pivot; }, 'px')} />
        <Num label="Joint Y" title="Where it turns, scales and swings about, down from its own middle" value={part.pivot?.[1] ?? 0} onChange={(v) => set((x) => { x.pivot = [x.pivot?.[0] ?? 0, v]; if (!v && !x.pivot[0]) delete x.pivot; }, 'py')} /></>}
      </div>
      {!part.pin && <><Num label="Opacity" title="At rest. 0 for something a pose brings out" min={0} max={1} step={0.05} value={part.o ?? 1} onChange={(v) => put('o', v === 1 ? null : String(v))} />
      <Num label="Stands out" title="How far it is above the rest when the whole thing turns like a card" min={0} max={80} value={part.lift ?? 0} onChange={(v) => put('lift', v ? String(v) : null)} />
      {part.parent && <Pick label="Drawn" title="In front of what it is attached to, or behind it" value={(part.z ?? 0) < 0 ? 'back' : 'front'} options={[['front', `in front of ${part.parent}`], ['back', `behind ${part.parent}`]]} onChange={(v) => put('z', v === 'back' ? '-1' : null)} />}</>}
    </Section>
    {!part.pin && <Section title="Paint" id="paint">
      {part.shape && <>{(part.shape.kind !== 'hose' || part.shape.thick) && <Fill value={part.fill} onChange={(v, label) => set((x) => { if (v) x.fill = v; else delete x.fill; }, label)} />}
      <div className="px-f" title="A line along its outline"><span>Line</span><input type="checkbox" className="check" aria-label="Line" checked={!!part.line?.width} onChange={(e) => set((x) => { if (e.target.checked) x.line = { color: 'ink' in puppet.colors ? 'ink' : '#24100a', width: 6 }; else { delete x.line; delete x.dash; } })} />{part.line && <Color label="Line" value={part.line.color} onChange={(v) => set((x) => { x.line!.color = v; }, 'line')} />}</div>
      {!!part.line?.width && <><Num label="Width" title="How thick the line is" min={0.5} max={60} step={0.5} value={part.line.width} onChange={(v) => set((x) => { x.line!.width = v; }, 'width')} />
        <div className="px-two"><Num label="Dash" title="How long each dash is; 0 for a plain line" min={undefined} value={part.dash?.[0] ?? 0} onChange={(v) => set((x) => { if (v > 0) x.dash = [v, x.dash?.[1] ?? v]; else delete x.dash; }, 'dash')} /><Num label="Gap" title="How far apart the dashes are" value={part.dash?.[1] ?? part.dash?.[0] ?? 0} onChange={(v) => set((x) => { if (x.dash) x.dash = [x.dash[0], Math.max(0, v)]; }, 'gap')} /></div>
        <Pick label="Ends" title="How the line ends" value={part.cap ?? 'round'} options={[['round', 'Round'], ['butt', 'Flat'], ['square', 'Square']]} onChange={(v) => put('cap', v === 'round' ? null : v)} /></>}</>}
      <div className="px-f" title="Inks it and every filled part on it, thinner on the small ones. A part with a line of its own keeps that"><span>Outline</span><input type="checkbox" className="check" aria-label="Outline" checked={!!part.outline?.width} onChange={(e) => set((x) => { if (e.target.checked) x.outline = { color: 'ink' in puppet.colors ? 'ink' : '#24100a', width: 6 }; else delete x.outline; })} />{!!part.outline?.width && <Color label="Outline" value={part.outline.color} onChange={(v) => set((x) => { x.outline!.color = v; }, 'outline')} />}</div>
      {!!part.outline?.width && <Num label="Outline width" title="How thick the outline is" min={0.5} max={40} step={0.5} value={part.outline.width} onChange={(v) => set((x) => { x.outline!.width = v; }, 'owidth')} />}
    </Section>}
    {!part.pin && <Section title="Mask and blend" id="mask" open={!!(part.mask || part.cut || part.blend || part.sticker)}>
      <Pick label="Only inside" title="It and everything on it show only within this part" value={part.mask ?? ''} options={[['', 'Nowhere cut off'], ...(part.parent ? [['^', `${part.parent}, what it is on`] as [string, string]] : []), ...others]} onChange={(v) => put('mask', v || null)} />
      <Pick label="Only outside" title="It shows only where this part is not" value={part.cut ?? ''} options={[['', 'Nowhere cut out'], ...(part.parent ? [['^', `${part.parent}, what it is on`] as [string, string]] : []), ...others]} onChange={(v) => put('cut', v || null)} />
      <Pick label="Blend" title="How its colours mix with what is under it" value={part.blend ?? ''} options={[['', 'Normal'], ...BLENDS.map((b) => [b, cap(b.replace('-', ' '))] as [string, string])]} onChange={(v) => put('blend', v || null)} />
      <div className="px-f" title="A border round it and everything on it, as if cut out of paper"><span>Sticker</span><input type="checkbox" className="check" aria-label="Sticker border" checked={!!part.sticker} onChange={(e) => put('sticker', e.target.checked ? '10,#fff,#0002' : null)} />{part.sticker && <Color label="Border" value={part.sticker.color} onChange={(v) => set((x) => { x.sticker!.color = v; }, 'sticker')} />}</div>
      {part.sticker && <><Num label="Border" title="How wide" min={1} max={40} value={part.sticker.width} onChange={(v) => set((x) => { x.sticker!.width = v; }, 'swidth')} />
        <div className="px-f" title="A soft edge under the border"><span>Shadow</span><input type="checkbox" className="check" aria-label="Shadow" checked={!!part.sticker.edge} onChange={(e) => set((x) => { if (e.target.checked) x.sticker!.edge = '#0002'; else delete x.sticker!.edge; })} /></div></>}
    </Section>}
  </>;
}

/** How it minds the mouse or a finger: on or off, and how much. What the exported code starts with. */
export function PointerSection() {
  const { puppet } = usePuppet(), m = { ...POINTER, ...puppet.pointer }, put = (patch: Partial<typeof m>, label = '') => edit((p) => { p.pointer = { ...p.pointer, ...patch }; }, label && `pointer.${label}`);
  const tick = (label: string, title: string, k: 'follow' | 'touch') => <label className="px-f" title={title}><span>{label}</span><input type="checkbox" className="check" aria-label={label} checked={m[k]} onChange={(e) => put({ [k]: e.target.checked })} /></label>;
  return <Section title="Mouse and touch" id="pointer">
    {tick('Follows it', 'It looks at the mouse, or at a finger on a phone', 'follow')}
    {m.follow && <>
      <Num label="Sensitivity" title="How little the pointer must move. 2 looks all the way round at half the distance" min={0.2} max={4} step={0.1} value={m.sensitivity} onChange={(v) => put({ sensitivity: v }, 's')} />
      <Num label="How far" title="How far it looks at most: 1 is all its Look rules allow" min={0} max={1} step={0.05} value={m.amount} onChange={(v) => put({ amount: v }, 'a')} />
      <Num label="Smoothness" title="0 follows at once, 1 comes along lazily" min={0} max={1} step={0.05} value={m.smooth ?? 0.5} onChange={(v) => put({ smooth: v }, 'm')} />
      <Num label="Only within" title="Minds the pointer only this near, in its own widths. 0 is from anywhere on the page" min={0} max={6} step={0.25} value={m.near} onChange={(v) => put({ near: v }, 'n')} />
    </>}
    {tick('Taps, drags', 'Answers taps and drags, on the parts whose rules say so', 'touch')}
    {puppet.pointer && <button type="button" className="px-link" title="As it was to begin with" onClick={() => edit((p) => { delete p.pointer; })}>Reset</button>}
  </Section>;
}

function Whole() {
  const { puppet } = usePuppet(), page = useStudio((s) => s.page), b = puppet.blink ?? { every: [2.4, 5], close: 70, open: 130, double: 0.15 };
  const blink = (fn: (x: NonNullable<Puppet['blink']>) => void, label: string) => edit((p) => { p.blink = structuredClone(b) as NonNullable<Puppet['blink']>; fn(p.blink); }, `blink.${label}`);
  return <>
    <Section title="Character" id="whole">
      <Word label="Name" title="What the exported files and component are called" value={puppet.name} onChange={(v) => edit((p) => { p.name = v || 'Character'; })} />
      <div className="px-two"><Num label="W" title="Canvas width" value={puppet.size[0]} onChange={(v) => edit((p) => { p.size = [Math.max(16, Math.round(v)), p.size[1]]; }, 'w')} /><Num label="H" title="Canvas height" value={puppet.size[1]} onChange={(v) => edit((p) => { p.size = [p.size[0], Math.max(16, Math.round(v))]; }, 'h')} /></div>
      <div className="px-f" title="Behind the character, in pictures and videos too"><span>Background</span><input type="checkbox" className="check" aria-label="Background" checked={!!puppet.bg} onChange={(e) => edit((p) => { if (e.target.checked) p.bg = '#fff2dc'; else delete p.bg; })} />{puppet.bg && <Color label="Background" value={puppet.bg} onChange={(v) => edit((p) => { p.bg = v; }, 'bg')} />}</div>
    </Section>
    <Section title="Palette" id="palette"><Palette /></Section>
    {page === 'rig' && <PointerSection />}
    {page === 'rig' && <Section title="Blinking" id="blinking">
      <div className="px-two"><Num label="Every" title="Seconds between blinks, at least" step={0.1} value={b.every[0]} onChange={(v) => blink((x) => { x.every = [Math.max(0.2, v), Math.max(v, x.every[1])]; }, 'a')} /><Num label="to" title="and at most" step={0.1} value={b.every[1]} onChange={(v) => blink((x) => { x.every = [Math.min(x.every[0], v), v]; }, 'b')} />
        <Num label="Shuts in" title="Milliseconds" value={b.close} onChange={(v) => blink((x) => { x.close = Math.max(10, v); }, 'c')} /><Num label="Opens in" title="Milliseconds" value={b.open} onChange={(v) => blink((x) => { x.open = Math.max(10, v); }, 'o')} /></div>
      <Num label="Twice" title="How often it is a double blink" min={0} max={1} step={0.05} value={b.double} onChange={(v) => blink((x) => { x.double = v; }, 'd')} />
    </Section>}
  </>;
}

// ---------------------------------------------------------------------------
// Rig

const PROP_OPTIONS = NUMERIC.map((k) => [k, PROPS[k].label] as [string, string]);
const inputsOf = (p: Puppet) => ['look.x', 'look.y', 'turn.x', 'turn.y', 'blink', 'hover', 'press', ...p.inputs.filter((i) => i.type !== 'trigger' && i.name !== 'look' && i.name !== 'turn').flatMap((i) => (i.type === 'xy' ? [`${i.name}.x`, `${i.name}.y`] : [i.name]))];

function Rule({ part, k }: { part: Part; k: string }) {
  const { puppet } = usePuppet(), set = change(part.id), rule = RULES[k], put = (v: string | null, label = '') => set((x) => setKey(x, k, v), label && `${k}.${label}`);
  const numbers = (list: number[], fields: [string, string, number, number, number][]) => fields.map(([label, title, min, max, step], i) => <Num key={label} label={label} title={title} min={min} max={max} step={step} value={list[i] ?? (label === 'Furthest' ? (k === 'swing' ? 60 : 0) : label === 'Amount' ? 1 : 0)} onChange={(v) => { const n = [...list]; while (n.length < i) n.push(n.length === 2 ? (k === 'swing' ? 60 : 24) : 0); n[i] = v; put(n.join(','), label); }} />);
  const list = getKey(part, k)!.split(';').map((x) => x.split(',')), rows = (f: (bits: string[], row: (i: number, v: string) => void) => ReactNode, first: string) => <>
    {list.map((bits, r) => <div key={r} className="px-sub">{f(bits, (i, v) => put(list.map((x, j) => (j === r ? x.map((y, n) => (n === i ? v : y)) : x).join(',')).join(';'), `${r}.${i}`))}{list.length > 1 && <button className="px-mini" title="Take this one out" aria-label="Remove" onClick={() => put(list.filter((_, j) => j !== r).map((x) => x.join(',')).join(';'))}><Icon name="close" size={12} /></button>}</div>)}
    <button className="px-link" title="The same rule for something else" onClick={() => put([...list.map((x) => x.join(',')), first].join(';'))}>Another</button>
  </>;
  let body: ReactNode = null;
  if (k === 'look') body = numbers(part.look as number[], [['Sideways', 'px it goes to the side the gaze goes. Below 0 goes the other way: for what is behind', -60, 60, 1], ['Up, down', 'px it goes up and down with the gaze', -60, 60, 1], ['Turns', 'Degrees it leans that way', -45, 45, 1]]);
  if (k === 'lag' || k === 'swing') { const v = part[k] as number[]; body = <><Spring k={v[0]} c={v[1]} onChange={(a, b) => put([a, b, ...v.slice(2)].join(','))} />{numbers(v, [['Stiffness', 'How hard it is pulled back. More is quicker', 10, 600, 5], ['Damping', 'How soon it stops. Less wobbles longer', 1, 60, 1], ['Furthest', k === 'lag' ? 'px it may be left behind; 0 for no end to it' : 'Degrees it may swing', 0, k === 'lag' ? 120 : 120, 1], ...(k === 'swing' ? [['Amount', 'Times as far as it would by itself', 0, 4, 0.1] as [string, string, number, number, number]] : [])])}</>; }
  if (k === 'move') body = rows((b, row) => <><Pick title="What moves" value={b[0]} options={PROP_OPTIONS} onChange={(v) => row(0, v)} /><div className="px-two"><Num label="Amount" title="How far, each way" step={PROPS[b[0]]?.step ?? 1} value={Number(b[1])} onChange={(v) => row(1, String(v))} /><Num label="A second" title="How many times a second" step={0.05} value={Number(b[2])} onChange={(v) => row(2, String(Math.max(0, v)))} /></div></>, 'rot,2,.3');
  if (k === 'limit') body = rows((b, row) => <><Pick title="What is held" value={b[0]} options={PROP_OPTIONS} onChange={(v) => row(0, v)} /><div className="px-two"><Num label="Least" title="It goes no further than this one way" step={PROPS[b[0]]?.step ?? 1} value={Number(b[1])} onChange={(v) => row(1, String(v))} /><Num label="Most" title="and no further than this the other" step={PROPS[b[0]]?.step ?? 1} value={Number(b[2])} onChange={(v) => row(2, String(v))} /></div></>, 'x,-20,20');
  if (k === 'drive') body = <>{part.drive!.map((d, r) => { const all = (fn: (x: NonNullable<Part['drive']>[0]) => void, label = '') => set((x) => fn(x.drive![r]), label && `drive${r}.${label}`), weights = Object.keys(part.variants ?? {}).map((v) => [`shape/${v}`, `Shape: ${v}`] as [string, string]); return <div key={r} className="px-sub">
    <div className="px-two"><Pick title="The input that moves it" value={d.input} options={inputsOf(puppet)} onChange={(v) => all((x) => { x.input = v; })} /><Pick title="What it moves" value={d.prop} options={[...PROP_OPTIONS, ...weights]} onChange={(v) => all((x) => { x.prop = v; })} /></div>
    <div className="px-vals" title="From the input's lowest to its highest, evenly spaced">{d.values.map((v, i) => <NumberField key={i} value={v} step={PROPS[d.prop]?.step ?? 0.01} onChange={(n) => all((x) => { x.values[i] = n; }, `v${i}`)} />)}<button className="px-mini" title="One more value on the way" aria-label="Add a value" onClick={() => all((x) => { x.values.push(x.values.at(-1)!); })}>+</button>{d.values.length > 2 && <button className="px-mini" title="One value fewer" aria-label="Remove a value" onClick={() => all((x) => { x.values.pop(); })}>−</button>}</div>
    {part.drive!.length > 1 && <button className="px-link" title="Take this one out" onClick={() => set((x) => { x.drive!.splice(r, 1); })}>Remove</button>}</div>; })}
    <button className="px-link" title="Another input, or another thing it moves" onClick={() => set((x) => { x.drive!.push({ input: 'look.y', prop: 'y', values: [-4, 4] }); })}>Another</button></>;
  if (k === 'blink') { const b = part.blink!, turns = b.prop.startsWith('shape/'); body = <div className="px-two"><Pick title="What a blink changes, or the shape it turns into" value={b.prop} options={[...Object.keys(part.variants ?? {}).map((v) => [`shape/${v}`, `Turns into ${v}`] as [string, string]), ...PROP_OPTIONS]} onChange={(v) => put(v.startsWith('shape/') ? [v.slice(6), ...(b.fill ? [b.fill] : [])].join() : `${v},${turns ? PROPS[v].rest ?? 0 : b.value}`)} />{!turns && <Num label="To" title="What it is while shut" step={PROPS[b.prop]?.step ?? 0.01} value={b.value} onChange={(v) => put(`${b.prop},${v}`, 'v')} />}</div>; }
  if (k === 'aim') body = <><Pick label="At" title="The part it points to" value={part.aim!.part} options={names(puppet).map((x) => x.id).filter((id) => id !== part.id)} onChange={(v) => put(`${v},${part.aim!.amount}`)} /><Num label="How much" title="1 points right at it, .5 halfway" min={0} max={1} step={0.05} value={part.aim!.amount} onChange={(v) => put(`${part.aim!.part},${v}`, 'a')} /></>;
  if (k === 'ik') body = <Reach part={part} />;
  if (k === 'copy') body = rows((b, row) => <><Pick label="Of" title="The part it goes along with" value={b[0]} options={names(puppet).map((x) => x.id).filter((id) => id !== part.id)} onChange={(v) => row(0, v)} /><div className="px-two"><Pick title="What it copies" value={b[1]} options={PROP_OPTIONS} onChange={(v) => row(1, v)} /><Num label="Amount" title="Times as much. Below 0 goes the other way" step={0.05} value={Number(b[2] ?? 1)} onChange={(v) => row(2, String(v))} /></div></>, `${part.copy?.[0].part},x,.5`);
  if (k === 'show') { const t = part.show!, q = puppet.inputs.find((i) => i.name === t.input); body = <TestRow inputs={puppet.inputs.filter((i) => i.type !== 'trigger' && i.type !== 'xy').map((i) => i.name)} test={t} type={q?.type} options={q?.type === 'choice' ? q.options : undefined} onChange={(v) => put(v)} />; }
  if (k === 'tap') body = <Pick label="Fires" title="The trigger that pressing it sets off" value={part.tap!} options={puppet.inputs.filter((i) => i.type === 'trigger').map((i) => i.name)} onChange={(v) => put(v)} />;
  if (k === 'grab') body = <Num label="Reach" title="px it can be pulled" min={5} max={300} value={part.grab!} onChange={(v) => put(String(v), 'v')} />;
  return <section className="px-rule" data-rule={k}><header title={rule.help}><i data-rule={k} /><b>{rule.label}</b><span className="px-help">{rule.help}</span><button className="px-mini" title={`Take ${rule.label} off`} aria-label={`Remove ${rule.label}`} onClick={() => put(null)}><Icon name="close" size={12} /></button></header><div className="px-rows">{body}</div></section>;
}

/** a condition, as controls: which input, how it compares, with what */
export function TestRow({ inputs, test, type, options, onChange }: { inputs: string[]; test: ReturnType<typeof readTest>; type?: string; options?: string[]; onChange: (v: string) => void }) {
  const first = <Pick title="What is looked at" value={test.input} options={inputs.includes(test.input) ? inputs : [test.input, ...inputs]} onChange={(v) => onChange(v)} />;
  if (type === 'choice') return <div className="px-test">{first}<Pick title="Is it, or is it not" value={test.op} options={[['=', 'is'], ['!=', 'is not']]} onChange={(v) => onChange(`${test.input}${v}${test.value}`)} /><Pick title="One of its values" value={String(test.value)} options={options!.includes(String(test.value)) ? options! : [String(test.value), ...options!]} onChange={(v) => onChange(`${test.input}${test.op}${v}`)} /></div>;
  if (type === 'number' || test.input === 'after') return <div className="px-test">{first}<Pick title="Compared with" value={test.op} options={['>', '<', '>=', '<=', '=', '!=']} onChange={(v) => onChange(`${test.input}${v}${test.value}`)} /><NumberField value={Number(test.value) || 0} step={test.input === 'after' ? 100 : 0.1} onChange={(v) => onChange(`${test.input}${test.op}${v}`)} /></div>;
  if (type === 'boolean') return <div className="px-test">{first}<Pick title="On or off" value={String(test.value)} options={[['true', 'is on'], ['false', 'is off']]} onChange={(v) => onChange(`${v === 'true' ? '' : '!'}${test.input}`)} /></div>;
  return <div className="px-test">{first}</div>;
}

function RigPanel({ part }: { part: Part }) {
  const { puppet } = usePuppet(), has = Object.keys(RULES).filter((k) => getKey(part, k) !== null), other = names(puppet).map((x) => x.id).find((id) => id !== part.id);
  // for an arm: something it could lead with, a hand or a foot sooner than anything else
  const free = part.parent && !part.pin ? puppet.parts.filter((x) => !x.pin && x.id !== part.id && !ownHand(puppet, { ...part, ik: { part: x.id, side: 1 } })) : [], hand = (free.find((x) => /hand|foot|paw|wing/i.test(x.id)) ?? free[0])?.id;
  const add = (k: string) => edit((p) => {
    let v = RULES[k].first;
    // a rule about an input needs one to be about
    if (k === 'tap') { v = p.inputs.find((i) => i.type === 'trigger')?.name ?? 'poke'; if (!p.inputs.some((i) => i.name === v)) p.inputs.push({ name: v, type: 'trigger' }); }
    if (k === 'show') { const i = p.inputs.find((q) => q.type === 'boolean' || q.type === 'choice'); v = i ? (i.type === 'choice' ? `${i.name}=${i.options[0]}` : i.name) : 'awake'; if (!i) p.inputs.push({ name: 'awake', type: 'boolean', value: true }); }
    if (k === 'aim') v = other!;
    if (k === 'copy') v = `${p.parts.find((x) => x.id !== part.id && !x.pin && !under(p, part.id).includes(x) && (x.id === part.parent || !part.parent))?.id ?? other},rot,.5`;
    if (k === 'ik' && part.bone) return addReach(p, part.id);
    if (k === 'ik') { v = hand!; const x = partOf(p, part.id)!, h = x.shape?.h ?? 80; x.pivot ??= [0, -Math.round(h / 2 - Math.min(h, x.shape?.w ?? 20) / 2) || -10]; }
    setKey(partOf(p, part.id)!, k, v);
  });
  return <>
    {part.bone !== undefined && <BoneSection part={part} />}
    <div className="px-rules-list" data-tour="px-rules">{has.map((k) => <Rule key={k} part={part} k={k} />)}{!has.length && <p className="px-empty">No rules yet: it moves only with what it is attached to. Add one and press Live to feel it.</p>}</div>
    {part.shape && part.shape.kind !== 'hose' && !puppet.parts.some((x) => x.pin && x.parent === part.id) && <SkinSection part={part} />}
    {part.shape && part.shape.kind !== 'hose' && !part.skin && <PinList part={part} />}
    <Section title="Add a rule" id="addrule"><div className="px-addrules">{Object.entries(RULES).filter(([k]) => !has.includes(k) && (k !== 'aim' || other) && (k !== 'ik' || hand || part.bone) && (k !== 'copy' || other) && !(part.pin && ['blink', 'show', 'tap'].includes(k))).sort(([a], [b]) => (part.bone ? Number(b === 'ik') - Number(a === 'ik') : 0)).map(([k, r]) => <button key={k} title={r.help} onClick={() => add(k)}><i data-rule={k} /><b>{r.label}</b><span>{r.help.split('. ')[0]}</span></button>)}</div></Section>
  </>;
}

// ---------------------------------------------------------------------------
// Animate

function KeyPanel() {
  const { puppet } = usePuppet(), keys = useStudio((s) => s.keys), on = targetOf(puppet, useStudio((s) => s.on)), clip = on?.kind === 'clip' ? puppet.clips.find((c) => c.name === on.name) : undefined;
  if (!clip || !keys.length) return null;
  const find = (p: Puppet) => p.clips.find((c) => c.name === clip.name)!.tracks.flatMap((t) => t.keys.filter((k) => keys.some((r) => r.target === t.target && r.prop === t.prop && r.t === k.t)).map((k) => ({ t, k }))), got = find(puppet);
  if (!got.length) return null;
  const firsts = got.every(({ t, k }) => t.keys[0] === k), one = got.length === 1 ? got[0] : null;
  return <Section title={one ? 'Key' : `${got.length} keys`} id="key">
    {one && <div className="px-two"><Num label="At" title="Milliseconds" value={one.k.t} onChange={(v) => { const t = Math.round(Math.max(0, Math.min(clip.ms, v))); edit((p) => { const f = find(p)[0]; if (!f || f.t.keys.some((k) => k !== f.k && k.t === t)) return; f.k.t = t; f.t.keys.sort((a, b) => a.t - b.t); }, 'keyt'); ui({ keys: [{ ...keys[0], t }] }); }} />{typeof one.k.v === 'number' && <Num label="Value" title={PROPS[one.t.prop]?.help ?? ''} step={PROPS[one.t.prop]?.step ?? 0.01} value={one.k.v} onChange={(v) => edit((p) => { find(p)[0].k.v = v; }, 'keyv')} />}</div>}
    {firsts ? <p className="px-note">This is where it starts. Pick a later key to set how it gets there.</p> : <><p className="px-note">How it gets here from the key before</p><Ease value={got[0].k.ease} onChange={(e) => edit((p) => find(p).forEach(({ k }) => { if (e) k.ease = e; else delete k.ease; }), 'ease')} /></>}
  </Section>;
}

/** One row for each thing a target can do: its value at this moment, and whether a key is kept here. */
function Says({ on, target, props, rest, part }: { on: Target; target: string; props: string[]; rest: (k: string) => Value; part?: Part }) {
  const { puppet } = usePuppet(), at = usePlayTime(), clip = on.kind === 'clip' ? puppet.clips.find((c) => c.name === on.name) : undefined;
  const put = (k: string, v: Value, label = `say.${target}.${k}`) => edit((p) => say(p, on, target, k, at, v), label), gaze = GAZE[target];
  return <>
    {props.map((k) => {
      const track = clip?.tracks.find((t) => t.target === target && t.prop === k), v = valueOn(puppet, on, target, k, at), key = track?.keys.find((q) => Math.abs(q.t - at) < 1), set = v !== undefined;
      return <div key={k} className="px-f px-key" data-set={set || undefined} title={gaze?.help ?? PROPS[k].help}>
        <button className="px-dia" data-on={key || (set && on.kind === 'pose') ? true : undefined} data-has={set || undefined} title={on.kind === 'pose' ? (set ? 'Take it out of the pose' : 'Put it in the pose') : key ? 'Remove this key' : 'Keep a key here'} aria-label={`Key: ${gaze?.[k as 'x' | 'y'] ?? PROPS[k].label}`}
          onClick={() => edit((p) => { if (on.kind === 'pose') { const q = p.poses.find((x) => x.name === on.name)!; if (set) q.set = q.set.filter((x) => !(x.target === target && x.prop === k)); else q.set.push({ target, prop: k, value: rest(k) }); return; } const c = p.clips.find((x) => x.name === on.name)!; if (key) { const t = c.tracks.find((x) => x.target === target && x.prop === k)!; t.keys = t.keys.filter((q) => Math.abs(q.t - at) >= 1); if (!t.keys.length) c.tracks = c.tracks.filter((x) => x !== t); } else writeKey(p, on.name, target, k, at, v ?? rest(k)); })} />
        <span>{gaze?.[k as 'x' | 'y'] ?? PROPS[k].label}</span>
        {k === 'shape' ? <select className="sel" aria-label="Shape" value={String(v ?? 'rest')} onChange={(e) => put(k, e.target.value, '')}><option value="rest">As drawn</option>{Object.keys(part!.variants!).map((n) => <option key={n}>{n}</option>)}</select>
          : k === 'fill' || k === 'line' ? <Color label={PROPS[k].label} value={v === undefined || v === 'rest' ? String(rest(k)) : String(v)} onChange={(c) => put(k, c)} />
            : <NumberField value={Number(v ?? rest(k))} step={gaze ? 0.05 : PROPS[k].step} onChange={(n) => put(k, n)} />}
      </div>;
    })}
  </>;
}
/** The gaze and the turn belong to no part, so they are here when none is picked, or the whole character is. */
function GazePanel() {
  const { puppet } = usePuppet(), on = targetOf(puppet, useStudio((x) => x.on));
  return on ? <Section title="Gaze and turn" id="gaze">{Object.keys(GAZE).map((t) => <Says key={t} on={on} target={t} props={['x', 'y']} rest={() => 0} />)}</Section> : null;
}

function AnimatePanel({ part }: { part: Part }) {
  const { puppet } = usePuppet(), s = useStudio((x) => x.sel[0]), both = useStudio((x) => x.both), on = targetOf(puppet, useStudio((x) => x.on)), base = baseOf(puppet, s)!, target = sayTo(puppet, s, both);
  if (!on) return <p className="px-empty">Make a clip below, and what you change here is kept in it as keys.</p>;
  const rest = (k: string): Value => (k === 'o' ? part.o ?? 1 : k === 'ik' ? part.ik?.mix ?? 1 : k === 'fill' ? part.fill?.color ?? 'rest' : k === 'line' ? part.line?.color ?? 'rest' : PROPS[k].step ? PROPS[k].rest : 'rest');
  const props = [...NUMERIC.filter((k) => (k !== 'ik' || part.ik) && (k !== 'dash' || part.dash) && (k !== 'trim' || part.line) && (k !== 'blink' || part.blink)), ...(part.variants ? ['shape'] : []), ...(part.fill?.color ? ['fill'] : []), ...(part.line ? ['line'] : [])];
  return <Section title={on.kind === 'pose' ? `In the pose ${on.name}` : 'At this moment'} id="moment">
    {base.other && <div className="px-chips" title="Keys for one side of the pair, or for both as mirror images"><button aria-pressed={both} onClick={() => ui({ both: true })}>Both sides</button><button aria-pressed={!both} onClick={() => ui({ both: false })}>Only {s}</button></div>}
    <Says on={on} target={target} props={props} rest={rest} part={part} />
  </Section>;
}

function ClipPanel() {
  const { puppet } = usePuppet(), on = targetOf(puppet, useStudio((s) => s.on)), clip = on?.kind === 'clip' ? puppet.clips.find((c) => c.name === on.name) : undefined;
  if (!clip) return null;
  const used = puppet.layers.flatMap((l) => l.states).filter((s) => s.play?.includes(clip.name)).map((s) => s.name), set = (fn: (c: Clip) => void, label = '') => edit((p) => fn(p.clips.find((c) => c.name === clip.name)!), label);
  return <Section title="Clip" id="clip" open={false}>
    <div className="px-two"><Num label="Length" title="Milliseconds. Keys stay where they are; it gets no shorter than its last key" value={clip.ms} step={10} onChange={(v) => set((c) => { c.ms = Math.max(50, Math.round(v), ...c.tracks.flatMap((t) => t.keys.map((k) => k.t))); }, 'len')} /><Num label="Speed" title="Everything in it slower or quicker: % of how it is now" value={100} step={5} onChange={(v) => { if (v > 5) set((c) => stretchClip(c, (c.ms * 100) / v)); }} /></div>
    <p className="px-note">{used.length ? `Played by ${used.join(', ')}.` : 'No state plays it yet. Give it to one on the States page.'}</p>
  </Section>;
}

export function Inspector() {
  const page = useStudio((s) => s.page), it = useSelected(), count = useStudio((s) => s.sel.length), part = it?.part;
  return <div className="px-side"><div className="px-tabs"><span className="px-title">{part ? (count > 1 ? `${part.id} and ${count - 1} more` : part.id) : 'Character'}</span></div>
    <div className="px-scroll" data-tour="px-inspector">
      {page === 'animate' && <KeyPanel />}
      {part && page !== 'animate' && <Head part={part} />}
      {part && page === 'draw' && <>{part.bone !== undefined && <BoneSection part={part} />}<ShapeSection key={part.id} part={part} />{part.pin && <PinSection part={part} />}<LookSections part={part} /></>}
      {part && page === 'rig' && <>{part.pin && <PinSection part={part} />}<RigPanel part={part} />{!part.parent && <PointerSection />}</>}
      {part && page === 'animate' && <AnimatePanel part={part} />}
      {page === 'animate' && !part && <p className="px-empty">Pick a part, on the stage or below, to change it at this moment.</p>}
      {part?.skin && page === 'animate' && <SkinSection part={part} />}
      {page === 'animate' && !part?.parent && <GazePanel />}
      {page === 'animate' && <ClipPanel />}
      {!part && page !== 'animate' && <Whole />}
    </div>
  </div>;
}
