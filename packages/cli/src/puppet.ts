import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import {
  activeTimeline, CapabilityError, cast, CHARACTERS, compOf, groupBox, markup, parsePuppet, printPuppet, puppetFromSvg, puppetValues, readCues, reviewPuppet, sheetSvg, showing,
  type Project, puppetToDotLottie, puppetToLottie, toPage, toReact, toReactNative, toBlooby, toScript, toWeb, watch, type InputValue, type Problem, type Puppet, type PuppetFile, type Shot,
} from '@blooby/studio/engine';
import { COMPONENTS, PUT_AWAY } from '@blooby/studio/components';
import { appOf } from './describe';
import { away, PUPPET_FORMATS } from './names';
import { homeDir, loadFonts, png, writeWhole, type Made, type OpenFile } from './studio';

/** Rule-based characters: a .bloobypuppet file is text, so making one is writing it, and this looks at it and exports it. */

const fail = (code: string, message: string, details: Record<string, unknown> = {}) => new CapabilityError(code, message, details);

/** The .bloobypuppet file a person means, or null when it is a project. `pip` finds pip.bloobypuppet. */
export function puppetPath(file: string | undefined): string | null {
  if (!file) return null;
  const path = resolve(file);
  if (path.endsWith('.bloobypuppet')) return path;
  return !existsSync(path) && !existsSync(`${path}.blooby.json`) && existsSync(`${path}.bloobypuppet`) ? `${path}.bloobypuppet` : null;
}

export interface OpenPuppet { path: string; text: string; puppet: Puppet; problems: Problem[] }
export async function openPuppet(path: string): Promise<OpenPuppet> {
  const text = await readFile(path, 'utf8').catch(() => { throw fail('NO_FILE', `There is no file ${path}.`, { field: 'file', suggestion: `blooby new ${basename(path)} creates one.` }); });
  // its words are outlines in the file it becomes, so their typeface has to be here first
  await loadFonts({ puppet: text, timelines: [] } as unknown as Project);
  const { puppet, problems } = parsePuppet(text);
  return { path, text, puppet, problems };
}
export const problemLines = (p: Problem[]) => p.map((x) => `${x.line ? `line ${x.line}: ` : ''}${x.message}${x.hint ? ` — ${x.hint}` : ''}`);
const sound = (o: OpenPuppet) => { if (o.problems.length) throw fail('PUPPET_PROBLEMS', `${basename(o.path)} has ${o.problems.length} problem(s):\n${problemLines(o.problems).join('\n')}`, { field: 'file', suggestion: 'blooby help puppet <word> explains a key, a shape or a kit.' }); return o; };

const library = () => join(homeDir(), 'library');
export async function characters() {
  const own = (await readdir(library()).catch(() => [])).filter((f) => f.endsWith('.bloobypuppet')).map((f) => ({ id: f.slice(0, -7), name: f.slice(0, -7), tagline: 'kept on this computer', tags: [] as string[], text: '' }));
  return [...own, ...CHARACTERS.filter((c) => !own.some((o) => o.id === c.id))];
}

