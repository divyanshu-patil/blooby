import { useRef, useState, type ReactNode } from 'react';
import { hexColor, parseHex, readHex } from '../../core/color';
import { Collapsible } from '../../ui/Collapsible';
import { ColorPicker } from '../../ui/ColorPicker';
import { Icon, NumberField } from '../../ui/bits';
import { EASES } from '../doc';
import { easeOf, freeName, mapColors } from '../edit';
import { edit, usePuppet } from './state';

/** The Studio's own small controls: a dense row, a colour that can be one of the palette's, an easing, a spring. */

export const Section = ({ title, id, actions, children, open = true }: { title: string; id: string; actions?: ReactNode; children: ReactNode; open?: boolean }) => <Collapsible title={title} storageKey={`px-${id}`} actions={actions} defaultOpen={open}><div className="px-rows">{children}</div></Collapsible>;

export function Num({ label, title, value, onChange, step = 1, min, max }: { label: string; title: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  const put = (v: number) => onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
  return (
    <label className="px-f" title={title}>
      <span>{label}</span>
      {min !== undefined && max !== undefined && <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => put(Number(e.target.value))} />}
      <NumberField value={value} step={step} onChange={put} />
    </label>
  );
}
export const Pick = ({ label, title, value, options, onChange }: { label?: string; title: string; value: string; options: (string | [string, string])[]; onChange: (v: string) => void }) => (
  <label className="px-f" title={title}>{label && <span>{label}</span>}
    <select className="sel" aria-label={label ?? title} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => { const [v, text] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{text}</option>; })}</select>
  </label>
);
export function Word({ label, title, value, onChange, placeholder }: { label?: string; title: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null), done = () => { if (draft !== null && draft !== value) onChange(draft); setDraft(null); };
  return <label className="px-f" title={title}>{label && <span>{label}</span>}<input className="txt" aria-label={label ?? title} placeholder={placeholder} value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { done(); (e.target as HTMLInputElement).blur(); } if (e.key === 'Escape') setDraft(null); }} /></label>;
}

/** A colour. One of the palette's changes everywhere it is used; any other is this one's own. */
export function Color({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { puppet } = usePuppet(), named = value in puppet.colors, hex = named ? puppet.colors[value] : value, got = readHex(hex), stop = got ? { ...got, a: got.a ?? 1 } : parseHex('#d9d9d9');
  return (
    <span className="px-color" title={label}>
      <ColorPicker value={stop} label={label} onChange={(c) => { const v = hexColor(c) + (c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, '0') : ''); if (named) edit((p) => { p.colors[value] = v; }, `color-${value}`); else onChange(v); }} />
      <select className="sel" aria-label={`${label}: from the palette`} title="One of the character's colours, or a colour of its own" value={named ? value : ''} onChange={(e) => {
        if (e.target.value === '+') { const name = freeName(Object.keys(puppet.colors).map((n) => ({ name: n })), 'color'); edit((p) => { p.colors[name] = hexColor(stop); }); onChange(name); } else onChange(e.target.value || hexColor(stop));
      }}><option value="">{named ? 'Its own' : hexColor(stop)}</option>{Object.keys(puppet.colors).map((n) => <option key={n} value={n}>{n}</option>)}<option value="+">Add to the palette</option></select>
    </span>
  );
}
export function Palette() {
  const { puppet } = usePuppet(), all = Object.entries(puppet.colors);
  return <>
    {all.map(([name]) => <div key={name} className="px-pal"><Color value={name} label={name} onChange={() => {}} /><Word title="Its name, used by every part with this colour" value={name} onChange={(v) => { const to = v.trim().replace(/[^\w-]/g, ''); if (to && !(to in puppet.colors)) edit((p) => { p.colors = Object.fromEntries(Object.entries(p.colors).map(([k, c]) => [k === name ? to : k, c])); mapColors(p, (c) => (c === name ? to : c)); }); }} />
      <button className="px-mini" title="Take it out of the palette. What uses it keeps the colour" aria-label={`Remove ${name}`} onClick={() => edit((p) => { const c = p.colors[name]; delete p.colors[name]; mapColors(p, (x) => (x === name ? c : x)); })}><Icon name="close" size={12} /></button></div>)}
    <button className="px-add-btn" title="Another colour to use anywhere, and to change in one place" onClick={() => edit((p) => { p.colors[freeName(all.map(([n]) => ({ name: n })), 'color')] = '#fbbf79'; })}><Icon name="plus" size={13} />Colour</button>
  </>;
}

