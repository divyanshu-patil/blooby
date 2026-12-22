import { compOf } from '../core/comp';
import { machineOf } from '../core/stateMachine';
import { activeTimeline, type Project } from '../core/types';
import { bakeLottie } from '../export/lottie';
import { buildDotLottie } from '../export/dotlottie';
import { buildRuntimePack } from '../export/runtime';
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
export type Raster = (svg: string, width: number) => Uint8Array<ArrayBuffer>;

interface ResvgLike {
  new (svg: string, options: Record<string, unknown>): { render(): { asPng(): Uint8Array } };
}

/**
 * A Raster from the `Resvg` class of @resvg/resvg-js.
 *
 * Reading the system's fonts costs seconds and only live text needs them: a layer whose
 * face is loaded is drawn as outlines (core/fonts.ts), so most frames have no <text> at all.
 */
export const rasterizer = (Resvg: unknown): Raster => (svg, width) =>
  new (Resvg as ResvgLike)(svg, {
    fitTo: { mode: 'width', value: Math.round(Math.min(2400, Math.max(64, width))) },
    font: { loadSystemFonts: svg.includes('<text') }, background: 'rgba(0,0,0,0)',
  }).render().asPng() as Uint8Array<ArrayBuffer>;

export const QUALITY = { preview: 360, medium: 720, final: 1440 } as const;
type Quality = keyof typeof QUALITY;

const obj = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({ type: 'object', properties, required, additionalProperties: false });
const num = { type: 'number' }, str = { type: 'string' }, bool = { type: 'boolean' };
const quality = { type: 'string', enum: Object.keys(QUALITY), description: 'preview 360px (cheap, for iterating), medium 720px, final 1440px' };

/** The two ways to look, as capabilities — a host adds its own handler and registers them. */
export const RENDER_FRAME = {
  id: 'render_frame', title: 'Render a frame', category: 'render', mutates: false, scope: 'render:read',
  description: 'Renders the open project at atMs (default: the playhead) and returns the IMAGE — the same renderer as the editor\'s stage. Use it after every meaningful change: look, then fix. quality "preview" is cheap. viewport: true renders what viewport_set framed. background: a CSS colour (default transparent over white).',
  inputSchema: obj({ atMs: num, quality, background: str, viewport: bool }), examples: [{ atMs: 2400, quality: 'preview' }],
} satisfies Partial<Capability>;
export const RENDER_SEQUENCE = {
  id: 'render_sequence', title: 'Render a contact sheet', category: 'render', mutates: false, scope: 'render:read',
  description: 'Several moments of the animation in ONE image, each labelled with its time — how to see motion (a jump\'s arc, a squash, a loop closing) in a single look. frames 2-16 evenly from fromMs to toMs (default the whole timeline), or exact times.',
  inputSchema: obj({ fromMs: num, toMs: num, frames: num, times: { type: 'array', items: num }, columns: num, quality }), examples: [{ fromMs: 0, toMs: 1200, frames: 8 }],
} satisfies Partial<Capability>;

type Args = Record<string, unknown>;

export async function renderFrame(s: EditorSession, a: Args, png: Raster) {
  const at = typeof a.atMs === 'number' ? a.atMs : await s.read((ed) => ed.playhead);
  const width = QUALITY[(a.quality as Quality) ?? 'preview'];
  const svg = await s.frameSvg(at, { background: (a.background as string) ?? '#ffffff', viewport: a.viewport === true });
  return { atMs: at, width, png: png(svg, width) };
}

export async function renderSequence(s: EditorSession, a: Args, png: Raster) {
  const durationMs = activeTimeline(s.project).timelineDurationMs;
  const from = Number(a.fromMs ?? 0), to = Number(a.toMs ?? durationMs), n = Math.min(16, Math.max(2, Number(a.frames) || 8));
  const times = Array.isArray(a.times) && a.times.length
    ? (a.times as number[]).slice(0, 16)
    : Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
  const columns = Math.min(times.length, Math.max(1, Number(a.columns) || 4));
  const svg = await s.contactSheet(times, { columns });
  const perCell = { preview: 240, medium: 400, final: 720 }[(a.quality as Quality) ?? 'preview'];
  return { times: times.map(Math.round), columns, durationMs, png: png(svg, perCell * columns) };
}

/** What `exportFile` can build with no browser and no video encoder. */
export const FILE_FORMATS = ['lottie', 'dotlottie', 'runtime', 'png', 'svg'] as const;

export interface ExportedFile {
  filename: string; mimeType: string; bytes: Uint8Array<ArrayBuffer>;
  /** what the format could not carry */
  warnings: string[];
  info: Record<string, unknown>;
}

const read = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

export async function exportFile(s: EditorSession, a: Args, png: Raster): Promise<ExportedFile> {
  const project: Project = structuredClone(s.project);
  const at = typeof a.atMs === 'number' ? a.atMs : 0;
  const base = (project.name || 'blooby').replace(/[^\w-]+/g, '-').toLowerCase();
  const background = (a.background as string | undefined) ?? null;
  const svgAt = () => s.frameSvg(at, { background });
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
      const r = await buildRuntimePack(project, { background });
      return { filename: `${base}-react-native.zip`, mimeType: 'application/zip', bytes: await read(r.blob), warnings: r.warnings, info: {} };
    }
    case 'png':
      return { filename: `${base}-${Math.round(at)}ms.png`, mimeType: 'image/png', bytes: png(await svgAt(), typeof a.width === 'number' ? a.width : compOf(project).width * 2), warnings: [], info: { atMs: at } };
    case 'svg':
      return { filename: `${base}-${Math.round(at)}ms.svg`, mimeType: 'image/svg+xml', bytes: new TextEncoder().encode(await svgAt()), warnings: [], info: { atMs: at } };
    default: throw new CapabilityError('INVALID_VALUE', `Unknown format "${a.format}".`);
  }
}
