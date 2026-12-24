/** What both React Native and NitroUI have: the props, the ref, and how they are said to the engine. Nothing in here knows of either. */

/** A number, a boolean, one of an input's names, or two numbers for a pair. `true` fires a trigger. */
export type InputValue = number | boolean | string | readonly [number, number];

export interface Pointer {
  /** Its eyes and head follow the finger. */
  follow?: boolean;
  /** Taps, drags and presses. */
  touch?: boolean;
  /** 1 as made; 2 looks as far at half the distance. */
  sensitivity?: number;
  /** How far it turns at most, 1 as made. */
  amount?: number;
  /** 0 at once to 1 slowly. */
  smooth?: number;
  /** Looks only at what is nearer than this many of its own widths. 0 for everywhere. */
  near?: number;
}

export interface BloobyInfo {
  name: string;
  width: number;
  height: number;
  /** `ms` is how long it is, or how long one round of it is when it `loops`. */
  states: { name: string; layer: string; ms: number; loops: boolean }[];
  inputs: { name: string; type: 'number' | 'boolean' | 'choice' | 'trigger'; min: number; max: number; options: string[] }[];
  colors: string[];
}

export interface BloobyError {
  code: 'not-found' | 'not-blooby' | 'too-new' | 'too-large' | 'damaged' | 'unsupported';
  message: string;
}

export interface BloobyProps {
  /** The state it starts in. Changed, it mixes over to the new one. Without it the character's own rules decide. */
  state?: string;
  /** What it is told: these decide its states and drive its parts. */
  inputs?: Readonly<Record<string, InputValue>>;
  /** Other colours for names in its palette, as #rgb, #rrggbb or #rrggbbaa. */
  colors?: Readonly<Record<string, string>>;
  /** false holds it still where it is. */
  playing?: boolean;
  /** false waits for `play()`. After that it is the ref's to say. */
  autoPlay?: boolean;
  /** 1 as made, 2 twice as fast, -1 backwards. Springs, blinking and looking about go on forwards. */
  speed?: number;
  /** true goes round and round, false goes through once, a number that many times. Without it each state does as it was made. */
  loop?: boolean | number;
  /** `bounce` goes there and back again, which is one round. */
  mode?: 'forward' | 'reverse' | 'bounce' | 'reverse-bounce';
  /** Only from here to there, in ms. Of `state` if that is given, or of any state. */
  segment?: readonly [from: number, to: number];
  /** Exactly this far in its state, 0 to 1, and still: for a scroll or a slider. */
  progress?: number;
  /** How long it takes to go over from one state to the next, in ms. Without it each does as it was made. 0 does not mix. */
  mix?: number;
  /** The most frames a second. Without it as many as the screen shows. */
  maxFps?: number;
  /** false takes no notice of a finger. */
  pointer?: boolean | Pointer;
  /** How it fits the view: all of it to be seen, all of the view covered, or stretched. */
  fit?: 'contain' | 'cover' | 'fill';
  /** Whether what goes past its box is seen, as on the web. */
  overflow?: 'visible' | 'hidden';
  /** A colour behind it, or none. Without it the character's own. */
  background?: string;
  /** For people who asked for less motion it is shown where each thing ends, not on the way there. `never` moves for nobody, `always` for everybody. */
  motion?: 'system' | 'always' | 'never';
  /** What a screen reader says. Without it the character's name. */
  label?: string;
  onLoad?: (info: BloobyInfo) => void;
  onError?: (error: BloobyError) => void;
  /** It went over to another state. */
  onState?: (state: string, layer: string) => void;
  /** A state it came to emits this. */
  onEvent?: (name: string) => void;
  /** A part that can be tapped was. */
  onTap?: (part: string) => void;
  /** A state has gone round this many times, and does so again. */
  onLoop?: (state: string, round: number) => void;
  /** A state came to its end: once, however many rounds it had. With less motion too, at once. */
  onComplete?: (state: string) => void;
  /** It went over to another state before this one came to its end. */
  onInterrupt?: (state: string) => void;
  /** It moves again, or stands still, because somebody asked it to. */
  onPlay?: () => void;
  onPause?: () => void;
  onStop?: () => void;
  /** Where it is, on every frame it draws. The only thing that runs JavaScript while it plays, so leave it out unless you need it. */
  onProgress?: (at: Progress) => void;
}

