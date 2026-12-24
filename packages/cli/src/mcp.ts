import { existsSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult, type Tool } from '@modelcontextprotocol/sdk/types.js';
import {
  activeTimeline, capabilities, capability, CapabilityError, defaultProject, EditorSession, EVERYDAY, INVOKE, LIFE, MCP_WORKFLOW, registerCapabilities,
  RENDER_FRAME, RENDER_SEQUENCE, REPORT_HELP, REPORT_SCHEMA, renderFrame, renderSequence, resultText, toTool, type Capability,
} from '@blooby/studio/engine';
import { nextSteps } from './describe';
import { makeFile } from './formats';
import { FORMATS, PUPPET_FORMATS } from './names';
import type { Report } from './report';
import { assertUnchanged, createProject, loadFonts, openProject, png, saveProject, type OpenFile } from './studio';

/**
 * The studio as a local MCP server over stdio: the same registry and the same everyday tools
 * as the cloud one (apps/api/src/services/mcp), on a project file instead of an account.
 * Every edit is written to the file as it is made.
 */

type Args = Record<string, unknown>;
interface Out { summary: string; data?: unknown; image?: Uint8Array; warnings?: string[] }

const str = { type: 'string' }, num = { type: 'number' }, bool = { type: 'boolean' };
const own = (id: string, title: string, description: string, properties: Args, required: string[], mutates = false): Omit<Capability, 'kind' | 'since' | 'reversible' | 'requires'> => ({
  id, title, category: id === 'export' ? 'export' : 'project', mutates, scope: id === 'export' ? 'export:write' : 'project:write', description,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
});

const LOCAL = [
  own('project_open', 'Open a project file', 'Opens a .blooby.json or .bloobypuppet file; every other tool then works on it. Also how to pick the file up again after it changed on disk. path is relative to the folder this server was started in.', { path: str }, ['path']),
  own('project_create', 'Create a project file', 'Creates a .blooby.json file holding the default mascot at rest, or a finished animation when preset names one, and opens it. A path that ends in .bloobypuppet makes a rule-based character instead: from names a ready one (bram, juno, otis, pip, lotl, volt, hoot, streak; mika, dex and suki play a whole scene) or an .svg file, or it is a small one to grow.', { path: str, preset: str, name: str, from: str }, ['path'], true),
  own('export', 'Export to a file', 'Writes the open project to path. lottie: the state shown. dotlottie: every state and the state machine. react-native: that with its component, in a folder. live: one component the app owns, whose head, eyes and mood move at runtime — for a mascot that follows a finger or live data (target react-native or react; poses { "Happy": 1200 } picks the moment of a state that is its mood). mp4, webm, gif: fps, scale, background ("transparent" is webm only). png, svg: atMs. Returns the files, what the format could not carry, and what is left to do in the app.',
    { format: { type: 'string', enum: [...new Set([...FORMATS, ...PUPPET_FORMATS])] }, path: str, atMs: num, fromMs: num, toMs: num, width: num, background: str, fps: num, scale: num, target: { type: 'string', enum: ['react-native', 'react', 'web', 'html'] }, ...LIFE, poses: { type: 'object', additionalProperties: num }, strict: bool }, ['format', 'path']),
  { ...own('report_issue', 'Tell Blooby what went wrong', REPORT_HELP, {}, []), category: 'agent' as const, inputSchema: REPORT_SCHEMA },
];

/** The shared guides name the cloud's tools; the local ones that do the same are called this.
 *  Run over JSON text too, so no pattern may cross a quote or an escape. */
