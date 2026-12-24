import { mkdtemp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultProject, EditorSession, exportFile, migrateProject, packProject, SCHEMA_VERSION, type Project } from '@blooby/studio/engine';
import { beforeAll, expect, it, vi } from 'vitest';
import { run } from './commands';
import { FORMATS } from './names';
import { openProject, png, saveProject } from './studio';
import { VIDEO } from './video';

let dir = '';
const at = (name: string) => join(dir, name);
/** a command as an agent runs it, with --json */
const go = async (...argv: string[]) => { const r = await run([...argv, '--json']); return { code: r.code, stderr: r.stderr, ...JSON.parse(r.stdout) }; };
const key = (atMs: number, value: number) => JSON.stringify({ nodeId: 'body', property: 'flatOffset.y', atMs, value });
const doc = async (name: string) => JSON.parse(await readFile(at(name), 'utf8')) as Project;

beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'blooby-test-')); });

it('creates, edits, looks at, reviews and exports a mascot', async () => {
  const made = await go('new', at('a'));
  expect(made).toMatchObject({ ok: true, code: 0, files: [at('a.blooby.json')] });
  expect((await doc('a.blooby.json')).timelines[0].blocks).toEqual([]);

  expect((await go('call', at('a'), 'add_keyframe', key(0, 0))).files).toEqual([at('a.blooby.json')]);
  await writeFile(at('calls.json'), JSON.stringify([{ capability: 'add_keyframe', args: JSON.parse(key(500, -80)) }, { capability: 'add_keyframe', args: JSON.parse(key(1000, 0)) }]));
  expect((await go('batch', at('a'), at('calls.json'))).ok).toBe(true);
  expect((await run(['state', at('a')])).stdout).toContain('body flatOffset.y  0:0 500:-80 1000:0');

  const frame = await go('render', at('a'), '--at', '500', '-o', at('f.png'), '--width', '200');
  expect((await readFile(frame.files[0])).subarray(1, 4).toString()).toBe('PNG');
  expect((await go('sheet', at('a'), '--times', '0,500', '-o', at('s.png'))).result.times).toEqual([0, 500]);
  // with no -o a picture goes somewhere that is not the repo
  expect((await go('render', at('a'))).files[0].startsWith(tmpdir())).toBe(true);
  expect((await go('critique', at('a'), 'it', 'should', 'blink')).result.notes.join()).toContain('a blink');

  for (const format of FORMATS.filter((f) => !VIDEO.includes(f))) {
    const e = await go('export', at('a'), '--format', format, '-o', at(`out/${format}/`));
    expect(e.ok, `${format}: ${e.summary}`).toBe(true);
    expect(e.files.length).toBe(1);
  }
  // put away for now: said in words, with what to take instead
  for (const format of ['react-native', 'react', 'live']) expect((await go('export', at('a'), '--format', format)).error, format).toMatchObject({ code: 'INVALID_VALUE', message: expect.stringContaining('for now') });
});

it('reading writes nothing, and neither does a dry run', async () => {
  await go('new', at('b'));
  const before = await readFile(at('b.blooby.json'), 'utf8');
  expect((await go('call', at('b'), 'editor_get_state')).files).toEqual([]);
  expect((await go('call', at('b'), 'add_keyframe', key(300, 5), '--dry-run')).summary).toContain('Would:');
  expect(await readFile(at('b.blooby.json'), 'utf8')).toBe(before);
});

it('starts from a preset, and names the near ones when there is no such preset', async () => {
  expect((await go('new', at('w'), '--preset', 'Hello Wave', '--name', 'Waver')).ok).toBe(true);
  const p = await doc('w.blooby.json');
  expect(p.name).toBe('Waver');
  expect(p.timelines[0]).toMatchObject({ loop: true, timelineDurationMs: 2600 });
  expect((await go('new', at('x'), '--preset', 'Wave')).error.suggestion).toContain('Hello Wave');
  expect((await go('new', at('w'))).error.code).toBe('FILE_EXISTS');
  expect((await go('new', at('w'), '--force')).ok).toBe(true);
});

it('--state works on another state and leaves the file opening where it did', async () => {
  await go('new', at('s'));
  await go('call', at('s'), 'add_timeline', '{"name":"Happy"}');
  await go('call', at('s'), 'editor_set_active_timeline', JSON.stringify({ id: (await doc('s.blooby.json')).timelines[0].id }));
  await go('call', at('s'), 'add_keyframe', key(400, -33), '--state', 'happy');
  const p = await doc('s.blooby.json');
  expect(p.activeTimelineId).toBe(p.timelines[0].id);
  expect(p.timelines[0].tracks).toEqual([]);
  expect(JSON.stringify(p.timelines[1].tracks)).toContain('-33');
  expect((await go('state', at('s'), '--state', 'nope')).error.suggestion).toContain('Idle, Happy');
});