const curve = (e: string | undefined, w: number, h: number, pad = 0.25) => Array.from({ length: 33 }, (_, i) => `${i ? 'L' : 'M'}${(i / 32) * w} ${h - ((easeOf(e, i / 32) + pad) / (1 + pad * 2)) * h}`).join('');
const EASE_NAMES: Record<string, string> = { linear: 'Even', in: 'Speeds up', out: 'Slows down', io: 'Both', back: 'Goes past', hold: 'Holds', bounce: 'Bounces', elastic: 'Wobbles' };
/** How a key is come to: one of the named ways, or a curve of your own. */
export function Ease({ value, onChange }: { value: string | undefined; onChange: (v: string | undefined) => void }) {
  const svg = useRef<SVGSVGElement>(null), now = value ?? 'io', own = now.startsWith('b('), W = 200, H = 130, pad = 0.4;
  const pts = own ? now.slice(2, -1).split(',').map(Number) : ({ linear: [0.33, 0.33, 0.67, 0.67], in: [0.55, 0, 0.9, 0.5], out: [0.1, 0.5, 0.45, 1], back: [0.3, 1.5, 0.6, 1] } as Record<string, number[]>)[now] ?? [0.65, 0, 0.35, 1], X = (v: number) => v * W, Y = (v: number) => H - ((v + pad) / (1 + pad * 2)) * H;
  const grab = (i: 0 | 2) => (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => { const r = svg.current!.getBoundingClientRect(), n = [...pts]; n[i] = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); n[i + 1] = (1 - (ev.clientY - r.top) / r.height) * (1 + pad * 2) - pad; onChange(`b(${n.map((v) => Math.round(v * 100) / 100).join(',')})`); }, up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  return <div className="px-ease">
    <div className="px-eases">{EASES.map((e) => <button key={e} aria-pressed={now === e} title={EASE_NAMES[e]} onClick={() => onChange(e === 'io' ? undefined : e)}><svg viewBox="-2 -2 34 26" width={34} height={26} aria-hidden><path d={curve(e, 30, 22)} /></svg><span>{EASE_NAMES[e]}</span></button>)}</div>
    <svg ref={svg} className="px-curve" viewBox={`0 0 ${W} ${H}`}><path className="px-grid-l" d={`M0 ${Y(0)}H${W}M0 ${Y(1)}H${W}`} /><path className="px-arm" d={`M0 ${Y(0)}L${X(pts[0])} ${Y(pts[1])}M${W} ${Y(1)}L${X(pts[2])} ${Y(pts[3])}`} /><path className="px-c" d={curve(now, W, H, pad)} />
      <circle cx={X(pts[0])} cy={Y(pts[1])} r={5} onPointerDown={grab(0)}><title>Drag: how it leaves</title></circle><circle cx={X(pts[2])} cy={Y(pts[3])} r={5} onPointerDown={grab(2)}><title>Drag: how it arrives</title></circle></svg>
  </div>;
}

const SPRINGS: [string, number, number][] = [['Floaty', 50, 7], ['Soft', 110, 14], ['Springy', 170, 9], ['Tight', 320, 24]];
/** A spring as what it does: the way something catches up after a jump. */
export function Spring({ k, c, onChange }: { k: number; c: number; onChange: (k: number, c: number) => void }) {
  let x = 0, v = 0, d = 'M0 40';
  for (let i = 1; i <= 150; i++) { for (let j = 0; j < 2; j++) { v += (k * (1 - x) - c * v) * 0.005; x += v * 0.005; } d += `L${(i / 150) * 200} ${(40 - x * 26).toFixed(1)}`; }
  return <div className="px-spring"><svg viewBox="0 0 200 44" aria-hidden><path className="px-grid-l" d="M0 14H200" /><path className="px-c" d={d} /></svg><div className="px-chips">{SPRINGS.map(([n, a, b]) => <button key={n} aria-pressed={a === k && b === c} title={`Stiffness ${a}, damping ${b}`} onClick={() => onChange(a, b)}>{n}</button>)}</div></div>;
}
