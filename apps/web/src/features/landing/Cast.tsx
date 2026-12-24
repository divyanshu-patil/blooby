import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CHARACTERS, LiveCharacter, type Mounted } from '@blooby/studio';

/**
 * The characters on the front page. They are the examples from the Studio, alive, not films:
 * they watch the pointer, and every control here sets the same input an app would.
 */

type Value = string | number | boolean | [number, number];
/** An input to set, what to, and what it goes back to once the act is over. */
type Act = [input: string, value?: Value, after?: Value];
interface Member { /** the part of its canvas worth showing: x, y, width, height */ box: [number, number, number, number]; color: string; acts: Act[]; from?: Record<string, Value> }

const CAST = {
  bram: { box: [30, 30, 420, 450], color: '#4fc3d9', acts: [['poke']] },
  // quiet in a crowd, or his light falls on the others' faces
  dex: { box: [20, 90, 600, 550], color: '#3a2f6b', acts: [['drop']], from: { volume: 8 } },
  hoot: { box: [100, 150, 360, 446], color: '#5b8def', acts: [['joy'], ['cover', true, false]] },
  juno: { box: [30, 30, 420, 450], color: '#ffc94d', acts: [['cheer'], ['wink'], ['wow']] },
  lotl: { box: [10, 20, 460, 490], color: '#ffe0b8', acts: [['poke']] },
  mika: { box: [40, 60, 480, 620], color: '#ffc94d', acts: [['trick'], ['bow'], ['wink']] },
  otis: { box: [30, 30, 420, 450], color: '#3fa37a', acts: [['poke'], ['mood', 10, 6]], from: { mood: 6 } },
  pip: { box: [10, 10, 460, 460], color: '#ff9ec2', acts: [['poke']] },
  streak: { box: [125, 135, 390, 390], color: '#8e7cf0', acts: [['flip']] },
  suki: { box: [8, 90, 584, 570], color: '#8fd3e8', acts: [['slurp']] },
  volt: { box: [30, 165, 420, 540], color: '#f2e3cc', acts: [['progress', 100, 12]], from: { progress: 12 } },
} satisfies Record<string, Member>;
type Id = keyof typeof CAST;

/** Volt's is the longest act that has to be ended by hand. */
const ACT_MS = 5200;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const who = (id: Id): Member => CAST[id], about = (id: Id) => CHARACTERS.find((c) => c.id === id)!;
const perform = (m: Mounted, [input, value = true, after]: Act) => { m.set(input, value); if (after !== undefined) setTimeout(() => m.set(input, after), ACT_MS); };

/** true while the element is on screen (or near it) — off-screen loops are what make a page stutter */
export function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: '160px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** One of them, standing on the bottom edge of whatever it is in. It is drawn when first seen, and rests off screen by itself. */
function Actor({ id, inputs, onReady }: { id: Id; inputs?: Record<string, Value>; onReady?: (m: Mounted) => void }) {
  const [ref, seen] = useInView<HTMLDivElement>(), [met, setMet] = useState(false);
  if (seen && !met) setMet(true);
  return (
    <div ref={ref} className="lp-actor">
      {met && <LiveCharacter text={about(id).text} label={`${about(id).name}, ${about(id).tagline}`} inputs={inputs ?? who(id).from} onReady={(m) => {
        m.element.setAttribute('viewBox', who(id).box.join(' '));
        m.element.setAttribute('preserveAspectRatio', 'xMidYMax meet');
        onReady?.(m);
      }} />}
    </div>
  );
}

/** Where one stands: the middle of it and its feet, on a stage 1440 wide and 560 high. `back` is behind the wall. */
export interface Place { id: Id; x: number; y: number; h: number; back?: boolean; z?: number }

/** All of them together. One at a time does something, and all of them at once when there is reason to `cheer`. */
export function Crowd({ places, label, every = 2300, cheer = false }: { places: Place[]; label: string; every?: number; cheer?: boolean }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const players = useRef(new Map<Id, Mounted>()), turn = useRef(new Map<Id, number>());
  const act = (id: Id) => {
    const m = players.current.get(id), n = turn.current.get(id) ?? 0, { acts } = who(id);
    turn.current.set(id, n + 1);
    if (m) perform(m, acts[n % acts.length]);
  };
  useEffect(() => {
    if (!seen || calm()) return;
    // far apart in the list is far apart on the stage, so the eye travels
    let n = 0;
    const t = setInterval(() => { act(places[(n * 4) % places.length].id); n += 1; }, every);
    return () => clearInterval(t);
  }, [seen, places, every]);
  useEffect(() => {
    if (!cheer) return;
    const all = places.map((p, i) => setTimeout(() => act(p.id), i * 70));
    return () => all.forEach(clearTimeout);
  }, [cheer, places]);
  return (
    <div ref={ref} className="lp-crowd" role="group" aria-label={label}>
      <div className="lp-crowd-set">
        <div className="lp-crowd-wall" />
        {places.map(({ id, x, y, h, back, z }, i) => {
          const [, , w, tall] = who(id).box;
          const at: CSSProperties & Record<'--i', number> = { left: `${x / 14.4}%`, bottom: `${y / 5.6}%`, height: `${h / 5.6}%`, aspectRatio: `${w} / ${tall}`, zIndex: back ? 1 : 3 + (z ?? 0), '--i': i };
          return <div key={id} className="lp-crowd-one" style={at} onClick={() => act(id)}><Actor id={id} onReady={(m) => { m.pointer({ touch: false }); players.current.set(id, m); }} /></div>;
        })}
      </div>
    </div>
  );
}

