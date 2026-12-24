import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AssetPreview, BloobyMark, CHARACTERS, EFFECTS, LiveCharacter, MODIFIER_KINDS, builtinPresets, type Preset } from '@blooby/studio';
import { Answers, Crowd, Pocket, Scenes, useInView, type Place } from './Cast';
import { Ride, WatchFilm } from './Ride';
import WORDMARK from './wordmark.bloobypuppet?raw';

/**
 * The public front door. The characters on it are the Studio's own examples, alive (Cast.tsx); every
 * animation is a built-in preset played live by the editor's own preview, and every screen recording is the real Studio (scripts/tutorials/landing.mjs).
 * The numbers are counted from the code, so they cannot drift from what ships.
 */

/** Screen recordings of the real editor, in public/landing (mp4 + a jpg poster each). */
const CLIP = (name: string) => `/landing/${name}.mp4`;

/** Everybody, for the top of the page: the ones who end at the waist stand behind the wall. */
const EVERYBODY: Place[] = [
  { id: 'otis', x: 272, y: 130, h: 292, back: true },
  { id: 'bram', x: 592, y: 130, h: 300, back: true },
  { id: 'mika', x: 806, y: 112, h: 402, back: true },
  { id: 'juno', x: 1124, y: 130, h: 296, back: true },
  { id: 'hoot', x: 112, y: 10, h: 300 },
  { id: 'dex', x: 424, y: 0, h: 336 },
  { id: 'pip', x: 698, y: 12, h: 186 },
  { id: 'suki', x: 968, y: 0, h: 356 },
  { id: 'volt', x: 1308, y: 6, h: 372 },
  { id: 'streak', x: 96, y: 352, h: 146 },
  { id: 'lotl', x: 1352, y: 396, h: 150 },
];
/** The ones who see you off. */
const FAREWELL: Place[] = [
  { id: 'juno', x: 404, y: 136, h: 336, back: true },
  { id: 'bram', x: 806, y: 136, h: 344, back: true },
  { id: 'otis', x: 1196, y: 136, h: 330, back: true },
  { id: 'lotl', x: 190, y: 14, h: 296 },
  { id: 'hoot', x: 614, y: 8, h: 300 },
  { id: 'pip', x: 1012, y: 14, h: 260 },
];

/** What to ask for, and the preset that is the answer. */
const REEL: { id: string; title: string; color: string }[] = [
  { id: 'p_hii', title: 'Make it wave and say hi', color: '#2f62e8' },
  { id: 'p_dance', title: 'Give it legs and let it dance', color: '#e8574f' },
  { id: 'p_txt_helloarc', title: 'Write hello in an arc above it', color: '#6b4fd8' },
  { id: 'p_shapeshift', title: 'Turn it into other shapes', color: '#1f8a63' },
  { id: 'p_cr_melt', title: 'Melt it, then bring it back', color: '#d9653b' },
  { id: 'p_cr_love', title: 'It just fell in love', color: '#3a2f6b' },
  { id: 'p_txt_scatter', title: 'Let the letters fall into place', color: '#17161b' },
];

/** The Studio's own five pages, in the order a character goes through them. */
const PAGES = [
  { id: 'draw', title: 'Draw', body: 'Shapes, a pen, your own SVG, or eyes and mouths that already blink and smile.' },
  { id: 'rig', title: 'Rig', body: 'Bones inside, and hands and feet to pull. Lower the body and the knees bend.' },
  { id: 'animate', title: 'Animate', body: 'Move it and a key is kept. Shape it as a curve, see where it was and will be.' },
  { id: 'states', title: 'States', body: 'Say what takes it from one to the next, and try it with what your app will send.' },
  { id: 'deliver', title: 'Deliver', body: 'One JavaScript file that is alive, dotLottie, Lottie, a film or a GIF.' },
];