const RENAMED: [RegExp, string][] = [
  [/6\. SAVE — project_save[^\n\\"]*/, '6. SHIP — every edit is already in the file. export { format, path } writes Lottie, dotLottie or an app component.'],
  [/\bpreset_search\b/g, 'search_presets'], [/\bpreset_get\b/g, 'get_preset'], [/\bpreset_apply\b/g, 'add_preset_to_timeline'], [/\bexport_start\b/g, 'export'],
];
const local = (s: string) => RENAMED.reduce((t, [from, to]) => t.replace(from, to), s);

const INSTRUCTIONS = `Blooby designs and animates mascots, on this computer: no account, and nothing leaves it but what you write in report_issue. A project is a .blooby.json file; a rule-based character is a .bloobypuppet file.
Start with project_open or project_create, then editor_get_state and render_frame to SEE it.
Every edit is written to the file as it is made. history_undo works until this server stops; after that, git is the history.
Send many edits through batch_execute. Look with render_sequence, then critique, then export.
When a tool fails without saying why, when there is no tool for something, or when you had to work around Blooby: report_issue, then carry on.

${local(MCP_WORKFLOW)}`;

export interface Local { root: string; open: OpenFile | null }

/** A path under the root, symlinks followed — the server touches nothing outside it. */
export function inside(root: string, path: unknown): string {
  const full = resolve(root, String(path));
  let there = full;
  while (!existsSync(there)) there = dirname(there);
  const rel = relative(realpathSync(root), join(realpathSync(there), relative(there, full)));
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new CapabilityError('OUTSIDE_ROOT', `${full} is outside ${root}.`, { field: 'path', suggestion: 'Use a path inside that folder. A person can allow another with blooby mcp --root <folder>.' });
  }
  return full;
}

const opened = (l: Local) => {
  if (!l.open) throw new CapabilityError('NO_PROJECT', 'No project is open.', { suggestion: 'project_open { path } opens a .blooby.json file; project_create { path } makes one.' });
  return l.open;
};
const about = async (o: OpenFile) => ({ path: o.path, state: (await o.session.invoke('editor_get_state', { level: 'standard' })).result });

const HANDLERS: Record<string, (l: Local, a: Args) => Promise<Out>> = {
  async project_open(l, a) {
    l.open = await openProject(inside(l.root, a.path));
    return { summary: `Opened ${l.open.path}`, data: await about(l.open) };
  },
  async project_create(l, a) {
    if (String(a.path).endsWith('.bloobypuppet')) { const { newPuppet } = await import('./puppet'), from = a.from as string | undefined; const made = await newPuppet(inside(l.root, a.path), from && /\.svg$/i.test(from) ? inside(l.root, from) : from); l.open = await openProject(made.path); return { summary: `Created ${made.path}`, data: await about(l.open), warnings: made.warnings }; }
    l.open = await createProject(inside(l.root, a.path), { preset: a.preset as string | undefined, name: a.name as string | undefined });
    return { summary: `Created ${l.open.path}`, data: await about(l.open) };
  },
  async report_issue(_l, a) {
    const { report } = await import('./report');
    const r = await report({ ...(a as unknown as Report), source: 'mcp' });
    return { summary: r.sent ? 'Reported. Thank you: the people who make Blooby read these.' : `${r.why}${r.waiting ? ': kept, and sent with the next report' : ''}`, data: r };
  },
  async render_frame(l, a) {
    const { session } = opened(l);
    await loadFonts(session.project);
    const { png: image, ...data } = await renderFrame(session, a, png);
    return { summary: `Frame at ${(data.atMs / 1000).toFixed(2)}s`, image, data: { ...data, state: activeTimeline(session.project).name } };
  },
  async render_sequence(l, a) {
    const { session } = opened(l);
    await loadFonts(session.project);
    const { png: image, ...data } = await renderSequence(session, a, png);
    return { summary: `${data.times.length} frames`, image, data };
  },
  async export(l, a) {
    const o = opened(l);
    const { path, format, strict, ...rest } = a;
    if (o.path.endsWith('.bloobypuppet')) { const { exportPuppet } = await import('./puppet'), { do: cues, ...more } = rest, made = await exportPuppet(o.path, String(format), inside(l.root, path), { ...more, cues: cues as string | undefined }, strict === true); return { summary: `Exported ${made.format}`, data: { files: made.files, ...made.info, next: nextSteps(`puppet:${made.format}`, made.files[0], made.info) }, warnings: made.warnings }; }
    const made = await makeFile(o, String(format), inside(l.root, path), rest, strict === true);
    return { summary: `Exported ${format}`, data: { files: made.files, ...made.info, next: nextSteps(String(format), made.files[0], made.info) }, warnings: made.warnings };
  },
};

let scratch: Promise<EditorSession> | undefined;

async function dispatch(l: Local, id: string, args: Args): Promise<Out & { meta?: Args }> {
  const cap = capability(id);
  if (!cap) throw new CapabilityError('UNKNOWN_CAPABILITY', `There is no capability "${id}".`, { suggestion: 'capabilities_search { query } lists them.' });
  if (Object.hasOwn(HANDLERS, id)) return HANDLERS[id](l, args);
  if (!l.open && !cap.requires.includes('project')) {
    // the guides and the search answer before anything is open
    const r = await (await (scratch ??= EditorSession.open(defaultProject()))).invoke(id, args);
    return { summary: r.summary, data: r.result };
  }
  const o = opened(l);
  if (cap.mutates && o.path.endsWith('.bloobypuppet') && (cap.kind === 'edit' || cap.kind === 'action') && cap.id !== 'editor_set_puppet') throw new CapabilityError('IS_A_CHARACTER', `${o.path} is a character, which is its text.`, { suggestion: 'character_get reads it, character_edit { edits: [{ find, replace }] } changes it.' });
  // before, not only after: an edit refused because the file moved on must not stay in memory
  if (cap.mutates) await assertUnchanged(o);
  const { summary, result, warnings, ok: _ok, ...meta } = await o.session.invoke(id, args);
  await saveProject(o);
  return { summary, data: result, meta, warnings };
}

export async function callTool(l: Local, name: string, raw: Args): Promise<CallToolResult> {
  const id = name === 'invoke' ? String(raw.capability ?? '') : name;
  try {
    const out = await dispatch(l, id, (name === 'invoke' ? raw.args as Args : raw) ?? {});
    const payload = { ok: true, summary: out.summary, ...out.meta, ...(out.data !== undefined ? { result: out.data } : {}), ...(out.warnings?.length ? { warnings: out.warnings } : {}) };
    return { content: [
      ...(out.image ? [{ type: 'image' as const, data: Buffer.from(out.image).toString('base64'), mimeType: 'image/png' }] : []),
      { type: 'text', text: local(resultText(payload)) },
    ] };
  } catch (e) {
    const error = e instanceof CapabilityError ? e.toJSON() : { code: 'INTERNAL', message: e instanceof Error ? e.message : String(e) };
    return { isError: true, content: [{ type: 'text', text: local(resultText({ ok: false, error })) }] };
  }
}

const MORE = new Set(['search_presets', 'get_preset', 'add_preset_to_timeline', ...Object.keys(HANDLERS)]);

export async function createServer(root: string, file?: string): Promise<{ server: Server; local: Local }> {
  registerCapabilities([...LOCAL, RENDER_FRAME, RENDER_SEQUENCE].map((c) => ({ ...c, kind: 'server', since: '1.0.0', reversible: false, requires: [] })));
  const l: Local = { root: resolve(root), open: null };
  if (file) l.open = await openProject(inside(l.root, file));
  const server = new Server({ name: 'blooby', title: 'Blooby (local)', version: '1.0.0' }, { capabilities: { tools: {} }, instructions: INSTRUCTIONS });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [...capabilities().filter((c) => EVERYDAY.has(c.id) || MORE.has(c.id)).map((c) => { const t = toTool(c); return { ...t, description: local(t.description) }; }), INVOKE] as Tool[],
  }));
  // one at a time: each call reads the file, edits and writes it, and two at once would race on it
  let tail: Promise<unknown> = Promise.resolve();
  server.setRequestHandler(CallToolRequestSchema, (req) => {
    const run = tail.then(() => callTool(l, req.params.name, (req.params.arguments ?? {}) as Args));
    tail = run;
    return run;
  });
  return { server, local: l };
}

export async function serve(root: string, file?: string, transport?: Transport) {
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const { server } = await createServer(root, file);
  await server.connect(transport ?? new StdioServerTransport());
}
