import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon, NumberField } from '../../ui/bits';
import { names, NUMERIC, numeric, PROPS, targets, type Clip, type Puppet, type Track } from '../doc';
import { easeOf, freeName, moveKeys, removeIn, removeKeys, renameIn, writeKey } from '../edit';
import { edit, GAZE, say, sayTo, select, targetOf, ui, usePlayTime, usePuppet, useStudio, valueOn, type KeyRef } from './state';
import { Word } from './controls';

const LEFT = 268, HUES = ['#fbbf79', '#7fc7ff', '#b6e07a', '#ff9d8a', '#d2a8ff', '#6fe0c8', '#ffd84d', '#ff8fc7'];
const label = (prop: string) => PROPS[prop]?.label ?? prop.replace('/', ': ');
const same = (a: KeyRef, b: KeyRef) => a.target === b.target && a.prop === b.prop && a.t === b.t;
/** clean steps for a ruler */
const stepFor = (k: number) => [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((s) => s * k >= 54) ?? 20000;
const said = (ms: number) => (ms >= 1000 ? `${Math.round(ms / 10) / 100}s` : `${Math.round(ms)}`);

/** The tracks of a clip, those on one part together, front first. */
function rowsOf(p: Puppet, c: Clip): { target: string; tracks: Track[] }[] {
  const all = names(p).map((x) => x.id), map = new Map<string, Track[]>();
  for (const t of c.tracks) map.set(t.target, [...(map.get(t.target) ?? []), t]);
  return [...map].map(([target, tracks]) => ({ target, tracks, at: all.indexOf(targets(names(p), target)[0]) })).sort((a, b) => a.at - b.at);
}

function Head({ x, k }: { x: number; k: number }) { const at = useStudio((s) => s.at); return <div className="px-playhead" style={{ left: x + at * k }} />; }
const Clock = () => { const at = useStudio((s) => s.at); return <output className="px-clock" title="Milliseconds from the start">{String(Math.floor(at / 1000)).padStart(2, '0')}:{String(Math.round(at) % 1000).padStart(3, '0')}</output>; };

export function Timeline() {
  const { puppet } = usePuppet(), s = { on: targetOf(puppet, useStudio((x) => x.on)), sel: useStudio((x) => x.sel), keys: useStudio((x) => x.keys), graph: useStudio((x) => x.graph), playing: useStudio((x) => x.playing), both: useStudio((x) => x.both) };
  const clip = s.on?.kind === 'clip' ? puppet.clips.find((c) => c.name === s.on!.name) : undefined, body = useRef<HTMLDivElement>(null), [wide, setWide] = useState(800), [zoom, setZoom] = useState(1), [shut, setShut] = useState<string[]>([]), [box, setBox] = useState<number[] | null>(null), [naming, setNaming] = useState<string | null>(null);
  useLayoutEffect(() => { if (!body.current) return; const o = new ResizeObserver(([e]) => setWide(e.contentRect.width)); o.observe(body.current); return () => o.disconnect(); }, [!!clip, s.graph]);
  const rows = useMemo(() => (clip ? rowsOf(puppet, clip) : []), [puppet, clip]), ms = clip?.ms ?? 1000, lane = Math.max(200, (wide - LEFT - 28) * zoom), k = lane / ms, step = stepFor(k);
  const mine = s.sel[0] ? sayTo(puppet, s.sel[0], s.both) : null, hit = (target: string) => targets(names(puppet), target).some((t) => s.sel.includes(t)) || target === mine;

  // the row of what was picked on the stage comes into view
  useEffect(() => { body.current?.querySelector('[data-row][data-on]')?.scrollIntoView({ block: 'nearest' }); }, [s.sel[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeAt = (e: { clientX: number }) => { const r = body.current!.getBoundingClientRect(); return Math.max(0, Math.min(ms, (e.clientX - r.left + body.current!.scrollLeft - LEFT) / k)); };
  const track = (e: React.PointerEvent, move: (ev: PointerEvent) => void, done?: () => void) => { e.preventDefault(); e.stopPropagation(); (document.activeElement as HTMLElement | null)?.blur?.(); const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); done?.(); }; addEventListener('pointermove', move); addEventListener('pointerup', up); };
  const near = (t: number, e: PointerEvent | React.PointerEvent, skip: KeyRef[] = []) => { if (e.shiftKey || !clip) return Math.round(t); let best = 6 / k, to = Math.round(t / 10) * 10; for (const q of clip.tracks) for (const key of q.keys) if (Math.abs(key.t - t) < best && !skip.some((r) => same(r, { target: q.target, prop: q.prop, t: key.t }))) { best = Math.abs(key.t - t); to = key.t; } return to; };
  const scrub = (e: React.PointerEvent) => { const go = (ev: PointerEvent | React.PointerEvent) => ui({ at: near(timeAt(ev), ev), playing: false, turns: 0 }); go(e); track(e, go); };
  const dragKeys = (e: React.PointerEvent, ref: KeyRef) => {
    const had = s.keys.some((r) => same(r, ref)), refs = e.shiftKey ? (had ? s.keys.filter((r) => !same(r, ref)) : [...s.keys, ref]) : had ? s.keys : [ref];
    ui({ keys: refs, playing: false });
    const from = puppet, x0 = e.clientX, lab = `keys${Date.now()}`, copy = e.altKey;
    let moved = false;
    track(e, (ev) => { if (!moved && Math.abs(ev.clientX - x0) < 3) return; moved = true; const at = Math.max(0, Math.min(ms, near(ref.t + (ev.clientX - x0) / k, ev, refs))), by = at - ref.t; ui({ keys: edit((p) => moveKeys(p, clip!.name, refs, by, copy), lab, from) }); }, () => { if (!moved && !e.shiftKey) ui({ keys: [ref], at: ref.t, turns: 0 }); });
  };
  const lasso = (e: React.PointerEvent) => {
    if (e.button) return;
    const r = body.current!.getBoundingClientRect(), pt = (ev: { clientX: number; clientY: number }) => [ev.clientX - r.left + body.current!.scrollLeft, ev.clientY - r.top + body.current!.scrollTop], [x0, y0] = pt(e);
    if (!e.shiftKey) ui({ keys: [] });
    const was = e.shiftKey ? s.keys : [];
    track(e, (ev) => { const [x, y] = pt(ev), b = [Math.min(x, x0), Math.min(y, y0), Math.max(x, x0), Math.max(y, y0)]; setBox(b); const inside = [...body.current!.querySelectorAll<HTMLElement>('[data-key]')].filter((d) => { const q = d.getBoundingClientRect(), [cx, cy] = pt({ clientX: q.x + q.width / 2, clientY: q.y + q.height / 2 }); return cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3]; }).map((d) => JSON.parse(d.dataset.key!) as KeyRef); ui({ keys: [...was, ...inside.filter((i) => !was.some((w) => same(w, i)))] }); }, () => setBox(null));
  };

  const add = (kind: 'clip' | 'pose') => { const name = freeName(kind === 'clip' ? puppet.clips : puppet.poses, kind === 'clip' ? 'clip' : 'pose'); edit((p) => { if (kind === 'clip') p.clips.push({ name, ms: 1000, loop: true, tracks: [] }); else p.poses.push({ name, set: [] }); }); ui({ on: { kind, name }, at: 0, keys: [], turns: 0 }); setNaming(`${kind}.${name}`); };
  const tab = (kind: 'clip' | 'pose', name: string) => {
    const on = s.on?.kind === kind && s.on.name === name;
    return naming === `${kind}.${name}` ? <span key={`${kind}.${name}`} className="px-tab"><Rename value={name} done={(v) => { setNaming(null); ui({ on: { kind, name: edit((p) => renameIn(p, kind, name, v)) } }); }} /></span>
      : <button key={`${kind}.${name}`} className="px-tab" role="tab" aria-selected={on} title={kind === 'clip' ? 'A clip: keys over time. Double-click to rename' : 'A pose: how it differs from the way it was drawn. Double-click to rename'} onClick={() => ui({ on: { kind, name }, at: 0, keys: [], playing: false, turns: 0 })} onDoubleClick={() => setNaming(`${kind}.${name}`)}><i data-kind={kind} />{name}{on && <span role="button" tabIndex={-1} className="px-x" title={`Delete ${name}`} onClick={(e) => { e.stopPropagation(); edit((p) => removeIn(p, kind, name)); ui({ on: null, keys: [] }); }}>×</span>}</button>;
  };
  const free = mine && s.on ? NUMERIC.filter((q) => valueOn(puppet, s.on, mine, q, 0) === undefined) : [];

  return (
    <div className="px-time" data-tour="px-timeline">
      <div className="px-timebar">
        <button className="px-mini" title="Back to the start (Home)" aria-label="Start" onClick={() => ui({ at: 0, turns: 0 })}><Icon name="prev" size={14} /></button>
        <button className="px-mini px-play" title={s.playing ? 'Stop (Space)' : 'Play (Space)'} aria-label={s.playing ? 'Stop' : 'Play'} disabled={!clip} onClick={() => ui({ playing: !s.playing, live: false })}><Icon name={s.playing ? 'pause' : 'play'} size={15} /></button>
        <Clock />
        {clip && <button className="px-mini" aria-pressed={!!clip.loop} title="Goes round and round, or plays once and holds its end" onClick={() => edit((p) => { const c = p.clips.find((x) => x.name === clip.name)!; if (c.loop) delete c.loop; else c.loop = true; })}><Icon name="loop" size={14} /></button>}
        <div className="px-cliptabs" role="tablist" aria-label="Clips and poses">
          {puppet.clips.map((c) => tab('clip', c.name))}<button className="px-mini" data-tour="px-new-clip" title="A new clip: keys over time" onClick={() => add('clip')}>+ Clip</button>
          <span className="px-gap" />{puppet.poses.map((c) => tab('pose', c.name))}<button className="px-mini" title="A new pose: how it differs from the way it was drawn" onClick={() => add('pose')}>+ Pose</button>
        </div>
        {mine && free.length > 0 && <select className="sel" aria-label="Add a property" title={`Something else of ${mine} to move`} value="" onChange={(e) => { const q = e.target.value; edit((p) => { const v = q === 'o' ? p.parts.find((x) => x.id === s.sel[0])?.o ?? 1 : PROPS[q].rest; if (clip) writeKey(p, clip.name, mine, q, useStudio.getState().at, v); else say(p, s.on!, mine, q, 0, v); }); }}><option value="">+ {mine}</option>{free.map((q) => <option key={q} value={q}>{PROPS[q].label}</option>)}</select>}
        {clip && <><button className="px-mini" aria-pressed={s.graph} title="See each value as a curve, and shape it (G)" onClick={() => ui({ graph: !s.graph })}><Icon name="curve" size={14} />Graph</button>
          <input type="range" className="px-zoom" min={1} max={8} step={0.1} value={zoom} aria-label="Zoom the timeline" title="Zoom the timeline" onChange={(e) => setZoom(Number(e.target.value))} /></>}
      </div>
      {clip ? s.graph ? <Graph clip={clip} rows={rows.filter((r) => !s.sel.length || !rows.some((q) => hit(q.target)) || hit(r.target))} k={k} lane={lane} step={step} body={body} scrub={scrub} hit={hit} />
        : <div className="px-lanes" ref={body} onPointerDown={(e) => { if (!(e.target as Element).closest('.px-tl')) lasso(e); }}>
          <div className="px-ruler" data-tour="px-ruler" onPointerDown={scrub}><span className="px-tl" /><div className="px-ln" style={{ width: lane }}>{Array.from({ length: Math.floor(ms / step) + 1 }, (_, i) => <span key={i} style={{ left: i * step * k }}>{said(i * step)}</span>)}<b style={{ left: lane }} title="Drag to make it longer or shorter" onPointerDown={(e) => { const x0 = e.clientX, from = puppet, last = Math.max(50, ...clip.tracks.flatMap((t) => t.keys.map((q) => q.t))); track(e, (ev) => edit((p) => { p.clips.find((c) => c.name === clip.name)!.ms = Math.max(last, Math.round((ms + (ev.clientX - x0) / k) / 10) * 10); }, 'cliplen', from)); }} /></div></div>
          {rows.map((r) => { const open = !shut.includes(r.target), on = hit(r.target); return <div key={r.target}>
            <div className="px-tr px-tg" data-row data-on={on || undefined}>
              <span className="px-tl" onClick={() => select(targets(names(puppet), r.target).slice(0, 1))}><button className="px-twirl" data-open={open || undefined} title={open ? 'Fold' : 'Unfold'} aria-label={open ? 'Fold' : 'Unfold'} onClick={(e) => { e.stopPropagation(); setShut(open ? [...shut, r.target] : shut.filter((x) => x !== r.target)); }}>▸</button><span className="px-name">{r.target}</span></span>
              <div className="px-ln" style={{ width: lane }}>{[...new Set(r.tracks.flatMap((t) => t.keys.map((q) => q.t)))].map((t) => { const refs = r.tracks.filter((x) => x.keys.some((q) => q.t === t)).map((x) => ({ target: x.target, prop: x.prop, t })), all = refs.every((a) => s.keys.some((b) => same(a, b))); return <i key={t} className="px-k px-k-sum" data-on={all || undefined} style={{ left: t * k }} title={`${said(t)}: ${refs.map((x) => label(x.prop)).join(', ')}`} onPointerDown={(e) => { ui({ keys: refs }); const from = puppet, x0 = e.clientX, lab = `sum${Date.now()}`; track(e, (ev) => { const at = Math.max(0, Math.min(ms, near(t + (ev.clientX - x0) / k, ev, refs))); ui({ keys: edit((p) => moveKeys(p, clip.name, refs, at - t, e.altKey), lab, from) }); }); }} />; })}</div>
            </div>
            {open && r.tracks.map((t) => <Row key={t.prop} t={t} k={k} lane={lane} on={on} keys={s.keys} clip={clip} dragKeys={dragKeys} timeAt={timeAt} />)}
          </div>; })}
          {!rows.length && <p className="px-empty">Nothing moves in {clip.name} yet. Go to a moment, then move, turn or resize a part on the stage. Every change becomes a key.</p>}
          <Head x={LEFT} k={k} />
          {box && <div className="px-lasso" style={{ left: box[0], top: box[1], width: box[2] - box[0], height: box[3] - box[1] }} />}
        </div>
        : <div className="px-lanes" ref={body}>{s.on ? <PoseRows name={s.on.name} hit={hit} /> : <p className="px-empty">A clip is keys over time; a pose is one way it can look. States put them together. Make one to start.</p>}</div>}
    </div>
  );
}

function Rename({ value, done }: { value: string; done: (v: string) => void }) { const [v, set] = useState(value); return <input autoFocus className="txt" aria-label="Name" value={v} onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value)} onBlur={() => done(v)} onKeyDown={(e) => { if (e.key === 'Enter') done(v); if (e.key === 'Escape') done(value); }} />; }

