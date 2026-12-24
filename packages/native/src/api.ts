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
  code: 'not-found' | 'not-blooby' | 'too-new' | 'too-large' | 'damaged';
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
  /** 1 as made. */
  speed?: number;
  /** true plays a state that ends again and again, false goes once round one that loops. Without it each does as it was made. */
  loop?: boolean;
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
  /** A state that loops has gone round this many times. */
  onLoop?: (state: string, round: number) => void;
  /** A state came to its end. */
  onComplete?: (state: string) => void;
}

export interface BloobyRef {
  /** The state it is in, as last told. */
  readonly state: string;
  /** null until it is loaded. */
  readonly info: BloobyInfo | null;
  /** Tells it something. False when it has no such input, or it cannot be that. */
  set(name: string, value?: InputValue): boolean;
  /** Mixes over to a state, in `mix` ms or as it was made. */
  go(state: string, mix?: number): boolean;
  play(): void;
  /** Stops where it is. */
  pause(): void;
  /** Back to how it began, and still. */
  stop(): void;
  /** Exactly that moment of a state, and still: always the same picture. */
  seek(ms: number, state?: string): boolean;
  /** The same, as a part of it from 0 to 1. */
  progress(at: number, state?: string): boolean;
  color(name: string, value: string): boolean;
  pointer(how: boolean | Pointer): void;
  speed(value: number): void;
}

// one of each, so that a new prop cannot be left out
const OURS: Record<keyof BloobyProps, true> = { state: true, inputs: true, colors: true, playing: true, speed: true, loop: true, maxFps: true, pointer: true, fit: true, overflow: true, background: true, motion: true, label: true, onLoad: true, onError: true, onState: true, onEvent: true, onTap: true, onLoop: true, onComplete: true };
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
  if (p.loop !== undefined) lines.push(ask('loop', '', '', Number(p.loop)));
  if (p.pointer !== undefined) lines.push(...pointer(p.pointer));
  for (const [k, v] of Object.entries(p.colors ?? {})) lines.push(ask('color', k, v));
  for (const [k, v] of Object.entries(p.inputs ?? {})) if (v !== undefined) lines.push(input(k, v));
  if (p.state) lines.push(ask('state', '', p.state));
  if (p.playing !== undefined) lines.push(ask('playing', '', '', Number(p.playing)));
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
  play(): void { this.ask(...ask('play')); }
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
    }
  }
}
