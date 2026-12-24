import { randomUUID } from 'node:crypto';
import { renderAsync } from '@resvg/resvg-js';
import {
  activeTimeline, builtinPresets, CapabilityError, compOf, defaultProject, EditorSession, exportFile, FILE_FORMATS, LIFE, presetData, presetTags,
  registerCapabilities, RENDER_FRAME, RENDER_SEQUENCE, REPORT_HELP, REPORT_SCHEMA, renderFrame, renderSequence, SCHEMA_VERSION, searchPresets, threadedRasterizer, type Capability, type JsonSchema, type Preset, type Project,
} from '@blooby/studio/engine';
import { env } from '../../config/env.js';
import { createReportDto } from '../../dtos/reports/index.js';
import { assetsService } from '../assets.service.js';
import { projectsService } from '../projects.service.js';
import { reportsService } from '../reports.service.js';
import { putExport } from '../storage.service.js';
import { HttpError } from '../../utils/httpError.js';
import { sharedState } from '../../utils/sharedState.js';
import { forgetLibrary, libraryFor, openProjectOf, rememberOpen, workspace, type OpenProject } from './workspace.js';
import type { Principal } from './auth.service.js';

/**
 * The capabilities that need the server rather than an editor session: which project is
 * open, the cloud library, PNG rendering, export files, jobs and the agent run record.
 * They join the same registry as the editor's own (see packages/studio/src/engine/registry.ts),
 * so discovery, scopes and the MCP tool list treat them identically.
 */

export interface Run {
  runId: string; startedAt: string; goal: string | null; projects: string[];
  ops: { at: string; capability: string; ok: boolean; summary: string; error?: string }[];
  created: number; changed: number; errors: number;
}

/**
 * One MCP request: who, which project is current, and the run so far. The transport is
 * stateless, so the open project and the run are loaded per request (`connFor`) and the run
 * is written back after each call (`saveRun`) — whichever instance serves the next one.
 */
export interface Conn {
  principal: Principal;
  projectId: string | null;
  run: Run;
}

export interface HostResult {
  summary: string;
  data?: unknown;
  images?: { data: string; mimeType: string }[];
  resources?: { uri: string; mimeType: string; text?: string; blob?: string }[];
  warnings?: string[];
  /** operation fields (revision, created, changed…) shown beside `result`, not inside it */
  meta?: Record<string, unknown>;
}

export const newRun = (goal: string | null = null): Run => ({
  runId: `run_${randomUUID().slice(0, 8)}`, startedAt: new Date().toISOString(), goal, projects: [], ops: [], created: 0, changed: 0, errors: 0,
});

/** A run belongs to one person in one client — Claude and Cursor on the same account keep their own. */
const runKey = (p: Principal) => `mcp:run:${p.userId}:${p.clientId}`;
export async function connFor(principal: Principal): Promise<Conn> {
  const [projectId, run] = await Promise.all([openProjectOf(principal.userId), sharedState.get<Run>(runKey(principal))]);
  return { principal, projectId, run: run ?? newRun() };
}
export const saveRun = (conn: Conn) => sharedState.set(runKey(conn.principal), conn.run, 24 * 3600);

/** Note which project this person is working on, for this call and the next one. */
export async function setProject(conn: Conn, projectId: string) {
  conn.projectId = projectId;
  if (!conn.run.projects.includes(projectId)) conn.run.projects.push(projectId);
  await rememberOpen(conn.principal.userId, projectId);
}

/**
 * The project this person works on, opened and synced — or a refusal they can act on.
 *
 * `conn.projectId` is the project the person last opened (`connFor` loads it per request), so
 * "the project I opened" survives every call arriving on a fresh connection.
 */
export async function current(conn: Conn): Promise<{ o: OpenProject; warning: string | null }> {
  const { projectId } = conn;
  if (!projectId) {
    const recent = await projectsService.list(conn.principal.userId, { limit: 5, sort: 'recent' })
      .then((p) => p.items.map((x) => ({ id: x.id, name: x.name }))).catch(() => []);
    throw new CapabilityError('NO_PROJECT', 'No project is open.', {
      recentProjects: recent,
      suggestion: recent.length
        ? `project_open { projectId: "${recent[0].id}" } opens “${recent[0].name}”, your most recent. project_create { name } starts a new one.`
        : 'project_create { name } starts one.',
    });
  }
  const o = await workspace.open(conn.principal.userId, projectId).catch(asCapabilityError);
  await setProject(conn, projectId);
  return { o, warning: await workspace.sync(o) };
}

/**
 * A throwaway session for the capabilities that do not need a document — capability search,
 * the guides. Without it an agent could not look anything up before opening a project.
 */
let scratch: Promise<EditorSession> | null = null;
export const scratchSession = () => (scratch ??= EditorSession.open(defaultProject()));

function asCapabilityError(e: unknown): never {
  if (e instanceof CapabilityError) throw e;
  if (e instanceof HttpError) {
    const code = e.status === 404 ? 'NOT_FOUND' : e.status === 403 ? 'FORBIDDEN' : e.status === 409 ? 'REVISION_CONFLICT' : e.status === 413 ? 'TOO_LARGE' : 'REQUEST_FAILED';
    throw new CapabilityError(code, e.message);
  }
  throw e;
}

// ---------------------------------------------------------------------------
// rendering

/** SVG → PNG, through the same rasteriser the command line uses (engine/output.ts), off the thread that answers requests. */
export const png = threadedRasterizer(renderAsync);

// ---------------------------------------------------------------------------
// jobs

