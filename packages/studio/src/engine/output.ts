import { ensureFonts } from '../core/fonts';
import { compOf } from '../core/comp';
import { machineOf } from '../core/stateMachine';
import { activeTimeline, type Project } from '../core/types';
import { bakeLottie } from '../export/lottie';
import { buildDotLottie } from '../export/dotlottie';
import { buildRuntimePack } from '../export/runtime';
import { sheetSvg } from '../export/frame';
import { toBlooby, toPage, toReact, toReactNative, toWeb } from '../puppet/export';
import { cast, film, readCues, showing, watch, type Shot } from '../puppet/frames';
import { toDotLottie, toLottie } from '../puppet/lottie';
import { markup } from '../puppet/runtime';
import { COMPONENTS, PUT_AWAY } from './components';
import { CapabilityError, type EditorSession } from './session';
import type { Capability, JsonSchema } from './registry';

/**
 * What leaves the Studio: frames, contact sheets and files.
 *
 * Every host draws and builds through here — the cloud MCP server and the local command
 * line — so the same project gives the same bytes from both. Turning SVG into PNG needs a
 * native binary, which must never reach the browser bundle, so the host passes it in.
 */

/** SVG → PNG at a width in px. */
export type Raster<T = Uint8Array<ArrayBuffer>> = (svg: string, width: number) => T;
type AnyRaster = Raster<Uint8Array<ArrayBuffer> | Promise<Uint8Array<ArrayBuffer>>>;

interface ResvgLike {
  new (svg: string, options: Record<string, unknown>): { render(): { asPng(): Uint8Array } };
}

/**
 * A Raster from the `Resvg` class of @resvg/resvg-js.
 *
 * Reading the system's fonts costs seconds and only live text needs them: a layer whose
 * face is loaded is drawn as outlines (core/fonts.ts), so most frames have no <text> at all.
 */
export const rasterizer = (Resvg: unknown): Raster => (svg, width) => new (Resvg as ResvgLike)(svg, drawing(svg, width)).render().asPng() as Uint8Array<ArrayBuffer>;
/** The same from its `renderAsync`, on another thread: for a server, where everybody waits while one picture is drawn. */
export const threadedRasterizer = (renderAsync: unknown): Raster<Promise<Uint8Array<ArrayBuffer>>> => async (svg, width) =>
  (await (renderAsync as (svg: string, o: object) => Promise<{ asPng(): Uint8Array }>)(svg, drawing(svg, width))).asPng() as Uint8Array<ArrayBuffer>;
const drawing = (svg: string, width: number) => ({
  fitTo: { mode: 'width', value: Math.round(Math.min(2400, Math.max(64, width))) },
  font: { loadSystemFonts: svg.includes('<text') }, background: 'rgba(0,0,0,0)',
});

export const QUALITY = { preview: 360, medium: 720, final: 1440 } as const;
type Quality = keyof typeof QUALITY;

const obj = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({ type: 'object', properties, required, additionalProperties: false });
const num = { type: 'number' }, str = { type: 'string' }, bool = { type: 'boolean' };
const quality = { type: 'string', enum: Object.keys(QUALITY), description: 'preview 360px (cheap, for iterating), medium 720px, final 1440px' };

export const LIFE = { state: { ...str, description: 'a character: the state it is in from the start' }, clip: { ...str, description: 'a character: just this clip' }, do: { ...str, description: 'a character: what is done to it on the way, "poke@300 look=1,0@800 mood=sad@1500 happy!@2000"' } };

