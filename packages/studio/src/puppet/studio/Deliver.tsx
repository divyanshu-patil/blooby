import { useEffect, useMemo, useState } from 'react';
import { useEditor } from '../../core/store';
import { download, exportGif, exportPng, exportVideo } from '../../export/raster';
import { frameSvg } from '../../export/frame';
import { Icon } from '../../ui/bits';
import { POINTER, print, type Input, type Puppet } from '../doc';
import { COMPONENTS } from '../../engine/components';
import { toBlooby, toPage, toReact, toReactNative, toWeb, type PuppetFile } from '../export';
import { lengthOf } from '../frames';
import { toDotLottie, toLottie } from '../lottie';
import { Num, Pick, Section } from './controls';
import { PointerSection } from './Inspector';
import { usePuppet } from './state';

/** starts in that state and stays there: what a picture or a film of it needs */
export const only = (p: Puppet, state: string): Puppet => ({ ...p, layers: p.layers.map((l) => { const s = l.states.find((x) => x.name === state); return s ? { ...l, states: [s, ...l.states.filter((x) => x !== s)], moves: [] } : l; }) });
const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

/** what to paste needs only the file's name */
type Named = { filename: string };
const CODE: { id: string; name: string; about: string; make: (p: Puppet) => PuppetFile; use: (p: Puppet, f: Named) => string }[] = [
  ...(!COMPONENTS ? [] : [{ id: 'react-native', name: 'React Native', about: 'Alive, on the UI thread. Needs react-native-svg and Reanimated', make: toReactNative, use: (p: Puppet, f: Named) => component(p, f) },
  { id: 'react', name: 'React', about: 'Alive, with its inputs as props. Nothing to install', make: toReact, use: (p: Puppet, f: Named) => component(p, f) }]),
  { id: 'web', name: 'JavaScript', about: 'Alive in any page. One file, no dependencies', make: toWeb, use: (p, f) => script(p, f) },
  { id: 'html', name: 'Web page', about: 'Opens by itself, with a button for everything it does', make: toPage, use: () => '' },
  { id: 'lottie', name: 'Lottie', about: 'One state, played as it is: no gaze, taps or inputs', make: (p) => toLottie(p, {}), use: () => '' },
];
const value = (i: Input) => (i.type === 'choice' ? `'${i.options.at(-1)}'` : i.type === 'boolean' ? 'true' : i.type === 'number' ? String(i.max) : '[1, 0]');
/** What to paste, with all of it that can be said from code: the pointer, its inputs, its states. */
const mind = (p: Puppet) => { const m = { ...POINTER, ...p.pointer }; return `{ follow: ${m.follow}, touch: ${m.touch}, sensitivity: ${m.sensitivity}, amount: ${m.amount}, smooth: ${m.smooth ?? 0.5}, near: ${m.near} }`; };
const own = (p: Puppet) => p.inputs.filter((i) => i.name !== 'look' && i.name !== 'turn'), stateOf = (p: Puppet) => p.layers[0]?.states.at(-1)?.name;
const script = (p: Puppet, f: Named) => [`import mascot from './${f.filename}';`, `const m = mascot(document.querySelector('#here'));`, '', '// the mouse, or a finger', 'm.pointer(false);              // take no notice of it', `m.pointer(${mind(p)});`, `m.set('look', [1, 0]);         // look somewhere yourself, -1 to 1`, ...(own(p).length ? ['', '// what it reacts to', ...own(p).map((i) => (i.type === 'trigger' ? `m.set('${i.name}');` : `m.set('${i.name}', ${value(i)});`))] : []), ...(stateOf(p) ? [`m.go('${stateOf(p)}');`] : [])].join('\n');
const component = (p: Puppet, f: Named) => {
  const n = f.filename.replace(/\.\w+$/, ''), fire = own(p).find((i) => i.type === 'trigger'), says = own(p).filter((i) => i.type !== 'trigger');
  return [`import { ${n} } from './${n}';`, '', ...(fire ? ['const it = useRef(null);', ''] : []), `<${n}`, ...(fire ? ['  ref={it}'] : []), '  // the mouse or a finger: false takes no notice of it', `  pointer={${mind(p)}}`, ...says.map((i) => `  ${i.name}=${i.type === 'choice' ? `"${i.options.at(-1)}"` : `{${value(i)}}`}`), '/>', '', '// to look somewhere yourself, -1 to 1', `<${n} look={[1, 0]} />`, ...(fire ? ['', `it.current.fire('${fire.name}');`] : []), ...(stateOf(p) ? [`${fire ? '' : '// with a ref: '}it.current.go('${stateOf(p)}');`] : [])].join('\n');
};

