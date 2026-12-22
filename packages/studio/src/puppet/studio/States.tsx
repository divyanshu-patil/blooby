import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../ui/bits';
import { asName, readTest, writeTestText, type Input, type Move2, type Puppet, type State, type Test } from '../doc';
import { freeName, removeIn, renameIn } from '../edit';
import { watch } from '../frames';
import { markup, type InputValue } from '../runtime';
import { Ease, Num, Pick, Section, Word } from './controls';
import { TestRow } from './Inspector';
import { edit, ui, usePuppet, useStudio } from './state';
import { usePlayer } from './Viewer';

const NODE = { w: 148, h: 58 }, ANY = { w: 74, h: 34 };
const words = (m: Move2) => m.when.map(writeTestText).join(' & ');

/** what a line can wait for without an input of its own */
const OWN: Record<string, string> = { hover: 'while the pointer is on it', press: 'while it is held down', done: 'when its clips have played once', after: 'milliseconds in that state' };

/** The state machine as a drawing: a card for each state, a line for each way out of it. */
export function StateGraph() {
  const { puppet, doc } = usePuppet(), pick = useStudio((s) => s.pick), now = usePlayer((s) => s.states), player = usePlayer((s) => s.player), [at, setAt] = useState(0), host = useRef<HTMLDivElement>(null), [wire, setWire] = useState<{ from: number; x: number; y: number } | null>(null), [naming, setNaming] = useState<number | null>(null);
  const li = Math.min(at, puppet.layers.length - 1), layer = puppet.layers[li];
  const pics = useMemo(() => (layer?.states ?? []).map((s, i) => { try { return watch(doc, { state: s.name }, [500], (st) => markup(doc, st, { id: `s${li}-${i}`, bg: null, width: 44, height: 44 }))[0]; } catch { return ''; } }), [doc, layer, li]);
  if (!layer) return <div className="px-time" data-tour="px-states"><p className="px-empty">No states yet. A state is a pose, a clip or both; the character moves between them when an input changes.<br /><button className="btn tonal sm" title="Its first state" onClick={() => edit((p) => { p.layers.push({ name: 'main', states: [{ name: 'idle', ...(p.clips[0] ? { play: [p.clips[0].name] } : {}) }], moves: [] }); })}>Make the first one</button></p></div>;
  const place = (i: number): [number, number] => layer.states[i].pos ?? (i ? [330 + Math.floor((i - 1) / 3) * 250, 14 + ((i - 1) % 3) * 80] : [16, 94]), any: [number, number] = [16, 26], index = (n?: string) => layer.states.findIndex((s) => s.name === n);
  const mid = (i: number): [number, number] => (i < 0 ? [any[0] + ANY.w / 2, any[1] + ANY.h / 2] : [place(i)[0] + NODE.w / 2, place(i)[1] + NODE.h / 2]);
  /** where a line leaves a card, going towards somewhere */
  const edge = (i: number, tx: number, ty: number): [number, number] => { const [x, y] = mid(i), b = i < 0 ? ANY : NODE, dx = tx - x, dy = ty - y, k = Math.min(b.w / 2 / Math.abs(dx || 1e-6), b.h / 2 / Math.abs(dy || 1e-6)); return [x + dx * k, y + dy * k]; };
  const lines = [...layer.moves.flatMap((m, i) => (m.from ?? [null]).map((f) => ({ key: `m${i}${f}`, i, from: f === null ? -1 : index(f), to: index(m.to), text: words(m), dash: false }))), ...layer.states.flatMap((s, i) => (s.then ? [{ key: `t${i}`, i: -1, from: i, to: index(s.then), text: s.for ? `after ${s.for}` : 'when done', dash: true }] : []))].filter((l) => l.to >= 0 && l.from !== l.to);
  const point = (e: { clientX: number; clientY: number }) => { const r = host.current!.getBoundingClientRect(); return [e.clientX - r.left + host.current!.scrollLeft, e.clientY - r.top + host.current!.scrollTop]; };
  const over = (x: number, y: number) => layer.states.findIndex((_, i) => { const [a, b] = place(i); return x > a && x < a + NODE.w && y > b && y < b + NODE.h; });
  const drag = (e: React.PointerEvent, move: (x: number, y: number) => void, up: (x: number, y: number, moved: boolean) => void) => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, y0 = e.clientY; let moved = false; const go = (ev: PointerEvent) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; const [x, y] = point(ev); move(x, y); }, end = (ev: PointerEvent) => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); const [x, y] = point(ev); up(x, y, moved); }; addEventListener('pointermove', go); addEventListener('pointerup', end); };
  const pull = (e: React.PointerEvent, from: number) => drag(e, (x, y) => setWire({ from, x, y }), (x, y) => { setWire(null); const to = over(x, y); if (to < 0 || to === from) return; const free = puppet.inputs.find((i) => i.type === 'trigger' && !layer.moves.some((m) => m.when.some((t) => t.input === i.name))) ?? puppet.inputs.find((i) => i.type === 'trigger'), when: Test[] = free ? [{ input: free.name, op: '=', value: true }] : [{ input: 'done', op: '=', value: true }]; edit((p) => { p.layers[li].moves.push({ ...(from >= 0 ? { from: [layer.states[from].name] } : {}), to: layer.states[to].name, when }); }); ui({ pick: { kind: 'move', layer: li, i: layer.moves.length } }); });
  const W = Math.max(700, ...layer.states.map((_, i) => place(i)[0] + NODE.w + 40)), H = Math.max(200, ...layer.states.map((_, i) => place(i)[1] + NODE.h + 30));
  return <div className="px-time" data-tour="px-states">
    <div className="px-timebar">
      <div className="px-cliptabs" role="tablist" aria-label="Layers of states">{puppet.layers.map((l, i) => <button key={i} className="px-tab" role="tab" aria-selected={i === li} title="States that run at the same time as the others. Their values add up" onClick={() => { setAt(i); ui({ pick: null }); }}>{l.name}{i === li && puppet.layers.length > 1 && <span role="button" tabIndex={-1} className="px-x" title={`Delete ${l.name} and its states`} onClick={(e) => { e.stopPropagation(); edit((p) => { p.layers.splice(i, 1); }); setAt(0); ui({ pick: null }); }}>×</span>}</button>)}
        <button className="px-mini" title="Another set of states, running at the same time: eyes on one, arms on the other" onClick={() => { edit((p) => { p.layers.push({ name: freeName(p.layers, 'layer'), states: [{ name: freeName(p.layers.flatMap((l) => l.states), 'rest') }], moves: [] }); }); setAt(puppet.layers.length); ui({ pick: null }); }}>+ Layer</button></div>
      <span className="spacer" /><span className="px-note">Drag from a card's dot to another card to connect them</span>
      <button className="btn tonal sm" title="Another state" onClick={() => { edit((p) => { p.layers[li].states.push({ name: freeName(p.layers.flatMap((l) => l.states), 'state') }); }); ui({ pick: { kind: 'state', layer: li, i: layer.states.length } }); }}><Icon name="plus" size={13} />State</button>
    </div>
    <div className="px-graphbox" ref={host} onPointerDown={() => ui({ pick: null })}>
      <svg width={W} height={H}><defs><marker id="px-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" /></marker></defs>
        {lines.map((l) => { const [ax, ay] = mid(l.from), [bx, by] = mid(l.to), dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, twin = lines.filter((o) => (o.from === l.from && o.to === l.to) || (o.from === l.to && o.to === l.from)), n = twin.indexOf(l), off = (l.from < 0 ? 0 : 16) + (twin.filter((o, j) => j < n && o.from === l.from).length) * 20, cx = (ax + bx) / 2 - (dy / len) * off * 2, cy = (ay + by) / 2 + (dx / len) * off * 2, a = edge(l.from, cx, cy), b = edge(l.to, cx, cy), on = pick?.kind === 'move' && pick.layer === li && pick.i === l.i && !l.dash, tx = a[0] * 0.25 + cx * 0.5 + b[0] * 0.25, ty = a[1] * 0.25 + cy * 0.5 + b[1] * 0.25, w = Math.min(130, l.text.length * 5.9 + 14);
          return <g key={l.key} className="px-wire" data-on={on || undefined} data-dash={l.dash || undefined} onPointerDown={(e) => { e.stopPropagation(); ui({ pick: l.dash ? { kind: 'state', layer: li, i: l.from } : { kind: 'move', layer: li, i: l.i } }); }}><path className="px-wirehit" d={`M${a}Q${cx} ${cy} ${b}`} /><path className="px-wireline" d={`M${a}Q${cx} ${cy} ${b}`} markerEnd="url(#px-tip)" /><rect x={tx - w / 2} y={ty - 9} width={w} height={18} rx={9} /><text x={tx} y={ty + 3.5}>{l.text.length > 20 ? `${l.text.slice(0, 19)}…` : l.text}</text><title>{l.text}</title></g>; })}
        {wire && <path className="px-wireline" d={`M${mid(wire.from)}L${wire.x} ${wire.y}`} />}
      </svg>
      <div className="px-any" style={{ left: any[0], top: any[1], width: ANY.w, height: ANY.h }} title="A line from here holds whichever state it is in">Any<i className="px-port" title="Drag to a state" onPointerDown={(e) => pull(e, -1)} /></div>
      {layer.states.map((s, i) => { const [x, y] = place(i), on = pick?.kind === 'state' && pick.layer === li && pick.i === i; return <div key={s.name} className="px-node-card" data-on={on || undefined} data-now={now[layer.name] === s.name || undefined} style={{ left: x, top: y, width: NODE.w, height: NODE.h }} title="Press to go to it. Drag to move the card, double-click to rename"
        onDoubleClick={() => setNaming(i)} onPointerDown={(e) => { if (naming === i) return e.stopPropagation(); const [x0, y0] = point(e), from = puppet; drag(e, (px, py) => edit((p) => { p.layers[li].states[i].pos = [Math.max(0, Math.round(x + px - x0)), Math.max(0, Math.round(y + py - y0))]; }, `node${i}`, from), (_x, _y, moved) => { ui({ pick: { kind: 'state', layer: li, i } }); if (!moved) player?.go(s.name); }); }}>
        <span className="px-pic" dangerouslySetInnerHTML={{ __html: pics[i] }} />
        <span className="px-node-text">{naming === i ? <input autoFocus className="txt" defaultValue={s.name} aria-label="State name" onFocus={(e) => e.target.select()} onBlur={(e) => { edit((p) => renameIn(p, 'state', s.name, e.target.value)); setNaming(null); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setNaming(null); }} /> : <b>{s.name}</b>}<small>{i ? [s.pose?.join(' + '), s.play?.join(' + ')].filter(Boolean).join(' · ') || 'as drawn' : 'starts here'}</small></span>
        <i className="px-port" title="Drag to another state" onPointerDown={(e) => pull(e, i)} /></div>; })}
    </div>
  </div>;
}