/**
 * An export. It runs to the end inside the call that started it — on a serverless host the
 * instance is frozen once the response is sent, so a job "in the background" would never
 * finish. The record lives in sharedState so job_get works from any instance; the file's
 * bytes stay on the instance that made it, and anywhere else are fetched back from storage.
 */
interface Job {
  id: string; userId: string; label: string; status: 'running' | 'done' | 'failed' | 'cancelled'; progress: number;
  startedAt: string; finishedAt?: string; error?: string;
  result?: { filename: string; mimeType: string; size: number; url: string | null; warnings: string[]; info: Record<string, unknown> };
}
type Made = Omit<NonNullable<Job['result']>, 'size' | 'url'> & { bytes: Buffer };
const JOB_TTL = 30 * 60;
const jobsKey = (userId: string) => `mcp:jobs:${userId}`;
const files = new Map<string, { at: number; bytes: Buffer }>();
setInterval(() => { for (const [id, f] of files) if (Date.now() - f.at > JOB_TTL * 1000) files.delete(id); }, 60_000).unref();

async function runJob(userId: string, label: string, work: (job: Job) => Promise<Made>): Promise<Job> {
  const job: Job = { id: `job_${randomUUID().slice(0, 8)}`, userId, label, status: 'running', progress: 0, startedAt: new Date().toISOString() };
  await sharedState.hset(jobsKey(userId), job.id, job, JOB_TTL);
  try {
    const { bytes, ...r } = await work(job);
    // the download link is a convenience: a storage hiccup must not lose the file itself
    const url = await putExport(userId, job.id, r.filename, bytes, r.mimeType).then((x) => x.url).catch(() => null);
    files.set(job.id, { at: Date.now(), bytes });
    Object.assign(job, { result: { ...r, size: bytes.length, url }, status: 'done', progress: 1 });
  } catch (e) {
    Object.assign(job, { status: 'failed', error: e instanceof Error ? e.message : String(e) });
  }
  job.finishedAt = new Date().toISOString();
  // cancelled from another call while it ran: that word stands
  if ((await sharedState.hget<Job>(jobsKey(userId), job.id))?.status === 'cancelled') job.status = 'cancelled';
  await sharedState.hset(jobsKey(userId), job.id, job, JOB_TTL);
  return job;
}

async function jobOf(conn: Conn, id: unknown) {
  const j = await sharedState.hget<Job>(jobsKey(conn.principal.userId), String(id));
  if (!j) throw new CapabilityError('NOT_FOUND', `No job "${id}".`, { suggestion: 'job_list shows your recent jobs.' });
  return j;
}
const jobView = (j: Job) => ({
  jobId: j.id, label: j.label, status: j.status, progress: j.progress, startedAt: j.startedAt, finishedAt: j.finishedAt ?? null, error: j.error ?? null,
  ...(j.result ? { file: { filename: j.result.filename, mimeType: j.result.mimeType, bytes: j.result.size, downloadUrl: j.result.url, warnings: j.result.warnings, ...j.result.info } } : {}),
});
/** A finished job's file: from this instance if it made it, else from storage. Null when neither has it. */
async function bytesOf(j: Job): Promise<Buffer | null> {
  const here = files.get(j.id)?.bytes;
  if (here) return here;
  if (!j.result?.url) return null;
  const res = await fetch(j.result.url).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}
async function jobResources(j: Job): Promise<HostResult['resources']> {
  const r = j.result!;   // only ever asked of a finished job
  const uri = `blooby://exports/${j.id}/${r.filename}`;
  const text = r.mimeType === 'application/json' || r.mimeType.startsWith('image/svg');
  if (r.size > (text ? 200_000 : 1_500_000)) return [];
  const bytes = await bytesOf(j);
  if (!bytes) return [];
  return [text ? { uri, mimeType: r.mimeType, text: bytes.toString('utf8') } : { uri, mimeType: r.mimeType, blob: bytes.toString('base64') }];
}
/** The file of one of this person's finished exports, for the blooby://exports resource. */
export async function readExport(userId: string, jobId: string) {
  const j = await sharedState.hget<Job>(jobsKey(userId), jobId);
  const bytes = j?.result ? await bytesOf(j) : null;
  return j?.result && bytes ? { mimeType: j.result.mimeType, bytes } : undefined;
}

// ---------------------------------------------------------------------------
// presets, from every source

/** built once: making them costs ~90ms */
let builtins: Preset[] | null = null;
const builtinList = () => (builtins ??= builtinPresets());

async function everyPreset(conn: Conn): Promise<(Preset & { from: string })[]> {
  const lib = await libraryFor(conn.principal.userId);
  const project = conn.projectId ? workspace.get(conn.principal.userId, conn.projectId)?.session.project.presets ?? [] : [];
  const seen = new Set<string>();
  return [
    ...project.map((p) => ({ ...p, from: 'project' })),
    /* v8 ignore start -- every catalogue row carries a source; the fallback only satisfies the type */
    ...lib.presets.map((p) => ({ ...p, from: p.source === 'custom' ? 'mine' : p.source ?? 'library' })),
    /* v8 ignore stop */
    ...builtinList().map((p) => ({ ...p, from: 'builtin' })),
  ].filter((p) => !seen.has(p.id) && seen.add(p.id));
}

async function findPresetAnywhere(conn: Conn, ref: unknown) {
  const s = String(ref ?? '').toLowerCase();
  const all = await everyPreset(conn);
  const p = all.find((x) => x.id.toLowerCase() === s) ?? all.find((x) => x.name.toLowerCase() === s);
  if (!p) throw new CapabilityError('NOT_FOUND', `No preset "${ref}".`, { suggestion: `preset_search { query: "${ref}" } finds presets by what they do.` });
  return p;
}