export interface Progress { state: string; ms: number; progress: number }

export interface BloobyRef {
  /** The state it is in, as last told. */
  readonly state: string;
  /** Whether it is to move, as last told. */
  readonly playing: boolean;
  /** null until it is loaded. */
  readonly info: BloobyInfo | null;
  /** Tells it something. False when it has no such input, or it cannot be that. */
  set(name: string, value?: InputValue): boolean;
  /** Mixes over to a state, in `mix` ms or as it was made. */
  go(state: string, mix?: number): boolean;
  /** Goes on, or begins again if it had come to its end. With `from` and `to` only that much of its state, in ms, from there. */
  play(from?: number, to?: number): void;
  /** Stops where it is. */
  pause(): void;
  /** Back to how it began, and still. */
  stop(): void;
  /** Exactly that moment of a state or of the one it is in, and still: always the same picture. */
  seek(ms: number, state?: string): boolean;
  /** The same, as a part of it from 0 to 1. */
  progress(at: number, state?: string): boolean;
  color(name: string, value: string): boolean;
  pointer(how: boolean | Pointer): void;
  speed(value: number): void;
}

// one of each, so that a new prop cannot be left out
const OURS: Record<keyof BloobyProps, true> = { state: true, inputs: true, colors: true, playing: true, autoPlay: true, speed: true, loop: true, mode: true, segment: true, progress: true, mix: true, maxFps: true, pointer: true, fit: true, overflow: true, background: true, motion: true, label: true, onLoad: true, onError: true, onState: true, onEvent: true, onTap: true, onLoop: true, onComplete: true, onInterrupt: true, onPlay: true, onPause: true, onStop: true, onProgress: true };
/** The props that are the view's own */
export const others = <P extends BloobyProps>(p: P): Omit<P, keyof BloobyProps> => Object.fromEntries(Object.entries(p).filter(([k]) => !(k in OURS))) as Omit<P, keyof BloobyProps>;

/** op, name, text, x, y: what the engine takes. cpp/player.hpp says what each of them is */
export type Ask = [op: string, name: string, text: string, x: number, y: number];

const ask = (op: string, name = '', text = '', x = 0, y = 0): Ask => [op, name, text, x, y];
const input = (name: string, v: InputValue): Ask => (typeof v === 'object' ? ask('point', name, '', v[0], v[1]) : typeof v === 'string' ? ask('text', name, v) : ask('number', name, '', Number(v)));
const POINTER = ['follow', 'touch', 'sensitivity', 'amount', 'smooth', 'near'] as const;
const pointer = (how: boolean | Pointer): Ask[] => {
  const all: Pointer = typeof how === 'boolean' ? { follow: how, touch: how } : how;
  return POINTER.flatMap((k) => (all[k] === undefined ? [] : [ask('pointer', k, '', Number(all[k]))]));
};

/** The props, as the lines a view is given. The engine does only the lines that were not there before */
export function setupOf(p: BloobyProps): string {
  const lines: Ask[] = [];
  if (p.fit) lines.push(ask('fit', '', p.fit));
  if (p.overflow) lines.push(ask('overflow', '', p.overflow));
  if (p.motion) lines.push(ask('motion', '', p.motion));
  if (p.background !== undefined) lines.push(ask('background', '', p.background));
  if (p.maxFps !== undefined) lines.push(ask('fps', '', '', p.maxFps));
  if (p.speed !== undefined) lines.push(ask('speed', '', '', p.speed));
  if (p.loop !== undefined) lines.push(ask('loop', '', '', p.loop === true || p.loop === Infinity ? 0 : Math.max(1, Math.floor(Number(p.loop)))));
  if (p.mode) lines.push(ask('mode', '', p.mode));
  if (p.segment) lines.push(ask('segment', '', p.state, p.segment[0], p.segment[1]));
  if (p.mix !== undefined) lines.push(ask('mix', '', '', p.mix));
  if (p.onProgress) lines.push(ask('tell', 'progress', '', 1));
  if (p.pointer !== undefined) lines.push(...pointer(p.pointer));
  for (const [k, v] of Object.entries(p.colors ?? {})) lines.push(ask('color', k, v));
  for (const [k, v] of Object.entries(p.inputs ?? {})) if (v !== undefined) lines.push(input(k, v));
  if (p.state) lines.push(ask('state', '', p.state));
  const plays = p.playing ?? p.autoPlay;
  if (plays !== undefined) lines.push(ask('playing', '', '', Number(plays)));
  if (p.progress !== undefined) lines.push(ask('progress', '', '', p.progress));
  // these two part the lines and what is in them, so they cannot be in a name
  return lines.map((l) => l.map((x) => String(x).replaceAll('\u001e', '').replaceAll('\u001f', '')).join('\u001f')).join('\u001e');
}

