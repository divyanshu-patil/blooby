import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { activeTimeline, CapabilityError, EditorSession, packProject, parsePuppet, SCHEMA_VERSION, type Preset, type Project } from '@blooby/studio/engine';
import { cloud } from './account';
import { fileText, homeDir, openProject, projectPath, saveProject, writeWhole, type OpenFile } from './studio';

/**
 * A project file and its copy in the account. What was last seen of each is remembered on this
 * computer, so neither side is replaced when it has something the other has not: a pull stops at
 * local changes, a push stops at a newer cloud version.
 */
interface Link { projectId: string; version: number; hash: string; url: string }

const linksFile = () => join(homeDir(), 'links.json');
const links = async (): Promise<Record<string, Link>> => readFile(linksFile(), 'utf8').then((t) => JSON.parse(t), () => ({}));
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const real = (path: string) => { try { return realpathSync(path); } catch { return resolve(path); } };
const remember = async (path: string, link: Link) => writeWhole(linksFile(), JSON.stringify({ ...await links(), [real(path)]: link }, null, 2));

const fail = (code: string, message: string, suggestion: string, field?: string) => new CapabilityError(code, message, { suggestion, ...(field ? { field } : {}) });
const slug = (name: string) => name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'mascot';

/** `what` is a file pulled before, a project's id or address, or its name. */
export async function pull(what: string, out: string | undefined, force = false) {
  const known = await links(), file = projectPath(what), linked = known[real(file)];
  const id = linked?.projectId ?? /[0-9a-f]{8}-[0-9a-f-]{27}/i.exec(what)?.[0];
  const { result } = await cloud('project_pull', id ? { projectId: id } : { name: what });
  const { projectId, name, version, url, documentUrl } = result as { projectId: string; name: string; version: number; url: string; documentUrl: string };

  let got: Promise<Project> | undefined;
  const document = () => got ??= (async () => {
    const res = await fetch(documentUrl).catch(() => null);
    if (!res?.ok) throw fail('UNREACHABLE', `The document of “${name}” could not be downloaded.`, 'Run it again.');
    const doc = await res.json() as Project;
    if ((doc.schemaVersion ?? 0) > SCHEMA_VERSION) throw fail('NEWER_FILE', `“${name}” was saved by a newer Blooby than this command.`, 'npm install @divyanshu-patil/blooby@latest');
    return doc;
  })();
  // a character's file is its text, a mascot's the whole document: which it is decides what the file is called
  const named = async (base: string) => resolve(`${base}${(await document()).puppet ? '.bloobypuppet' : '.blooby.json'}`);
  const path = out ? (/\.(json|puppet)$/.test(out) ? resolve(out) : await named(out)) : linked ? file : await named(slug(name));
  const here = await readFile(path, 'utf8').catch(() => null), before = known[real(path)];
  if (here !== null && !force) {
    if (before?.projectId !== projectId) throw fail('FILE_EXISTS', `${path} already exists and is not a copy of “${name}”.`, '-o <another file>, or --force to replace it.', 'output');
    if (hash(here) !== before.hash) {
      if (before.version === version) return { path, url, version, changed: false, name };
      throw fail('LOCAL_CHANGES', `${path} has changes that are not in Blooby, and Blooby has version ${version} (this file is from ${before.version}).`, `blooby pull ${projectId} -o theirs.blooby.json to compare them, or --force to drop the local changes.`);
    }
    if (before.version === version) return { path, url, version, changed: false, name };
  }

  const doc = await document();
  if (path.endsWith('.bloobypuppet') && !doc.puppet) throw fail('INVALID_VALUE', `“${name}” is not a character, so it does not fit in a .bloobypuppet file.`, `-o ${slug(name)}.blooby.json`, 'output');
  const text = fileText(path, (await EditorSession.open({ ...doc, name })).project);
  await writeWhole(path, text);
  await remember(path, { projectId, version, hash: hash(text), url });
  return { path, url, version, changed: true, name };
}

export async function push(file: string, o: { force?: boolean; asNew?: boolean }) {
  const { path, disk, session } = await openProject(file);   // a file that does not open is not sent
  const bad = session.project.puppet ? parsePuppet(session.project.puppet).problems : [];
  if (bad.length) throw fail('PUPPET_PROBLEMS', `${path} has ${bad.length} problem(s), the first on line ${bad[0].line}: ${bad[0].message}`, 'blooby critique <file> lists them.', 'file');
  const link = o.asNew ? undefined : (await links())[real(path)], name = (session.project.puppet && parsePuppet(session.project.puppet).puppet.name) || session.project.name || 'Untitled mascot';
  if (link && !o.force && hash(disk) === link.hash) return { path, url: link.url, version: link.version, changed: false, created: false };
  if (!link && !o.asNew) {
    const { result } = await cloud('project_list', { q: name });
    const twin = (result.projects as { id: string; name: string }[]).find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (twin) throw fail('ALREADY_THERE', `You already have a project called “${twin.name}” in Blooby, and this file has never been linked to it.`, `--new makes a second project. To work on that one: blooby pull ${twin.id}`);
  }
  const { result } = await cloud('project_push', { project: path.endsWith('.bloobypuppet') ? packProject({ ...session.project, name }) : JSON.parse(disk), ...(link ? { projectId: link.projectId, ...(o.force ? { force: true } : { expectedVersion: link.version }) } : { name }) }).catch((e: CapabilityError) => {
    if (e.code !== 'REVISION_CONFLICT') throw e;
    throw fail('REVISION_CONFLICT', `This project was changed in Blooby since version ${link!.version}, which this file is from. Nothing was sent.`, `blooby pull ${link!.projectId} -o theirs.blooby.json to compare them, or --force to replace what is there.`);
  });
  const { projectId, version, url } = result as { projectId: string; version: number; url: string };
  await remember(path, { projectId, version, hash: hash(disk), url });
  return { path, url, version, changed: true, created: !link };
}

/** Put a preset from the community or the person's library on the file's timeline. It becomes part of the file. */
export async function addPreset(file: string, name: string, state?: string) {
  const { result } = await cloud('preset_get', { preset: name, full: true });
  const preset = result.preset as Preset, o: OpenFile = await openProject(file);
  if (state) { const { showState } = await import('./studio'); await showState(o, state); }
  await o.session.extendCatalog([preset]);
  const r = await o.session.invoke('editor_add_block', { presetId: preset.id });
  await saveProject(o);
  return { path: o.path, name: preset.name, source: String(result.source), warnings: r.warnings };
}

/** Keep the animation of the file's current state in the person's library, private to them. */
export async function savePreset(file: string, name: string, state?: string) {
  const o = await openProject(file);
  if (state) { const { showState } = await import('./studio'); await showState(o, state); }
  const tl = activeTimeline(o.session.project);
  if (!tl.tracks.length) throw fail('NOTHING_TO_SAVE', `The state ${tl.name} has no animation.`, '--state <name> picks another.');
  await o.session.invoke('editor_save_preset', { name, trackIds: tl.tracks.map((t) => t.id), durationMs: tl.timelineDurationMs });
  const { result } = await cloud('preset_import', { name, preset: o.session.project.presets.at(-1) });   // the file itself is not changed
  return String(result.assetId);
}