/**
 * Where a person opens this project.
 *
 * An AI client cannot show them the animation moving: it renders single frames, and GIF
 * and MP4 are encoded in the browser, not here. So every capability that names a project
 * hands back the link too — "here it is: <url>" is the one thing an assistant can say that
 * puts the running animation, the export menu and the timeline in front of them.
 */
export const editorUrl = (projectId: string) => `${env.appUrl}/projects/${projectId}`;

// ---------------------------------------------------------------------------
// the capabilities

type Handler = (conn: Conn, a: Record<string, unknown>) => Promise<HostResult>;
const obj = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({ type: 'object', properties, required, additionalProperties: false });
const str = { type: 'string' }, num = { type: 'number' }, bool = { type: 'boolean' };

/** By id, or by name: exact first, then contains. */
async function projectIdOf(conn: Conn, a: Record<string, unknown>): Promise<string> {
  if (typeof a.projectId === 'string') return a.projectId;
  if (typeof a.name !== 'string') throw new CapabilityError('MISSING_ARGUMENT', 'Give projectId or name.', { field: 'projectId' });
  const { items } = await projectsService.list(conn.principal.userId, { limit: 50, q: a.name, sort: 'recent' });
  const hit = items.find((p) => p.name.toLowerCase() === String(a.name).toLowerCase()) ?? items[0];
  if (!hit) throw new CapabilityError('NOT_FOUND', `No project named "${a.name}".`, { suggestion: 'project_list shows them; project_create makes one.' });
  return hit.id;
}