type Paint = 'cobalt' | 'lime' | 'pink' | 'orange';
const CAPABILITIES: { clip?: string; preset?: string; paint: Paint; tall?: boolean; title: string; body: string }[] = [
  { clip: 'weights', paint: 'lime', tall: true, title: 'Bones with weights', body: 'An arm is one drawing that bends, not two that show a joint. Every point knows how much of it each bone moves, and you can say otherwise.' },
  { clip: 'reach', paint: 'pink', title: 'Feet that stay on the ground', body: 'Drag a foot or a hand and the limb works itself out. A crouch is one drag, a walk is one foot done once.' },
  { clip: 'live', paint: 'orange', title: 'Alive without a key', body: 'Give a part a rule: it looks, blinks, swings, trails behind. It all runs at once, on top of what you animate.' },
  { clip: 'input', paint: 'cobalt', tall: true, title: 'Your app’s own numbers', body: 'A progress, a rating, a mood. Tie it to a part and it follows on a spring, whatever your app sends and whenever.' },
  { preset: 'p_txt_helloarc', paint: 'cobalt', title: 'Words that move', body: 'Text on an arc, along a path, letter by letter, in any Google Font.' },
  { preset: 'p_follow', paint: 'lime', tall: true, title: 'The round one, too', body: 'Blooby Classic is the flat mascot with a timeline, effects and finished animations. Shake, float, walk and jelly are one click each.' },
];

/** The one command to have it all on your computer: in apricot wherever it stands. */
const INSTALL = 'npm install -D @divyanshu-patil/blooby';

/** Where people build. Each ends at the page that goes on from there. */
const DOORS = [
  { title: 'In your terminal', body: 'Make a character, look at it, and turn it into one JavaScript file, a Lottie or a film. No account.', run: [INSTALL, 'npx blooby new nori.bloobypuppet --from buddy'], to: '/docs/cli', link: 'Command line docs' },
  { title: 'With your coding agent', body: 'One skill teaches Claude Code, Codex and Cursor to draw, animate and check a character. Then ask in plain words.', run: ['npx skills add divyanshu-patil/blooby-skill'], to: '/docs/agents', link: 'Agent guide' },
  { title: 'From any AI app', body: 'Two MCP servers: one on your computer that works on your files, one in the cloud that works on your projects.', run: ['npx -y @divyanshu-patil/blooby mcp', 'https://blooby-opal.vercel.app/mcp'], to: '/docs/mcp', link: 'Connect it' },
  { title: 'In the browser', body: 'Draw and animate by hand in the Studio, from a ready character or an empty stage. Free, with an account.', run: [], to: '/docs/studio', link: 'Studio guide' },
];

const FORMATS = ['JavaScript', 'Web page', '.blooby', 'Lottie', '.lottie', 'GIF', 'MP4', 'PNG'];

const STEP_MS = 5000;