/** A character, what to do with it, and the line your app would say. */
function Answer({ id, title, code, wide, inputs, onReady, children }: { id: Id; title: string; code: string; wide?: boolean; inputs?: Record<string, Value>; onReady?: (m: Mounted) => void; children: ReactNode }) {
  return (
    <article className="lp-answer" data-wide={wide || undefined}>
      <div className="lp-answer-stage" style={{ background: who(id).color }}>
        <Actor id={id} inputs={inputs} onReady={onReady} />
        <div className="lp-answer-panel">{children}</div>
      </div>
      <h3 className="lp-answer-title">{title}</h3>
      <code className="lp-code">{code}</code>
    </article>
  );
}

function Choice<T extends string>({ label, of, value, onPick }: { label: string; of: readonly T[]; value: T; onPick: (v: T) => void }) {
  return <div className="lp-choice" role="group" aria-label={label}>{of.map((v) => <button key={v} aria-pressed={v === value} title={`${label}: ${v}`} onClick={() => onPick(v)}>{v}</button>)}</div>;
}

export function Slide({ label, max, value, onSlide }: { label: string; max: number; value: number; onSlide: (n: number) => void }) {
  return <label className="lp-slide"><span>{label}<b>{value}</b></span><input type="range" min={0} max={max} value={value} title={label} onChange={(e) => onSlide(+e.target.value)} /></label>;
}

const LONG_ENOUGH = 6;
function SignIn() {
  const hoot = useRef<Mounted | null>(null);
  const [email, setEmail] = useState(''), [word, setWord] = useState(''), [inWord, setInWord] = useState(false), [shown, setShown] = useState(false), [said, setSaid] = useState('Nothing you type here leaves this page.');
  const cover = inWord && !shown;
  return (
    <Answer id="hoot" wide title="Hoot looks away from passwords" code={`hoot.set('cover', ${cover})`} inputs={{ cover }} onReady={(m) => { hoot.current = m; }}>
      <form className="lp-signin" onSubmit={(e) => {
        e.preventDefault(); (document.activeElement as HTMLElement).blur();
        const ok = word.length >= LONG_ENOUGH;
        hoot.current!.set(ok ? 'joy' : 'nope');
        setSaid(ok ? 'Welcome back. Hoot is delighted.' : `Too short. Try ${LONG_ENOUGH} letters or more.`);
      }}>
        <label>Email<input value={email} autoComplete="off" spellCheck={false} placeholder="you@example.com" onChange={(e) => { setEmail(e.target.value); hoot.current!.set('look', [Math.min(1, 0.4 + e.target.value.length * 0.03), 0.3]); }} /></label>
        {/* not a password field: a browser would offer to save what is typed in a demo */}
        <label>Password<input className={shown ? undefined : 'lp-secret'} value={word} autoComplete="off" spellCheck={false} placeholder="Make one up" onFocus={() => setInWord(true)} onBlur={() => setInWord(false)} onChange={(e) => setWord(e.target.value)} /></label>
        <label className="lp-check"><input type="checkbox" checked={shown} onChange={() => setShown(!shown)} />Show password</label>
        <button className="lp-btn lp-btn-sm" title="Try to sign in">Sign in</button>
        <p role="status">{said}</p>
      </form>
    </Answer>
  );
}

const MOODS = ['calm', 'happy', 'cross', 'sleepy'] as const, HATS = ['band', 'beret', 'none'] as const, JUNO = { wink: 'Wink', wow: 'Gasp', cheer: 'Cheer' };

