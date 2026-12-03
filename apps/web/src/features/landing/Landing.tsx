import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AssetPreview, BloobyMark, EFFECTS, MODIFIER_KINDS, builtinPresets, type Preset } from '@blooby/studio';

/**
 * The public front door. Every animation on it is a built-in preset played live by the
 * editor's own preview, and every screen recording is the real editor, scripted through /harness.html.
 * The numbers are counted from the code, so they cannot drift from what ships.
 */

/** Screen recordings of the real editor, in public/landing (mp4 + a jpg poster each). */
const CLIP = (name: string) => `/landing/${name}.mp4`;

/** The hero reel — Hii! first. */
const REEL: { id: string; title: string }[] = [
  { id: 'p_hii', title: 'Say hii' },
  { id: 'p_txt_helloarc', title: 'Curved type' },
  { id: 'p_cine_glitch', title: 'Layer effects' },
  { id: 'p_txt_path', title: 'Text on a path' },
  { id: 'p_shapeshift', title: 'Shape morphing' },
  { id: 'p_cine_doodle', title: 'Drawn curves' },
  { id: 'p_txt_scatter', title: 'Letter motion' },
];

const WORKFLOW = [
  { clip: 'presets', title: 'Pick a preset', body: 'Browse the library, click one, and it plays on your mascot straight away.' },
  { clip: 'timeline', title: 'Make it yours', body: 'Retime clips on the strip, add keyframes, layer moves on top of each other.' },
  { clip: 'export', title: 'Ship it', body: 'Lottie, .lottie with its state machine, a React Native pack, GIF or MP4.' },
];

type Paint = 'cobalt' | 'lime' | 'pink' | 'orange';
const CAPABILITIES: { clip?: string; preset?: string; paint: Paint; tall?: boolean; title: string; body: string }[] = [
  { clip: 'keyframes', paint: 'lime', tall: true, title: 'Keyframes and curves', body: 'Every property animates. Shape the easing in the graph editor, or let a preset write the keys for you.' },
  { clip: 'effects', paint: 'pink', title: 'Effects, stacked per layer', body: 'Glow, blur, RGB split, scanlines, goo and more — each one scoped to the moment it plays.' },
  { clip: 'controls', paint: 'orange', title: 'Controls you can feel', body: 'Drag a number, turn the head, nudge an eye. Features sit on a sphere, so they arc like a real face.' },
  { clip: 'states', paint: 'cobalt', tall: true, title: 'A real state machine', body: 'Inputs and transitions that export as a genuine dotLottie state machine. Your app sets an input; the mascot decides.' },
  { preset: 'p_txt_helloarc', paint: 'cobalt', title: 'Words that move', body: 'Text on an arc, along a path, letter by letter — in any Google Font.' },
  { preset: 'p_follow', paint: 'lime', tall: true, title: 'Motion without keyframes', body: 'Shake, float, pendulum, walk, jelly — dial in procedural motion on any layer.' },
];

const FORMATS = ['Lottie', '.lottie', 'React Native', 'GIF', 'MP4', 'PNG'];

const STEP_MS = 5000;