/** The state or the way between states that is picked. */
export function StatePanel() {
  const { puppet } = usePuppet(), pick = useStudio((s) => s.pick), layer = pick ? puppet.layers[pick.layer] : undefined, state = pick?.kind === 'state' ? layer?.states[pick.i] : undefined, move = pick?.kind === 'move' ? layer?.moves[pick.i] : undefined;
  const all = layer?.states.map((s) => s.name) ?? [], inS = (fn: (s: State, p: Puppet) => void, label = '') => edit((p) => fn(p.layers[pick!.layer].states[pick!.i], p), label), inM = (fn: (m: Move2) => void, label = '') => edit((p) => fn(p.layers[pick!.layer].moves[pick!.i]), label);
  const mix = (m: { mix?: State['mix'] }, put: (fn: (x: { mix?: State['mix'] }) => void, label?: string) => void, rest: string) => <><Num label="Takes" title={`Milliseconds to get there. ${rest}`} value={m.mix?.ms ?? 220} step={10} min={0} max={1500} onChange={(v) => put((x) => { x.mix = { ...x.mix, ms: Math.round(v) }; }, 'mix')} /><Ease value={m.mix?.ease} onChange={(e) => put((x) => { x.mix = { ms: x.mix?.ms ?? 220, ...(e ? { ease: e } : {}) }; }, 'mixe')} /></>;
  const chips = (list: { name: string }[], has: string[] | undefined, put: (v: string[]) => void, none: string) => (list.length ? <div className="px-chips">{list.map((x) => { const on = has?.includes(x.name); return <button key={x.name} aria-pressed={!!on} title={on ? `Without ${x.name}` : `With ${x.name}`} onClick={() => put(on ? has!.filter((n) => n !== x.name) : [...(has ?? []), x.name])}>{x.name}</button>; })}</div> : <p className="px-note">{none}</p>);
  return <div className="px-side"><div className="px-tabs"><span className="px-title">{state ? state.name : move ? `To ${move.to}` : 'States'}</span>{(state || move) && <button className="px-mini" title="Delete" aria-label="Delete" onClick={() => { edit((p) => { if (state) removeIn(p, 'state', state.name); else p.layers[pick!.layer].moves.splice(pick!.i, 1); }); ui({ pick: null }); }}><Icon name="trash" size={13} /></button>}</div><div className="px-scroll">
    {state && <>
      <Section title="State" id="state"><Word label="Name" title="What an app calls it" value={state.name} onChange={(v) => edit((p) => renameIn(p, 'state', state.name, v))} />
        {pick!.i > 0 && <button className="px-link" title="The state it is in to begin with" onClick={() => { edit((p) => { const l = p.layers[pick!.layer].states; l.unshift(...l.splice(pick!.i, 1)); }); ui({ pick: { ...pick!, i: 0 } }); }}>Start here</button>}
        <h5>Looks like</h5>{chips(puppet.poses, state.pose, (v) => inS((s) => { if (v.length) s.pose = v; else delete s.pose; }), 'No poses yet. Make one on the Animate page.')}
        <h5>Does</h5>{chips(puppet.clips, state.play, (v) => inS((s) => { if (v.length) s.play = v; else delete s.play; }), 'No clips yet. Make one on the Animate page.')}</Section>
      <Section title="Then" id="then"><Pick label="Goes to" title="Where it goes by itself, with nothing asked of it" value={state.then ?? ''} options={[['', 'Stays'], ...all.filter((n) => n !== state.name)]} onChange={(v) => inS((s) => { if (v) s.then = v; else { delete s.then; delete s.for; } })} />
        {state.then && <Num label="After" title="Milliseconds. 0 is when its clips have played once" step={100} min={0} max={10000} value={state.for ?? 0} onChange={(v) => inS((s) => { if (v) s.for = Math.round(v); else delete s.for; }, 'for')} />}
        <Word label="Tells the app" title="A word sent to your app when it gets here: to play a sound, or give a prize" placeholder="nothing" value={state.emit ?? ''} onChange={(v) => inS((s) => { const w = asName(v); if (w) s.emit = w; else delete s.emit; })} /></Section>
      <Section title="Getting here" id="mix">{mix(state, inS, 'A line can have its own.')}</Section>
    </>}
    {move && <>
      <Section title="When" id="when">{move.when.map((t, i) => { const q = puppet.inputs.find((x) => x.name === t.input); return <div key={i} className="px-sub"><TestRow inputs={[...puppet.inputs.filter((x) => x.type !== 'xy').map((x) => x.name), 'hover', 'press', 'done', 'after']} test={t} type={q?.type ?? (/^(hover|press)$/.test(t.input) ? 'boolean' : undefined)} options={q?.type === 'choice' ? q.options : undefined} onChange={(v) => inM((m) => { const next = readTest(v), to = puppet.inputs.find((x) => x.name === next.input); m.when[i] = next.input === t.input ? next : next.input === 'after' ? { input: 'after', op: '>', value: 1000 } : to?.type === 'choice' ? { input: to.name, op: '=', value: to.options[0] } : to?.type === 'number' ? { input: to.name, op: '>', value: (to.min + to.max) / 2 } : next; }, `when${i}`)} />{t.input in OWN && <p className="px-note">{OWN[t.input]}</p>}{move.when.length > 1 && <button className="px-mini" title="Without this" aria-label="Remove" onClick={() => inM((m) => { m.when.splice(i, 1); })}><Icon name="close" size={12} /></button>}</div>; })}
        <button className="px-link" title="Both have to be so" onClick={() => inM((m) => { m.when.push({ input: 'after', op: '>', value: 500 }); })}>And…</button></Section>
      <Section title="From" id="from"><div className="px-chips"><button aria-pressed={!move.from} title="Whichever state it is in" onClick={() => inM((m) => { delete m.from; })}>Any state</button>{all.filter((n) => n !== move.to).map((n) => { const on = move.from?.includes(n); return <button key={n} aria-pressed={!!on} title={`From ${n}`} onClick={() => inM((m) => { const f = on ? m.from!.filter((x) => x !== n) : [...(m.from ?? []), n]; if (f.length) m.from = f; else delete m.from; })}>{n}</button>; })}</div>
        <Pick label="Goes to" title="The state it moves to" value={move.to} options={all} onChange={(v) => inM((m) => { m.to = v; })} /></Section>
      <Section title="Getting there" id="mixm">{mix(move, inM, `Otherwise as ${move.to} says.`)}</Section>
    </>}
    {!state && !move && <p className="px-empty">Pick a card or a line below. Poses and clips come from the Animate page; a state puts them together, and a line says what takes it there.</p>}
  </div></div>;
}