/** Seven of them with the controls an app would have. */
export function Answers() {
  const [battery, setBattery] = useState(40), [rating, setRating] = useState(8), [mood, setMood] = useState<(typeof MOODS)[number]>('happy');
  const [locked, setLocked] = useState(true), [hat, setHat] = useState<(typeof HATS)[number]>('beret'), [glasses, setGlasses] = useState(true), [told, setTold] = useState("'hat', 'beret'");
  const coin = useRef<Mounted | null>(null), juno = useRef<Mounted | null>(null);
  return (
    <div className="lp-answers">
      <SignIn />
      <Answer id="volt" title="Volt walks until the battery is full" code={`volt.set('progress', ${battery})`} inputs={{ progress: battery }}>
        <Slide label="Battery" max={100} value={battery} onSlide={setBattery} />
      </Answer>
      <Answer id="otis" title="Otis takes reviews to heart" code={`otis.set('mood', ${rating})`} inputs={{ mood: rating }}>
        <Slide label="Rating" max={10} value={rating} onSlide={setRating} />
      </Answer>
      <Answer id="bram" title="Bram has moods" code={`bram.set('mood', '${mood}')`} inputs={{ mood }}>
        <Choice label="Mood" of={MOODS} value={mood} onPick={setMood} />
      </Answer>
      <Answer id="pip" title="Pip sleeps until it is earned" code={`pip.set('locked', ${locked})`} inputs={{ locked }}>
        <button className="lp-press" title={locked ? 'Unlock the badge' : 'Lock it again'} onClick={() => setLocked(!locked)}>{locked ? 'Unlock' : 'Lock again'}</button>
      </Answer>
      <Answer id="streak" title="The fox has your streak on its back" code="streak.set('flip')" onReady={(m) => { coin.current = m; }}>
        <button className="lp-press" title="Turn the coin over" onClick={() => coin.current!.set('flip')}>Flip it</button>
      </Answer>
      <Answer id="juno" wide title="Juno dresses up, and shows how she feels" code={`juno.set(${told})`} inputs={{ hat, glasses }} onReady={(m) => { juno.current = m; }}>
        <Choice label="Hat" of={HATS} value={hat} onPick={(v) => { setHat(v); setTold(`'hat', '${v}'`); }} />
        <label className="lp-check"><input type="checkbox" checked={glasses} onChange={() => { setGlasses(!glasses); setTold(`'glasses', ${!glasses}`); }} />Glasses</label>
        <div className="lp-presses">{Object.entries(JUNO).map(([t, name]) => <button key={t} className="lp-press" title={`${name} once`} onClick={() => { juno.current!.set(t); setTold(`'${t}'`); }}>{name}</button>)}</div>
      </Answer>
    </div>
  );
}

const SCENES: { id: Id; input: string; inputs?: Record<string, Value>; button: string; body: string }[] = [
  { id: 'dex', input: 'drop', inputs: { volume: 80 }, button: 'Drop the beat', body: 'Scratches, builds up, goes quiet, and lets go.' },
  { id: 'mika', input: 'trick', button: 'Do the trick', body: 'Two taps on the hat, and somebody climbs out.' },
  { id: 'suki', input: 'slurp', button: 'Eat', body: 'Noodles up, a long slurp, and glasses full of steam.' },
];

/** Three who play a whole scene: once by themselves when they come into view, then whenever they are asked. */
export function Scenes() {
  const [ref, seen] = useInView<HTMLDivElement>(), players = useRef<Mounted[]>([]);
  useEffect(() => {
    if (!seen || calm()) return;
    const all = SCENES.map((s, i) => setTimeout(() => players.current[i]?.set(s.input), 700 + i * 1500));
    return () => all.forEach(clearTimeout);
  }, [seen]);
  return (
    <div ref={ref} className="lp-scenes">
      {SCENES.map((s, i) => (
        <article key={s.id}>
          <div className="lp-scene" style={{ background: who(s.id).color }}><Actor id={s.id} inputs={s.inputs} onReady={(m) => { players.current[i] = m; }} /></div>
          <div className="lp-scene-row">
            <div><h3>{about(s.id).name}</h3><p>{s.body}</p></div>
            <button className="lp-btn lp-btn-sm" title={`${about(s.id).name}: ${s.button.toLowerCase()}`} onClick={() => players.current[i].set(s.input)}>{s.button}</button>
          </div>
        </article>
      ))}
    </div>
  );
}

const HABITS = ['Drink water', 'Walk outside', 'Ten pages'];
/** Pip in an app on a phone, and the component that app would have, saying what it says now. */
export function Pocket() {
  const [done, setDone] = useState([true, false, false]), n = done.filter(Boolean).length, locked = n < HABITS.length;
  return (
    <div className="lp-pocket">
      <pre className="lp-pocket-code"><code>{`import { Blooby } from 'blooby-native';
import pip from './pip.blooby';

<Blooby
  source={pip}
  inputs={{
    progress: ${n} / ${HABITS.length},
    locked: ${locked},
  }}
  onEvent={(name) => celebrate(name)}
/>`}</code></pre>
      <div className="lp-phone">
        <div className="lp-phone-stage" style={{ background: who('pip').color }}><Actor id="pip" inputs={{ locked, progress: n / HABITS.length }} /></div>
        <p role="status">{locked ? `${HABITS.length - n} to go, and Pip wakes up` : 'All done. Pip is yours!'}</p>
        {HABITS.map((h, i) => <label key={h} className="lp-check"><input type="checkbox" checked={done[i]} onChange={() => setDone(done.map((d, k) => (k === i ? !d : d)))} />{h}</label>)}
      </div>
    </div>
  );
}