/** The two ways to look, as capabilities — a host adds its own handler and registers them. */
export const RENDER_FRAME = {
  id: 'render_frame', title: 'Render a frame', category: 'render', mutates: false, scope: 'render:read',
  description: 'Renders the open project at atMs (default: the playhead) and returns the IMAGE — the same renderer as the editor\'s stage. Use it after every meaningful change: look, then fix. quality "preview" is cheap. viewport: true renders what viewport_set framed. background: a CSS colour (default transparent over white).',
  inputSchema: obj({ atMs: num, quality, background: str, viewport: bool, ...LIFE }), examples: [{ atMs: 2400, quality: 'preview' }],
} satisfies Partial<Capability>;
export const RENDER_SEQUENCE = {
  id: 'render_sequence', title: 'Render a contact sheet', category: 'render', mutates: false, scope: 'render:read',
  description: 'Several moments of the animation in ONE image, each labelled with its time — how to see motion (a jump\'s arc, a squash, a loop closing) in a single look. frames 2-16 evenly from fromMs to toMs (default the whole timeline), or exact times.',
  inputSchema: obj({ fromMs: num, toMs: num, frames: num, times: { type: 'array', items: num }, columns: num, quality, ...LIFE }), examples: [{ fromMs: 0, toMs: 1200, frames: 8 }],
} satisfies Partial<Capability>;

type Args = Record<string, unknown>;

/** A character's own time: which state, and what is done to it. Null when the project is a mascot. */
function life(project: Project, a: Args) {
  if (!project.puppet) return null;
  const p = film(project.puppet).puppet, bad = <T>(f: () => T): T => { try { return f(); } catch (e) { throw new CapabilityError('INVALID_VALUE', (e as Error).message, { suggestion: 'character_get lists its states, clips and inputs.' }); } };
  const shot: Shot = bad(() => ({ ...(a.state ? { state: String(a.state) } : {}), ...(a.clip ? { clip: String(a.clip) } : {}), ...(a.do ? { cues: readCues(String(a.do)) } : {}) })), d = bad(() => cast(p, shot));
  return { p, shot, ms: showing(p, shot), draw: (times: number[], bg: string | null) => bad(() => watch(d, shot, times, (st) => markup(d, st, { bg }))) };
}

export async function renderFrame(s: EditorSession, a: Args, png: AnyRaster) {
  await ensureFonts(s.project);   // words are drawn as outlines of their own typeface
  const at = typeof a.atMs === 'number' ? a.atMs : await s.read((ed) => ed.playhead);
  const width = QUALITY[(a.quality as Quality) ?? 'preview'];
  const c = life(s.project, a), bg = (a.background as string) ?? '#ffffff';
  const svg = c && !a.viewport ? c.draw([at], bg)[0] : await s.frameSvg(at, { background: bg, viewport: a.viewport === true });
  return { atMs: at, width, png: await png(svg, width) };
}

export async function renderSequence(s: EditorSession, a: Args, png: AnyRaster) {
  await ensureFonts(s.project);
  const c = life(s.project, a), durationMs = c?.ms ?? activeTimeline(s.project).timelineDurationMs;
  const from = Number(a.fromMs ?? 0), to = Number(a.toMs ?? durationMs), n = Math.min(16, Math.max(2, Number(a.frames) || 8));
  const times = Array.isArray(a.times) && a.times.length
    ? (a.times as number[]).slice(0, 16).sort((x, y) => x - y)
    : Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
  const columns = Math.min(times.length, Math.max(1, Number(a.columns) || 4));
  const svg = c ? sheetSvg(c.draw(times, '#ffffff').map((one, i) => ({ svg: one, at: times[i] })), compOf(s.project), columns) : await s.contactSheet(times, { columns });
  const perCell = { preview: 240, medium: 400, final: 720 }[(a.quality as Quality) ?? 'preview'];
  return { times: times.map(Math.round), columns, durationMs, png: await png(svg, perCell * columns) };
}

/** What `exportFile` can build with no browser and no video encoder. runtime is a character that is alive. */
export const FILE_FORMATS = ['lottie', 'dotlottie', 'runtime', 'blooby', 'png', 'svg'] as const;

export interface ExportedFile {
  filename: string; mimeType: string; bytes: Uint8Array<ArrayBuffer>;
  /** what the format could not carry */
  warnings: string[];
  info: Record<string, unknown>;
}

const read = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

