import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ensureFonts } from '../../core/fonts';
import { useEditor } from '../../core/store';
import { WhatsNewButton } from '../../kit/WhatsNew';
import { useDocs } from '../../kit/Docs';
import { TourMenu } from '../../kit/TourMenu';
import { Icon } from '../../ui/bits';
import { MoreMenu } from '../../ui/MoreMenu';
import { Split } from '../../ui/Resizable';
import { Tooltips } from '../../ui/Tooltips';
import type { Project } from '../../core/types';
import { baseOf, duplicatePart, moveKeys, pasteKeys, removeKeys, shiftWeights } from '../edit';
import { film } from '../frames';
import { Deliver } from './Deliver';
import { Inspector } from './Inspector';
import { Left, order, remove } from './Left';
import { current, edit, goTo, select, targetOf, ui, usePuppet, useStudio, type Page, type Tool } from './state';
import { Inputs, StateGraph, StatePanel } from './States';
import { Timeline } from './Timeline';
import { Viewer } from './Viewer';
import { startTourWhenReady } from '../../kit/tour';
import { FIRST_CHARACTER, STUDIO_TOURS } from './tours';
import './studio.css';

/**
 * The character Studio: one character made of layers with rules, on pages you go through from left
 * to right — draw it, rig it, animate it, wire its states, deliver it — as in DaVinci Resolve.
 *
 * It edits `project.puppet`, the same text a .bloobypuppet file holds, through the editor's own store: so
 * undo, autosave, sharing and AI apps work on it as they do on any project.
 */

const PAGES: { id: Page; name: string; icon: ReactNode; title: string }[] = [
  { id: 'draw', name: 'Draw', title: 'Shapes, paint, masks (⌘1)', icon: <Icon name="pen" size={17} /> },
  { id: 'rig', name: 'Rig', title: 'Joints, and the rule each part moves by (⌘2)', icon: <Icon name="points" size={17} /> },
  { id: 'animate', name: 'Animate', title: 'Clips and poses, keys and curves (⌘3)', icon: <Icon name="curve" size={17} /> },
  { id: 'states', name: 'States', title: 'Inputs, and what takes it from one state to another (⌘4)', icon: <Icon name="flow" size={17} /> },
  { id: 'deliver', name: 'Deliver', title: 'Into an app, a film or a file (⌘5)', icon: <Icon name="upload" size={17} /> },
];
let copied: { target: string; prop: string; t: number; v: number | string; ease?: string }[] = [];

/** the page of the docs about each page here */
const ABOUT: Record<Page, string> = { draw: 'tutorial-draw', rig: 'tutorial-rig', animate: 'tutorial-animate', states: 'tutorial-states', deliver: 'app' };

