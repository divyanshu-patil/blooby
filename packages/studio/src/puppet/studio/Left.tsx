import { useRef, useState } from 'react';
import { Icon } from '../../ui/bits';
import { CHARACTERS } from '../characters';
import { getKey, RULES, type Part, type Puppet } from '../doc';
import { addLines, addSvg, baseOf, duplicatePart, movePart, partOf, removePart, renamePart, under, faceOf, kitLine } from '../edit';
import { KITS } from '../kits';
import { Picture } from '../Picture';
import { apply, shapePath } from '../shape';
import { start } from '../runtime';
import { pathBounds } from '../../core/path';
import { useEditor } from '../../core/store';
import { current, edit, indexOf, parentMatrix, round, scene, select, ui, undo, usePuppet, useStudio } from './state';
import { DRAWN, PinIcon, ShapeIcon } from './Viewer';

/** Puts a part somewhere else in the tree without it moving on the stage. */
function dropPart(id: string, to: { parent?: string; before?: string; after?: string }) {
  edit((p) => {
    const d = scene(p, 'rig', null), st = start(d), i = indexOf(d, id), x = partOf(p, id)!, pv = x.pivot ?? [0, 0], root = [1, 0, 0, 1, d.w / 2, d.h / 2];
    const [jx, jy] = i < 0 ? [0, 0] : apply(parentMatrix(d, st, i), x.at[0] + pv[0], x.at[1] + pv[1]), j = to.parent ? indexOf(d, to.parent) : -1, [ax, ay] = undo(j < 0 ? root : st.m[j], jx, jy);
    movePart(p, id, to, i < 0 ? undefined : [round(ax - pv[0], 0.5), round(ay - pv[1], 0.5)]);
  });
}

/** What the tree shows, front first, as every design tool lists its layers. */
const siblings = (p: Puppet, parent?: string) => p.parts.filter((x) => x.parent === parent).map((x, i) => ({ x, i })).sort((a, b) => (b.x.z ?? 0) - (a.x.z ?? 0) || b.i - a.i).map((k) => k.x);

function Swatch({ part }: { part: Part }) {
  const { doc } = usePuppet();
  if (part.pin) return <PinIcon size={14} />;
  if (!part.shape) return <Icon name="group" size={14} />;
  if (part.shape.kind === 'hose') return <ShapeIcon kind="hose" size={16} />;
  const d = shapePath(part.shape), b = pathBounds(d), q = doc.parts.find((x) => x.id === part.id), col = (c?: number[]) => { const v = c && doc.cols[c[0]]; return typeof v === 'string' ? v : v?.s?.[0] ?? 'none'; };
  if (!b) return null;
  const s = Math.max(b.x1 - b.x0, b.y1 - b.y0, 1) + (part.line?.width ?? 0);
  return <svg width={16} height={16} viewBox={`${(b.x0 + b.x1 - s) / 2} ${(b.y0 + b.y1 - s) / 2} ${s} ${s}`} aria-hidden><path d={d} fill={q?.f ? col(q.f) : 'none'} stroke={q?.l ? col(q.l) : 'none'} strokeWidth={q?.lw} strokeLinecap="round" /></svg>;
}