/** What the engine says of a character once it is loaded (`Player::about`) */
export function readInfo(about: string): BloobyInfo {
  const [head, ...rest] = about.split('\u001e').map((l) => l.split('\u001f'));
  const info: BloobyInfo = { name: head[0], width: Number(head[1]), height: Number(head[2]), states: [], inputs: [], colors: [] };
  for (const [kind, name, a, b, c, ...more] of rest) {
    if (kind === 'state') info.states.push({ name, layer: a, ms: Number(b), loops: c === '1' });
    else if (kind === 'input') info.inputs.push({ name, type: a as 'number', min: Number(b), max: Number(c), options: more });
    else if (kind === 'color') info.colors.push(name);
  }
  return info;
}

/** What a ref does, over one way to ask the view. What is asked before it is loaded waits until it is */
export class Controller implements BloobyRef {
  state = '';
  playing = true;
  info: BloobyInfo | null = null;
  private waiting: Ask[] = [];
  private readonly send: (...ask: Ask) => void;
  constructor(send: (...ask: Ask) => void) { this.send = send; }

  private ask(...a: Ask): true { if (this.info) this.send(...a); else this.waiting.push(a); return true; }
  private has(state: string) { return !state || !this.info || this.info.states.some((s) => s.name === state); }

  set(name: string, value: InputValue = true): boolean {
    const of = this.info?.inputs.find((i) => i.name === (typeof value === 'object' ? `${name}.x` : name));
    if (this.info && (!of || (typeof value === 'string' && of.type === 'choice' && !of.options.includes(value)))) return false;
    return this.ask(...input(name, value));
  }
  go(state: string, mix = -1): boolean { return this.has(state) && this.ask(...ask('go', '', state, mix)); }
  play(from?: number, to = -1): void { this.ask(...(from === undefined ? ask('play') : ask('play', '', '', from, to))); }
  pause(): void { this.ask(...ask('pause')); }
  stop(): void { this.ask(...ask('stop')); }
  seek(ms: number, state = ''): boolean { return this.has(state) && this.ask(...ask('seek', '', state, ms)); }
  progress(at: number, state = ''): boolean { return this.has(state) && this.ask(...ask('progress', '', state, at)); }
  color(name: string, value: string): boolean { return (!this.info || this.info.colors.includes(name)) && this.ask(...ask('color', name, value)); }
  pointer(how: boolean | Pointer): void { for (const a of pointer(how)) this.ask(...a); }
  speed(value: number): void { this.ask(...ask('speed', '', '', value)); }

  /** Something the view told, passed on to whoever listens */
  told(type: string, name: string, detail: string, to: BloobyProps): void {
    switch (type) {
      case 'load': {
        this.info = readInfo(detail);
        this.state = to.state && this.has(to.state) ? to.state : this.info.states[0]?.name ?? '';
        this.playing = to.progress === undefined && (to.playing ?? to.autoPlay ?? true);
        for (const a of this.waiting.splice(0)) this.send(...a);
        to.onLoad?.(this.info);
        break;
      }
      case 'error': to.onError?.({ code: name as BloobyError['code'], message: detail }); break;
      case 'state': if (detail === this.info?.states[0]?.layer) this.state = name; to.onState?.(name, detail); break;
      case 'event': to.onEvent?.(name); break;
      case 'tap': to.onTap?.(name); break;
      case 'loop': to.onLoop?.(name, Number(detail)); break;
      case 'complete': to.onComplete?.(name); break;
      case 'cancel': to.onInterrupt?.(name); break;
      case 'play': this.playing = true; to.onPlay?.(); break;
      case 'pause': this.playing = false; to.onPause?.(); break;
      case 'stop': this.playing = false; to.onStop?.(); break;
      case 'progress': { const [ms, progress] = detail.split('\u001f').map(Number); to.onProgress?.({ state: name, ms, progress }); break; }
    }
  }
}