/** a property: what it is now, and its keys */
function Label({ t, clip, on, hue }: { t: Track; clip: Clip; on: boolean; hue?: string }) {
  const at = usePlayTime(), { puppet } = usePuppet(), v = valueOn(puppet, { kind: 'clip', name: clip.name }, t.target, t.prop, at), key = t.keys.find((q) => Math.abs(q.t - at) < 1), jump = (way: 1 | -1) => { const next = way > 0 ? t.keys.find((q) => q.t > at + 1) : [...t.keys].reverse().find((q) => q.t < at - 1); if (next) ui({ at: next.t, playing: false, turns: 0 }); };
  return <span className="px-tl px-tp" data-on={on || undefined}>
    {hue && <i className="px-hue" style={{ background: hue }} />}<span className="px-name" title={GAZE[t.target]?.help ?? PROPS[t.prop]?.help}>{GAZE[t.target]?.[t.prop as 'x' | 'y'] ?? label(t.prop)}</span>
    {numeric(t.prop) ? <NumberField value={Number(v)} step={PROPS[t.prop]?.step || 0.01} onChange={(n) => edit((p) => writeKey(p, clip.name, t.target, t.prop, useStudio.getState().at, n), `tl.${t.target}.${t.prop}`)} /> : <output className="px-out">{String(v)}</output>}
    <button className="px-nav" title="To the key before" aria-label="Key before" onClick={() => jump(-1)}>◂</button>
    <button className="px-dia" data-has data-on={key || undefined} title={key ? 'Remove this key' : 'Keep a key here'} aria-label="Key" onClick={() => edit((p) => (key ? removeKeys(p, clip.name, [{ target: t.target, prop: t.prop, t: key.t }]) : writeKey(p, clip.name, t.target, t.prop, at, v!)))} />
    <button className="px-nav" title="To the next key" aria-label="Next key" onClick={() => jump(1)}>▸</button>
  </span>;
}
function Row({ t, k, lane, on, keys, clip, dragKeys, timeAt }: { t: Track; k: number; lane: number; on: boolean; keys: KeyRef[]; clip: Clip; dragKeys: (e: React.PointerEvent, r: KeyRef) => void; timeAt: (e: { clientX: number }) => number }) {
  return <div className="px-tr" data-on={on || undefined}><Label t={t} clip={clip} on={on} />
    <div className="px-ln" style={{ width: lane }} title="Double-click to keep a key here" onDoubleClick={(e) => { const at = Math.round(timeAt(e) / 10) * 10; edit((p) => writeKey(p, clip.name, t.target, t.prop, at, valueOn(p, { kind: 'clip', name: clip.name }, t.target, t.prop, at)!)); ui({ at, keys: [{ target: t.target, prop: t.prop, t: at }], turns: 0 }); }}>
      {t.keys.slice(1).map((q, i) => <b key={i} data-flat={q.v === t.keys[i].v || undefined} style={{ left: t.keys[i].t * k, width: (q.t - t.keys[i].t) * k }} />)}
      {t.keys.map((q) => { const ref = { target: t.target, prop: t.prop, t: q.t }; return <i key={q.t} className="px-k" data-key={JSON.stringify(ref)} data-ease={q.ease === 'hold' ? 'hold' : q.ease === 'linear' ? 'linear' : undefined} data-on={keys.some((r) => same(r, ref)) || undefined} style={{ left: q.t * k }} title={`${label(t.prop)} ${q.v} at ${said(q.t)}${q.ease ? ` · ${q.ease}` : ''}. Drag to move, alt-drag to copy`} onPointerDown={(e) => dragKeys(e, ref)} />; })}
    </div></div>;
}