it('refuses with a short error that says what to do', async () => {
  const cases: [string[], string, string][] = [
    [[], 'x', ''],
    [['nope'], 'USAGE', 'command'], [['state'], 'USAGE', 'file'], [['state', at('gone')], 'NO_FILE', 'file'],
    [['call', at('a'), 'nope'], 'UNKNOWN_CAPABILITY', ''], [['call', at('a'), 'add_keyframe', '{x'], 'USAGE', 'arguments'],
    [['batch', at('a'), at('none.json')], 'USAGE', 'calls'], [['render', at('a'), '--at', 'soon'], 'USAGE', 'at'],
    [['export', at('a')], 'USAGE', 'format'], [['export', at('a'), '--format', 'avi'], 'USAGE', 'format'],
    [['call', at('a'), 'add_keyframe', '{"nodeId":"body"}'], 'MISSING_ARGUMENT', 'property'], [['help', 'keyfram'], 'USAGE', 'capability'],
    [['state', at('a'), '--wat'], 'USAGE', 'option'],
  ];
  for (const [argv, code, field] of cases.slice(1)) {
    const r = await go(...argv);
    expect(r, argv.join(' ')).toMatchObject({ ok: false, code: 1 });
    expect(r.error.code, argv.join(' ')).toBe(code);
    if (field) expect(r.error.field, argv.join(' ')).toBe(field);
    expect(r.error.suggestion, argv.join(' ')).toBeTruthy();
    expect(JSON.stringify(r.error).length, argv.join(' ')).toBeLessThan(900);
  }
  expect((await run([])).code).toBe(1);
  const plain = await run(['batch', at('a'), '[{"capability":"nope"}]']);
  expect(plain.stdout).toBe('');
  expect(plain.stderr).toContain('call 1 of the batch');
  await writeFile(at('junk.json'), '[1]'); await writeFile(at('text.json'), 'hi');
  expect((await go('state', at('junk.json'))).error.code).toBe('NOT_A_PROJECT');
  expect((await go('state', at('text.json'))).error.code).toBe('NOT_A_PROJECT');
  await writeFile(at('new.json'), JSON.stringify({ ...await doc('a.blooby.json'), schemaVersion: SCHEMA_VERSION + 1 }));
  expect((await go('state', at('new.json'))).error.code).toBe('NEWER_FILE');
});

it('never overwrites a file that changed underneath it, and leaves no half-written one', async () => {
  await go('new', at('c'));
  const o = await openProject(at('c'));
  await go('call', at('c'), 'add_keyframe', key(100, 1));   // someone else
  const theirs = await readFile(at('c.blooby.json'), 'utf8');
  await o.session.invoke('add_keyframe', JSON.parse(key(200, 2)));
  await expect(saveProject(o)).rejects.toMatchObject({ code: 'FILE_CHANGED' });
  expect(await readFile(at('c.blooby.json'), 'utf8')).toBe(theirs);
  // a write that cannot finish: the old file is whole and nothing is left beside it
  await mkdir(at('dir.json'));
  await expect((await import('./studio')).writeWhole(at('dir.json'), 'x')).rejects.toThrow();
  expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
});

it('a file survives the editor and the tool in turn, and exports the same Lottie from every host', async () => {
  // what the editor downloads, with its demo clips
  const theirs = packProject(defaultProject());
  await writeFile(at('e.blooby.json'), JSON.stringify(theirs, null, 2));
  await go('call', at('e'), 'set_property', '{"nodeId":"body","property":"size.x","value":160}');
  const saved = await doc('e.blooby.json');
  const changed = JSON.parse(JSON.stringify(theirs)) as Project;
  changed.rig.nodes.body.size.x = 160;
  expect(saved).toEqual(changed);
  // the editor's own way in reads it back
  expect(migrateProject(structuredClone(saved)).applied).toEqual([]);

  const file = (await go('export', at('e'), '--format', 'lottie', '-o', at('e.json'))).files[0];
  const direct = await exportFile(await EditorSession.open(await doc('e.blooby.json')), { format: 'lottie' }, png);
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(JSON.parse(new TextDecoder().decode(direct.bytes)));
});

it('names what a format drops, and --strict writes nothing', async () => {
  await go('new', at('g'));
  await go('call', at('g'), 'set_layer_effect', '{"nodeId":"body","kind":"glow"}');
  expect((await go('export', at('g'), '--format', 'lottie', '-o', at('g.json'))).warnings.join()).toContain('glow');
  const strict = await go('export', at('g'), '--format', 'lottie', '--strict', '-o', at('strict.json'));
  expect(strict).toMatchObject({ ok: false, code: 1, error: { code: 'EXPORT_DROPPED' } });
  expect(strict.warnings.join()).toContain('glow');
  await expect(readFile(at('strict.json'))).rejects.toThrow();
});

it('text is drawn in its own font or not at all, and a font is fetched once', async () => {
  vi.stubEnv('BLOOBY_HOME', at('home'));
  await go('new', at('t'));
  await go('call', at('t'), 'add_text', '{"content":"Hi","font":"Pacifico"}');
  const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  const r = await go('render', at('t'));
  expect(r.error).toMatchObject({ code: 'FONT_UNAVAILABLE' });
  expect(r.error.message).toContain('Pacifico');
  expect(fetched).toHaveBeenCalled();
  fetched.mockRestore();
  vi.unstubAllEnvs();
});
