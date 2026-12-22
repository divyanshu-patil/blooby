import { onFonts } from '../core/fonts';
import { compile } from './compile';
import { parse, type Problem, type Puppet } from './doc';
import { go, markup, set, start, tick, type Doc, type InputValue, type St } from './runtime';

/** Watching a puppet without a screen: which state, what is done to it, and which moments to keep. */

export interface Cue { at: number; name: string; value: InputValue }
export interface Shot { state?: string; clip?: string; inputs?: Record<string, InputValue>; cues?: Cue[] }

const value = (v: string | undefined): InputValue => (v === undefined || v === 'true' ? true : v === 'false' ? false : /^-?[\d.]+,-?[\d.]+$/.test(v) ? (v.split(',').map(Number) as [number, number]) : Number.isFinite(Number(v)) ? Number(v) : v);

/** `poke@600 look=1,0@900 laugh!@1200` — an input, its value, and when; a name with ! is a state to go to. */
export function readCues(text: string): Cue[] {
  return text.trim().split(/\s+/).filter(Boolean).map((one) => {
    const m = /^([\p{L}\p{N}_.-]+!?)(?:=([^@]+))?(?:@(\d+(?:\.\d+)?)(ms|s)?)?$/u.exec(one);
    if (!m) throw new Error(`"${one}" is not something to do. Write input@ms, input=value@ms or state!@ms.`);
    return { name: m[1], value: value(m[2]), at: m[3] ? Number(m[3]) * (m[4] === 's' ? 1000 : 1) : 0 };
  }).sort((a, b) => a.at - b.at);
}

/** nothing is watched for longer than this: a moment a year away must not run a year of steps */
const LONGEST = 600_000;

export function cast(p: Puppet, shot: Shot): Doc {
  if (!shot.clip) return compile(p);
  if (!p.clips.some((c) => c.name === shot.clip)) throw new Error(`There is no clip "${shot.clip}". ${p.name} has: ${p.clips.map((c) => c.name).join(', ') || 'none'}.`);
  return compile({ ...p, layers: [{ name: 'main', states: [{ name: shot.clip, play: [shot.clip] }], moves: [] }] });
}

/** Runs it once, 60 steps a second, stopping at each of `times` (ms, in order). */
export function watch<T>(d: Doc, shot: Shot, times: number[], see: (st: St, at: number) => T): T[] {
  const states = d.layers.flatMap((l) => l.states.map((s) => s.n));
  if (shot.state && !states.includes(shot.state)) throw new Error(`There is no state "${shot.state}". ${d.n} has: ${states.join(', ') || 'none'}.`);
  const st = start(d, { state: shot.state, inputs: shot.inputs }), cues = [...(shot.cues ?? [])], out: T[] = [];
  let now = 0;
  const to = (at: number) => { at = Math.min(at, LONGEST); while (now < at - 1e-6) { const step = Math.min(1000 / 60, at - now); tick(d, st, step); now += step; } };
  for (const at of times) {
    while (cues.length && cues[0].at <= at) {
      const c = cues.shift()!; to(c.at);
      if (!(c.name.endsWith('!') ? go(d, st, c.name.slice(0, -1)) : set(d, st, c.name, c.value))) throw new Error(`${d.n} has no ${c.name.endsWith('!') ? `state "${c.name.slice(0, -1)}". States: ${states.join(', ')}` : `input "${c.name}", or it cannot be ${String(c.value)}. Inputs: ${d.in.map((i) => i.n).join(', ')}`}.`);
    }
    to(at);
    if (shot.cues?.some((c) => c.at === at)) tick(d, st, 0);     // what was just set shows in this frame
    out.push(see(st, at));
  }
  return out;
}

export const frames = (p: Puppet, shot: Shot, times: number[], o?: Parameters<typeof markup>[2]): string[] => { const d = cast(p, shot); return watch(d, shot, times, (st) => markup(d, st, o)); };

/** How long a state takes to show itself: its clips once through, or a moment to settle. */
export function lengthOf(p: Puppet, shot: Shot): number {
  const s = p.layers.flatMap((l) => l.states).find((x) => x.name === (shot.state ?? p.layers[0]?.states[0]?.name)), names = shot.clip ? [shot.clip] : s?.play ?? [];
  return Math.min(Math.max(...p.clips.filter((c) => names.includes(c.name)).map((c) => c.ms), s?.for ?? 0, 0) || 2000, 120_000);
}

/** The same with what is done to it: long enough to see the last of that, in whole rounds, so a film of a loop still loops. */
export function showing(p: Puppet, shot: Shot): number {
  const one = lengthOf(p, shot), last = Math.max(0, ...(shot.cues ?? []).map((c) => (c.at ? c.at + 1200 : 0)));
  return Math.max(1, Math.ceil(last / one)) * one;
}

/** The puppet at any moment. Going forward carries on from the last one asked for; going back starts again. */
export function runner(d: Doc, opts?: Parameters<typeof start>[1]): (ms: number) => St {
  let st = start(d, opts), now = 0;
  return (want) => {
    const ms = Math.min(want, LONGEST);
    if (ms < now - 0.01) { st = start(d, opts); now = 0; }
    while (now < ms - 1e-6) { const step = Math.min(1000 / 60, ms - now); tick(d, st, step); now += step; }
    return st;
  };
}

type Look = Parameters<typeof markup>[2];
interface Film { puppet: Puppet; problems: Problem[]; doc: Doc; at(ms: number, o?: Look): string }
const films = new Map<string, Film>();
// words drawn before their typeface came are blocks: drawn again now it is here
onFonts(() => films.clear());
/** A puppet's text, ready to draw. Read once however often it is asked for. */
export function film(text: string): Film {
  const had = films.get(text);
  if (had) return had;
  const { puppet, problems } = parse(text), doc = compile(puppet), run = runner(doc), made: Film = { puppet, problems, doc, at: (ms, o) => markup(doc, run(ms), o) };
  if (films.size > 30) films.delete(films.keys().next().value!);
  films.set(text, made);
  return made;
}