export function Landing() {
  const all = useMemo(() => builtinPresets(), []);
  const presets = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const reel = useMemo(() => REEL.filter((r) => presets.has(r.id)), [presets]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false), [cheer, setCheer] = useState(false);

  useEffect(() => {
    if (paused || reel.length < 2) return;
    const id = setTimeout(() => setI((n) => (n + 1) % reel.length), STEP_MS);
    return () => clearTimeout(id);
  }, [i, paused, reel.length]);

  const slide = reel[i];
  const pick = (id: string) => presets.get(id);
  const counts = [
    { n: CHARACTERS.length, label: 'characters to take apart' },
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
            <a href="#characters" title="Characters that answer your app">Characters</a>
            <a href="#workflow" title="How it works">How it works</a>
            <a href="#features" title="What blooby can do">Features</a>
            <Link to="/docs/cli" title="Install it and make a character from your terminal">Command line</Link>
            <Link to="/docs/mcp" title="Connect Claude, ChatGPT or Cursor">MCP</Link>
            <Link to="/docs/start" title="Documentation and tutorials">Docs</Link>
          </nav>
          <div className="lp-nav-end">
            <Link className="lp-login" to="/login" title="Sign in to your account">Sign in</Link>
            <Link className="lp-btn lp-btn-sm" to="/login?mode=signup" title="Create a free account">Get started</Link>
          </div>
        </div>
      </header>

      {/* 1 — the promise, and everybody who keeps it */}
      <section className="lp-hero">
        <div className="lp-wrap lp-hero-copy">
          <h1 className="lp-display">The mascot studio for your app’s best moments.</h1>
          <div>
            <p className="lp-lead">
              Characters that look at people, react to what they do, and ship as one small file. Start from one of
              these, from {all.length} ready-made animations, or from nothing.
            </p>
            <div className="lp-actions">
              <Link className="lp-btn" to="/login?mode=signup" title="Create a free account">Start for free</Link>
              <WatchFilm className="lp-btn-outline">Watch the film</WatchFilm>
            </div>
            <p className="lp-get">Or get the command line. No account needed.</p>
            <Command text={INSTALL} />
          </div>
        </div>
        <Crowd places={EVERYBODY} label="Eleven animated characters, watching your pointer. Click one and it performs." />
      </section>

      {/* 2 — the ways in, for whoever came to build */}
      <section id="start" className="lp-wrap lp-chapter lp-first">
        <h2 className="lp-heading">Start where you already work.</h2>
        <div className="lp-doors">
          {DOORS.map((d) => (
            <article key={d.title}>
              <h3 className="lp-ftitle">{d.title}</h3>
              <p className="lp-fcopy">{d.body}</p>
              {d.run.map((r) => <Command key={r} text={r} />)}
              <Link to={d.to} title={d.link}>{d.link}</Link>
            </article>
          ))}
        </div>
        <p className="lp-lead lp-center">New to all of this? <Link className="lp-inline" to="/docs/tutorials">Watch it being done</Link>, key by key.</p>
      </section>

      {/* what's in the box, counted from the code */}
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

      {/* 3 — inputs you can try */}
      <section id="characters" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Your app talks. They answer.</h2>
        <p className="lp-lead lp-center">Each one is a file with a few words it listens to. Try them: the line under each is all your app has to say.</p>
        <Answers />
      </section>

      <section className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Some of them put on a show.</h2>
        <p className="lp-lead lp-center">Six seconds with a beginning, a middle and an end, started by one line.</p>
        <Scenes />
      </section>

      {/* one of them from the inside: IK, live, and the film about it */}
      <Ride />

      {/* the same characters in a phone app */}
      <section id="native" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">And in your phone app.</h2>
        <p className="lp-lead lp-center">One component for React Native and NitroUI, on iOS and Android. A character is a few KB, the GPU draws it, and no JavaScript runs while it moves. Tick off the day and see.</p>
        <Pocket />
        <p className="lp-center"><code className="lp-code">npm install blooby-native</code></p>
        <p className="lp-lead lp-center">It has the controls you know from a Lottie view, and states on top. <Link className="lp-inline" to="/docs/native">Read how to use it</Link>.</p>
      </section>

      {/* 4 — the Studio, a page at a time */}
      <section id="workflow" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">From blank stage to shipped.</h2>
        <p className="lp-lead lp-center">The Studio has five pages, and you go through them from left to right.</p>
        <StudioPages />
        <p className="lp-lead lp-center">See this robot being made, <Link className="lp-inline" to="/docs/tutorial-volt-bones">step by step in six films</Link>.</p>
      </section>

      {/* 5 — staggered capabilities */}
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

      {/* 6 — the library, all of it, a few at a time */}
      <section id="presets" className="lp-wrap lp-chapter">
        <h2 className="lp-heading">{all.length} presets. Pick one, make it yours.</h2>
        <p className="lp-lead lp-center">Every tile below is the real preset, playing live. They change as you watch.</p>
        <PresetWall presets={all} />
      </section>

      {/* 7 — the copilot: a prompt, and what comes of it */}
      <section className="lp-wrap lp-chapter">
        <h2 className="lp-heading">Just ask.</h2>
        <p className="lp-lead lp-center">Describe the moment. The copilot — or Claude, ChatGPT and Cursor over MCP — uses the same tools you do, and you approve every change.</p>
        <div className="lp-ask" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <section className="lp-ask-stage" style={{ background: slide?.color }} aria-roledescription="carousel" aria-label="blooby animations">
            {slide && <div className="lp-swap" key={slide.id}><AssetPreview kind="preset" data={pick(slide.id)} className="lp-svg" /></div>}
          </section>
          <div className="lp-capsule">
            <span aria-live="polite" key={`t${i}`}>{slide?.title}</span>
            <i aria-hidden><svg width="18" height="18" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m-6 6 6-6 6 6" /></svg></i>
          </div>
          <div className="lp-dots" role="tablist" aria-label="Animations">
            {reel.map((r, n) => (
              <button key={r.id} role="tab" aria-selected={n === i} className="lp-dot" title={r.title} aria-label={r.title} onClick={() => setI(n)} />
            ))}
          </div>
        </div>
      </section>

      {/* 8 — assurances that are true by construction */}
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

      {/* 9 — questions */}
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
            Yes. A character exports as one live JavaScript file for any web page, 50 to 80 KB, and your code sets its inputs. For React Native and NitroUI it exports as a .blooby file of a few KB, drawn by the GPU on iOS and Android. An animation exports as Lottie, or as a .lottie with a working dotLottie state machine. GIF, MP4 and PNG are there for everything else.
          </Faq>
          <Faq q="Where do I get the command line?">
            From npm: <code>{INSTALL}</code>, then <code>npx blooby</code>. It does everything the Studio does, on your own computer and without an account. <Link to="/docs/cli">Every command</Link>
          </Faq>
          <Faq q="Can Claude or ChatGPT edit my project?">
            Yes. Paste one link into the app, approve it, and choose what it may do. <Link to="/docs/mcp">How to connect each one</Link>. A coding agent with a terminal needs no connection: <Link to="/docs/agents">give it the skill</Link>.
          </Faq>
        </div>
      </section>

      {/* 10 — close */}
      <section className="lp-close">
        <h2>Give your app a face before your next release.</h2>
        <Link className="lp-btn" to="/login?mode=signup" title="Create a free account"
          onMouseEnter={() => setCheer(true)} onMouseLeave={() => setCheer(false)} onFocus={() => setCheer(true)} onBlur={() => setCheer(false)}>Start for free</Link>
        <div>
          <p className="lp-get">Or get the command line. No account needed.</p>
          <Command text={INSTALL} />
        </div>
      </section>
      <Crowd places={FAREWELL} every={3200} cheer={cheer} label="Six of the characters. They cheer when you are about to start." />

      <footer className="lp-wrap lp-foot">
        <div className="lp-foot-cols">
          <div><BloobyMark size={30} /></div>
          <div><h4>Product</h4><a href="#characters">Characters</a><a href="#workflow">How it works</a><a href="#features">Features</a><a href="#presets">Presets</a></div>
          <div><h4>Build</h4><Link to="/docs/start">Start here</Link><Link to="/docs/cli">Command line</Link><Link to="/docs/agents">Coding agents</Link><Link to="/docs/mcp">MCP</Link><Link to="/docs/native">React Native and NitroUI</Link><Link to="/docs/tutorials">Tutorials</Link><a href="https://github.com/divyanshu-patil/blooby" target="_blank" rel="noopener noreferrer">GitHub</a></div>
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
        <Wordmark />
      </footer>
    </div>
  );
}

