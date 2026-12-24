import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { parseArgs } from 'node:util';
import type { Capability, EntityRef } from '@blooby/studio/engine';
import { away, FORMATS, PUPPET_FORMATS } from './names';
import type { OpenFile } from './studio';

/** What a command did. Printed as one JSON object with --json, else as short text. */
interface Result {
  summary: string;
  /** the text form, when it is more than the summary */
  text?: string;
  result?: unknown;
  files?: string[];
  warnings?: string[];
  next?: string[];
  /** the command keeps running (preview, mcp) */
  stay?: boolean;
}

const OPTIONS = {
  json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
  output: { type: 'string', short: 'o' }, format: { type: 'string' }, state: { type: 'string' }, preset: { type: 'string' }, name: { type: 'string' },
  force: { type: 'boolean' }, strict: { type: 'boolean' }, 'dry-run': { type: 'boolean' },
  at: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, times: { type: 'string' }, frames: { type: 'string' }, columns: { type: 'string' },
  width: { type: 'string' }, background: { type: 'string' }, root: { type: 'string' }, 'agents-md': { type: 'boolean' },
  fps: { type: 'string' }, scale: { type: 'string' }, target: { type: 'string' }, pose: { type: 'string', multiple: true }, port: { type: 'string' },
  server: { type: 'string' }, new: { type: 'boolean' }, goal: { type: 'string' }, description: { type: 'string' }, kind: { type: 'string' }, agent: { type: 'string' },
  do: { type: 'string' }, clip: { type: 'string' }, part: { type: 'string' }, crop: { type: 'string' }, onion: { type: 'boolean' }, values: { type: 'string' }, against: { type: 'string' },
} as const;
type Flags = ReturnType<typeof parse>['values'];
const parse = (argv: string[]) => parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });

const USAGE = `blooby — draw, animate and export characters on this computer. No account needed.

Start: blooby new nori.bloobypuppet --from buddy, blooby look nori.bloobypuppet, edit the text, blooby export nori.bloobypuppet --format web -o src/
In your browser instead: blooby preview nori.bloobypuppet   Docs: https://blooby-editor.vercel.app/docs

A character (.bloobypuppet, a text file you write)
  new <file> [--from <x>]     buddy (a whole animal to dress), another ready one, or a drawing.svg
  look <file> [moments…]      chosen moments in one small picture, and what is wrong with it. --state happy --do "poke@300ms"
                              --part head · --crop x,y,w,h · --onion · --values hat,eyeL · --against ref.mp4 (how close is it?)
  sheet <file>                every state, a row each
  critique <file>             what is wrong with it, in words
  export <file> --format <f>  ${PUPPET_FORMATS.join(' ')}
  preview <file>              a page to play with it
  help puppet [word…]         what there is, and any key, shape, kit or ready-made motion explained
  keep <file> [name]          keep it, to start others from

The flat Blooby (.blooby.json, with ready-made animations)
  new <file> [--preset <x>]   create one              find <words>      search animations, capabilities, effects
  call <file> <capability> '<json>'                   batch <file> <calls.json>   many as one step
  state <file>                it as short text        render <file> --at 420      one frame
  look, sheet, critique, export, preview              the same as above. Formats: ${FORMATS.join(' ')}

Setting up
  init                        teach the coding agents of this repo to use it     doctor   is anything missing here
  mcp [file]                  a local MCP server          login, pull, push, cloud   your Blooby account, if you want it
  report "<problem>"          tell Blooby what failed. Agents: every time

blooby help <command> has all of a command's options. --json prints one JSON object. Undo is git.
`;

