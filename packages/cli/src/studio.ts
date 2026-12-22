import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  activeTimeline, CapabilityError, defaultProject, downloadFont, EditorSession, ensureFonts, exportFile, missingFonts, packProject,
  rasterizer, SCHEMA_VERSION, searchPresets, setFontSource, unzip, type ExportedFile, type Project, type Raster,
} from '@blooby/studio/engine';

/**
 * A Blooby project as a file on this computer: opened into the studio's own headless session,
 * written back the way the editor's "Download project file" writes it. The command line and the
 * local MCP server both work through here.
 */

export interface OpenFile {
  path: string;
  session: EditorSession;
  /** the file's text as last read or written — how someone else's change is noticed */
  disk: string;
  savedRevision: number;
}

const fail = (code: string, message: string, details: Record<string, unknown> = {}) => new CapabilityError(code, message, details);

/** `mascot` finds `mascot.blooby.json` when there is no file called `mascot`. */
export function projectPath(file: string): string {
  const path = resolve(file);
  return existsSync(path) || /\.(json|puppet)$/.test(path) ? path : existsSync(`${path}.bloobypuppet`) && !existsSync(`${path}.blooby.json`) ? `${path}.bloobypuppet` : `${path}.blooby.json`;
}

/** What a project's file holds: of a character its text, of a mascot the whole document. */
export const fileText = (path: string, p: Project) => (path.endsWith('.bloobypuppet') ? p.puppet ?? '' : JSON.stringify(packProject(p), null, 2));

export async function openProject(file: string): Promise<OpenFile> {
  const path = projectPath(file);
  const disk = await readFile(path, 'utf8').catch(() => {
    throw fail('NO_FILE', `There is no file ${path}.`, { field: 'file', suggestion: `blooby new ${file} creates one.` });
  });
  if (path.endsWith('.bloobypuppet')) { const session = await EditorSession.open({ ...defaultProject(), name: basename(path, '.bloobypuppet'), puppet: disk }); return { path, session, disk, savedRevision: session.revision }; }
  let doc: Project;
  try { doc = JSON.parse(disk); } catch { throw fail('NOT_A_PROJECT', `${path} is not JSON.`, { field: 'file' }); }
  if (!doc || typeof doc !== 'object' || !('rig' in doc)) throw fail('NOT_A_PROJECT', `${path} is not a Blooby project.`, { field: 'file', suggestion: 'A project comes from blooby new, or from the editor: More → Download project file.' });
  if ((doc.schemaVersion ?? 0) > SCHEMA_VERSION) {
    throw fail('NEWER_FILE', `${path} was saved by a newer Blooby; saving it here could lose parts of it.`, { field: 'file', suggestion: 'npm install @divyanshu-patil/blooby@latest' });
  }
  const session = await EditorSession.open(doc);
  return { path, session, disk, savedRevision: session.revision };
}

/** Refuse to go on when the file is no longer what was read. */
export async function assertUnchanged(o: OpenFile) {
  if (await readFile(o.path, 'utf8').catch(() => null) !== o.disk) {
    throw fail('FILE_CHANGED', `${o.path} changed on disk since it was read, so nothing was written.`, { field: 'file', suggestion: 'Read it again (project_open, or run the command again), then redo the edit.' });
  }
}