/** A new one: from a character, from one kept before, from an SVG, or a small one to grow. */
export async function newPuppet(path: string, from: string | undefined, force?: boolean) {
  if (existsSync(path) && !force) throw fail('FILE_EXISTS', `${path} already exists.`, { field: 'file', suggestion: 'Choose another name, or pass --force to replace it.' });
  const warnings: string[] = [], name = basename(path, '.bloobypuppet');
  let text: string;
  if (!from) text = STARTER.replace('NAME', /\s/.test(name) ? `"${name}"` : name);
  else if (/\.svg$/i.test(from)) {
    const got = puppetFromSvg(await readFile(resolve(from), 'utf8').catch(() => { throw fail('NO_FILE', `There is no file ${resolve(from)}.`, { field: 'from' }); }), name);
    if (!got) throw fail('INVALID_VALUE', `There is nothing to draw in ${from}.`, { field: 'from', suggestion: 'Export the drawing as SVG, with "include id attribute" on so its layers keep their names.' });
    text = printPuppet(got.puppet); warnings.push(...got.warnings);
  } else {
    const id = from.toLowerCase(), kept = await readFile(join(library(), `${basename(id)}.bloobypuppet`), 'utf8').catch(() => null);
    const found = kept ?? CHARACTERS.find((c) => c.id === id || c.name.toLowerCase() === id)?.text;
    if (!found) throw fail('NOT_FOUND', `There is no character "${from}".`, { field: 'from', suggestion: `One of: ${(await characters()).map((c) => c.id).join(', ')}, or an .svg file.` });
    text = found;
  }
  // it is called what its file is: the component it becomes takes its name from here
  const now = /^puppet\s+("[^"]*"|\S+)/m.exec(text)?.[1].replaceAll('"', '') ?? '';
  if (from && !/\.svg$/i.test(from) && now.toLowerCase() !== name.toLowerCase()) text = text.replace(/^(puppet\s+)("[^"]*"|\S+)/m, (_, p: string) => p + JSON.stringify(name[0].toUpperCase() + name.slice(1)).replace(/^"([\w-]+)"$/, '$1'));
  await writeWhole(path, text);
  return { path, warnings };
}
const STARTER = `puppet NAME 400
colors skin=#ffb44f dark=#e88f2a ink=#2a130b

body group at=0,20 look=4,2
  face squircle 230x220 n=3 fill=skin tap=poke
    shade ellipse 260x120 at=0,120 fill=dark mask=^ o=.5
    use cheeks
    use smile y=44
    use eyes y=-16
  tuft drop 36x56 at=0,-124 pivot=0,24 fill=dark z=-1 swing=140,7

input poke trigger
blink every=2.5..5

pose glad smile.shape=big eye*.sy=.85
clip breathe 2400 loop
  body.q=1@0,1.03@1200,1@2400
clip hop 700
  body.y=0@0,-46@260/out,0@520/in,0@700
  body.q=1@0,.86@90,1.12@240,.88@560,1@700

state idle play=breathe
state happy pose=glad play=hop then=idle
on poke -> happy mix=90
`;

/** Keeps one on this computer, to start others from. */
export async function keepPuppet(path: string, name = basename(path, '.bloobypuppet')) {
  const o = sound(await openPuppet(path)), to = join(library(), `${name.toLowerCase().replace(/[^\w-]+/g, '-')}.bloobypuppet`);
  await writeWhole(to, o.text);
  return { path: to, name: basename(to, '.bloobypuppet') };
}

export function describePuppet({ puppet: p, text }: OpenPuppet) {
  const states = p.layers.map((l) => `  ${p.layers.length > 1 ? `${l.name}: ` : ''}${l.states.map((s) => `${s.name}${s.play ? ` (${s.play.join('+')})` : ''}`).join(', ')}`);
  const inputs = p.inputs.map((i) => `  ${i.name}: ${i.type === 'number' ? `${i.min} to ${i.max}` : i.type === 'choice' ? i.options.join(' | ') : i.type}`);
  return {
    summary: `${p.name} · ${p.size.join('×')} · ${p.parts.length} parts · ${(text.length / 1000).toFixed(1)}KB of text`,
    text: [`States\n${states.join('\n') || '  none'}`, `Inputs (and look, turn)\n${inputs.join('\n') || '  none'}`, `Clips\n${p.clips.map((c) => `  ${c.name} ${c.ms}ms${c.loop ? ' loop' : ''}`).join('\n') || '  none'}`, 'The file is the rest: read it, edit it, then blooby look.'].join('\n'),
  };
}

// ---------------------------------------------------------------------------
// looking

/** Anything that can be drawn at a moment. */
interface Source { size: { width: number; height: number }; fps: number; ms: number; draw(times: number[], box?: number[], clear?: boolean): Promise<string[]>; boxOf?(times: number[], part: string): number[] | null }

/** `12` is a frame, `420ms` and `1.2s` are times, `30..90/5` is every fifth frame between two. */
export function moments(specs: string[], fps: number, lengthMs: number, most = 60): number[] {
  const bad = (s: string) => fail('INVALID_VALUE', `"${s}" is not a moment.`, { field: 'frames', suggestion: '12 (a frame) · 420ms · 1.2s · 30..90/5 (every 5th frame) · 0s..2s/250ms' });
  const at = (s: string, whole: string) => { const m = /^(\d+(?:\.\d+)?)(ms|s|f)?$/.exec(s); if (!m) throw bad(whole); return m[2] === 'ms' ? +m[1] : m[2] === 's' ? +m[1] * 1000 : (+m[1] * 1000) / fps; };
  const list = specs.flatMap((s) => s.split(',')).filter(Boolean).flatMap((s) => {
    const m = /^([^./]+(?:\.\d+)?(?:ms|s|f)?)?\.\.([^/]+)?(?:\/(.+))?$/.exec(s);
    if (!m) return [at(s, s)];
    const from = m[1] ? at(m[1], s) : 0, to = m[2] ? at(m[2], s) : lengthMs, step = m[3] ? at(m[3], s) : (to - from) / 7;
    if (!(step > 0) || to < from) throw bad(s);
    return Array.from({ length: Math.min(400, Math.floor((to - from) / step + 1e-6) + 1) }, (_, i) => from + i * step);
  });
  const all = list.length ? list : Array.from({ length: 8 }, (_, i) => (lengthMs * i) / 8);
  if (all.length > most) throw fail('INVALID_VALUE', `That is ${all.length} frames; ${most} fit.`, { field: 'frames', suggestion: 'Give a larger step: 0..240/10' });
  return [...new Set(all.map((t) => Math.round(t * 100) / 100))].sort((a, b) => a - b);
}

export interface LookOptions { state?: string; clip?: string; cues?: string; inputs?: Record<string, InputValue>; background?: string }
export const shotOf = (p: Puppet, a: LookOptions): Shot => { try { const shot = { state: a.state, clip: a.clip, inputs: a.inputs, cues: a.cues ? readCues(a.cues) : undefined }; watch(cast(p, shot), shot, [], () => 0); return shot; } catch (e) { throw fail('INVALID_VALUE', (e as Error).message, { field: a.cues ? 'do' : 'state' }); } };
/** a picture taken as something is done shows none of it: the parts have had no time to move */
export const tooEarly = (cues: string | undefined, times: number[]): string[] => (cues ? readCues(cues) : []).filter((c) => !times.some((t) => t >= c.at + 100)).map((c) => `"${c.name}" at ${c.at} ms does not show yet in these pictures: ask for later ones, such as ${c.at + 500}ms`);
const watched = <T>(f: () => T): T => { try { return f(); } catch (e) { throw fail('INVALID_VALUE', (e as Error).message, { field: 'do' }); } };

export function puppetSource(p: Puppet, a: LookOptions): Source {
  const shot = shotOf(p, a), d = cast(p, shot);
  return {
    size: { width: p.size[0], height: p.size[1] }, fps: 60, ms: showing(p, shot),
    draw: async (times, box, clear) => watched(() => watch(d, shot, times, (st) => markup(d, st, { bg: clear ? null : a.background ?? p.bg ?? '#ffffff', box }))),
    boxOf: (times, part) => {
      const i = d.parts.findIndex((q) => q.id === part);
      if (i < 0) throw fail('NOT_FOUND', `There is no part "${part}".`, { field: 'part', suggestion: `Parts: ${d.parts.map((q) => q.id).join(', ')}` });
      const all = watched(() => watch(d, shot, times, (st) => groupBox(d, st, i))).filter((b): b is number[] => !!b);
      return all.length ? [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))] : null;
    },
  };
}
export async function projectSource(o: OpenFile, background = '#ffffff'): Promise<Source> {
  await loadFonts(o.session.project);
  const c = compOf(o.session.project);
  return {
    size: c, fps: o.session.project.fps || 60, ms: activeTimeline(o.session.project).timelineDurationMs,
    draw: async (times, box, clear) => { const out: string[] = []; for (const t of times) { const svg = await o.session.frameSvg(t, { background: clear ? null : background }); out.push(box ? svg.replace(/^<svg [^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${box[2]}" height="${box[3]}" viewBox="${box.join(' ')}">`) : svg); } return out; },
  };
}

/** The moments asked for in one small picture. */
export async function lookSheet(s: Source, specs: string[], a: { part?: string; crop?: string; onion?: boolean; columns?: number; width?: number }) {
  const times = moments(specs, s.fps, s.ms);
  let box: number[] | undefined;
  if (a.crop) { box = a.crop.split(',').map(Number); if (box.length !== 4 || box.some((v) => !Number.isFinite(v)) || box[2] <= 0 || box[3] <= 0) throw fail('INVALID_VALUE', `--crop takes x,y,width,height, not "${a.crop}".`, { field: 'crop', suggestion: '--crop 120,80,200,200' }); }
  if (a.part) {
    if (!s.boxOf) throw fail('INVALID_VALUE', '--part works on .bloobypuppet files.', { field: 'part', suggestion: '--crop x,y,width,height works on both.' });
    const b = s.boxOf(times, a.part);
    if (b) { const pad = 0.12 * Math.max(b[2] - b[0], b[3] - b[1]) + 4; box = [b[0] - pad, b[1] - pad, b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2]; }
  }
  const frames = await s.draw(times, box, a.onion), size = box ? { width: box[2], height: box[3] } : s.size;
  const cells = a.onion ? [{ svg: frames, at: times.at(-1)! }] : frames.map((svg, i) => ({ svg, at: times[i] }));
  const columns = Math.min(cells.length, a.columns ?? (cells.length <= 4 ? cells.length : cells.length <= 10 ? 4 : 6)), wide = size.width / size.height;
  const width = a.width ?? Math.min(1000, columns * (cells.length === 1 ? 460 : wide > 1.4 ? 300 : 250));
  return { times, png: png(sheetSvg(cells, size, columns, width / columns), width) };
}

/** Every state, a row each. */
export async function statesSheet(p: Puppet, a: LookOptions & { columns?: number; width?: number }) {
  const names = [...new Set(p.layers.flatMap((l) => l.states.map((s) => s.name)))], columns = a.columns ?? 6, rows = names.length ? names : [undefined];
  const cells = (await Promise.all(rows.map(async (state) => { const s = puppetSource(p, { ...a, state }), times = Array.from({ length: columns }, (_, i) => (s.ms * i) / columns); return (await s.draw(times)).map((svg, i) => ({ svg, at: times[i] })); }))).flat();
  return { rows: rows.map((r) => r ?? 'as drawn'), columns, png: png(sheetSvg(cells, { width: p.size[0], height: p.size[1] }, columns, (a.width ?? 1080) / columns), a.width ?? Math.min(1080, columns * 180)) };
}

export const valuesAt = (p: Puppet, a: LookOptions, specs: string[], ids: string[]) => {
  const shot = shotOf(p, a), d = cast(p, shot), s = puppetSource(p, a), times = moments(specs, s.fps, s.ms, 400);
  return watched(() => watch(d, shot, times, (st, at) => `${Math.round(at)}ms\n${puppetValues(d, st, ids).replace(/^/gm, '  ')}`)).join('\n');
};
/** what critique would say, short, so one look answers both */
export const notesFor = (o: OpenPuppet) => { if (o.problems.length) return ''; const n = reviewPuppet(o.puppet); return n.length ? `critique: ${n.length} thing(s) to look at\n${n.slice(0, 6).map((x) => `- ${x}`).join('\n')}${n.length > 6 ? `\n- and ${n.length - 6} more: blooby critique` : ''}` : 'critique: nothing to fix. Every state and change was played at 60 a second: no jumps, nothing cut off, loops close. Exports hold still for reduced motion'; };
export const notesOn = (o: OpenPuppet) => [...problemLines(o.problems), ...(o.problems.length ? [] : reviewPuppet(o.puppet))];

// ---------------------------------------------------------------------------
// files

/** what an app says to it, so nobody has to open the generated file to find out */
const apiOf = (p: Puppet) => ({
  inputs: Object.fromEntries(p.inputs.filter((i) => i.type !== 'trigger').map((i) => [i.name, i.type === 'choice' ? i.options.join(' | ') : i.type === 'number' ? `${i.min}..${i.max}` : i.type])),
  triggers: p.inputs.filter((i) => i.type === 'trigger').map((i) => i.name),
  states: p.layers.flatMap((l) => l.states.map((s) => s.name)),
  canvas: p.size.join('x'),
});

const TEXT: Record<string, (p: Puppet) => PuppetFile> = { web: toWeb, script: toScript, html: toPage, react: toReact, 'react-native': toReactNative };

export async function exportPuppet(path: string, format: string, out: string | undefined, a: Record<string, unknown> & LookOptions, strict?: boolean): Promise<Made & { format: string }> {
  const o = sound(await openPuppet(path)), p = o.puppet, name = basename(path, '.bloobypuppet');
  if (format === 'live') { const deps = appOf(resolve(out ?? '.', 'x'))?.deps ?? appOf(path)?.deps ?? {}; format = (a.target as string | undefined) ?? (COMPONENTS && deps['react-native'] ? 'react-native' : COMPONENTS && deps.react ? 'react' : 'web'); }
  if (away(format, true)) throw fail('INVALID_VALUE', PUT_AWAY, { field: 'format', suggestion: '--format web is one JavaScript file with nothing to install, for any page or framework. --format dotlottie keeps its states for a player.' });
  const target = resolve(out ?? '.'), folder = /[\\/]$/.test(out ?? './') || !extname(target);
  const save = async (file: string, data: string | Uint8Array, warnings: string[], info: Record<string, unknown>) => {
    if (strict && warnings.length) throw fail('EXPORT_DROPPED', `${format} cannot carry everything in this puppet, and --strict was asked for.`, { warnings });
    const to = folder ? join(target, file) : target;
    await writeWhole(to, data);
    return { files: [to], warnings, info, format };
  };
  if (TEXT[format]) { const f = TEXT[format](p); return save(f.filename, f.text, f.warnings, { bytes: Buffer.byteLength(f.text), ...apiOf(p) }); }
  const shot = shotOf(p, a);
  if (format === 'png' || format === 'svg') {
    const at = (a.atMs as number | undefined) ?? 0, d = cast(p, shot), svg = watch(d, shot, [at], (st) => markup(d, st, { bg: (a.background as string | undefined) ?? p.bg ?? null }))[0];
    return save(`${name}-${Math.round(at)}ms.${format}`, format === 'svg' ? svg : png(svg, (a.width as number | undefined) ?? p.size[0] * 2), [], { atMs: at });
  }
  if (format === 'lottie') { const f = puppetToLottie(p, { ...shot, fps: a.fps as number | undefined, background: a.background as string | undefined }); return save(f.filename, f.text, f.warnings, { bytes: Buffer.byteLength(f.text) }); }
  if (format === 'blooby') { const f = await toBlooby(p); return save(f.filename, f.bytes, f.warnings, { bytes: f.bytes.length, ...apiOf(p) }); }
  if (format === 'dotlottie') { const f = await puppetToDotLottie(p, { fps: a.fps as number | undefined, background: a.background as string | undefined }), bytes = new Uint8Array(await f.blob.arrayBuffer()); return save(f.filename, bytes, f.warnings, { bytes: bytes.length }); }
  const { encode, VIDEO } = await import('./video');
  if (VIDEO.includes(format)) {
    const d = cast(p, shot), box = { width: p.size[0], height: p.size[1] };
    const made = await encode({ name, ...box, ms: puppetSource(p, a).ms, background: p.bg, frames: (times, background) => watched(() => watch(d, shot, times, (st) => markup(d, st, { bg: background }))) }, format, out, a);
    return { ...made, format };
  }
  throw fail('INVALID_VALUE', `A puppet does not export to ${format}.`, { field: 'format', suggestion: `${PUPPET_FORMATS.join(', ')}` });
}