/** Every value as a curve. Each is drawn to its own scale: its lowest at the bottom, its highest at the top. */
function Graph({ clip, rows, k, lane, step, body, scrub, hit }: { clip: Clip; rows: { target: string; tracks: Track[] }[]; k: number; lane: number; step: number; body: React.RefObject<HTMLDivElement | null>; scrub: (e: React.PointerEvent) => void; hit: (t: string) => boolean }) {
  const { puppet } = usePuppet(), keys = useStudio((s) => s.keys), [h, setH] = useState(200);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setH(Math.max(90, e.contentRect.height - 26))); if (body.current) o.observe(body.current); return () => o.disconnect(); }, [body]);
  const all = rows.flatMap((r) => r.tracks).filter((t) => numeric(t.prop)), pad = 22;
  const scale = (t: Track) => { const vs: number[] = []; t.keys.forEach((q, i) => { vs.push(Number(q.v)); const a = t.keys[i - 1]; if (a) for (let u = 0.1; u < 1; u += 0.1) vs.push(Number(a.v) + (Number(q.v) - Number(a.v)) * easeOf(q.ease, u)); }); const lo = Math.min(...vs), hi = Math.max(...vs), gap = hi - lo < 1e-6 ? PROPS[t.prop]?.step * 20 || 1 : 0, a = lo - gap / 2, b = hi + gap / 2; return { y: (v: number) => pad + (1 - (v - a) / (b - a)) * (h - pad * 2), per: (b - a) / (h - pad * 2) }; };
  const pull = (e: React.PointerEvent, move: (dx: number, dy: number, lab: string, ev: PointerEvent) => void) => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, y0 = e.clientY, lab = `graph${Date.now()}`, go = (ev: PointerEvent) => move(ev.clientX - x0, ev.clientY - y0, lab, ev), up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); }; addEventListener('pointermove', go); addEventListener('pointerup', up); };
  return <div className="px-lanes px-graph" ref={body}>
    <div className="px-ruler" data-tour="px-ruler" onPointerDown={scrub}><span className="px-tl" /><div className="px-ln" style={{ width: lane }}>{Array.from({ length: Math.floor(clip.ms / step) + 1 }, (_, i) => <span key={i} style={{ left: i * step * k }}>{said(i * step)}</span>)}</div></div>
    <div className="px-graphbody">
      <div className="px-graphlist">{rows.map((r) => <div key={r.target}><div className="px-tr px-tg" data-on={hit(r.target) || undefined}><span className="px-tl" onClick={() => select(targets(names(puppet), r.target).slice(0, 1))}><span className="px-name">{r.target}</span></span></div>{r.tracks.map((t) => <div key={t.prop} className="px-tr"><Label t={t} clip={clip} on={false} hue={HUES[all.indexOf(t) % HUES.length]} /></div>)}</div>)}</div>
      <svg width={lane + 12} height={h} style={{ overflow: 'visible' }}>
        {Array.from({ length: Math.floor(clip.ms / step) + 1 }, (_, i) => <line key={i} className="px-grid-l" x1={i * step * k} x2={i * step * k} y1={0} y2={h} />)}
        {all.map((t, n) => {
          const { y, per } = scale(t), hue = HUES[n % HUES.length];
          let d = `M0 ${y(Number(t.keys[0].v))}`;
          t.keys.forEach((q, i) => { const a = t.keys[i - 1]; if (!a) { d += `L${q.t * k} ${y(Number(q.v))}`; return; } if (q.ease === 'hold') d += `H${q.t * k}V${y(Number(q.v))}`; else for (let u = 1; u <= 24; u++) d += `L${((a.t + ((q.t - a.t) * u) / 24) * k).toFixed(1)} ${y(Number(a.v) + (Number(q.v) - Number(a.v)) * easeOf(q.ease, u / 24)).toFixed(1)}`; });
          return <g key={`${t.target}.${t.prop}`} style={{ color: hue }}><path className="px-gc" d={`${d}H${lane}`} />
            {t.keys.map((q, i) => { const ref = { target: t.target, prop: t.prop, t: q.t }, on = keys.some((r) => same(r, ref)), a = t.keys[i - 1], X = q.t * k, Y = y(Number(q.v)), own = /^b\(/.test(q.ease ?? '') ? q.ease!.slice(2, -1).split(',').map(Number) : q.ease === 'linear' ? [0.33, 0.33, 0.67, 0.67] : [0.65, 0, 0.35, 1], dv = a ? Number(q.v) - Number(a.v) : 0;
              return <g key={i}>
                {on && a && q.ease !== 'hold' && ([0, 2] as const).map((j) => { const hx = (a.t + (q.t - a.t) * own[j]) * k, hy = y(Number(a.v) + dv * own[j + 1]), ax = j ? X : a.t * k, ay = j ? Y : y(Number(a.v)); return <g key={j}><line className="px-arm" x1={ax} y1={ay} x2={hx} y2={hy} /><circle className="px-gh" cx={hx} cy={hy} r={4.5} onPointerDown={(e) => { const from = puppet; pull(e, (dx, dy, lab) => { const b = [...own]; b[j] = Math.min(1, Math.max(0, own[j] + dx / ((q.t - a.t) * k))); if (Math.abs(dv) > 1e-6) b[j + 1] = Math.min(2.5, Math.max(-1.5, own[j + 1] - (dy * per) / dv)); edit((p) => { p.clips.find((c) => c.name === clip.name)!.tracks.find((x) => x.target === t.target && x.prop === t.prop)!.keys[i].ease = `b(${b.map((v) => Math.round(v * 100) / 100).join(',')})`; }, lab, from); }); }}><title>Shapes how it gets there</title></circle></g>; })}
                <rect className="px-gk" data-on={on || undefined} x={X - 4.5} y={Y - 4.5} width={9} height={9} transform={`rotate(45 ${X} ${Y})`} onPointerDown={(e) => { ui({ keys: [ref], playing: false }); const from = puppet; pull(e, (dx, dy, lab, ev) => { const lo = t.keys[i - 1]?.t ?? -1, hi = t.keys[i + 1]?.t ?? clip.ms + 1, at = ev.shiftKey ? q.t : Math.round(Math.min(hi - 1, Math.max(lo + 1, q.t + dx / k))), st = PROPS[t.prop]?.step || 0.01, v = Math.round((Number(q.v) - dy * per) / st) * st; edit((p) => { const x = p.clips.find((c) => c.name === clip.name)!.tracks.find((z) => z.target === t.target && z.prop === t.prop)!.keys[i]; x.t = at; x.v = Math.round(v * 1000) / 1000; }, lab, from); ui({ keys: [{ ...ref, t: at }], at, turns: 0 }); }); }}><title>{`${t.target} ${label(t.prop)} ${q.v} at ${said(q.t)}. Shift keeps its moment`}</title></rect>
              </g>; })}</g>;
        })}
      </svg>
    </div>
    {!all.length && <p className="px-empty">Pick a part that moves in this clip.</p>}
    <Head x={LEFT} k={k} />
  </div>;
}