const native = (p: Puppet, f: Named) => {
  const fire = own(p).find((i) => i.type === 'trigger'), says = own(p).filter((i) => i.type !== 'trigger'), n = f.filename.replace(/\.\w+$/, '').replace(/\W+(\w)/g, (_, c: string) => c.toUpperCase());
  return [`import { Blooby } from 'blooby-native';`, `import ${n} from './${f.filename}';`, '', '<Blooby', `  source={${n}}`, ...(fire ? ['  ref={it}'] : []), ...(says.length ? [`  inputs={{ ${says.map((i) => `${i.name}: ${value(i)}`).join(', ')} }}`] : []), '  onState={(name) => {}}', '  style={{ width: 240, height: 240 }}', '/>', ...(fire ? ['', `it.current.set('${fire.name}');`] : []), ...(stateOf(p) ? [`${fire ? '' : '// with a ref: '}it.current.go('${stateOf(p)}');`] : [])].join('\n');
};

export function Deliver() {
  const { puppet } = usePuppet(), project = useEditor((s) => s.project), states = puppet.layers.flatMap((l) => l.states.map((s) => s.name)), [state, setState] = useState(states[0] ?? ''), [busy, setBusy] = useState<{ what: string; p: number } | null>(null), [note, setNote] = useState(''), [secs, setSecs] = useState<number | null>(null), [scale, setScale] = useState(2), [bg, setBg] = useState(true), [open, setOpen] = useState(CODE[0].id);
  const files = useMemo(() => CODE.map((c) => { try { return { ...c, file: c.make(c.id === 'lottie' && state ? only(puppet, state) : puppet) }; } catch (e) { return { ...c, file: { filename: '', text: '', warnings: [e instanceof Error ? e.message : String(e)] } }; } }), [puppet, state]);
  const [dot, setDot] = useState<Out>(NONE), [app, setApp] = useState<Out>(NONE);
  useEffect(() => {
    let on = true;
    const show = (set: (f: Out) => void, made: Promise<Out>) => void made.catch((e: Error) => ({ ...NONE, warnings: [e.message] })).then((f) => on && set(f));
    show(setDot, toDotLottie(puppet).then((r) => ({ ...r, text: r.blob }))); show(setApp, toBlooby(puppet).then((r) => ({ ...r, text: new Blob([r.bytes]) })));
    return () => { on = false; };
  }, [puppet]);
  const now = useMemo(() => ({ ...project, puppet: print(state ? only(puppet, state) : puppet) }), [project, puppet, state]), ms = Math.round((secs ?? lengthOf(puppet, { state: state || undefined }) / 1000) * 1000), background = puppet.bg && bg ? puppet.bg : null, base = puppet.name.replace(/\s+/g, '-').toLowerCase();
  const run = async (what: string, fn: (p: (n: number) => void) => Promise<void>) => { setBusy({ what, p: 0 }); setNote(''); try { await fn((p) => setBusy({ what, p })); } catch (e) { setNote(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); } };
  const o = { from: 0, to: ms, scale: scale / 2, background, fps: 60 };
  return <div className="px-side"><div className="px-tabs"><span className="px-title">Deliver</span></div><div className="px-scroll" data-tour="px-deliver">
    <Section title="Alive, in a page" id="alive">{files.filter((f) => f.id !== 'lottie').map((f) => <Card key={f.id} f={f} puppet={puppet} open={open === f.id} toggle={() => setOpen(open === f.id ? '' : f.id)} />)}
      <Card f={{ id: 'dotlottie', name: 'dotLottie', about: 'Its states, inputs and taps, for the player your app may already have', file: dot, use: () => '' }} puppet={puppet} open={false} /></Section>
    <Section title="Alive, in an app" id="app"><Card f={{ id: 'blooby', name: 'React Native and NitroUI', about: 'iOS and Android: drawn by the GPU, with its states, inputs, gaze and taps', file: app, use: native }} puppet={puppet} open={open === 'blooby'} toggle={() => setOpen(open === 'blooby' ? '' : 'blooby')} /></Section>
    <PointerSection />
    <Section title="A film or a picture" id="film">
      {states.length > 0 && <Pick label="Of" title="The state it is in" value={state} options={states} onChange={(v) => { setState(v); setSecs(null); }} />}
      <Num label="Seconds" title="How long the film is" step={0.1} min={0.2} max={20} value={ms / 1000} onChange={setSecs} />
      <Pick label="Size" title="Of its canvas" value={String(scale)} options={[['1', 'Half'], ['2', `${puppet.size[0]} × ${puppet.size[1]}`], ['4', 'Double'], ['6', 'Three times']]} onChange={(v) => setScale(Number(v))} />
      {puppet.bg && <div className="px-f" title="Leave it out for a see-through GIF or PNG"><span>Background</span><input type="checkbox" className="check" aria-label="Background" checked={bg} onChange={(e) => setBg(e.target.checked)} /></div>}
      <div className="px-chips px-big">
        <button disabled={!!busy} title="60 frames a second" onClick={() => void run('Video', async (p) => { const r = await exportVideo(now, { ...o, background: background ?? '#ffffff' }, p); download(r.blob, `${base}-${state}.${r.ext}`); })}>MP4</button>
        <button disabled={!!busy} title="30 frames a second" onClick={() => void run('GIF', async (p) => download(await exportGif(now, { ...o, fps: 30 }, p), `${base}-${state}.gif`))}>GIF</button>
        <button disabled={!!busy} title="Its middle frame" onClick={() => void run('PNG', async () => download(await exportPng(now, ms / 2, scale / 2, background), `${base}-${state}.png`))}>PNG</button>
        <button disabled={!!busy} title="Its middle frame, as a drawing" onClick={() => download(new Blob([frameSvg(now, ms / 2, background)], { type: 'image/svg+xml' }), `${base}-${state}.svg`)}>SVG</button>
      </div>
      <Card f={files.find((f) => f.id === 'lottie')!} puppet={puppet} open={false} />
      {busy && <p className="px-note" role="status">{busy.what}… {Math.round(busy.p * 100)}%</p>}{note && <p className="px-note" role="alert">{note}</p>}
    </Section>
    <Section title="The file itself" id="file"><p className="px-note">What blooby on the command line and AI apps read and write. {kb(new Blob([project.puppet!]).size)}.</p><div className="px-chips"><button title="Open it again here, or with blooby on the command line" onClick={() => download(new Blob([project.puppet!], { type: 'text/plain' }), `${base}.bloobypuppet`)}><Icon name="download" size={13} />{base}.bloobypuppet</button><Copy text={project.puppet!} /></div></Section>
  </div></div>;
}
/** a file to hand over: text, or for a .lottie its bytes */
type Out = Omit<PuppetFile, 'text'> & { text: string | Blob };
const NONE: Out = { filename: '', text: '', warnings: [] };
const Copy = ({ text }: { text: string }) => { const [done, set] = useState(false); return <button title="Copy it" onClick={() => void navigator.clipboard.writeText(text).then(() => { set(true); setTimeout(() => set(false), 1500); })}><Icon name="copy" size={13} />{done ? 'Copied' : 'Copy'}</button>; };
function Card({ f, puppet, open, toggle }: { f: { id: string; name: string; about: string; file: Out; use: (p: Puppet, f: Named) => string }; puppet: Puppet; open: boolean; toggle?: () => void }) {
  const use = f.file.text ? f.use(puppet, f.file) : '';
  return <div className="px-card" data-open={open || undefined}><header><button className="px-cardname" title={use ? 'How to use it' : f.about} onClick={toggle}><b>{f.name}</b><small>{f.about}</small></button><button className="btn tonal sm" disabled={!f.file.text} title={`Download ${f.file.filename}`} onClick={() => download(new Blob([f.file.text], { type: 'text/plain' }), f.file.filename)}><Icon name="download" size={13} />{kb(new Blob([f.file.text]).size)}</button></header>
    {f.file.warnings.map((w) => <p key={w} className="px-note">{w}</p>)}{open && use && <pre>{use}</pre>}</div>;
}