export default function Studio({ cloudBar, onSave, saveLabel, docs: base }: { cloudBar?: ReactNode; onSave?: (project: Project) => void; saveLabel?: string; docs?: string }) {
  const project = useEditor((s) => s.project), { puppet, problems } = usePuppet(), page = useStudio((s) => s.page), playing = useStudio((s) => s.playing), commit = useEditor((s) => s.commit), history = useEditor(), file = useRef<HTMLInputElement>(null), [warn, setWarn] = useState(true);
  const docs = useDocs(base, ABOUT[page]);
  // its words are drawn from their typeface's own outlines
  const said = useEditor((s) => s.project.puppet);
  useEffect(() => { void ensureFonts(useEditor.getState().project); }, [said]);
  // a different project, a clean slate
  useEffect(() => { ui({ page: 'draw', sel: [], on: null, at: 0, turns: 0, playing: false, keys: [], live: false, pick: null, zoom: null, pan: [0, 0], tool: 'select', points: false, variant: null }); if (!current().parts.length) startTourWhenReady(FIRST_CHARACTER.key, FIRST_CHARACTER.steps); }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now(), held = 0;
    const tick = (now: number) => {
      const s = useStudio.getState(), p = current(), on = targetOf(p, s.on), clip = on?.kind === 'clip' ? p.clips.find((c) => c.name === on.name) : undefined;
      if (!clip) return ui({ playing: false });
      const dt = Math.min(80, now - last); last = now;
      const t = s.at + dt;
      if (t < clip.ms) ui({ at: t });
      else if (clip.loop) ui({ at: t % clip.ms, turns: s.turns + 1 });
      else if ((held += dt) > 450) { held = 0; ui({ at: 0, turns: 0 }); } else ui({ at: clip.ms });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && (el as HTMLInputElement).type !== 'range' && (el as HTMLInputElement).type !== 'checkbox') return;
      const s = useStudio.getState(), p = current(), on = targetOf(p, s.on), clip = on?.kind === 'clip' ? p.clips.find((c) => c.name === on.name) : undefined, base = baseOf(p, s.sel[0])?.part, eat = () => e.preventDefault();
      if (mod && k === 'z') { eat(); const ed = useEditor.getState(); if (e.shiftKey) ed.redo(); else ed.undo(); return; }
      if (mod && k === 'y') { eat(); useEditor.getState().redo(); return; }
      if (mod && /^[1-5]$/.test(k)) { eat(); goTo(PAGES[+k - 1].id); return; }
      if (mod && k === 'g' && base) { eat(); document.querySelector<HTMLButtonElement>('[data-act="group"]')?.click(); return; }
      if (mod && k === 'a' && (s.page === 'draw' || s.page === 'rig')) { eat(); select(p.parts.filter((x) => !x.parent).map((x) => x.id)); return; }
      if (mod && k === 'd' && base) { eat(); select([edit((q) => duplicatePart(q, base.id))]); return; }
      if (s.page === 'animate' && clip) {
        if (mod && k === 'c' && s.keys.length) { const first = Math.min(...s.keys.map((r) => r.t)); copied = clip.tracks.flatMap((t) => t.keys.filter((q) => s.keys.some((r) => r.target === t.target && r.prop === t.prop && r.t === q.t)).map((q) => ({ target: t.target, prop: t.prop, t: q.t - first, v: q.v, ease: q.ease }))); eat(); return; }
        if (mod && k === 'v' && copied.length) {
          eat();
          // keys of one part go to the part that is picked: the other foot, half a step later
          const from = [...new Set(copied.map((c) => c.target))], to = from.length === 1 && s.sel[0] && !p.parts.find((x) => x.id === s.sel[0])?.pin ? s.sel[0] : null;
          ui({ keys: edit((q) => pasteKeys(q, clip.name, copied.map((c) => (to ? { ...c, target: to } : c)), Math.round(s.at))) }); return;
        }
        if (mod && k === 'a') { eat(); ui({ keys: clip.tracks.flatMap((t) => t.keys.map((q) => ({ target: t.target, prop: t.prop, t: q.t }))) }); return; }
        if ((k === 'backspace' || k === 'delete') && s.keys.length) { eat(); edit((q) => removeKeys(q, clip.name, s.keys)); ui({ keys: [] }); return; }
        if (k === ' ') { eat(); ui({ playing: !s.playing, live: false }); return; }
        if (k === 'home') return ui({ at: 0, turns: 0 });
        if (k === 'end') return ui({ at: clip.ms, turns: 0 });
        if (k === 'g' && !mod) return ui({ graph: !s.graph });
        if (k === 'arrowleft' || k === 'arrowright') { eat(); const by = (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 100 : 10); if (e.altKey && s.keys.length) ui({ keys: edit((q) => moveKeys(q, clip.name, s.keys, by), 'nudge') }); else ui({ at: Math.max(0, Math.min(clip.ms, Math.round((s.at + by) / 10) * 10)), playing: false, turns: 0 }); return; }
        if (k === 'j' || k === 'k') { const all = [...new Set(clip.tracks.flatMap((t) => t.keys.map((q) => q.t)))].sort((a, b) => a - b), next = k === 'k' ? all.find((t) => t > s.at + 1) : all.reverse().find((t) => t < s.at - 1); if (next !== undefined) ui({ at: next, playing: false, turns: 0 }); return; }
      }
      if (mod || e.altKey) return;
      if (k === 'l' && s.page !== 'states' && s.page !== 'deliver') return ui({ live: !s.live, playing: false });
      if (k === '0') return ui({ zoom: null, pan: [0, 0] });
      if (k === 'escape') { if (s.points) return ui({ points: false, node: null });
        if (s.weights) return ui({ weights: false, pts: [] });
        // the pen is lifted first: the next bone starts somewhere else. Then the tool is put down
        if (s.tool === 'bone' && base?.bone) { let x = base; for (let up = p.parts.find((q) => q.id === x.parent); x.bone && up; up = p.parts.find((q) => q.id === x.parent)) x = up; return select(x.bone ? [] : [x.id]); } if (s.tool !== 'select') return ui({ tool: 'select' }); return ui({ sel: base?.parent && s.sel.length ? [base.parent] : [], points: false, node: null, variant: null }); }
      if (s.page === 'draw' || s.page === 'rig') {
        const tool = ({ v: 'select', h: 'hand', p: 'pen', r: 'rect', o: 'ellipse', n: 'pin', b: 'bone' } as Record<string, Tool>)[k];
        if (tool) return ui({ tool, points: false, page: tool === 'bone' ? 'rig' : ['select', 'hand', 'pin'].includes(tool) ? s.page : 'draw', live: false, weights: false, pts: [] });
        if (k === ']') return order(1);
        if (k === '[') return order(-1);
        if (k === '}' || k === '{') return order(k === '}' ? 1 : -1, true);
        if (k === 'enter' && base?.shape?.kind === 'pen') return ui({ points: true, page: 'draw' });
        if (k === 'backspace' || k === 'delete') {
          eat();
          if (s.points && base) { const i = s.node, sh = s.variant ? base.variants?.[s.variant] : base.shape; if (i !== null && sh?.nodes && sh.nodes.length > 2) { edit((q) => { const x = q.parts.find((y) => y.id === base.id)!; if (!s.variant) shiftWeights(x, i, -1); (s.variant ? x.variants![s.variant] : x.shape!).nodes!.splice(i, 1); }); ui({ node: null }); } return; }
          return remove();
        }
        if (k.startsWith('arrow') && base) { eat(); const by = e.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -by : k === 'arrowright' ? by : 0, dy = k === 'arrowup' ? -by : k === 'arrowdown' ? by : 0; edit((q) => { for (const id of new Set(s.sel.map((z) => baseOf(q, z)?.part.id))) { const x = q.parts.find((y) => y.id === id); if (x) x.at = [x.at[0] + dx, x.at[1] + dy]; } }, 'nudge'); }
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // an SVG pasted anywhere becomes parts, as it becomes a layer in the other editor
  const open = async (f: File) => {
    const text = await f.text();
    if (/\.json$/i.test(f.name)) { try { useEditor.getState().loadProject(JSON.parse(text) as Project); } catch { alert('That file is not a blooby project.'); } return; }
    if (film(text).puppet.parts.length) { useEditor.getState().setPuppet(text); ui({ sel: [], on: null }); } else alert('There is no character in that file.');
  };
  const bottom = page === 'animate' ? <Timeline /> : page === 'states' ? <StateGraph /> : null, center = <Viewer />;
  return (
    <div className="app px" data-page={page}>
      <header className="topbar">
        <span className="wordmark" aria-label="blooby"><span className="dot" /><span className="wordmark-word">blooby</span></span>
        <input className="proj-name" value={project.name} aria-label="Project name" title="Rename the project" onChange={(e) => commit((p) => { p.name = e.target.value; }, 'projname')} />
        {cloudBar}
        <span className="topbar-group" role="group" aria-label="History"><button className="btn ghost icon" onClick={history.undo} title="Undo (⌘Z)" aria-label="Undo"><Icon name="undo" size={17} /></button><button className="btn ghost icon" onClick={history.redo} title="Redo (⇧⌘Z)" aria-label="Redo"><Icon name="redo" size={17} /></button></span>
        <span className="spacer" />
        <span className="px-note">{puppet.size[0]} × {puppet.size[1]} · {puppet.parts.length} parts</span>
        {docs.button}
        <WhatsNewButton surface="editor" />
        <TourMenu tours={STUDIO_TOURS} label="Show me around" />
        <MoreMenu head={`${puppet.parts.length} parts · ${puppet.clips.length} clips · ${puppet.layers.reduce((n, l) => n + l.states.length, 0)} states`} items={[
          { icon: 'folder', label: 'Open a file…', hint: 'A .bloobypuppet character, or a .blooby.json project', onSelect: () => file.current?.click() },
          ...(onSave ? [{ icon: 'cloud' as const, label: saveLabel ?? 'Save to cloud', onSelect: () => onSave(project) }] : []),
          { icon: 'mascot', label: 'Back to a flat mascot', hint: 'Opens the other editor. Undo brings this character back', onSelect: () => useEditor.getState().setPuppet(null) },
        ]} />
        <input ref={file} type="file" accept=".bloobypuppet,.json,.txt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ''; }} />
      </header>
      {problems.length > 0 && warn && <div className="px-warn" role="alert"><b>{problems.length === 1 ? 'One line' : `${problems.length} lines`} could not be read:</b> {problems.slice(0, 2).map((q) => `${q.line ? `line ${q.line}, ` : ''}${q.message}`).join(' · ')}<span className="spacer" /><button className="px-mini" title="Hide this" aria-label="Hide" onClick={() => setWarn(false)}><Icon name="close" size={12} /></button></div>}
      <div className="px-body">
        <Split direction="row" storageKey="px-main" flexIndex={page === 'deliver' ? 0 : 1} panes={[
          ...(page === 'deliver' ? [] : [{ min: 190, max: 420, default: 236, scroll: false, content: page === 'states' ? <Inputs /> : <Left /> }]),
          { min: 320, scroll: false, content: bottom ? <Split direction="column" storageKey={`px-${page}`} flexIndex={0} panes={[{ scroll: false, content: center }, { min: 130, max: 640, scroll: false, default: Math.round(Math.min(340, window.innerHeight * 0.36)), content: bottom }]} /> : center },
          { min: 230, max: 480, default: page === 'deliver' ? 360 : 288, scroll: false, content: page === 'states' ? <StatePanel /> : page === 'deliver' ? <Deliver /> : <Inspector /> },
        ]} />
        {docs.dock}
      </div>
      <nav className="px-pages" aria-label="Pages" data-tour="px-pages">{PAGES.map((q) => <button key={q.id} aria-current={page === q.id ? 'page' : undefined} title={q.title} data-tour={`px-page-${q.id}`} onClick={() => goTo(q.id)}>{q.icon}<span>{q.name}</span></button>)}</nav>
      <Tooltips />
    </div>
  );
}