export function Landing() {
  const all = useMemo(() => builtinPresets(), []);
  const presets = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const reel = useMemo(() => REEL.filter((r) => presets.has(r.id)), [presets]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || reel.length < 2) return;
    const id = setTimeout(() => setI((n) => (n + 1) % reel.length), STEP_MS);
    return () => clearTimeout(id);
  }, [i, paused, reel.length]);

  const slide = reel[i];
  const pick = (id: string) => presets.get(id);
  const counts = [
    { n: all.length, label: 'ready-made presets' },
    { n: Object.keys(EFFECTS).length, label: 'layer effects' },
    { n: MODIFIER_KINDS.length, label: 'motion modifiers' },
    { n: 4, label: 'state-machine input types' },
    { n: FORMATS.length, label: 'export formats' },
  ];

  return (
    <div className="landing">
      <header className="lp-nav">
        <div className="lp-rail">
          <Link to="/" className="lp-brand" title="blooby home"><BloobyMark size={26} /><span>blooby</span></Link>
          <nav className="lp-links" aria-label="Main">
            <a href="#workflow" title="How it works">How it works</a>
            <a href="#features" title="What blooby can do">Features</a>
            <a href="#presets" title="The preset library">Presets</a>
            <a href="#faq" title="Questions">FAQ</a>
          </nav>
          <div className="lp-nav-end">
            <Link className="lp-login" to="/login" title="Sign in to your account">Sign in</Link>
            <Link className="lp-btn lp-btn-sm" to="/login?mode=signup" title="Create a free account">Get started</Link>
          </div>
        </div>
      </header>

      {/* 1 — promise beside a painted scene */}
      <section className="lp-wrap lp-hero">
        <div className="lp-hero-copy">
          <h1 className="lp-display">The mascot studio for your app’s best moments.</h1>
          <p className="lp-lead">
            Start from {all.length} ready-made animations or build your own on a timeline. Ship it as
            Lottie with a real state machine — no After Effects, no handoff.
          </p>
          <div className="lp-actions">
            <Link className="lp-btn" to="/login?mode=signup" title="Create a free account">Start for free</Link>
            <a className="lp-btn lp-btn-outline" href="#workflow" title="See the editor at work">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M8 5.5v13l10.5-6.5z" /></svg>
              Watch it work
            </a>
          </div>
          <ul className="lp-reassure">
            <li><Tick />Free, and it runs in your browser</li>
            <li><Tick />Exports Lottie, .lottie, React Native, GIF and MP4</li>
            <li><Tick />Works with Claude, ChatGPT and Cursor</li>
          </ul>
        </div>

        <div className="lp-painted lp-hero-scene" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <Paint kind="cobalt" />
          <section className="lp-glass lp-hero-panel" aria-roledescription="carousel" aria-label="blooby animations">
            <div className="lp-mini-stage">
              {slide && <div className="lp-swap" key={slide.id}><AssetPreview kind="preset" data={pick(slide.id)} className="lp-svg" /></div>}
            </div>
            <div className="lp-panel-row">
              <span className="lp-panel-title" aria-live="polite" key={`t${i}`}>{slide?.title}</span>
              <div className="lp-dots" role="tablist">
                {reel.map((r, n) => (
                  <button key={r.id} role="tab" aria-selected={n === i} className="lp-dot" title={r.title} aria-label={r.title} onClick={() => setI(n)} />
                ))}
              </div>
            </div>
          </section>
        </div>
      </section>

      {/* 2 — what's in the box, counted from the code */}
      <section className="lp-wrap lp-proofstrip" aria-label="What’s built in">
        <p className="lp-trust-caption">Everything built in,<br />from the first click.</p>
        {counts.map((c) => (
          <div className="lp-laurel" key={c.label}>
            <Laurel />
            <strong>{c.n}</strong>
            <span>{c.label}</span>
            <Laurel flip />
          </div>
        ))}
      </section>

      {/* 3 — numbered workflow */}
      <section id="workflow" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">From blank stage to shipped.</h2>
        <div className="lp-workflow">
          {WORKFLOW.map((w, n) => (
            <article key={w.clip}>
              <div className="lp-frame lp-frame-blue"><Clip name={w.clip} /></div>
              <h3 className="lp-ftitle"><span>{n + 1}</span>{w.title}</h3>
              <p className="lp-fcopy">{w.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 4 — staggered capabilities */}
      <section id="features" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Every control, close up.</h2>
        <div className="lp-stagger">
          {CAPABILITIES.map((c) => (
            <article key={c.title}>
              <div className="lp-frame lp-painted" data-tall={c.tall || undefined}>
                <Paint kind={c.paint} />
                <div className="lp-glass lp-float">
                  {c.clip ? <Clip name={c.clip} /> : <div className="lp-mini-stage"><Live preset={pick(c.preset!)} /></div>}
                </div>
              </div>
              <h3 className="lp-ftitle">{c.title}</h3>
              <p className="lp-fcopy">{c.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 5 — the library, all of it, a few at a time */}
      <section id="presets" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">{all.length} presets. Pick one, make it yours.</h2>
        <p className="lp-lead lp-center">Every tile below is the real preset, playing live. They change as you watch.</p>
        <PresetWall presets={all} />
      </section>

      {/* 6 — the copilot, in context */}
      <section className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Just ask.</h2>
        <p className="lp-lead lp-center">Describe the moment. The copilot — or Claude, ChatGPT and Cursor over MCP — uses the same tools you do, and you approve every change.</p>
        <div className="lp-context">
          <div className="lp-context-field" aria-hidden>
            {all.slice(0, 10).map((p) => <div key={p.id} className="lp-context-card"><span />{p.name}</div>)}
          </div>
          <div className="lp-glow" aria-hidden />
          <div className="lp-capsule">
            <span>Make it wave, then blink twice and look at the button</span>
            <i aria-hidden><svg width="18" height="18" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m-6 6 6-6 6 6" /></svg></i>
          </div>
        </div>
      </section>

      {/* 7 — assurances that are true by construction */}
      <section className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Built to ship, not just to demo.</h2>
        <div className="lp-trust">
          <TrustCard icon="machine" title="Loads in the real runtime" body="The state machine is checked field by field against dotLottie’s own parser, so it loads instead of failing silently." />
          <TrustCard icon="frames" title="Every frame is a real pose" body="States are laid out in one composition with true morph frames between, so transitions never snap." />
          <TrustCard icon="cloud" title="Saves as you work" body="Projects save to the cloud while you edit, so you can pick up on another machine." />
          <TrustCard icon="check" title="You approve AI edits" body="AI apps propose; you choose what they’re allowed to do, and every change is logged." />
        </div>
        <div className="lp-formats">
          <div className="lp-format-row">
            {FORMATS.map((f, n) => <span key={f} style={{ ['--s' as string]: 1 - Math.abs(n - (FORMATS.length - 1) / 2) * 0.08 }}>{f}</span>)}
          </div>
          <p className="lp-hand">
            <svg width="54" height="40" viewBox="0 0 54 40" aria-hidden><path d="M4 36C18 34 34 26 40 6m0 0-7 6m7-6 4 8" fill="none" stroke="#0d0d0d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            one project, all of these
          </p>
        </div>
      </section>

      {/* 8 — questions */}
      <section id="faq" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Questions.</h2>
        <div className="lp-faq">
          <Faq open q="Do I need to know animation to use blooby?">
            No. Start from one of {all.length} presets, or tell the copilot what you want. The timeline and the graph editor are there when you want control.
          </Faq>
          <Faq q="Does it cost anything?">
            blooby is free and runs in your browser. <Link to="/login?mode=signup">Create an account</Link> and your projects save to the cloud as you work.
          </Faq>
          <Faq q="Will the animation work in my app?">
            Yes — export Lottie JSON for the web, a .lottie with a working dotLottie state machine, or a React Native pack with a generated Mascot component. GIF, MP4 and PNG are there for everything else.
          </Faq>
          <Faq q="Can Claude or ChatGPT edit my project?">
            Yes. Connect Claude, ChatGPT, Claude Code or Cursor from the AI apps page once you’re signed in, and choose what they’re allowed to do.
          </Faq>
        </div>
      </section>

      {/* 9 — close */}
      <section className="lp-close">
        <h2>Give your app a face before your next release.</h2>
        <Link className="lp-btn" to="/login?mode=signup" title="Create a free account">Start for free</Link>
      </section>

      <footer className="lp-wrap lp-foot">
        <div className="lp-foot-cols">
          <div><BloobyMark size={30} /></div>
          <div><h4>Product</h4><a href="#workflow">How it works</a><a href="#features">Features</a><a href="#presets">Presets</a></div>
          <div><h4>Account</h4><Link to="/login?mode=signup">Create an account</Link><Link to="/login">Sign in</Link></div>
          <div><h4>Legal</h4><a href="/terms">Terms of use</a><a href="/privacy">Privacy policy</a></div>
        </div>
        <div className="lp-foot-bottom">
          <span>© {new Date().getFullYear()} blooby</span>
          <a className="lp-maker" href="https://github.com/divyanshu-patil" target="_blank" rel="noopener noreferrer" title="Divyanshu Patil on GitHub">
            <img src="https://github.com/divyanshu-patil.png?size=96" alt="" width="36" height="36" loading="lazy" />
            <span><small>Created by</small>Divyanshu Patil</span>
            <svg width="22" height="22" viewBox="0 0 16 16" aria-hidden><path fill="currentColor" d="M8 0a8 8 0 0 0-2.5 15.6c.4 0 .5-.2.5-.4v-1.5c-2.2.5-2.7-1-2.7-1-.4-.9-.9-1.2-.9-1.2-.7-.5.1-.5.1-.5.8.1 1.2.8 1.2.8.7 1.3 1.9.9 2.3.7.1-.5.3-.9.5-1.1-1.8-.2-3.6-.9-3.6-4 0-.9.3-1.6.8-2.1-.1-.2-.4-1 .1-2.1 0 0 .7-.2 2.2.8a7.5 7.5 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.4 1.1.2 1.9.1 2.1.5.6.8 1.3.8 2.1 0 3.1-1.9 3.8-3.6 4 .3.3.6.8.6 1.5v2.2c0 .2.1.5.6.4A8 8 0 0 0 8 0Z" /></svg>
          </a>
        </div>
      </footer>
    </div>
  );
}

/* --- pieces ------------------------------------------------------------------ */

/** true while the element is on screen (or near it) — off-screen loops are what make a page stutter */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: '160px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

function Live({ preset }: { preset: Preset | undefined }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  return <div ref={ref} className="lp-live">{seen && preset && <AssetPreview kind="preset" data={preset} className="lp-svg" />}</div>;
}

/** A recording of the real editor; plays only while visible. */
function Clip({ name }: { name: string }) {
  const [ref, seen] = useInView<HTMLVideoElement>();
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (seen) void v.play().catch(() => { /* autoplay refused: the poster stays */ });
    else v.pause();
  }, [seen, ref]);
  return (
    <video ref={ref} className="lp-clip" src={CLIP(name)} poster={`/landing/${name}.jpg`}
      muted loop playsInline preload="none" aria-label={`Screen recording: ${name}`} />
  );
}

/** Twelve live tiles that walk through the whole library, one swap at a time. */
function PresetWall({ presets }: { presets: Preset[] }) {
  const SLOTS = 12;
  const [ref, seen] = useInView<HTMLDivElement>();
  const [ids, setIds] = useState(() => presets.slice(0, SLOTS).map((_, n) => n));
  const next = useRef(SLOTS);
  useEffect(() => {
    if (!seen || presets.length <= SLOTS) return;
    const t = setInterval(() => {
      setIds((cur) => {
        const out = [...cur];
        out[Math.floor(Math.random() * SLOTS)] = next.current % presets.length;
        next.current++;
        return out;
      });
    }, 1400);
    return () => clearInterval(t);
  }, [seen, presets.length]);
  return (
    <div ref={ref} className="lp-wall">
      {ids.map((n, slot) => {
        const p = presets[n];
        return (
          <figure key={slot} className="lp-wall-tile">
            <div className="lp-wall-stage" key={p.id}>{seen && <AssetPreview kind="preset" data={p} className="lp-svg" />}</div>
            <figcaption>{p.name}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** Painted backdrop: cobalt or coloured base, cloud masses, leaf clusters, paint grain, diamonds. */
function Paint({ kind }: { kind: Paint }) {
  const base = { cobalt: ['#1f4fd8', '#3b7bff'], lime: ['#9fd83a', '#d7f26b'], pink: ['#f27fb5', '#ffc1dc'], orange: ['#ff8a3d', '#ffc078'] }[kind];
  const id = `p-${kind}`;
  return (
    <svg className="lp-paint" viewBox="0 0 600 620" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={base[0]} /><stop offset="1" stopColor={base[1]} /></linearGradient>
        <filter id={`${id}-n`}><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" /><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .12 0" /></filter>
      </defs>
      <rect width="600" height="620" fill={`url(#${id}-g)`} />
      <g fill="#fff" opacity=".95">
        <path d="M-40 560c40-60 110-70 150-40 30-50 110-60 150-10 40-30 110-10 120 50v120H-40z" />
        <path d="M360 40c30-40 90-40 115-5 30-30 95-20 105 25 30 0 60 30 60 60v-140H360z" opacity=".9" />
      </g>
      <g fill="#2f8a3a">
        <ellipse cx="40" cy="60" rx="70" ry="26" transform="rotate(-35 40 60)" />
        <ellipse cx="90" cy="20" rx="60" ry="20" transform="rotate(20 90 20)" fill="#3fa24a" />
        <ellipse cx="10" cy="130" rx="55" ry="18" transform="rotate(-70 10 130)" fill="#24702e" />
        <ellipse cx="570" cy="560" rx="80" ry="26" transform="rotate(-40 570 560)" />
        <ellipse cx="520" cy="610" rx="60" ry="20" transform="rotate(15 520 610)" fill="#3fa24a" />
      </g>
      <g>
        <rect x="470" y="200" width="12" height="12" fill="#ffd84a" transform="rotate(45 476 206)" />
        <rect x="110" y="300" width="9" height="9" fill="#ff6aa2" transform="rotate(45 114 304)" />
        <rect x="200" y="90" width="7" height="7" fill="#fff" transform="rotate(45 203 93)" />
      </g>
      <rect width="600" height="620" filter={`url(#${id}-n)`} />
    </svg>
  );
}

function Laurel({ flip }: { flip?: boolean }) {
  return (
    <svg className="lp-laurel-svg" width="22" height="52" viewBox="0 0 22 52" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M16 50C6 40 4 22 12 4" fill="none" stroke="#9a9a96" strokeWidth="1.3" />
      {[8, 16, 24, 32, 40].map((y) => <ellipse key={y} cx={y < 20 ? 9 : 7} cy={y} rx="5" ry="2.2" fill="#9a9a96" transform={`rotate(-40 ${y < 20 ? 9 : 7} ${y})`} />)}
    </svg>
  );
}

const Tick = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const TRUST_ICONS: Record<string, ReactNode> = {
  machine: <><circle cx="7" cy="12" r="3" /><circle cx="17" cy="6" r="3" /><circle cx="17" cy="18" r="3" /><path d="M10 11l4-3.5M10 13l4 3.5" /></>,
  frames: <><rect x="3" y="5" width="7" height="14" rx="2" /><rect x="14" y="5" width="7" height="14" rx="2" /><path d="M10 12h4" /></>,
  cloud: <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18Z" />,
  check: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="m8 12.5 3 3 5-6" /></>,
};

function TrustCard({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <article className="lp-trust-card">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#0d0d0d" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{TRUST_ICONS[icon]}</svg>
      <div><h3>{title}</h3><p>{body}</p></div>
    </article>
  );
}

function Faq({ q, open, children }: { q: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="lp-q" open={open}>
      <summary><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>{q}</summary>
      <p>{children}</p>
    </details>
  );
}