export async function exportFile(s: EditorSession, a: Args, png: AnyRaster): Promise<ExportedFile> {
  const project: Project = structuredClone(s.project);
  await ensureFonts(project);
  const at = typeof a.atMs === 'number' ? a.atMs : 0;
  const base = (project.name || 'blooby').replace(/[^\w-]+/g, '-').toLowerCase();
  const background = (a.background as string | undefined) ?? null;
  const c = life(project, a), svgAt = async () => (c ? c.draw([at], background)[0] : s.frameSvg(at, { background }));
  if (c && ['lottie', 'dotlottie', 'runtime', 'blooby'].includes(String(a.format))) {
    const bad = film(project.puppet!).problems;
    if (bad.length) throw new CapabilityError('PUPPET_PROBLEMS', `The character has ${bad.length} problem(s), the first on line ${bad[0].line}: ${bad[0].message}`, { suggestion: 'character_get lists them; character_edit fixes them.' });
    if (a.format === 'dotlottie') { const f = await toDotLottie(c.p, { background }); return { filename: f.filename, mimeType: 'application/zip', bytes: await read(f.blob), warnings: f.warnings, info: { states: c.p.layers.flatMap((l) => l.states.map((x) => x.name)) } }; }
    if (a.format === 'blooby') return { ...await toBlooby(c.p), mimeType: 'application/octet-stream', info: { states: c.p.layers.flatMap((l) => l.states.map((x) => x.name)) } };
    const target = String(a.target ?? (COMPONENTS ? 'react-native' : 'web')), make = ({ web: toWeb, html: toPage, ...(COMPONENTS ? { react: toReact, 'react-native': toReactNative } : {}) } as Record<string, typeof toWeb>)[target];
    if (a.format === 'runtime' && !make) throw new CapabilityError('INVALID_VALUE', PUT_AWAY, { field: 'target', suggestion: 'target web is one JavaScript file for any page; format dotlottie keeps its states for a player.' });
    const f = a.format === 'lottie' ? toLottie(c.p, { ...c.shot, background }) : make(c.p);
    return { filename: f.filename, mimeType: a.format === 'lottie' ? 'application/json' : f.filename.endsWith('.html') ? 'text/html' : 'text/plain', bytes: new TextEncoder().encode(f.text), warnings: f.warnings, info: {} };
  }
  switch (a.format) {
    case 'lottie': {
      const r = bakeLottie(project, { background, name: base, ...(typeof a.fromMs === 'number' ? { from: a.fromMs } : {}), ...(typeof a.toMs === 'number' ? { to: a.toMs } : {}) });
      return { filename: `${base}.json`, mimeType: 'application/json', bytes: new TextEncoder().encode(JSON.stringify(r.json)), warnings: [...r.warnings, ...r.skipped.map((x) => `skipped: ${x}`)], info: { frames: r.frames, keyframes: r.keyframeCount } };
    }
    case 'dotlottie': {
      const r = await buildDotLottie(project, { background });
      return { filename: `${base}.lottie`, mimeType: 'application/zip', bytes: await read(r.blob), warnings: r.warnings, info: { animations: r.animations, states: project.timelines.map((t) => t.name), stateMachineId: machineOf(project).id } };
    }
    case 'runtime': {
      if (!COMPONENTS) throw new CapabilityError('INVALID_VALUE', PUT_AWAY, { field: 'format', suggestion: 'dotlottie has every state and the state machine.' });
      const r = await buildRuntimePack(project, { background });
      return { filename: `${base}-react-native.zip`, mimeType: 'application/zip', bytes: await read(r.blob), warnings: r.warnings, info: {} };
    }
    case 'blooby': throw new CapabilityError('INVALID_VALUE', 'A .blooby file is made from a character (.bloobypuppet), and this project is a round mascot.', { field: 'format', suggestion: 'dotlottie has every state and the state machine.' });
    case 'png':
      return { filename: `${base}-${Math.round(at)}ms.png`, mimeType: 'image/png', bytes: await png(await svgAt(), typeof a.width === 'number' ? a.width : compOf(project).width * 2), warnings: [], info: { atMs: at } };
    case 'svg':
      return { filename: `${base}-${Math.round(at)}ms.svg`, mimeType: 'image/svg+xml', bytes: new TextEncoder().encode(await svgAt()), warnings: [], info: { atMs: at } };
    default: throw new CapabilityError('INVALID_VALUE', `Unknown format "${a.format}".`);
  }
}