function Row({ part, depth, drop, setDrop }: { part: Part; depth: number; drop: { id: string; where: 'in' | 'over' | 'below' } | null; setDrop: (d: { id: string; where: 'in' | 'over' | 'below' } | null) => void }) {
  const { puppet } = usePuppet(), sel = useStudio((s) => s.sel), page = useStudio((s) => s.page), [open, setOpen] = useState(depth < 3), [name, setName] = useState<string | null>(null);
  const kids = siblings(puppet, part.id), on = sel.some((id) => baseOf(puppet, id)?.part.id === part.id), rules = Object.keys(RULES).filter((k) => getKey(part, k) !== null);
  const inside = !open && under(puppet, part.id).some((u) => sel.some((id) => baseOf(puppet, id)?.part.id === u.id));
  const rename = () => { if (name !== null) { const to = edit((p) => renamePart(p, part.id, name)); select([to]); } setName(null); };
  return <>
    <div className="px-row" role="treeitem" aria-selected={on} aria-expanded={kids.length ? open : undefined} data-on={on || undefined} data-in={inside || undefined} data-off={part.hidden || undefined} data-drop={drop?.id === part.id ? drop.where : undefined} style={{ paddingLeft: 4 + depth * 13 }}
      draggable={name === null} onDragStart={(e) => { e.dataTransfer.setData('text/px-part', part.id); e.dataTransfer.effectAllowed = 'move'; }}
      onDragOver={(e) => { if (!e.dataTransfer.types.includes('text/px-part')) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height; setDrop({ id: part.id, where: y < 0.28 ? 'over' : y > 0.72 && !(open && kids.length) ? 'below' : 'in' }); }}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData('text/px-part'), w = drop?.where ?? 'in'; setDrop(null); if (id && id !== part.id && !under(puppet, id).some((u) => u.id === part.id)) { dropPart(id, w === 'in' ? { parent: part.id } : { parent: part.parent, [w === 'over' ? 'after' : 'before']: part.id }); if (w === 'in') setOpen(true); } }}
      onDragEnd={() => setDrop(null)}
      onClick={(e) => select(e.shiftKey || e.metaKey ? (on ? sel.filter((id) => baseOf(puppet, id)?.part.id !== part.id) : [...sel, part.id]) : [part.id])} onDoubleClick={() => setName(part.id)}>
      <button className="px-twirl" data-open={open || undefined} style={{ visibility: kids.length ? undefined : 'hidden' }} title={open ? 'Fold' : 'Unfold'} aria-label={open ? 'Fold' : 'Unfold'} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>▸</button>
      <span className="px-ico"><Swatch part={part} /></span>
      {name === null ? <span className="px-name">{part.id}</span> : <input autoFocus className="txt px-rename" value={name} aria-label="Name" onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setName(null); }} onClick={(e) => e.stopPropagation()} />}
      {part.twin && <span className="px-tag" title={`The same on the other side: ${part.twin}`}>⇋</span>}
      {(part.mask || part.cut) && <span className="px-tag" title={part.mask ? `Shows only inside ${part.mask === '^' ? part.parent : part.mask}` : `Shows only outside ${part.cut === '^' ? part.parent : part.cut}`}>◐</span>}
      {page === 'rig' && rules.length > 0 && <span className="px-rules" title={rules.map((k) => RULES[k].label).join(', ')}>{rules.slice(0, 4).map((k) => <i key={k} data-rule={k} />)}</span>}
      <button className="px-eye" title={part.hidden ? 'Show' : 'Hide'} aria-label={part.hidden ? 'Show' : 'Hide'} onClick={(e) => { e.stopPropagation(); edit((p) => { const x = partOf(p, part.id)!; if (x.hidden) delete x.hidden; else x.hidden = true; }); }}><Icon name={part.hidden ? 'eyeOff' : 'eye'} size={13} /></button>
    </div>
    {open && kids.map((k) => <Row key={k.id} part={k} depth={depth + 1} drop={drop} setDrop={setDrop} />)}
  </>;
}

export function Left() {
  const { puppet } = usePuppet(), [tab, setTab] = useState<'layers' | 'library'>(puppet.parts.length ? 'layers' : 'library'), sel = useStudio((s) => s.sel), [drop, setDrop] = useState<{ id: string; where: 'in' | 'over' | 'below' } | null>(null);
  const first = baseOf(puppet, sel[0])?.part;
  const wrap = () => { const ids = [...new Set(sel.map((id) => baseOf(puppet, id)?.part.id).filter((x): x is string => !!x))]; if (!ids.length) return; const top = partOf(puppet, ids[0])!; const g = edit((p) => { const id = addLines(p, 'group group', top.parent)[0]; movePart(p, id, { parent: top.parent, after: top.id }, [...top.at]); return id; }); ids.forEach((id) => dropPart(id, { parent: g })); select([g]); };
  return (
    <div className="px-side">
      <div className="px-tabs" role="tablist">
        {(['layers', 'library'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} data-tour={`px-${t}`} title={t === 'layers' ? 'What it is made of, and what is attached to what' : 'Shapes, ready-made parts and whole characters'} onClick={() => setTab(t)}>{t === 'layers' ? 'Layers' : 'Library'}</button>)}
      </div>
      {tab === 'layers' ? <>
        <div className="px-scroll" role="tree" aria-label="Layers" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData('text/px-part'); setDrop(null); if (id) dropPart(id, {}); }} onClick={(e) => { if (e.target === e.currentTarget) select([]); }}>
          {siblings(puppet).map((x) => <Row key={x.id} part={x} depth={0} drop={drop} setDrop={setDrop} />)}
          {!puppet.parts.length && <p className="px-empty">Nothing here yet. Draw a shape on the stage, or take one from the Library.</p>}
        </div>
        <div className="px-foot">
          <button className="px-mini" title="Put what is selected in a group: a joint of its own (⌘G)" data-act="group" disabled={!first} onClick={wrap}><Icon name="group" size={14} /></button>
          <button className="px-mini" title="The same again (⌘D)" aria-label="Duplicate" disabled={!first} onClick={() => select([edit((p) => duplicatePart(p, first!.id))])}><Icon name="copy" size={14} /></button>
          <button className="px-mini" title="In front of its neighbour ( ] )" aria-label="Forward" disabled={!first} onClick={() => order(1)}><Icon name="up" size={14} /></button>
          <button className="px-mini" title="Behind its neighbour ( [ )" aria-label="Backward" disabled={!first} onClick={() => order(-1)}><Icon name="down" size={14} /></button>
          <span className="spacer" />
          <button className="px-mini" title="Delete (⌫)" aria-label="Delete" disabled={!first} onClick={remove}><Icon name="trash" size={14} /></button>
        </div>
      </> : <Library />}
    </div>
  );
}

