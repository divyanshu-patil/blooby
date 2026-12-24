import { useRef, useState } from 'react';
import { useDismiss } from './bits';
import { useEditor } from '../core/store';
import { bakeLottie } from '../export/lottie';
import { buildDotLottie } from '../export/dotlottie';
import { COMPONENTS } from '../engine/components';
import { buildRuntimePack } from '../export/runtime';
import { validateMachine } from '../core/stateMachine';
import { download, exportGif, exportPng, exportVideo, videoMime } from '../export/raster';
import { useStageBg } from './stageBg';
import { ensureFonts, missingFonts } from '../core/fonts';
import { compOf } from '../core/comp';

/**
 * Every export draws text from its font's outlines, so the faces must be here first —
 * an export never quietly depends on a font the player would have to fetch. What could
 * not be loaded is said, by name.
 */
async function withFonts(project: Parameters<typeof ensureFonts>[0]): Promise<string> {
  await ensureFonts(project);
  const missing = missingFonts(project);
  return missing.length ? `could not load ${missing.join(', ')} — that text goes out in a fallback font` : '';
}

export function ExportBar() {
  const project = useEditor((s) => s.project);
  const [busy, setBusy] = useState<{ what: string; p: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDetailsElement>(null);
  useDismiss(exportOpen, () => setExportOpen(false), [exportRef]);
  const [stageBg] = useStageBg();
  const [bg, setBg] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const mime = videoMime();

  const base = project.name.replace(/\s+/g, '-').toLowerCase() || 'mascot';
  // the stage's own backdrop, so the file matches the preview; 'transparent' has none
  const background = bg && stageBg !== 'transparent' ? stageBg : null;

  const run = async (what: string, fn: (p: (n: number) => void) => Promise<void>) => {
    setBusy({ what, p: 0 });
    setNote(null);
    try { await fn((p) => setBusy({ what, p })); }
    catch (e) { setNote(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  const lottieJson = async () => {
    await withFonts(project);
    const baked = bakeLottie(project, { background, name: project.name });
    download(new Blob([JSON.stringify(baked.json)], { type: 'application/json' }), `${base}.json`);
    // Say what it cost and why, before the file size is a surprise. A morphing outline
    // or an emitter's artwork has no Lottie primitive, so its geometry is written as
    // vertices on every frame — correct, and much heavier than a circle with an
    // animated transform.
    const bakedNames = [...new Set(baked.baked)];
    setNote([
      `${baked.frames} frames → ${baked.keyframeCount} keyframes`,
      bakedNames.length
        ? `shapes baked to per-frame outlines (${bakedNames.slice(0, 4).join(', ')}${bakedNames.length > 4 ? `, +${bakedNames.length - 4}` : ''}) — accurate, but a much larger file than plain shapes`
        : '',
      baked.skipped.length
        ? `no Lottie equivalent, use GIF/MP4 for these: ${[...new Set(baked.skipped)].join(', ')}`
        : '',
      ...baked.warnings,
    ].filter(Boolean).join(' · '));
  };

  // §16: a machine with a broken transition or a mistyped condition loads and then
  // silently never transitions, which is the worst possible time to find out. Both
  // state-machine exports are blocked until it is right, and the reason is on the button.
  const errors = validateMachine(project).filter((i) => i.level === 'error');
  const blocked = errors.length ? `${errors.length} state-machine error${errors.length === 1 ? '' : 's'} — ${errors[0].message}` : null;

  const dotLottie = async () => {
    const fonts = await withFonts(project);
    const { blob, animations, machine } = await buildDotLottie(project, { background });
    download(blob, `${base}.lottie`);
    const edges = machine.json.states.reduce((n, st) => n + st.transitions.length, 0);
    setNote([`${animations.length} animation${animations.length === 1 ? '' : 's'} · ${machine.json.inputs.length} inputs · ${edges} transitions · state machine "${machine.id}"`, fonts].filter(Boolean).join(' · '));
  };

  const runtimePack = () => run('React Native pack', async () => {
    const fonts = await withFonts(project);
    const { blob } = await buildRuntimePack(project, { background });
    download(blob, `${base}-mascot.zip`);
    setNote(['.lottie + Mascot.tsx + blooby.machine.json + README — drop the folder into your app.', fonts].filter(Boolean).join(' · '));
  });
  /** a raster export, with the faces loaded first so the letters are the real ones */
  const raster = (what: string, fn: (p: (n: number) => void) => Promise<void>) => run(what, async (p) => {
    const fonts = await withFonts(project);
    await fn(p);
    if (fonts) setNote(fonts);
  });
  const width = compOf(project).width;

  return (
    <>
      <details className="export" ref={exportRef} open={exportOpen} onToggle={(e) => setExportOpen(e.currentTarget.open)}>
        <summary className="btn primary" style={{ listStyle: 'none' }}>Export ▾</summary>
        <div className="export-pop panel">
          <div className="panel-body">
            <div className="row">
              <span className="prop-label" style={{ flex: 1 }}>Backdrop</span>
              <button className="btn sm" aria-pressed={!!background} disabled={stageBg === 'transparent'}
                title={stageBg === 'transparent' ? 'The preview backdrop is transparent' : `Preview backdrop ${stageBg}`}
                onClick={() => setBg(!bg)}>
                {background ?? 'Transparent'}
              </button>
            </div>
            <div className="row">
              <span className="prop-label" style={{ flex: 1 }}>Size</span>
              <div className="seg">
                {[0.5, 1, 2].map((s) => (
                  <button key={s} aria-pressed={scale === s} onClick={() => setScale(s)}>{Math.round(width * s)}px</button>
                ))}
              </div>
            </div>
            <div className="divider" />
            <button className="btn" onClick={lottieJson}>Lottie JSON</button>
            <button className="btn" onClick={dotLottie} disabled={!!blocked} title={blocked ?? 'Animations + the state machine'}>
              .lottie {project.timelines.length > 1 ? `· ${project.timelines.length} states` : ''}
            </button>
            {COMPONENTS && <button className="btn" onClick={runtimePack} disabled={!!blocked || !!busy}
              title={blocked ?? 'The .lottie plus a generated <Mascot> for @lottiefiles/dotlottie-react-native'}>
              React Native pack
            </button>}
            {blocked && <p className="hint" style={{ color: 'var(--hot)' }}>{blocked}</p>}
            <button className="btn" disabled={!!busy}
              onClick={() => raster('GIF', async (p) => download(await exportGif(project, { fps: Math.min(project.fps, 25), scale, background }, p), `${base}.gif`))}>
              Animated GIF
            </button>
            <button className="btn" disabled={!!busy || !mime}
              title={mime ? `Records as ${mime}` : 'This browser cannot record canvas video'}
              onClick={() => raster('Video', async (p) => {
                const { blob, ext } = await exportVideo(project, { fps: project.fps, scale, background }, p);
                download(blob, `${base}.${ext}`);
              })}>
              {mime?.startsWith('video/mp4') ? 'MP4 video' : 'WebM video'}
            </button>
            <button className="btn" disabled={!!busy}
              onClick={() => { const playhead = useEditor.getState().playhead; raster('PNG', async () => download(await exportPng(project, playhead, scale * 2, background), `${base}-${Math.round(playhead)}ms.png`)); }}>
              PNG of this frame
            </button>
            {note && <p className="hint">{note}</p>}
            {!mime && <p className="hint">Video recording is unavailable here — GIF and Lottie still work.</p>}
          </div>
        </div>
      </details>
      {busy && (
        <div className="toast" role="status">
          Rendering {busy.what}
          <span className="bar"><i style={{ width: `${Math.round(busy.p * 100)}%` }} /></span>
          {Math.round(busy.p * 100)}%
        </div>
      )}
    </>
  );
}