/** What an app can set, each as a control that works on the character on the stage. */
export function Inputs() {
  const { puppet } = usePuppet(), player = usePlayer((s) => s.player), events = usePlayer((s) => s.events), [vals, setVals] = useState<Record<string, InputValue>>({}), [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setVals({}); }, [puppet.name]);
  const set = (name: string, v?: InputValue) => { player?.set(name, v); if (v !== undefined) setVals((s) => ({ ...s, [name]: v })); }, val = (i: Input) => vals[i.name] ?? ('value' in i ? i.value : true);
  const inI = (n: string, fn: (i: Input) => void, label = '') => edit((p) => fn(p.inputs.find((x) => x.name === n)!), label && `in.${n}.${label}`);
  const add = (i: Input) => { const name = freeName(puppet.inputs, i.name); edit((p) => { p.inputs.push({ ...i, name } as Input); }); setOpen(name); };
  return <div className="px-side"><div className="px-tabs"><span className="px-title">Inputs</span></div><div className="px-scroll" data-tour="px-inputs">
    <p className="px-note">What your app can set. Try them here.</p>
    {puppet.inputs.map((i) => <div key={i.name} className="px-input" data-open={open === i.name || undefined}>
      <div className="px-f"><button className="px-twirl" data-open={open === i.name || undefined} title="Its settings" aria-label={`Settings of ${i.name}`} onClick={() => setOpen(open === i.name ? null : i.name)}>▸</button><span>{i.name}</span>
        {i.type === 'trigger' && <button className="btn tonal sm" title={`Fires ${i.name}`} onClick={() => set(i.name)}>Fire</button>}
        {i.type === 'boolean' && <input type="checkbox" className="check" aria-label={i.name} checked={!!val(i)} onChange={(e) => set(i.name, e.target.checked)} />}
        {i.type === 'number' && <><input type="range" min={i.min} max={i.max} step={(i.max - i.min) / 100} value={Number(val(i))} aria-label={i.name} onChange={(e) => set(i.name, Number(e.target.value))} /><output className="px-out">{Math.round(Number(val(i)) * 100) / 100}</output></>}
        {i.type === 'choice' && <select className="sel" aria-label={i.name} value={String(val(i))} onChange={(e) => set(i.name, e.target.value)}>{i.options.map((o) => <option key={o}>{o}</option>)}</select>}
        {i.type === 'xy' && <Pad onChange={(v) => set(i.name, v)} />}
      </div>
      {open === i.name && <div className="px-rows">
        <Word label="Name" title="What an app calls it" value={i.name} onChange={(v) => setOpen(edit((p) => renameIn(p, 'input', i.name, v)))} />
        {i.type === 'number' && <div className="px-two"><Num label="Least" title="Its lowest" step={0.1} value={i.min} onChange={(v) => inI(i.name, (x) => { if (x.type === 'number') { x.min = v; x.value = Math.max(v, x.value); } }, 'min')} /><Num label="Most" title="Its highest" step={0.1} value={i.max} onChange={(v) => inI(i.name, (x) => { if (x.type === 'number') { x.max = v; x.value = Math.min(v, x.value); } }, 'max')} /><Num label="Starts" title="What it is before anything sets it" step={0.1} value={i.value} onChange={(v) => inI(i.name, (x) => { if (x.type === 'number') x.value = Math.min(x.max, Math.max(x.min, v)); }, 'start')} /></div>}
        {i.type === 'choice' && <Word label="One of" title="Its values, with | between them. The first is where it starts" value={i.options.join(' | ')} onChange={(v) => { const list = [...new Set(v.split('|').map((x) => asName(x)).filter(Boolean))]; if (list.length > 1) inI(i.name, (x) => { if (x.type === 'choice') { x.options = list; x.value = list.includes(x.value) ? x.value : list[0]; } }); }} />}
        {i.type === 'boolean' && <Pick label="Starts" title="What it is before anything sets it" value={String(i.value)} options={[['false', 'Off'], ['true', 'On']]} onChange={(v) => inI(i.name, (x) => { if (x.type === 'boolean') x.value = v === 'true'; })} />}
        {(i.type === 'number' || i.type === 'xy') && <div className="px-two"><Num label="Stiffness" title="How quickly it gets to a new value" value={i.spring?.[0] ?? 170} step={5} onChange={(v) => inI(i.name, (x) => { x.spring = [Math.max(5, v), x.spring?.[1] ?? 24]; }, 'k')} /><Num label="Damping" title="Less goes past and comes back" value={i.spring?.[1] ?? 24} onChange={(v) => inI(i.name, (x) => { x.spring = [x.spring?.[0] ?? 170, Math.max(1, v)]; }, 'c')} /></div>}
        <button className="px-link" title={`Delete ${i.name}, and what depends on it`} onClick={() => edit((p) => removeIn(p, 'input', i.name))}>Delete</button></div>}
    </div>)}
    <div className="px-input"><div className="px-f" title="The whole of it turned like a card, up to a full round"><span>turn</span><input type="range" min={-4} max={4} step={0.05} value={Number(vals['turn.x'] ?? 0)} aria-label="turn" onChange={(e) => set('turn.x', Number(e.target.value))} /><output className="px-out">{Number(vals['turn.x'] ?? 0).toFixed(1)}</output></div></div>
    <Section title="Add an input" id="addinput"><div className="px-chips">
      <button title="Something that happens once: a tap, a win" onClick={() => add({ name: 'poke', type: 'trigger' })}>Trigger</button><button title="Yes or no: awake, locked" onClick={() => add({ name: 'awake', type: 'boolean', value: true })}>On / off</button><button title="How much: progress, a rating, a volume" onClick={() => add({ name: 'level', type: 'number', min: 0, max: 1, value: 0 })}>Number</button><button title="One of a few: a mood, an outfit" onClick={() => add({ name: 'mood', type: 'choice', options: ['calm', 'happy', 'sad'], value: 'calm' })}>Choice</button><button title="Two ways at once: a joystick, a tilt" onClick={() => add({ name: 'lean', type: 'xy', value: [0, 0] })}>Stick</button></div></Section>
    {events.length > 0 && <p className="px-note">It told the app: {events.join(', ')}</p>}
  </div></div>;
}
function Pad({ onChange }: { onChange: (v: [number, number]) => void }) {
  const [v, set] = useState<[number, number]>([0, 0]), put = (n: [number, number]) => { set(n); onChange(n); };
  return <span className="px-padbox" title="Drag; it goes back when you let go" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(), go = (ev: { clientX: number; clientY: number }) => put([Math.max(-1, Math.min(1, ((ev.clientX - r.x) / r.width) * 2 - 1)), Math.max(-1, Math.min(1, ((ev.clientY - r.y) / r.height) * 2 - 1))]), up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); put([0, 0]); }; go(e); addEventListener('pointermove', go); addEventListener('pointerup', up); }}><i style={{ left: `${(v[0] + 1) * 50}%`, top: `${(v[1] + 1) * 50}%` }} /></span>;
}