/** `blooby help <command>` */
const MORE: Record<string, string> = {
  new: 'blooby new <file>\n  <name>.bloobypuppet   a character. --from <id> copies a ready one (blooby find <words> lists them), one you kept, or an .svg drawing\n  <name>.blooby.json    the flat Blooby. --preset "<name>" starts with a finished animation, --name names it\n  --force replaces a file that is there',
  look: `blooby look <file> [moments…]      chosen moments in one small picture; for a character also what critique says
  12 is a frame, 420ms and 1.2s are times, 30..90/5 is every 5th frame, 0..1.2s/150ms every 150 ms. None: eight over its length
  --state happy, --clip wave    which part of its life
  --do "poke@300 look=1,0@800 mood=sad@1500"    plays with it on the way
  --part hat, --crop x,y,w,h    goes close. --onion lays the moments over each other
  --values hat,eyeL             prints places instead of a picture
  --against <picture | video | folder>    puts yours under it: how much of the outline and the colour agree, and where not. ref.png#x,y,w,h is a part of it
  --columns --width --background, -o <path>`,
  sheet: 'blooby sheet <file>      every state of a character, a row each; several moments of a flat Blooby\n  --frames 8 --from 0 --to 1200, --times 0,200,400, --columns, --width, -o <path>',
  critique: 'blooby critique <file> ["<how it should feel>"]      what is wrong with it, in words. The words are needed for a .blooby.json\n  a line "// fine: tail" at the top of a character keeps notes with that word quiet',
  export: `blooby export <file> --format <f> -o <path>
  a character:     ${PUPPET_FORMATS.join(' ')}
  the flat Blooby: ${FORMATS.join(' ')}
  web is one JavaScript file that is alive, nothing to install. script is the same for a plain <script>, also from disk
  blooby is the same for React Native and NitroUI: a few KB that blooby-native plays on iOS and Android
  --state <name>, --clip <name>, --do "<what happens on the way>" for the ones that show one thing
  mp4 webm gif: --fps 60 --width 1080 or --scale 2, --from --to, --background transparent (webm only). They need ffmpeg
  png svg: --at 420ms
  --strict fails if anything is dropped`,
  preview: 'blooby preview <file> [--port 4000]      a page that plays it, with its inputs and states, and follows the file as you save it',
  keep: 'blooby keep <file> [name]      copies a character to ~/.blooby/library; blooby new x.bloobypuppet --from <name> starts from it',
  find: 'blooby find <words>      searches characters, animations, capabilities, properties and effects. One or two plain words',
  call: `blooby call <file> <capability> '<json>'      runs one capability. blooby help <capability> has its arguments. --dry-run, --state <name>`,
  batch: 'blooby batch <file> <calls.json>      many as one step; - reads stdin. [{ "capability": "add_keyframe", "args": { … } }, …]. --dry-run',
  state: 'blooby state <file>      the project as short text. --state <name> for another state',
  render: 'blooby render <file> --at 420 -o frame.png      one frame. --width --background',
  init: 'blooby init      puts the Blooby skill in .agents/skills and .claude/skills of this repo, and a pointer in AGENTS.md if there is none; prints the MCP setup\n  --agents-md adds the pointer to an AGENTS.md that is there, --force replaces an older skill',
  doctor: 'blooby doctor      is Node new enough, can it draw, is ffmpeg here, is the skill in this repo',
  mcp: `blooby mcp [file] [--root <folder>]      a local MCP server over stdio, that touches nothing outside the folder
  Claude Code:  claude mcp add blooby -- npx -y @divyanshu-patil/blooby mcp
  Codex:        codex mcp add blooby -- npx -y @divyanshu-patil/blooby mcp
  Cursor, Claude Desktop:  { "mcpServers": { "blooby": { "command": "npx", "args": ["-y", "@divyanshu-patil/blooby", "mcp"] } } }`,
  report: `blooby report "<the problem in one line>" --goal "<what you were trying to make>"
  --description "<what you ran, what you expected, the exact error, what you did instead>" [--kind failed|missing|confusing]
  no account needed; BLOOBY_NO_REPORTS=1 turns it off`,
  login: 'blooby login | logout | whoami      links this computer to a Blooby account: the person approves in their browser',
  pull: 'blooby pull <name, id or file> [-o <file>]      copies a project here, or brings a copy up to date. --force when both changed',
  push: 'blooby push <file>      sends it to the account: new the first time, then the same one. --force when both changed, --new makes a second',
  cloud: `blooby cloud      your projects there
  cloud find <words>              presets of the community and your library
  cloud add <file> "<preset>"     put one on the file's timeline
  cloud save <file> "<name>"      keep the file's animation in your library
  cloud call <capability> '<json>'   anything else the account's Blooby can do`,
};
MORE.logout = MORE.whoami = MORE.login;