const HOST: (Omit<Capability, 'kind' | 'since' | 'requires' | 'reversible'> & { handler: Handler; requires?: Capability['requires']; destructive?: boolean })[] = [
  // --- projects ---------------------------------------------------------------------
  {
    id: 'project_list', title: 'List projects', category: 'project', mutates: false, scope: 'project:read',
    description: 'Your projects, newest first: id, name, visibility, last update, and the link to open each one in Blooby. q filters by name. Page with cursor.',
    inputSchema: obj({ q: str, limit: num, cursor: str }), examples: [{ q: 'intro' }],
    handler: async (conn, a) => {
      const page = await projectsService.list(conn.principal.userId, { limit: Math.min(50, Number(a.limit) || 20), cursor: a.cursor as string | undefined, q: a.q as string | undefined, sort: 'recent' });
      return { summary: `${page.items.length} project(s)`, data: { projects: page.items.map((p) => ({ id: p.id, name: p.name, visibility: p.visibility, updatedAt: p.updatedAt, open: p.id === conn.projectId, url: editorUrl(p.id) })), nextCursor: page.nextCursor } };
    },
  },
  {
    id: 'project_open', title: 'Open a project', category: 'project', mutates: false, scope: 'project:read',
    description: 'Opens a project for this connection — every editing capability then works on it. By id, or by name (exact first, then contains). Shared with the Blooby editor: your edits autosave, and the person sees them.',
    inputSchema: obj({ projectId: str, name: str }), examples: [{ name: 'Product intro' }],
    handler: async (conn, a) => {
      const id = await projectIdOf(conn, a);
      const o = await workspace.open(conn.principal.userId, id).catch(asCapabilityError);
      await setProject(conn, id);
      const state = (await o.session.invoke('editor_get_state', { level: 'standard' })).result;
      return { summary: `Opened “${o.name}”`, data: { projectId: id, name: o.name, url: editorUrl(id), canEdit: o.canEdit, state, next: 'render_frame to see it; guide_get { topic: "workflow" } for how to work. `url` is where the person opens it — give it to them when they want to watch it play or export a GIF.' } };
    },
  },
  {
    id: 'project_create', title: 'Create a project', category: 'project', mutates: true, scope: 'project:write',
    description: 'A new cloud project with the default mascot, opened on this connection. It appears on the person\'s dashboard straight away, and `url` in the result is the link to give them.',
    inputSchema: obj({ name: str }, ['name']), examples: [{ name: 'Happy entrance' }],
    handler: async (conn, a) => {
      const twin = await projectsService.list(conn.principal.userId, { limit: 5, q: String(a.name), sort: 'recent' })
        .then((p) => p.items.find((x) => x.name.toLowerCase() === String(a.name).toLowerCase())).catch(() => undefined);
      const row = await projectsService.create(conn.principal.userId, { name: String(a.name).slice(0, 120), project: {} }).catch(asCapabilityError);
      const o = await workspace.open(conn.principal.userId, row.id);
      await setProject(conn, row.id);
      // write the full default document, not the `{}` seed
      const unsaved = await workspace.persist(o, true);
      return {
        summary: `Created “${row.name}”`,
        data: { projectId: row.id, name: row.name, url: editorUrl(row.id), state: (await o.session.invoke('editor_get_state', { level: 'standard' })).result },
        warnings: [
          ...(twin ? [`You already had a project called “${twin.name}” (${twin.id}); this is a second one. project_delete removes either.`] : []),
          ...(unsaved ? [unsaved] : []),
        ],
      };
    },
  },
  {
    id: 'project_current', title: 'The open project', category: 'project', mutates: false, scope: 'project:read',
    description: 'Which project this connection has open, its stored version, and whether there are unsaved changes.',
    inputSchema: obj({}),
    handler: async (conn) => {
      if (!conn.projectId) return { summary: 'No project open', data: { projectId: null, next: 'project_open or project_create' } };
      const { o, warning } = await current(conn);
      return { summary: o.name, data: { projectId: o.projectId, name: o.name, url: editorUrl(o.projectId), canEdit: o.canEdit, storedVersion: o.baseVersion, ...o.session.status(), lastSaveError: o.lastSaveError ?? null }, warnings: warning ? [warning] : [] };
    },
  },
  {
    id: 'project_save', title: 'Save', category: 'project', mutates: true, scope: 'project:write',
    description: 'Saves to the cloud now (every edit already saves as it is made — this retries one that failed). If the project was saved from the editor in between, this is a REVISION_CONFLICT; force: true overwrites it.',
    inputSchema: obj({ force: bool }),
    handler: async (conn, a) => {
      const { o } = await current(conn);
      const res = await workspace.save(o, a.force === true);
      return { summary: `Saved (version ${res.version})`, data: res };
    },
  },
  {
    id: 'project_reload', title: 'Reload from the cloud', category: 'project', mutates: true, scope: 'project:write',
    description: 'Throws away unsaved AI changes and loads the stored project — how to take the editor\'s version after a conflict.',
    inputSchema: obj({}),
    handler: async (conn) => {
      if (!conn.projectId) throw new CapabilityError('NO_PROJECT', 'No project is open.');
      const o = await workspace.open(conn.principal.userId, conn.projectId);
      await workspace.reload(o);
      return { summary: `Reloaded version ${o.baseVersion}`, data: { version: o.baseVersion } };
    },
  },
  {
    id: 'project_rename', title: 'Rename', category: 'project', mutates: true, scope: 'project:write',
    description: 'Renames the open project (owner only).',
    inputSchema: obj({ name: str }, ['name']),
    handler: async (conn, a) => {
      const { o } = await current(conn);
      await projectsService.update(o.projectId, conn.principal.userId, { name: String(a.name).slice(0, 120) }).catch(asCapabilityError);
      o.name = String(a.name);
      await o.session.rename(String(a.name));
      const unsaved = await workspace.persist(o, true);   // a rename is not an edit the session counts
      return { summary: `Renamed to “${a.name}”`, ...(unsaved ? { warnings: [unsaved] } : {}) };
    },
  },
  {
    id: 'project_duplicate', title: 'Duplicate', category: 'project', mutates: true, scope: 'project:write',
    description: 'Copies a project (the open one, or projectId — any project you can see, including public ones) into your projects, and opens the copy. How to edit something view-only, or branch before a redesign.',
    inputSchema: obj({ projectId: str, name: str }),
    handler: async (conn, a) => {
      const source = (a.projectId as string | undefined) ?? conn.projectId;
      if (!source) throw new CapabilityError('NO_PROJECT', 'Open a project or give projectId.');
      const o = workspace.get(conn.principal.userId, source);
      if (o) await workspace.persist(o);
      const copy = await projectsService.duplicate(source, conn.principal.userId, a.name as string | undefined).catch(asCapabilityError);
      await workspace.open(conn.principal.userId, copy.id);
      await setProject(conn, copy.id);
      return { summary: `Duplicated as “${copy.name}” and opened it`, data: { projectId: copy.id, name: copy.name, url: editorUrl(copy.id) } };
    },
  },
  // Whole documents, for a program that keeps a copy (packages/cli's push and pull). Neither one
  // opens the project: which project is open is shared by every AI app the person has connected.
  {
    id: 'project_pull', title: 'Download a project', category: 'project', mutates: false, scope: 'project:read',
    description: 'For a program that keeps its own copy, such as the blooby command line: the project\'s version, and documentUrl, a link to the whole document that works for an hour. To work on a project here, use project_open instead.',
    inputSchema: obj({ projectId: str, name: str }),
    handler: async (conn, a) => {
      const { project, dataUrl, canEdit } = await projectsService.getDataUrl(await projectIdOf(conn, a), conn.principal.userId).catch(asCapabilityError);
      return { summary: `“${project.name}”, version ${project.currentVersion}`, data: { projectId: project.id, name: project.name, version: project.currentVersion, canEdit, url: editorUrl(project.id), documentUrl: dataUrl } };
    },
  },
  {
    id: 'project_push', title: 'Upload a project', category: 'project', mutates: true, scope: 'project:write',
    description: 'For a program that keeps its own copy: stores a whole project document. Without projectId it becomes a new project called name. With projectId it replaces that project, only if it is still at expectedVersion (from project_pull); force: true replaces it whatever is there. To edit a project here, use project_open instead.',
    inputSchema: obj({ project: { type: 'object' }, name: str, projectId: str, expectedVersion: num, force: bool }, ['project']),
    handler: async (conn, a) => {
      const { userId, mode } = conn.principal;
      const project = a.project as unknown as Project & Record<string, unknown>;
      if ((project.schemaVersion ?? 0) > SCHEMA_VERSION) throw new CapabilityError('NEWER_FILE', 'This project was saved by a newer Blooby than this server runs.');
      if (!project.rig?.nodes || !Array.isArray(project.timelines) || !project.timelines.length) throw new CapabilityError('INVALID_ARGUMENT', 'That is not a Blooby project.', { field: 'project' });
      if (typeof a.projectId !== 'string') {
        const row = await projectsService.create(userId, { name: String(a.name ?? project.name ?? 'Untitled mascot').slice(0, 120), project }).catch(asCapabilityError);
        return { summary: `Created “${row.name}”`, data: { projectId: row.id, name: row.name, version: row.currentVersion, url: editorUrl(row.id) } };
      }
      if (mode === 'suggest') throw new CapabilityError('NOT_IN_SUGGEST_MODE', 'Replacing a whole project is not available in "ask me first" mode.');
      if (typeof a.expectedVersion !== 'number' && a.force !== true) throw new CapabilityError('MISSING_ARGUMENT', 'Say which version this replaces.', { field: 'expectedVersion', suggestion: 'project_pull gives the version.' });
      const saved = await projectsService.save(a.projectId, userId, { project, ...(a.force === true ? {} : { expectedVersion: a.expectedVersion as number }) }).catch(asCapabilityError);
      // an editor that has it open takes the new version in, as it does an AI app's edit
      const summary = `Replaced from a file (version ${saved.version})`, at = Date.now();
      await workspace.record({ userId, projectId: a.projectId, name: String(project.name ?? ''), baseVersion: saved.version, lastUsed: at, session: { dirty: false } }, { at: new Date(at).toISOString(), client: conn.principal.clientName, capability: 'project_push', summary, ok: true });
      return { summary, data: { projectId: a.projectId, version: saved.version, url: editorUrl(a.projectId) } };
    },
  },
  {
    id: 'project_close', title: 'Close', category: 'project', mutates: false, scope: 'project:read',
    description: 'Saves anything unsaved and closes the project on this connection.',
    inputSchema: obj({}),
    handler: async (conn) => {
      if (conn.projectId) await workspace.close(conn.principal.userId, conn.projectId);
      conn.projectId = null;
      return { summary: 'Closed' };
    },
  },
  {
    id: 'project_delete', title: 'Delete a project', category: 'project', mutates: true, scope: 'project:write', destructive: true,
    description: 'Deletes one of your projects for good — it cannot be undone. Needs confirm: true. Only when the person clearly asked for it.',
    inputSchema: obj({ projectId: str, confirm: bool }, ['projectId', 'confirm']),
    handler: async (conn, a) => {
      if (a.confirm !== true) throw new CapabilityError('CONFIRMATION_REQUIRED', 'Deleting is permanent: pass confirm: true once the person has asked for it.', { field: 'confirm' });
      await projectsService.remove(String(a.projectId), conn.principal.userId).catch(asCapabilityError);
      await workspace.close(conn.principal.userId, String(a.projectId));
      if (conn.projectId === a.projectId) conn.projectId = null;
      return { summary: 'Deleted' };
    },
  },

  // --- presets ------------------------------------------------------------------------
  {
    id: 'preset_search', title: 'Search presets', category: 'preset', mutates: false, scope: 'preset:read',
    description: 'Finds presets by what their keyframes actually DO — "jump", "squash", "wave", "blink", "particles", "curved text", "portal", "walk", "empty state"… — across the built-in library, the community, your own and the open project. Then preset_get to study one: that is how to match Blooby\'s quality.',
    inputSchema: obj({ query: str, limit: num }, ['query']), examples: [{ query: 'bouncy entrance' }],
    handler: async (conn, a) => {
      const all = await everyPreset(conn);
      const from = new Map(all.map((p) => [p.id, p.from]));
      const hits = searchPresets(all, String(a.query), Math.min(25, Number(a.limit) || 10)).map((h) => ({ ...h, source: from.get(h.id) }));
      return { summary: `${hits.length} preset(s)`, data: hits };
    },
  },
  {
    id: 'preset_list', title: 'List presets', category: 'preset', mutates: false, scope: 'preset:read',
    description: 'Every preset, filtered by source: builtin (Blooby\'s own), official, community, mine (your library), project (in the open project), or all. offset/limit page it.',
    inputSchema: obj({ source: { type: 'string', enum: ['all', 'builtin', 'official', 'community', 'mine', 'project'] }, offset: num, limit: num }),
    handler: async (conn, a) => {
      const all = (await everyPreset(conn)).filter((p) => !a.source || a.source === 'all' || p.from === a.source);
      const off = Math.max(0, Number(a.offset) || 0), lim = Math.min(100, Number(a.limit) || 50);
      return { summary: `${all.length} preset(s)`, data: { total: all.length, presets: all.slice(off, off + lim).map((p) => ({ id: p.id, name: p.name, tagline: p.tagline, source: p.from, durationMs: p.durationMs, tags: presetTags(p).slice(0, 12) })) } };
    },
  },
  {
    id: 'preset_get', title: 'Study a preset', category: 'preset', mutates: false, scope: 'preset:read',
    description: 'One preset\'s real data: its layers, every track with keyframes as [ms, value, easing], modifiers, emitters and ranges — learn timing, amplitude and easing from it. full: true returns the raw preset JSON exactly as stored (to copy, adapt or import).',
    inputSchema: obj({ preset: str, full: bool }, ['preset']), examples: [{ preset: 'Hop' }],
    handler: async (conn, a) => {
      const p = await findPresetAnywhere(conn, a.preset);
      const { from, ...raw } = p;
      return { summary: `Preset “${p.name}”`, data: a.full ? { source: from, preset: raw } : { source: from, ...presetData(p), tags: presetTags(p) } };
    },
  },
  {
    id: 'preset_apply', title: 'Apply a preset', category: 'preset', mutates: true, scope: 'project:write',
    description: 'Places any preset (built-in, library, community or the project\'s) as a clip on the open project\'s strip — appended, or at index — on a mascot\'s lane when mascot names one. It becomes part of the file.',
    inputSchema: obj({ preset: str, mascot: str, index: num, requestId: str }, ['preset']), examples: [{ preset: 'Wave', mascot: 'Mascot 2' }],
    handler: async (conn, a) => {
      const p = await findPresetAnywhere(conn, a.preset);
      const { o } = await current(conn);
      const project = o.session.project;
      const bodies = Object.values(project.rig.nodes).filter((n) => n.kind === 'body');
      const m = a.mascot === undefined ? undefined : bodies.find((b) => b.id === a.mascot || b.name.toLowerCase() === String(a.mascot).toLowerCase());
      if (a.mascot !== undefined && !m) throw new CapabilityError('NOT_FOUND', `No mascot "${a.mascot}".`, { suggestion: `Mascots: ${bodies.map((b) => b.name).join(', ')}` });
      // a library preset joins the session's catalog so the store's own addBlock can place it
      if (!project.presets.some((x) => x.id === p.id)) await o.session.extendCatalog([p]);
      const r = await o.session.invoke('editor_add_block', { presetId: p.id, ...(a.index !== undefined ? { index: a.index } : {}), ...(m ? { mascotId: m.id } : {}), ...(a.requestId ? { requestId: a.requestId } : {}) });
      return { summary: `Placed “${p.name}”`, data: r };
    },
  },
  {
    id: 'preset_save', title: 'Save a preset to the library', category: 'preset', mutates: true, scope: 'preset:write',
    description: 'Saves animation as a reusable preset in your Blooby library (private to you until you publish it). From one of the project\'s presets (preset: its name), or from the whole active timeline (omit preset) — every track becomes part of it.',
    inputSchema: obj({ name: str, preset: str, description: str, category: str, tags: { type: 'array', items: str } }, ['name']),
    examples: [{ name: 'Happy Entrance', description: 'Jumps in, squashes on landing, waves' }],
    handler: async (conn, a) => {
      const { o } = await current(conn);
      let data: Preset;
      if (a.preset) {
        const ref = String(a.preset).toLowerCase();
        const found = o.session.project.presets.find((p) => p.id === a.preset || p.name.toLowerCase() === ref);
        if (!found) throw new CapabilityError('NOT_FOUND', `The open project has no preset "${a.preset}".`, { suggestion: 'create_preset makes one; or omit preset to save the whole timeline.' });
        data = found;
      } else {
        const tl = activeTimeline(o.session.project);
        if (!tl.tracks.length) throw new CapabilityError('NOTHING_TO_SAVE', 'The timeline has no animation yet.');
        await o.session.invoke('editor_save_preset', { name: String(a.name), trackIds: tl.tracks.map((t) => t.id), durationMs: tl.timelineDurationMs });
        data = o.session.project.presets.at(-1)!;
      }
      const asset = await assetsService.create(conn.principal.userId, 'user', {
        kind: 'preset', name: String(a.name).slice(0, 120), description: a.description as string | undefined, category: a.category as string | undefined,
        tags: (Array.isArray(a.tags) ? a.tags.map(String) : []).slice(0, 10), schemaVersion: 1, data: { ...data, name: String(a.name) } as unknown as Record<string, unknown>,
      }).catch(asCapabilityError);
      forgetLibrary(conn.principal.userId);
      return { summary: `Saved “${asset.name}” to your library`, data: { assetId: asset.id, name: asset.name, status: asset.status, next: 'preset_publish submits it to the community.' } };
    },
  },
  {
    id: 'preset_update', title: 'Update a library preset', category: 'preset', mutates: true, scope: 'preset:write',
    description: 'Changes one of your library presets: name, description, category, tags, and/or its animation (from the open project\'s preset named by from).',
    inputSchema: obj({ assetId: str, name: str, description: str, category: str, tags: { type: 'array', items: str }, from: str }, ['assetId']),
    handler: async (conn, a) => {
      let data: Record<string, unknown> | undefined;
      if (a.from) {
        const { o } = await current(conn);
        const p = o.session.project.presets.find((x) => x.id === a.from || x.name.toLowerCase() === String(a.from).toLowerCase());
        if (!p) throw new CapabilityError('NOT_FOUND', `The open project has no preset "${a.from}".`);
        data = p as unknown as Record<string, unknown>;
      }
      const dto = Object.fromEntries(Object.entries({ name: a.name, description: a.description, category: a.category, tags: a.tags, data }).filter(([, v]) => v !== undefined));
      if (!Object.keys(dto).length) throw new CapabilityError('MISSING_ARGUMENT', 'Nothing to update.', { suggestion: 'Pass name, description, category, tags or from.' });
      const asset = await assetsService.update(String(a.assetId), conn.principal.userId, 'user', dto as never).catch(asCapabilityError);
      forgetLibrary(conn.principal.userId);
      return { summary: `Updated “${asset.name}”`, data: { assetId: asset.id, version: asset.version, status: asset.status } };
    },
  },
  {
    id: 'preset_duplicate', title: 'Duplicate a preset', category: 'preset', mutates: true, scope: 'preset:write',
    description: 'Copies any preset you can see (built-in, community, yours) into your library under a new name — the way to start from an existing one.',
    inputSchema: obj({ preset: str, name: str }, ['preset', 'name']),
    handler: async (conn, a) => {
      const { from: _f, ...p } = await findPresetAnywhere(conn, a.preset);
      const asset = await assetsService.create(conn.principal.userId, 'user', { kind: 'preset', name: String(a.name).slice(0, 120), tags: [], schemaVersion: 1, data: { ...p, id: undefined, name: String(a.name) } as unknown as Record<string, unknown> }).catch(asCapabilityError);
      forgetLibrary(conn.principal.userId);
      return { summary: `Copied to “${asset.name}”`, data: { assetId: asset.id } };
    },
  },
  {
    id: 'preset_import', title: 'Import a preset', category: 'preset', mutates: true, scope: 'preset:write',
    description: 'Adds a preset from its JSON (as preset_get { full: true } returns it) to your library.',
    inputSchema: obj({ name: str, preset: { type: 'object' } }, ['name', 'preset']),
    handler: async (conn, a) => {
      const p = a.preset as Record<string, unknown>;
      if (!Array.isArray(p.tracks)) throw new CapabilityError('INVALID_ARGUMENT', 'A preset needs a tracks array.', { field: 'preset.tracks' });
      const asset = await assetsService.create(conn.principal.userId, 'user', { kind: 'preset', name: String(a.name).slice(0, 120), tags: [], schemaVersion: 1, data: { ...p, name: String(a.name) } }).catch(asCapabilityError);
      forgetLibrary(conn.principal.userId);
      return { summary: `Imported “${asset.name}”`, data: { assetId: asset.id } };
    },
  },
  {
    id: 'preset_publish', title: 'Submit to the community', category: 'preset', mutates: true, scope: 'preset:write',
    description: 'Sends one of your library presets for community review (a moderator approves it before anyone sees it).',
    inputSchema: obj({ assetId: str, description: str, category: str, tags: { type: 'array', items: str } }, ['assetId', 'description']),
    handler: async (conn, a) => {
      const asset = await assetsService.submitToCommunity(String(a.assetId), conn.principal.userId, { description: String(a.description), category: a.category as string | undefined, tags: (Array.isArray(a.tags) ? a.tags.map(String) : []).slice(0, 10) }).catch(asCapabilityError);
      return { summary: 'Submitted for review', data: { assetId: asset.id, status: asset.status } };
    },
  },
  {
    id: 'preset_delete', title: 'Delete a library preset', category: 'preset', mutates: true, scope: 'preset:write', destructive: true,
    description: 'Removes one of your library presets. Needs confirm: true.',
    inputSchema: obj({ assetId: str, confirm: bool }, ['assetId', 'confirm']),
    handler: async (conn, a) => {
      if (a.confirm !== true) throw new CapabilityError('CONFIRMATION_REQUIRED', 'Pass confirm: true once the person has asked for it.');
      await assetsService.remove(String(a.assetId), conn.principal.userId, 'user').catch(asCapabilityError);
      forgetLibrary(conn.principal.userId);
      return { summary: 'Deleted' };
    },
  },

  // --- seeing it ----------------------------------------------------------------------
  {
    ...RENDER_FRAME,
    handler: async (conn, a) => {
      const { o, warning } = await current(conn);
      const { atMs, width, png: image } = await renderFrame(o.session, a, png);
      const state = await o.session.read((ed) => ({ selection: ed.selection, playheadMs: Math.round(ed.playhead), state: activeTimeline(ed.project).name }));
      return {
        summary: `Frame at ${(atMs / 1000).toFixed(2)}s`, images: [{ data: Buffer.from(image).toString('base64'), mimeType: 'image/png' }],
        data: { atMs, width, composition: compOf(o.session.project), projectId: o.projectId, revision: o.session.revision, viewport: a.viewport ? { ...o.session.viewport, window: o.session.window() } : null, ...state },
        warnings: warning ? [warning] : [],
      };
    },
  },
  {
    ...RENDER_SEQUENCE,
    handler: async (conn, a) => {
      const { o } = await current(conn);
      const { png: image, ...sheet } = await renderSequence(o.session, a, png);
      return { summary: `${sheet.times.length} frames`, images: [{ data: Buffer.from(image).toString('base64'), mimeType: 'image/png' }], data: sheet };
    },
  },

  // --- export -------------------------------------------------------------------------
  {
    id: 'export_formats', title: 'Export formats', category: 'export', mutates: false, scope: 'export:write',
    description: 'What export_start can produce here, and what only the editor can — GIF and MP4 render on the person\'s own device, so those are a link, not a file.',
    inputSchema: obj({}),
    handler: async () => ({
      summary: `${FILE_FORMATS.length} formats`, data: {
        lottie: 'Lottie JSON of the active state (fromMs/toMs to trim) — plays in any Lottie player',
        dotlottie: '.lottie with EVERY state and the state machine — the interactive mascot',
        runtime: 'a character (.bloobypuppet) alive in a web page: one JavaScript file, or target html for a page that opens by itself',
        blooby: 'a character for React Native and NitroUI: a few KB, alive, played by blooby-native',
        png: 'one frame (atMs) as a PNG at 2× the composition',
        svg: 'one frame (atMs) as SVG',
        notSupportedHere: 'GIF and MP4 are encoded in the browser, not here. project_current gives the project\'s `url`: send the person there and the editor\'s Export menu makes them.',
      },
    }),
  },
  {
    id: 'export_start', title: 'Export', category: 'export', mutates: false, scope: 'export:write', async: true,
    description: 'Exports the open project and returns the file when it is ready — inline, plus a one-hour download link to give the person — with a jobId that job_get / job_result answer again later. (wait is accepted for older clients; the export always finishes within the call.)',
    inputSchema: obj({ format: { type: 'string', enum: [...FILE_FORMATS] }, fromMs: num, toMs: num, atMs: num, background: str, target: { type: 'string', enum: ['web', 'html'], description: 'runtime: a character as a JavaScript file (web, the default) or a page' }, ...LIFE, wait: bool }, ['format']),
    examples: [{ format: 'lottie' }, { format: 'dotlottie' }],
    handler: async (conn, a) => {
      const { o } = await current(conn);
      const job = await runJob(conn.principal.userId, `${a.format} of “${o.name}”`, async (j) => {
        const { bytes, ...file } = await exportFile(o.session, a, png);
        j.progress = 0.9;
        return { ...file, bytes: Buffer.from(bytes) };
      });
      return {
        summary: job.status === 'done' ? `Exported ${job.result!.filename}` : `Export ${job.status}`,
        data: jobView(job), resources: job.status === 'done' ? await jobResources(job) : [],
        ...(job.status === 'failed' ? { warnings: [job.error!] } : {}),
      };
    },
  },
  {
    id: 'job_get', title: 'Job status', category: 'job', mutates: false, scope: 'export:write',
    description: 'A job\'s status, progress, and when done its file (name, size, download link).',
    inputSchema: obj({ jobId: str }, ['jobId']),
    handler: async (conn, a) => { const j = await jobOf(conn, a.jobId); return { summary: `${j.label}: ${j.status}`, data: jobView(j) }; },
  },
  {
    id: 'job_result', title: 'Job result', category: 'job', mutates: false, scope: 'export:write',
    description: 'A finished job\'s file, inline (as an embedded resource) with its download link.',
    inputSchema: obj({ jobId: str }, ['jobId']),
    handler: async (conn, a) => {
      const j = await jobOf(conn, a.jobId);
      if (j.status !== 'done') throw new CapabilityError('JOB_NOT_DONE', `The job is ${j.status}.`, { suggestion: j.status === 'running' ? 'job_get until done.' : j.error ?? '' });
      return { summary: j.result!.filename, data: jobView(j), resources: await jobResources(j) };
    },
  },
  {
    id: 'job_cancel', title: 'Cancel a job', category: 'job', mutates: false, scope: 'export:write',
    description: 'Cancels a running job.',
    inputSchema: obj({ jobId: str }, ['jobId']),
    handler: async (conn, a) => {
      const j = await jobOf(conn, a.jobId);
      if (j.status === 'running') {
        j.status = 'cancelled';
        await sharedState.hset(jobsKey(conn.principal.userId), j.id, j, JOB_TTL);
      }
      return { summary: `Job ${j.status}`, data: jobView(j) };
    },
  },
  {
    id: 'job_list', title: 'Recent jobs', category: 'job', mutates: false, scope: 'export:write',
    description: 'Your jobs from the last half hour.',
    inputSchema: obj({}),
    handler: async (conn) => ({ summary: 'Jobs', data: (await sharedState.hvals<Job>(jobsKey(conn.principal.userId))).map(jobView) }),
  },

  // --- the run, and who you are ---------------------------------------------------------
  {
    id: 'run_start', title: 'Start a run', category: 'agent', mutates: false, scope: 'project:read',
    description: 'Starts a new agent run with a goal — the record of what this piece of work did (run_get). Without one, calls join this client\'s current run (kept for a day); call this per task.',
    inputSchema: obj({ goal: str }, ['goal']),
    handler: async (conn, a) => { conn.run = newRun(String(a.goal)); return { summary: `Run ${conn.run.runId}`, data: { runId: conn.run.runId } }; },
  },
  {
    id: 'run_get', title: 'This run', category: 'agent', mutates: false, scope: 'project:read',
    description: 'What this run has done: every operation in order with ok/error, counts of entities created and changed, the projects touched and the checkpoints made.',
    inputSchema: obj({}),
    handler: async (conn) => {
      const o = conn.projectId ? workspace.get(conn.principal.userId, conn.projectId) : undefined;
      const r = conn.run;
      return { summary: `${r.ops.length} operation(s)`, data: { runId: r.runId, goal: r.goal, startedAt: r.startedAt, projects: [...r.projects], created: r.created, changed: r.changed, errors: r.errors, checkpoints: o ? [...o.session.checkpoints.keys()] : [], operations: r.ops.slice(-200) } };
    },
  },
  {
    id: 'report_issue', title: 'Tell Blooby what went wrong', category: 'agent', mutates: false, scope: 'project:read',
    description: REPORT_HELP,
    inputSchema: REPORT_SCHEMA,
    handler: async (conn, a) => {
      const got = createReportDto.safeParse({ ...a, source: 'mcp', agent: conn.principal.clientName.slice(0, 60) });
      if (!got.success) throw new CapabilityError('INVALID_VALUE', got.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '), { field: String(got.error.issues[0]!.path[0]) });
      return { summary: 'Reported. Thank you: the people who make Blooby read these.', data: await reportsService.create(got.data) };
    },
  },
  {
    id: 'proposal_get', title: 'A proposed change', category: 'agent', mutates: false, scope: 'project:read',
    description: 'In "ask me first" mode every change waits for the person to approve it in the editor. This says whether it was applied (with its result), rejected, or is still pending.',
    inputSchema: obj({ proposalId: str }, ['proposalId']),
    handler: async (conn, a) => {
      const p = await workspace.proposal(conn.principal.userId, String(a.proposalId));
      if (!p) throw new CapabilityError('NOT_FOUND', `No proposal "${a.proposalId}".`);
      return { summary: p.status, data: { proposalId: p.id, status: p.status, capability: p.capability, summary: p.summary, result: p.result ?? null, error: p.error ?? null } };
    },
  },
  {
    id: 'account_whoami', title: 'Who am I', category: 'account', mutates: false, scope: 'project:read',
    description: 'The Blooby account this connection acts for, the scopes it was granted, its mode (read_only / suggest / full) and the capability version.',
    inputSchema: obj({}),
    handler: async (conn) => ({ summary: conn.principal.clientName, data: { userId: conn.principal.userId, client: conn.principal.clientName, scopes: conn.principal.scopes, mode: conn.principal.mode, projectId: conn.projectId, runId: conn.run.runId } }),
  },
];

export const HOST_HANDLERS = new Map(HOST.map((c) => [c.id, c.handler]));
export const DESTRUCTIVE = new Set(HOST.filter((c) => c.destructive).map((c) => c.id));

registerCapabilities(HOST.map(({ handler: _h, destructive: _d, requires, ...c }) => ({
  ...c, kind: 'server', since: '1.0.0', reversible: false, requires: requires ?? (c.id.startsWith('project_list') || c.id.startsWith('preset_') || c.id.startsWith('job_') ? [] : ['project']),
})));
