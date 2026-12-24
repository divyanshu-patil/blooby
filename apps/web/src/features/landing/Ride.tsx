import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CHARACTERS, LiveCharacter, type Mounted } from '@blooby/studio';
import film from '../docs/films/stilt.json';
import { Slide, calm, useInView } from './Cast';

/** Stilt on a road as wide as the page. He is alive, and so are the bones you can see in him: they are read from his player at every frame. */

// the road is the page's own here, so his is left out
const STILT = CHARACTERS.find((c) => c.id === 'stilt')!.text.replaceAll('road.o=.5', 'road.o=0');
/** what passes under him in a second, on his own canvas: the same as `clip road` and `clip rush` in his file */
const pace = (progress: number) => (progress <= 0 || progress >= 100 || calm() ? 0 : 1260 / (progress < 80 ? 1000 : 520));

/** Every bone where it is now, the far limbs behind, and a ring on whatever a limb reaches for. */
function skeleton({ doc, now }: Mounted) {
  const bones = doc.parts.flatMap((p, i) => (p.bone ? [{ m: now.m[i], long: p.bone, far: /B$|Far$/.test(p.id) }] : [])).sort((a, b) => +b.far - +a.far);
  return doc.parts.flatMap((p) => (p.ik ? [now.m[p.ik[0]]] : [])).map((m) => `<circle cx="${m[4]}" cy="${m[5]}" r="19" fill="none" stroke="#ff7a5c" stroke-width="5"/>`).join('') + bones.map(({ m, long, far }) => {
    const at = (x: number, y: number) => `${m[0] * x + m[2] * y + m[4]},${m[1] * x + m[3] * y + m[5]}`;
    return `<g opacity="${far ? 0.5 : 1}"><polygon points="${at(0, 0)} ${at(long * 0.18, 10)} ${at(long, 0)} ${at(long * 0.18, -10)}" fill="#fbbf79" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${m[4]}" cy="${m[5]}" r="7.5" fill="#16172c" stroke="#fff" stroke-width="3.5"/></g>`;
  }).join('');
}

export function Ride() {
  const [ref, seen] = useInView<HTMLElement>(), [met, setMet] = useState(false), [progress, setProgress] = useState(42), [bones, setBones] = useState(false);
  const him = useRef<Mounted | null>(null), drawn = useRef<SVGSVGElement>(null), land = useRef({ gone: 0, v: 0 });
  if (seen && !met) setMet(true);
  useEffect(() => {
    if (!seen) return;
    const [far, near, line] = ref.current!.querySelectorAll<HTMLElement>('.lp-land > *'), l = land.current, go = pace(progress);
    let was = performance.now(), raf = 0;
    const step = (now: number) => {
      const ms = Math.min(50, now - was); was = now;
      l.v += (go - l.v) * Math.min(1, ms / 180); l.gone += l.v * ms * ((him.current?.element.clientHeight ?? 0) / 720);
      far.style.transform = `translateX(${-((l.gone * 0.05) % 1920)}px)`; near.style.transform = `translateX(${-((l.gone * 0.16) % 1920)}px)`; line.style.transform = `translateX(${-(l.gone % 210)}px)`;
      if (drawn.current && him.current) drawn.current.innerHTML = skeleton(him.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [seen, progress, ref]);
  return (
    <section ref={ref} className="lp-ride" data-bones={bones || undefined} aria-label="Stilt, a stork on a bike">
      <div className="lp-land" aria-hidden><i /><i /><i /></div>
      <div className="lp-wrap">
        <div className="lp-ride-copy">
          <h2 className="lp-heading">One thing turns.<br />The rest follow.</h2>
          <p className="lp-lead">Stilt has eleven bones, and two keyframes on the crank make him ride. His feet reach for the pedals, his wings for the bar, and his head stays level. Nobody animated the knee.</p>
          <Slide label="Progress" max={100} value={progress} onSlide={setProgress} />
          <code className="lp-code">{`stilt.set('progress', ${progress})`}</code>
          <div className="lp-presses">
            <button type="button" className="lp-press" aria-pressed={bones} title={bones ? 'Put the drawing back' : 'See what holds him up, while he rides'} onClick={() => setBones(!bones)}>{bones ? 'Hide his bones' : 'Show his bones'}</button>
            <WatchFilm>Watch the film</WatchFilm>
          </div>
          <p>Tap him, he waves. <Link className="lp-inline" to="/docs/tutorial-stilt">Take him apart, step by step</Link>.</p>
        </div>
      </div>
      <div className="lp-ride-him">
        {met && <LiveCharacter text={STILT} label="Stilt, a stork who delivers by bike" inputs={{ progress }} onReady={(m) => { him.current = m; }} />}
        {bones && <svg ref={drawn} viewBox="0 0 800 720" aria-hidden />}
      </div>
    </section>
  );
}

/** A button, and the film about him in front of the page. The browser's own dialog: Escape closes it, and nothing behind it can be reached. */
export function WatchFilm({ className = '', children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), [on, setOn] = useState(false), long = `${Math.floor(film.seconds / 60)}:${String(film.seconds % 60).padStart(2, '0')}`;
  return (
    <>
      <button type="button" className={`lp-btn ${className}`} title="Bones, IK and states in two minutes, with sound" onClick={() => { setOn(true); box.current!.showModal(); }}>
        <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden><path d="M1 1.2v11.6L11 7z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>{children}<small>{long}</small>
      </button>
      <dialog ref={box} className="lp-film" aria-label="The film about Stilt" onClose={() => setOn(false)} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        {on && <video src="/docs/stilt.mp4" poster="/docs/stilt.jpg" controls autoPlay playsInline />}
        <button type="button" title="Close the film" onClick={() => box.current!.close()}>Close</button>
      </dialog>
    </>
  );
}