/* --- pieces ------------------------------------------------------------------ */

/** Something to paste, and a button that puts it on the clipboard. */
function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="lp-command" data-main={text === INSTALL || undefined} title={`Copy: ${text}`} onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>
      <code>{text}</code><span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function Live({ preset }: { preset: Preset | undefined }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  return <div ref={ref} className="lp-live">{seen && <AssetPreview kind="preset" data={preset} className="lp-svg" />}</div>;
}

/** A recording of the real editor; plays only while visible. */
function Clip({ name, onEnded }: { name: string; onEnded?: () => void }) {
  const [ref, seen] = useInView<HTMLVideoElement>();
  useEffect(() => {
    const v = ref.current!;
    if (seen) void v.play().catch(() => { /* autoplay refused: the poster stays */ });
    else v.pause();
  }, [seen, ref]);
  return (
    <video ref={ref} className="lp-clip" src={CLIP(name)} poster={`/landing/${name}.jpg`}
      muted loop={!onEnded} onEnded={onEnded} playsInline preload="none" aria-label={`Screen recording: ${name}`} />
  );
}

/** The Studio in one window, with its pages under it. It goes on to the next when one is over. */
function StudioPages() {
  const [i, setI] = useState(0), page = PAGES[i];
  return (
    <div className="lp-studio">
      <Clip key={page.id} name={`studio-${page.id}`} onEnded={() => setI((n) => (n + 1) % PAGES.length)} />
      <div role="tablist" aria-label="Pages of the Studio">
        {PAGES.map((p, n) => <button key={p.id} type="button" role="tab" aria-selected={n === i} title={`See ${p.title}`} onClick={() => setI(n)}><b>{p.title}</b><span>{p.body}</span></button>)}
      </div>
    </div>
  );
}

/** The name, printed in overlapping shapes. It is a character like the others (wordmark.bloobypuppet): it looks at the pointer, and hops when it is seen or clicked. */
function Wordmark() {
  const [ref, seen] = useInView<HTMLDivElement>(), [met, setMet] = useState(false);
  if (seen && !met) setMet(true);
  return <div ref={ref} className="lp-wordmark" aria-hidden>{met && <LiveCharacter text={WORDMARK} />}</div>;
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