/** in front of or behind the part next to it; past its parent once it is at the end */
/** one step forward or back among its neighbours, or `far`: in front of them all, or behind them and what it is on */
export function order(way: 1 | -1, far = false) {
  const p = current(), x = baseOf(p, useStudio.getState().sel[0])?.part;
  if (!x) return;
  const all = siblings(p, x.parent), i = all.indexOf(x), next = all[i - way], end = way > 0 ? all[0] : all.at(-1)!;
  if (far) { edit((q) => { if (end !== x) movePart(q, x.id, { parent: x.parent, [way > 0 ? 'after' : 'before']: end.id }); const y = partOf(q, x.id)!; if (way < 0 && y.parent) y.z = -1; else delete y.z; }); return; }
  if (next) edit((q) => movePart(q, x.id, { parent: x.parent, [way > 0 ? 'after' : 'before']: next.id }));
  else if (way < 0 && (x.z ?? 0) >= 0 && x.parent) edit((q) => { partOf(q, x.id)!.z = -1; });
  else if (way > 0 && (x.z ?? 0) < 0) edit((q) => { delete partOf(q, x.id)!.z; });
}
export function remove() {
  const p = current(), ids = [...new Set(useStudio.getState().sel.map((id) => baseOf(p, id)?.part.id).filter((x): x is string => !!x))];
  if (ids.length) edit((q) => ids.forEach((id) => partOf(q, id) && removePart(q, id)));
  select([]);
}

const KIT_LOOKS = Object.entries(KITS).map(([id, k]) => ({ id, help: k.help, text: `puppet k 200 bg=none\nface group\n  use ${id}${'y' in k.with ? ' y=0' : ''}${id === 'shut' ? '\npose p shut*.o=1\nstate a pose=p' : ''}` }));

function Library() {
  const { puppet } = usePuppet(), sel = useStudio((s) => s.sel), base = baseOf(puppet, sel[0]), onto = base && !base.mirrored ? faceOf(puppet, base.part.id) : undefined, file = useRef<HTMLInputElement>(null), [note, setNote] = useState('');
  const took = (ids: string[] | null) => { if (ids?.length) { select([ids[0]]); setNote(''); } else setNote('There was no shape in that file to use.'); };
  const setPuppet = useEditor((s) => s.setPuppet);
  return (
    <div className="px-scroll px-lib">
      <p className="px-note">{onto ? <>Goes on <b>{onto}</b>, and moves with it.</> : 'Pick a layer first to attach what you add to it.'}</p>
      <h4>Shapes</h4>
      <div className="px-grid px-grid-s">{DRAWN.map((k) => <button key={k} title={`Draw one on the stage: ${k}`} onClick={() => ui({ tool: k, page: 'draw', live: false })}><ShapeIcon kind={k} size={22} /></button>)}</div>
      <h4>Ready-made parts</h4>
      <div className="px-grid">{KIT_LOOKS.map((k) => <button key={k.id} title={k.help} onClick={() => took(edit((p) => addLines(p, kitLine(p, k.id, onto), onto)))}><Picture text={k.text} size={64} crop ms={40} /><span>{k.id}</span></button>)}</div>
      <h4>Your drawing</h4>
      <button className="btn tonal sm" data-act="svg" title="From Figma, Affinity or Illustrator: each named layer becomes a part, each group a joint" onClick={() => file.current?.click()}><Icon name="upload" size={14} />Import an SVG</button>
      <input ref={file} type="file" accept=".svg,image/svg+xml" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then((t) => took(edit((p) => addSvg(p, t, onto)))); }} />
      {note && <p className="px-note" role="alert">{note}</p>}
      <h4>Examples</h4>
      <div className="px-grid">{CHARACTERS.map((c) => <button key={c.id} title={`${c.tagline} Replaces what is here; undo brings it back.`} onClick={() => { setPuppet(c.text); ui({ sel: [], on: null, at: 0, pick: null, zoom: null, pan: [0, 0] }); }}><Picture text={c.text} size={64} /><span>{c.name}</span></button>)}</div>
    </div>
  );
}