function PoseRows({ name, hit }: { name: string; hit: (t: string) => boolean }) {
  const { puppet } = usePuppet(), pose = puppet.poses.find((x) => x.name === name)!, used = puppet.layers.flatMap((l) => l.states).filter((q) => q.pose?.includes(name)).map((q) => q.name);
  const put = (i: number, v: number | string) => edit((p) => { p.poses.find((x) => x.name === name)!.set[i].value = v; }, `pose.${name}.${i}`);
  return <div className="px-poses"><p className="px-note">{pose.set.length ? 'What is different from the way it was drawn.' : 'Nothing is different yet. Move, turn or resize parts on the stage.'} {used.length ? `Used by ${used.join(', ')}.` : 'No state uses it yet.'}</p>
    <div className="px-posegrid">{pose.set.map((q, i) => <div key={i} className="px-f" data-on={hit(q.target) || undefined}><button className="px-link" title="Pick it" onClick={() => select(targets(names(puppet), q.target).slice(0, 1))}>{q.target}</button><span>{label(q.prop)}</span>{typeof q.value === 'number' ? <NumberField value={q.value} step={PROPS[q.prop]?.step || 0.01} onChange={(v) => put(i, v)} /> : <Word title={PROPS[q.prop]?.help ?? ''} value={String(q.value)} onChange={(v) => put(i, v)} />}<button className="px-mini" title="As it was drawn" aria-label="Remove" onClick={() => edit((p) => { p.poses.find((x) => x.name === name)!.set.splice(i, 1); })}><Icon name="close" size={12} /></button></div>)}</div></div>;
}
