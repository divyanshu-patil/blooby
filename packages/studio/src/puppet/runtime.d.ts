/** The compiled puppet: what a player loads. Made by compile.ts, read by runtime.js. */
export interface Doc {
  v: 1; n: string; w: number; h: number; bg?: string;
  cols: (string | { a?: number; s: string[]; none?: undefined } | { none: 1; s?: undefined })[]; names: Record<string, number>;
  parts: DocPart[]; tree: DocNode[]; order: number[]; masks: number[]; cuts: number[]; /** its layers change places */ zs?: 1; ch: [number, number][];
  in: { n: string; t: 'n' | 'b' | 'c' | 't'; a: number; b: number; v: number; k: number[]; o?: string[] }[];
  poses: number[][]; clips: { n: string; ms: number; loop?: 1; k: [number, [number, number, (string | number[] | null)?][]][] }[];
  layers: { n: string; states: { n: string; p: number[]; c: number[]; ms: number; for?: number; then: number; mix?: MixDoc; emit?: string }[]; moves: { f?: number[]; to: number; w: [number, number, number][]; mix?: MixDoc }[] }[];
  blink?: { every: [number, number]; close: number; open: number; double: number }; blinkIn: number; ptr?: Partial<Pointer>;
}
/** ms, ease, ms before it starts, and the channels that take their own time over it */
export type MixDoc = [number, string | number[] | null, number?, Record<number, [number, string | number[] | null, number]>?];
export type DocNode = [number, DocNode[], DocNode[]];
export interface DocPart {
  id: string; p: number; at: number[]; pv?: number[]; rot?: number; s?: number[]; o?: number; lift?: number; w: number;
  d?: string; v?: number[][][]; c?: number[][]; box?: number[]; len?: number; tip?: number[]; hose?: number[];
  /** where its pins were put; for a pin, which of them it is and the way back from there; what holds it, and its place on that */
  pins?: number[][]; pin?: number[]; on?: number[];
  f?: number[]; l?: number[]; lw?: number; dash?: number[]; trim?: 1; cap?: string; blend?: string; mask?: number; cut?: number; st?: [number, string, string?]; /** which of its fills (0) or lines (1) are drawn over it, not mixed */ ov?: [number, 0 | 1][]; /** its z as drawn, and its place in the file */ z?: [number, number];
  look?: number[]; lag?: number[]; swing?: number[]; move?: number[][]; /** its gaze comes after that of the eyes */ late?: 1; limit?: number[][]; drive?: [number, number, number[]][]; blink?: number[]; aim?: number[]; copy?: [number, number, number][];
  /** how long it is, when it is a bone. On the first of a limb: what it reaches for (part, x, y), which way it bends, px it slows down over, 1 to stretch; and each bone of it: part, and from its joint to the next. On the last: how much of it */
  bone?: number; ik?: number[]; chain?: number[][]; mix?: number;
  /** the bones its outline bends with and the way back from where each was drawn; the share each has of every point, and how that changes for each px along the line; and for what is on such a part, their shares of it */
  skin?: number[][]; sw?: number[][][]; sg?: number[][][]; held?: number[];
  tap?: string; grab?: number; show?: [number, number, number];
}
export interface Pointer { follow: boolean; touch: boolean; sensitivity: number; amount: number; smooth?: number; near: number }
export interface St {
  t: number; inp: number[]; raw: number[]; /** the gaze and the turn, with what a clip adds */ now: number[]; /** where the head has got to, following the eyes, and how fast */ late?: number[]; events: string[][]; L: { s: number; at: number }[]; drag: { p: number; x: number; y: number } | null;
  /** per part: its matrix on the stage, opacity, outline, fill, line, and dashes */
  m: number[][]; o: number[]; /** its opacity with that of everything it is on */ a: number[]; d: string[]; f: (string | null)[]; l: (string | null)[]; k: ([number[], number] | null)[];
  ptr: Pointer; /** the layers as they lie now */ tree: DocNode[]; order: number[];
  /** how far each has turned from how it was drawn, and the box of an outline that bends */ R: number[]; box: (number[] | null)[];
  P: number[][]; /** per part, per pin on it: how far that has gone from where it was put */ B: number[][][]; cols: unknown[]; blink: number; seed: number;
}
export type InputValue = number | boolean | string | [number, number];
export function start(d: Doc, opts?: { state?: string; inputs?: Record<string, InputValue>; seed?: number }): St;
export function set(d: Doc, st: St, name: string, value?: InputValue, now?: boolean): boolean;
/** Changes how it minds the pointer: all of it on or off, or some of its settings. */
export function pointer(d: Doc, st: St, how: boolean | Partial<Pointer>): void;
/** Where the pointer is from the middle of its picture, and at what distance it has nearly looked all the way there. Same unit as `w`, how wide it is. */
export function point(d: Doc, st: St, dx: number, dy: number, w: number, far: number): void;
export function go(d: Doc, st: St, state: string, mix?: [number, string | null]): boolean;
export function recolor(d: Doc, st: St, name: string, color: string): boolean;
export function settle(d: Doc, st: St): void;
export function tick(d: Doc, st: St, ms: number): St;
export function hit(d: Doc, st: St, x: number, y: number, key: 'tap' | 'grab'): number;
export function ease(e: string | number[] | null | undefined, t: number): number;
export function limb(c: number[], a: number, b: number, n: number): number[][];
export function pathOf(subs: number[][], m?: number[]): string;
export function matrix(m: number[]): string;
export function turned(d: Doc, st: St, part: number, k: number): number;
export function outside(d: Doc, st: St, part: number): string;
export function markup(d: Doc, st: St, o?: { id?: string; box?: number[]; width?: number; height?: number; bg?: string | null; over?: string }): string;