class Usage extends Error { constructor(message: string, readonly field: string, readonly suggestion: string) { super(message); } }
const need = (v: string | undefined, field: string, usage: string) => {
  if (v === undefined || v === '') throw new Usage(`Missing ${field}.`, field, usage);
  return v;
};
const number = (f: Flags, k: 'at' | 'from' | 'to' | 'frames' | 'columns' | 'width' | 'fps' | 'scale' | 'port') => {
  if (f[k] === undefined) return undefined;
  // a moment may say its unit, as it does everywhere else: 420, 420ms, 1.2s
  const time = k === 'at' || k === 'from' || k === 'to', unit = time ? /^(.*\d)(ms|s)$/.exec(f[k]!) : null, n = Number(unit ? unit[1] : f[k]) * (unit?.[2] === 's' ? 1000 : 1);
  if (f[k]!.trim() === '' || !Number.isFinite(n)) throw new Usage(`--${k} must be a ${time ? 'time' : 'number'}, not "${f[k]}".`, k, time ? `--${k} 420ms, or --${k} 1.2s` : `--${k} 420`);
  return n;
};
const defined = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** JSON given in the command, in a file, or on stdin as `-`. */
async function json(arg: string, field: string): Promise<unknown> {
  const inline = /^\s*[[{]/.test(arg);
  const raw = inline ? arg : arg === '-' ? await text(process.stdin) : await readFile(resolve(arg), 'utf8').catch(() => {
    throw new Usage(`There is no file ${resolve(arg)}.`, field, 'Give JSON, a path to a JSON file, or - for stdin.');
  });
  try { return JSON.parse(raw); } catch (e) { throw new Usage(`${field} is not valid JSON: ${(e as Error).message}`, field, 'Quote the whole object in single quotes, with double quotes inside, or put it in a file.'); }
}

/** Where a picture made only to be looked at goes, when nobody said: inside the app, where an agent may read, and out of git. */
async function lookPath(near: string, what: string) {
  const { appOf } = await import('./describe');
  const app = appOf(near), modules = app && join(app.dir, 'node_modules');
  return join(modules && existsSync(modules) ? join(modules, '.cache') : tmpdir(), 'blooby', `${what}.png`);
}
const lookAt = (o: OpenFile, what: string) => lookPath(o.path, `${basename(o.path).replace(/(\.blooby)?\.json$/, '')}-${what}`);

const line = (s: string, n = 110) => { const one = s.split('\n').find((l) => l.trim())?.trim() ?? ''; return one.length > n ? `${one.slice(0, n - 1)}…` : one; };

/** A call that works, for a capability whose docs carry no example of their own. */
function exampleOf(c: Capability): Record<string, unknown> {
  if (c.examples?.[0]) return c.examples[0];
  const s = c.inputSchema as { properties: Record<string, { type?: string | string[]; enum?: string[]; anyOf?: unknown[] }>; required?: string[] };
  const known: Record<string, unknown> = { nodeId: 'body', property: 'flatOffset.y', value: -40, atMs: 400, easing: 'easeOut', color: '#ff8800', fill: '#ff8800', text: 'Hello', preset: 'Hello Wave', name: 'Happy' };
  const guess = (k: string) => {
    const p = s.properties[k] ?? {}, t = Array.isArray(p.type) ? p.type[0] : p.type;
    return p.enum ? p.enum[0] : k in known ? known[k] : t === 'number' ? 0 : t === 'boolean' ? true : t === 'array' ? [] : t === 'object' ? {} : '…';
  };
  return Object.fromEntries((s.required ?? []).map((k) => [k, guess(k)]));
}

type Command = (args: string[], f: Flags) => Promise<Result>;

const COMMANDS: Record<string, Command> = {
  async new([file], f) {
    const p = await import('./puppet');
    if (file?.endsWith('.bloobypuppet') || (file && f.from !== undefined)) {
      const { path, warnings } = await p.newPuppet(resolve(file.endsWith('.bloobypuppet') ? file : `${file}.bloobypuppet`), f.from, f.force);
      return { summary: `Created ${basename(path)}`, files: [path], warnings, next: [`blooby look ${file}`, `blooby preview ${file}`] };
    }
    const { createProject } = await import('./studio');
    const o = await createProject(need(file, 'file', 'blooby new mascot.blooby.json'), defined({ preset: f.preset, name: f.name, force: f.force }));
    return { summary: `Created ${o.path}`, files: [o.path], next: [`blooby state ${file}`, `blooby sheet ${file}`] };
  },

  async find(words) {
    const q = need(words.join(' '), 'words', 'blooby find "bouncy entrance"');
    const { EditorSession, defaultProject } = await import('@blooby/studio/engine');
    const s = await EditorSession.open(defaultProject());
    const r = (await s.invoke('search', { query: q, scope: ['capabilities', 'presets', 'properties', 'effects', 'easings'] })).result as {
      capabilities: { id: string; summary: string }[]; presets: { name: string; tagline?: string; durationMs: number; tags: string[] }[];
      properties: { property: string; help: string }[]; effects: { effect?: string; modifier?: string; help?: string; via: string }[]; easings: string[];
    };
    const block = (title: string, rows: string[]) => (rows.length ? `${title}\n${rows.map((x) => `  ${x}`).join('\n')}\n` : '');
    const { characters } = await import('./puppet'), wanted = q.toLowerCase().split(/\s+/);
    const people = (await characters()).filter((c) => wanted.some((w) => [c.id, c.tagline, ...c.tags].join(' ').toLowerCase().includes(w)));
    const body = [
      block('Characters (blooby new <name>.bloobypuppet --from <id>)', people.slice(0, 8).map((c) => `${c.id} — ${c.tagline}`)),
      block('Presets (blooby new <file> --preset "<name>", or call add_preset_to_timeline)', r.presets.map((p) => `${p.name} — ${line(p.tagline ?? p.tags.slice(0, 6).join(', '), 80)} (${(p.durationMs / 1000).toFixed(1)}s)`)),
      block('Capabilities (blooby help <name>)', r.capabilities.slice(0, 10).map((c) => `${c.id} — ${line(c.summary)}`)),
      block('Properties', r.properties.slice(0, 10).map((p) => `${p.property} — ${line(p.help, 90)}`)),
      block('Effects', r.effects.map((e) => `${e.effect ?? e.modifier} — ${line(e.help ?? 'layer effect', 90)} (${e.via})`)),
      block('Easing', r.easings),
    ].join('');
    return { summary: body ? `Found for “${q}”` : `Nothing found for “${q}”. Try one plain word: jump, wave, blink, text.`, text: body, result: r };
  },

  async help([id, ...words], _f) {
    if (!id) return { summary: USAGE.trimEnd() };
    const { capability, findCapabilities, guide, PUPPET_GUIDE, PUPPET_WORDS, puppetHelp } = await import('@blooby/studio/engine');
    if (id === 'puppet') {
      const pages = words.map((w) => { const page = w === 'all' ? PUPPET_GUIDE : puppetHelp(w); if (!page) throw new Usage(`Nothing in the format is called "${w}".`, 'word', 'blooby help puppet lists what there is.'); return page; });
      const page = pages.join('\n\n') || PUPPET_WORDS;
      return { summary: page, result: page };
    }
    // the workflow guide is written for the MCP tools; here the skill and the usage say it
    const topic = id === 'workflow' ? undefined : guide(id);
    if (topic) return { summary: topic, result: topic };
    const c = capability(id);
    if (!c) {
      if (Object.hasOwn(MORE, id)) return { summary: MORE[id] };
      const near = findCapabilities({ query: id.replace(/[_-]/g, ' ') }).slice(0, 5).map((x) => x.id);
      throw new Usage(`There is no capability "${id}".`, 'capability', near.length ? `Closest: ${near.join(', ')}.` : 'blooby find <words> searches them.');
    }
    const example = `blooby call mascot.blooby.json ${c.id} '${JSON.stringify(exampleOf(c))}'`;
    const s = c.inputSchema as { properties: Record<string, { type?: unknown; enum?: string[]; description?: string }>; required?: string[] };
    const args = Object.entries(s.properties).filter(([k]) => !['requestId', 'expectedRevision', 'dryRun'].includes(k))
      .map(([k, v]) => `  ${k}${s.required?.includes(k) ? '' : '?'}  ${v.enum ? v.enum.join(' | ') : [v.type, v.description].filter(Boolean).join(' — ')}`);
    return {
      summary: `${c.id} — ${c.mutates ? 'changes the project' : 'read-only'}`,
      text: `${c.description.split('\n\nArguments:')[0]}\n\n${args.length ? `Arguments\n${args.join('\n')}\n` : 'No arguments.\n'}\nExample\n  ${example}\n`,
      result: { id: c.id, description: c.description, inputSchema: c.inputSchema, example },
    };
  },

  async call([file, id, args], f) {
    const usage = `blooby call mascot.blooby.json add_keyframe '{"nodeId":"body","property":"flatOffset.y","atMs":400,"value":-40}'`;
    need(file, 'file', usage); need(id, 'capability', usage);
    const given = (args === undefined ? {} : await json(args, 'arguments')) as Record<string, unknown>;
    return edit(file, f, id, { ...given, ...(f['dry-run'] ? { dryRun: true } : {}) });
  },

  async batch([file, calls], f) {
    const usage = 'blooby batch mascot.blooby.json calls.json, where calls.json is [{ "capability": "add_keyframe", "args": { … } }, …]';
    need(file, 'file', usage);
    const given = await json(need(calls, 'calls', usage), 'calls');
    return edit(file, f, 'batch_execute', { ...(Array.isArray(given) ? { calls: given } : given as object), ...(f['dry-run'] ? { dryRun: true } : {}) });
  },

  async keep([file, name]) {
    const { keepPuppet, puppetPath } = await import('./puppet');
    const path = puppetPath(need(file, 'file', 'blooby keep pip.bloobypuppet'));
    if (!path) throw new Usage('Only .bloobypuppet files are kept.', 'file', 'blooby keep pip.bloobypuppet');
    const r = await keepPuppet(path, name);
    return { summary: `Kept ${r.name}`, files: [r.path], next: [`blooby new other.bloobypuppet --from ${r.name}`] };
  },

  async look([file, ...frames], f) {
    need(file, 'file', 'blooby look mascot.bloobypuppet 0 12 30..90/10');
    const p = await import('./puppet'), path = p.puppetPath(file), studio = await import('./studio');
    if (f.fps && !path) throw new Usage('A project has its own frame rate.', 'fps', 'Give times instead: 420ms');
    let source, problems: string[] = [], notes = '', name: string;
    if (path) {
      const o = await p.openPuppet(path); problems = p.problemLines(o.problems); notes = p.notesFor(o); name = basename(path, '.bloobypuppet');
      if (f.values) return { summary: `${name}: box is left top right bottom`, text: p.valuesAt(o.puppet, shot(f), frames, f.values.split(',')), warnings: problems };
      source = p.puppetSource(o.puppet, shot(f));
      if (f.fps) source.fps = number(f, 'fps')!;
    } else {
      const { o } = await open(file, f, ''); name = basename(o.path).replace(/(\.blooby)?\.json$/, '');
      source = await p.projectSource(o, f.background);
    }
    if (f.against) {
      const { against } = await import('./against'), times = p.moments(frames, source.fps, source.ms, 12);
      const r = await against(f.against, times, await source.draw(times, undefined, true), number(f, 'width') ?? Math.min(1200, times.length * 200));
      const out = resolve(f.output ?? await lookPath(path ?? resolve(file), `${name}-against`));
      await studio.writeWhole(out, r.png);
      return { summary: r.summary, text: r.text, files: [out], warnings: problems, result: { scores: r.scores } };
    }
    const r = await p.lookSheet(source, frames, defined({ part: f.part, crop: f.crop, onion: f.onion, columns: number(f, 'columns'), width: number(f, 'width') }));
    const out = resolve(f.output ?? await lookPath(path ?? resolve(file), `${name}-look`)), same = await readFile(out).then((b) => b.equals(r.png), () => false);
    if (!same) await studio.writeWhole(out, r.png);
    if (path) problems.push(...p.tooEarly(f.do, r.times));
    const at = r.times.map((t) => Math.round(t)), shown = at.length > 12 ? `${at.slice(0, 3).join(', ')} … ${at.at(-1)}` : at.join(', ');
    return { summary: same ? `The same picture as the last look, ${shown} ms: no need to open it again` : `${at.length} frame(s): ${shown} ms`, text: notes, files: [out], warnings: problems, result: { times: r.times } };
  },

  async state([file], f) {
    const p = await import('./puppet'), path = p.puppetPath(file);
    if (path) { const o = await p.openPuppet(path); return { ...p.describePuppet(o), warnings: p.problemLines(o.problems), result: o.puppet }; }
    const { o } = await open(file, f, 'blooby state mascot.blooby.json');
    const { describeProject } = await import('./describe');
    const d = describeProject(o.session.project);
    return { summary: d.summary, text: d.text, result: (await o.session.invoke('editor_get_state', { level: 'full' })).result };
  },

  async render([file], f) {
    const p = await import('./puppet'), path = p.puppetPath(file);
    if (path) {
      const at = number(f, 'at') ?? 0, made = await p.exportPuppet(path, 'png', f.output ?? await lookPath(path, `${basename(path, '.bloobypuppet')}-${at}ms`), { ...shot(f), atMs: at, width: number(f, 'width') ?? 720 });
      return { summary: `Frame at ${(at / 1000).toFixed(2)}s`, files: made.files };
    }
    const { o, studio } = await open(file, f, 'blooby render mascot.blooby.json --at 420 -o frame.png');
    const at = number(f, 'at') ?? 0;
    const made = await studio.exportTo(o, 'png', f.output ?? await lookAt(o, `${at}ms`), { atMs: at, width: number(f, 'width') ?? 720, background: clear(f.background ?? '#ffffff') });
    return { summary: `Frame at ${(at / 1000).toFixed(2)}s`, files: made.files };
  },

  async sheet([file], f) {
    const p = await import('./puppet'), path = p.puppetPath(file);
    if (path && (f.state || f.clip || f.times || f.from || f.to || f.frames)) {
      const from = number(f, 'from') ?? 0, to = number(f, 'to'), n = number(f, 'frames') ?? 8;
      return COMMANDS.look([file, ...(f.times ? f.times.split(',').map((t) => `${t}ms`) : to !== undefined ? Array.from({ length: n }, (_, i) => `${from + ((to - from) * i) / (n - 1)}ms`) : [])], f);
    }
    if (path) {
      const o = await p.openPuppet(path), r = await p.statesSheet(o.puppet, defined({ ...shot(f), columns: number(f, 'columns'), width: number(f, 'width') }));
      const out = resolve(f.output ?? await lookPath(path, `${basename(path, '.bloobypuppet')}-sheet`));
      await (await import('./studio')).writeWhole(out, r.png);
      return { summary: `${r.rows.length} state(s), a row each: ${r.rows.join(', ')}`, text: p.notesFor(o), files: [out], warnings: p.problemLines(o.problems), result: { rows: r.rows, columns: r.columns } };
    }
    const { o, studio } = await open(file, f, 'blooby sheet mascot.blooby.json -o sheet.png');
    await studio.loadFonts(o.session.project);
    const { renderSequence } = await import('@blooby/studio/engine');
    const r = await renderSequence(o.session, defined({
      fromMs: number(f, 'from'), toMs: number(f, 'to'), frames: number(f, 'frames'), columns: number(f, 'columns'),
      times: f.times?.split(',').map(Number).filter(Number.isFinite), quality: 'medium',
    }), studio.png);
    const out = resolve(f.output ?? await lookAt(o, 'sheet'));
    await studio.writeWhole(out, r.png);
    return { summary: `${r.times.length} moments: ${r.times.join(', ')} ms`, files: [out], result: { times: r.times, columns: r.columns, durationMs: r.durationMs } };
  },

  async critique([file, ...feel], f) {
    const p = await import('./puppet'), path = p.puppetPath(file);
    if (path) { const notes = p.notesOn(await p.openPuppet(path)); return { summary: notes.length ? `${notes.length} thing(s) to look at` : 'Nothing to fix. Look at it too: blooby sheet.', text: notes.map((n) => `- ${n}`).join('\n'), result: { notes } }; }
    const usage = 'blooby critique mascot.blooby.json "a happy bounce that settles softly"';
    const { o } = await open(file, f, usage);
    const { notes } = (await o.session.invoke('critique', { request: need(feel.join(' '), 'request', usage) })).result as { notes: string[] };
    return { summary: notes.length ? `${notes.length} thing(s) to fix` : 'Nothing to fix. Look at it too: blooby sheet.', text: notes.map((n) => `- ${n}`).join('\n'), result: { notes } };
  },

  async export([file], f) {
    const usage = `blooby export mascot.blooby.json --format lottie -o assets/mascot.json   (${FORMATS.join(', ')})`;
    const p = await import('./puppet'), path = p.puppetPath(file);
    if (path) {
      const format = need(f.format, 'format', `blooby export ${file} --format web -o src/   (${PUPPET_FORMATS.join(', ')})`), { nextSteps } = await import('./describe');
      const made = await p.exportPuppet(path, format, f.output, defined({ ...shot(f), atMs: number(f, 'at'), fromMs: number(f, 'from'), toMs: number(f, 'to'), width: number(f, 'width'), fps: number(f, 'fps'), scale: number(f, 'scale'), target: f.target, background: f.background }), f.strict);
      return { summary: `Exported ${made.format}`, files: made.files, warnings: made.warnings, result: made.info, next: nextSteps(`puppet:${made.format}`, made.files[0], made.info) };
    }
    const format = need(f.format, 'format', usage);
    if (PUPPET_FORMATS.includes(format) && !FORMATS.includes(format)) throw new Usage(`${format} is for .bloobypuppet files.`, 'format', 'A .blooby.json has --format dotlottie, with its states and inputs.');
    if (!FORMATS.includes(format) && !away(format, false)) throw new Usage(`There is no format "${format}".`, 'format', usage);
    const { o } = await open(file, f, usage);
    const { makeFile } = await import('./formats');
    const made = await makeFile(o, format, f.output, defined({ atMs: number(f, 'at'), fromMs: number(f, 'from'), toMs: number(f, 'to'), width: number(f, 'width'), fps: number(f, 'fps'), scale: number(f, 'scale'), target: f.target, poses: posesOf(f.pose), background: ['mp4', 'webm', 'gif'].includes(format) ? f.background : clear(f.background) }), f.strict);
    const { nextSteps } = await import('./describe');
    return { summary: `Exported ${format}`, files: made.files, warnings: made.warnings, result: made.info, next: nextSteps(format, made.files[0], made.info) };
  },

  async preview([file], f) {
    const { preview } = await import('./preview');
    const { url } = await preview(need(file, 'file', 'blooby preview mascot.blooby.json'), f.state, number(f, 'port'));
    return { summary: url, text: 'Open that in a browser. It follows the file as you save it. Ctrl-C stops it.', result: { url }, stay: true };
  },

  async mcp([file], f) {
    const { serve } = await import('./mcp');
    await serve(f.root ?? process.cwd(), file);
    return { summary: '', stay: true };
  },

  async init(_args, f) {
    const { init } = await import('./setup');
    const { files, warnings } = await init(process.cwd(), { force: f.force, agentsMd: f['agents-md'] });
    return {
      summary: files.length ? 'The Blooby skill is in this repo' : 'The Blooby skill was already in this repo',
      text: 'Coding agents with a terminal need nothing more. For an app without one, blooby mcp is the same as an MCP server: blooby mcp --help',
      // the folder, not each of its files: nobody reads twenty lines of paths
      files: [...new Set(files.map((x) => x.replace(/(skills[\\/]blooby)[\\/].*/, '$1')))], warnings,
    };
  },

  async login(_args, f) {
    const { cloud, login } = await import('./account');
    await login({ server: f.server, show: (url) => process.stderr.write(`Approve the link in your browser. If it did not open:\n${url}\n`) });
    const { result } = await cloud('account_whoami');
    return { summary: 'This computer is linked to your Blooby account', text: `It may: ${(result.scopes as string[]).join(', ')} (${result.mode}). Disconnect it with blooby logout, or in Blooby under AI apps.`, result, next: ['blooby cloud', 'blooby push <file>'] };
  },
  async logout() {
    const { logout } = await import('./account');
    return { summary: await logout() ? 'This computer is no longer linked' : 'No account was linked' };
  },
  async whoami() {
    const { cloud } = await import('./account');
    const { result } = await cloud('account_whoami');
    return { summary: `Linked to Blooby account ${result.userId}`, text: `It may: ${(result.scopes as string[]).join(', ')} (${result.mode})`, result };
  },

  async pull([what], f) {
    const { pull } = await import('./sync');
    const r = await pull(need(what, 'project', 'blooby pull "My mascot" -o mascot.blooby.json'), f.output, f.force);
    return { summary: r.changed ? `Pulled “${r.name}”, version ${r.version}` : `Nothing newer in Blooby than version ${r.version}`, files: r.changed ? [r.path] : [], result: r, text: r.url };
  },
  async push([file], f) {
    const { push } = await import('./sync');
    const r = await push(need(file, 'file', 'blooby push mascot.blooby.json'), { force: f.force, asNew: f.new });
    return { summary: r.created ? 'Created in your Blooby account' : r.changed ? `Pushed, now version ${r.version}` : `Nothing to push: Blooby has this as version ${r.version}`, text: r.url, result: r };
  },

  async cloud([verb, ...args], f) {
    const { cloud } = await import('./account');
    const usage = 'blooby cloud, or blooby cloud find | add | save | call';
    if (!verb) {
      const { result } = await cloud('project_list', { limit: 50 });
      const list = result.projects as { id: string; name: string; updatedAt: string; url: string }[];
      return { summary: `${list.length} project(s) in your Blooby account`, text: list.map((p) => `  ${p.name}  (${p.updatedAt.slice(0, 10)})  ${p.id}`).join('\n'), result, next: list.length ? [`blooby pull "${list[0].name}"`] : ['blooby push <file>'] };
    }
    if (verb === 'find') {
      const { result } = await cloud('preset_search', { query: need(args.join(' '), 'words', 'blooby cloud find "bouncy entrance"') });
      const hits = result as unknown as { name: string; tagline?: string; source: string; durationMs: number }[];
      return { summary: `${hits.length} preset(s)`, text: hits.map((p) => `  ${p.name}  [${p.source}]  ${line(p.tagline ?? '', 80)}  (${(p.durationMs / 1000).toFixed(1)}s)`).join('\n'), result: hits, next: hits.length ? [`blooby cloud add <file> "${hits[0].name}"`] : [] };
    }
    if (verb === 'add' || verb === 'save') {
      const { addPreset, savePreset } = await import('./sync');
      const file = need(args[0], 'file', `blooby cloud ${verb} mascot.blooby.json "Happy Entrance"`), name = need(args.slice(1).join(' '), 'name', `blooby cloud ${verb} mascot.blooby.json "Happy Entrance"`);
      if (verb === 'save') return { summary: `Kept “${name}” in your Blooby library`, result: { assetId: await savePreset(file, name, f.state) }, text: 'Only you can see it. blooby cloud call preset_publish submits it to the community.' };
      const r = await addPreset(file, name, f.state);
      return { summary: `Added “${r.name}” (${r.source})`, files: [r.path], warnings: r.warnings, next: [`blooby sheet ${file}`] };
    }
    if (verb !== 'call') throw new Usage(`There is no blooby cloud ${verb}.`, 'command', usage);
    const id = need(args[0], 'capability', `blooby cloud call project_open '{"name":"My mascot"}'`);
    const r = await cloud(id, args[1] === undefined ? {} : await json(args[1], 'arguments') as Record<string, unknown>);
    const files: string[] = [];
    for (const [i, image] of r.images.entries()) {
      const { writeWhole } = await import('./studio');
      files.push(f.output && !i ? resolve(f.output) : await lookPath(resolve('x'), `cloud-${id}${i || ''}`));
      await writeWhole(files.at(-1)!, image);
    }
    return { summary: r.summary, text: JSON.stringify(r.result), files, warnings: r.warnings, result: r.result };
  },

  async report([title], f) {
    const usage = 'blooby report "swing= does nothing on a mirrored part" --goal "a cat whose ears swing" --description "I ran …, expected …, got …, so I …"';
    if (f.kind && !['failed', 'missing', 'confusing'].includes(f.kind)) throw new Usage(`There is no kind "${f.kind}".`, 'kind', 'failed, missing or confusing');
    const { report } = await import('./report');
    const r = await report(defined({ title: need(title, 'title', usage), goal: need(f.goal, 'goal', usage), description: need(f.description, 'description', usage), kind: f.kind, agent: f.agent }) as never);
    return { summary: r.sent ? 'Reported to Blooby. Carry on with the task.' : `${r.why}${r.waiting ? ': kept, and sent with the next report' : ''}. Carry on with the task.`, result: r };
  },

  async doctor() {
    const { doctor } = await import('./setup');
    const checks = await doctor(process.cwd());
    const bad = checks.filter((c) => c.required && !c.ok);
    const text = checks.map((c) => `${c.ok ? 'ok     ' : c.required ? 'BROKEN ' : 'missing'} ${c.name.padEnd(7)} ${c.detail}`).join('\n');
    if (bad.length) throw Object.assign(new Error(`Not ready: ${bad.map((c) => `${c.name} (${c.detail})`).join('; ')}`), { code: 'NOT_READY', details: { checks } });
    return { summary: 'Ready', text, result: { checks } };
  },
};
/** which part of a puppet's life to show, and what is done to it on the way */
const shot = (f: Flags) => defined({ state: f.state, clip: f.clip, cues: f.do, background: f.background }) as { state?: string; clip?: string; cues?: string; background?: string };

/** "transparent" is how a person says no background */
/** --pose Happy=1200 --pose Sad=400 */
const posesOf = (list?: string[]) => list && Object.fromEntries(list.map((x) => {
  const [, name, ms] = /^(.+)=(\d+(?:\.\d+)?)$/.exec(x) ?? [];
  if (!name) throw new Usage(`--pose takes a state and a time, not "${x}".`, 'pose', '--pose Happy=1200');
  return [name, Number(ms)];
}));

const clear = (b: string | undefined) => (b === 'transparent' || b === 'none' ? undefined : b);

async function open(file: string | undefined, f: Flags, usage: string) {
  const studio = await import('./studio');
  const o = await studio.openProject(need(file, 'file', usage));
  if (f.state) await studio.showState(o, f.state);
  return { o, studio };
}

/** One capability on a file: run it, and save if it changed anything. */
async function edit(file: string, f: Flags, id: string, args: Record<string, unknown>): Promise<Result> {
  const studio = await import('./studio');
  const { capability } = await import('@blooby/studio/engine');
  const o = await studio.openProject(file);
  const was = o.session.project.activeTimelineId;
  if (f.state) await studio.showState(o, f.state);
  const before = o.session.revision;
  const r = await o.session.invoke(id, args);
  const edited = o.session.revision !== before;
  // --state chose where the edit goes, not which state the file opens on
  if (edited && f.state && o.session.project.timelines.some((t) => t.id === was)) await o.session.invoke('editor_set_active_timeline', { id: was });
  const saved = edited && await studio.saveProject(o);
  const reading = !capability(id)?.mutates;
  const { summary, warnings, result, created, deleted, changed } = r;
  // keys and tracks are counted, not listed: a preset makes hundreds, and state shows them properly
  const names = (l: EntityRef[]) => {
    const small = ['keyframe', 'track'], big = l.filter((e) => !small.includes(e.type));
    return [...big.slice(0, 12).map((e) => `${e.type} ${e.id}`), ...small.flatMap((k) => { const n = l.filter((e) => e.type === k).length; return n ? [`${n} ${k}${n > 1 ? 's' : ''}`] : []; })].join(', ');
  };
  return {
    summary: r.dryRun ? `Would: ${summary} (dry run, nothing saved)` : summary,
    ...(reading ? { text: typeof result === 'string' ? result : JSON.stringify(result) } : {
      text: [created.length && `created: ${names(created)}`, deleted.length && `deleted: ${names(deleted)}`, changed.length && `changed: ${changed.slice(0, 12).join(', ')}${changed.length > 12 ? ` and ${changed.length - 12} more` : ''}`].filter(Boolean).join('\n'),
    }),
    result: reading ? result : { created, deleted, changed, ...(result !== undefined ? { result } : {}) },
    warnings, files: saved ? [o.path] : [],
  };
}

// ---------------------------------------------------------------------------

/** The engine's hints name its MCP tools; here those are commands. */
const asCommands = (v: unknown) => (typeof v !== 'string' ? v : v
  .replace(/guide_get \{ topic: "(\w+)" \}/g, 'blooby help $1').replace(/capability_get \{ id: "(\w+)" \}/g, 'blooby help $1').replace(/capability_get\b/g, 'blooby help <capability>')
  .replace(/(capabilities|preset)_search( \{[^}]*\})?/g, 'blooby find <words>').replace(/\b(timeline_get|editor_get_state|inspector_get|layer_find)\b/g, 'blooby call <file> $1'));

const takesText = (a?: string) => !!a?.startsWith('--') && (OPTIONS as Record<string, { type: string }>)[a.slice(2)]?.type === 'string' && (/description|goal/.test(a));
/** a path as a person would write it here. Pictures to be opened keep the whole of theirs */
const here = (path: string) => { const r = relative(process.cwd(), path); return r && !r.startsWith('..') && !isAbsolute(r) && !r.startsWith('node_modules') ? r : path; };
const list = (title: string, rows: string[] | undefined) => (rows?.length ? rows.map((r) => `${title}${r}\n`).join('') : '');

export async function run(argv: string[]): Promise<{ code: number; stdout: string; stderr: string; stay?: boolean }> {
  let asJson = argv.includes('--json');
  // a text may start with a dash: `--description "--part did nothing"`
  argv = argv.flatMap((a, i) => (takesText(argv[i - 1]) && a.startsWith('-') ? [] : takesText(a) && argv[i + 1]?.startsWith('-') ? [`${a}=${argv[i + 1]}`] : [a]));
  try {
    const { values: f, positionals } = (() => {
      try { return parse(argv); } catch (e) { throw new Usage((e as Error).message.split('. ')[0], 'option', 'blooby --help lists them. A value that starts with "-" is written --flag=-1.'); }
    })();
    asJson = !!f.json;
    if (f.version) return { code: 0, stdout: `${VERSION}\n`, stderr: '' };
    const [name, ...rest] = positionals;
    if (!name) return { code: f.help ? 0 : 1, stdout: f.help ? USAGE : '', stderr: f.help ? '' : USAGE };
    const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    if (!command) throw new Usage(`There is no command "${name}".`, 'command', 'blooby --help lists them. Capabilities run through blooby call <file> <capability>.');
    if (f.help) return { code: 0, stdout: `${MORE[name] ?? USAGE}\n`, stderr: '' };
    const r = await command(rest, f);
    if (r.stay && !r.summary) return { code: 0, stdout: '', stderr: '', stay: true };
    if (asJson) return { code: 0, stdout: `${JSON.stringify({ ok: true, summary: r.summary, files: r.files ?? [], warnings: r.warnings ?? [], ...(r.result !== undefined ? { result: r.result } : {}), ...(r.next ? { next: r.next } : {}) })}\n`, stderr: '', stay: r.stay };
    return {
      code: 0, stay: r.stay,
      stdout: `${r.summary}\n${r.text ? `${r.text.trimEnd()}\n` : ''}${list('wrote ', r.files?.map(here))}${list('next: ', r.next)}`,
      stderr: list('warning: ', r.warnings),
    };
  } catch (e) {
    const x = e as Error & { code?: string; details?: Record<string, unknown> };
    // an engine refusal carries its own code and details; a bad command line is USAGE; the rest is a bug
    const { warnings, files, ...details } = e instanceof Usage ? { field: e.field, suggestion: e.suggestion } as Record<string, unknown> : x.details ?? {};
    const known = e instanceof Usage || x.details !== undefined;
    const error: Record<string, unknown> = { code: e instanceof Usage ? 'USAGE' : known ? x.code : 'INTERNAL', message: x.message, ...details, ...defined({ suggestion: asCommands(details.suggestion) }) };
    if (!known) error.report = 'This is a bug in Blooby. Tell its makers: blooby report "<what fails>" --goal "…" --description "…"';
    if (asJson) return { code: 1, stdout: `${JSON.stringify({ ok: false, summary: x.message, files: files ?? [], warnings: warnings ?? [], error })}\n`, stderr: '' };
    return { code: 1, stdout: '', stderr: `${error.report ? `${error.report}\n` : ''}${list('warning: ', warnings as string[])}error ${error.code}: ${x.message}\n${error.suggestion ? `try: ${error.suggestion}\n` : ''}${details.failedIndex !== undefined ? `call ${Number(details.failedIndex) + 1} of the batch (${details.failedCapability}) failed; nothing was saved\n` : ''}${known ? '' : `${x.stack}\n`}${list('wrote ', files as string[])}` };
  }
}

declare const __VERSION__: string;
/* the build writes it in; under the tests there is no build */
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '0.0.0-dev';