/** Whole or not at all: written beside the file, then renamed over it. */
export async function writeWhole(path: string, data: string | Uint8Array, mode?: number) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.${basename(path)}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`);
  try { await writeFile(tmp, data, { flush: true, mode }); await rename(tmp, path); } catch (e) { await rm(tmp, { force: true }); throw e; }
}

/**
 * ponytail: the check and the rename are two steps, so a write landing in the millisecond
 * between them is lost. A lock file if two agents ever share one project.
 */
export async function saveProject(o: OpenFile): Promise<boolean> {
  if (o.session.revision === o.savedRevision) return false;
  await assertUnchanged(o);
  const text = fileText(o.path, o.session.project);
  await writeWhole(o.path, text);
  o.disk = text;
  o.savedRevision = o.session.revision;
  return true;
}

/**
 * A new project: the default mascot at rest, in one looping state with nothing on its
 * timeline. (The editor's own starts with four demo clips; here they would only be in the way.)
 */
export async function createProject(file: string, o: { preset?: string; name?: string; force?: boolean } = {}): Promise<OpenFile> {
  const asked = resolve(file);
  const path = asked.endsWith('.json') ? asked : `${asked}.blooby.json`;
  const old = await readFile(path, 'utf8').catch(() => null);
  if (old !== null && !o.force) throw fail('FILE_EXISTS', `${path} already exists.`, { field: 'file', suggestion: 'Choose another name, or pass --force to replace it.' });
  const session = await EditorSession.open(defaultProject());
  for (const b of activeTimeline(session.project).blocks) await session.invoke('remove_block', { block: b.id });
  await session.rename(o.name ?? basename(path).replace(/(\.blooby)?\.json$/, ''));
  if (o.preset) {
    const { presets } = session.project, ref = o.preset.toLowerCase();
    const preset = presets.find((p) => p.id === o.preset || p.name.toLowerCase() === ref);
    if (!preset) {
      const near = searchPresets(presets, o.preset, 5).map((p) => p.name);
      throw fail('NOT_FOUND', `There is no preset "${o.preset}".`, { field: 'preset', suggestion: near.length ? `Closest: ${near.join(', ')}.` : 'blooby find <words> searches them.' });
    }
    await session.invoke('add_preset_to_timeline', { preset: preset.id });
    await session.invoke('set_timeline', { durationMs: preset.durationMs, loop: true });
  } else await session.invoke('set_timeline', { loop: true });
  const made: OpenFile = { path, session, disk: '', savedRevision: -1 };
  const text = JSON.stringify(packProject(session.project), null, 2);
  await writeWhole(path, text);
  return Object.assign(made, { disk: text, savedRevision: session.revision });
}

/** Look at another state without saving that it was looked at. */
export async function showState(o: OpenFile, name: string) {
  const { timelines } = o.session.project;
  const tl = timelines.find((t) => t.id === name || t.name.toLowerCase() === name.toLowerCase());
  if (!tl) throw fail('NOT_FOUND', `There is no state "${name}".`, { field: 'state', suggestion: `States: ${timelines.map((t) => t.name).join(', ')}.` });
  await o.session.invoke('editor_set_active_timeline', { id: tl.id });
}

// ---------------------------------------------------------------------------
// drawing

let raster: Raster | undefined;
export const png: Raster = (svg, width) => {
  if (!raster) {
    // loaded on first use: a native binary most commands never need
    const { Resvg } = createRequire(import.meta.url)('@resvg/resvg-js');
    raster = rasterizer(Resvg);
  }
  return raster(svg, width);
};

/** Blooby's own folder on this computer: fonts, kept characters, the linked account. Safe to delete; it is made again. */
export const homeDir = () => process.env.BLOOBY_HOME ?? join(homedir(), '.blooby');

// a font file is fetched once per computer, then read from the cache
setFontSource(async (url, name) => {
  const file = join(homeDir(), 'fonts', url.split('/').slice(-2).join('-').replace(/[^\w.-]/g, ''));
  const hit = await readFile(file).catch(() => null);
  if (hit) return new Uint8Array(hit).buffer;
  const got = await downloadFont(url, name);
  await writeWhole(file, new Uint8Array(got)).catch(() => { /* an unwritable cache costs a download next time, nothing else */ });
  return got;
});

/** Text is drawn in its own typeface or not at all. */
export async function loadFonts(p: Project) {
  if (await ensureFonts(p)) return;
  throw fail('FONT_UNAVAILABLE', `These fonts are neither cached nor reachable: ${missingFonts(p).join(', ')}.`, { suggestion: 'Go online once so they can be cached, or set another family with set_text_font.' });
}

// ---------------------------------------------------------------------------
// files

export interface Made { files: string[]; warnings: string[]; info: Record<string, unknown> }

/** Everything but video. `out` may be a file, or a folder to put it in. */
export async function exportTo(o: OpenFile, format: string, out: string | undefined, a: Record<string, unknown>, strict = false, build?: () => ExportedFile): Promise<Made> {
  const { session } = o;
  await loadFonts(session.project);
  const made = build?.() ?? await exportFile(session, { ...a, format: format === 'react-native' ? 'runtime' : format }, png);
  if (strict && made.warnings.length) {
    throw fail('EXPORT_DROPPED', `${format} cannot carry everything in this project, and --strict was asked for.`, { warnings: made.warnings, suggestion: 'Remove what is named, or export an image or video format.' });
  }
  const target = resolve(out ?? '.');
  const folder = /[\\/]$/.test(out ?? './') || out === '.' || !/\.\w+$/.test(target);
  // the React Native pack is several files: a folder gets them unpacked, a .zip gets the zip
  if (format === 'react-native' && folder) {
    const files: string[] = [];
    for (const [name, data] of await unzip(made.bytes)) { files.push(join(target, name)); await writeWhole(files.at(-1)!, data); }
    return { files, warnings: made.warnings, info: made.info };
  }
  const path = folder ? join(target, made.filename) : target;
  await writeWhole(path, made.bytes);
  return { files: [path], warnings: made.warnings, info: made.info };
}
