import { it } from 'vitest';
import { check } from '../core/testkit';
import { defaultProject } from '../core/defaults';
import { unzip } from '../export/zip';
import { capabilities } from './registry';
import { EditorSession } from './session';
import { exportFile, FILE_FORMATS, rasterizer, renderFrame, renderSequence } from './output';
import { EVERYDAY, resultText, toTool } from './mcpTools';

/** Stands in for @resvg/resvg-js: remembers what it was asked for. */
const asked: { svg: string; width: number; fonts: boolean }[] = [];
class Resvg {
  constructor(svg: string, o: Record<string, unknown>) { asked.push({ svg, width: (o.fitTo as { value: number }).value, fonts: (o.font as { loadSystemFonts: boolean }).loadSystemFonts }); }
  render() { return { asPng: () => new Uint8Array([1, 2, 3]) }; }
}
const png = rasterizer(Resvg);

const s = await EditorSession.open(defaultProject());

// --- pictures ---------------------------------------------------------------------------
{
  const f = await renderFrame(s, {}, png);
  it('a frame defaults to the playhead at preview size', check(f.atMs === 0 && f.width === 360 && asked.at(-1)!.width === 360));
  it('a mascot is drawn without reading the system fonts', check(asked.at(-1)!.fonts === false));
  await renderFrame(s, { atMs: 300, quality: 'final', background: '#112233', viewport: true }, png);
  it('quality and background are honoured', check(asked.at(-1)!.width === 1440 && asked.at(-1)!.svg.includes('#112233')));

  const sheet = await renderSequence(s, {}, png);
  it('a sheet is eight frames, four across', check(sheet.times.length === 8 && sheet.columns === 4 && asked.at(-1)!.width === 960));
  it('its labels are strokes, so it needs no fonts either', check(!asked.at(-1)!.svg.includes('<text') && asked.at(-1)!.fonts === false));
  const some = await renderSequence(s, { times: [0, 125, 900], columns: 2, quality: 'medium' }, png);
  it('or the times asked for', check(some.times.join() === '0,125,900' && some.columns === 2));
  const range = await renderSequence(s, { fromMs: 100, toMs: 300, frames: 3 }, png);
  it('or an even spread of a range', check(range.times.join() === '100,200,300'));
  png('<svg><text>hi</text></svg>', 10);
  it('live text does read them, and the width is clamped', check(asked.at(-1)!.fonts === true && asked.at(-1)!.width === 64));
}

// --- files ------------------------------------------------------------------------------
{
  const out = Object.fromEntries(await Promise.all(FILE_FORMATS.map(async (format) => [format, await exportFile(s, { format }, png)] as const)));
  it('every format is named after the project', check(out.lottie.filename === 'untitled-mascot.json' && out.dotlottie.filename.endsWith('.lottie') && out.png.filename === 'untitled-mascot-0ms.png' && out.svg.filename.endsWith('.svg')));
  const pack = await unzip(out.runtime.bytes);
  it('the runtime pack holds the component', check(pack.has('Mascot.tsx')));
  await exportFile(s, { format: 'png', width: 512, atMs: 40 }, png);
  it('a png takes a width', check(asked.at(-1)!.width === 512));
  const cut = await exportFile(s, { format: 'lottie', fromMs: 0, toMs: 1000, background: '#fff' }, png);
  it('a lottie can be trimmed', check(cut.info.frames === 30));
  const bad = await exportFile(s, { format: 'nope' }, png).catch((e) => e);
  it('an unknown format is refused', check(bad.code === 'INVALID_VALUE'));

  const glow = await EditorSession.open(defaultProject());
  await glow.rename('');
  await glow.invoke('set_layer_effect', { nodeId: 'body', kind: 'glow' });
  await glow.invoke('add_svg', { markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text x="1" y="5">hi</text></svg>', name: 'unreadable' });
  for (const format of ['lottie', 'dotlottie', 'runtime']) {
    const f = await exportFile(glow, { format }, png);
    it(`${format} says what it dropped`, check(f.warnings.some((w) => w.includes('glow')) && f.warnings.some((w) => w.startsWith('skipped:')), f.warnings.join(' | ')));
    it(`${format} of a nameless project still has a name`, check(f.filename.length > 5));
  }
}

// --- tools ------------------------------------------------------------------------------
{
  const byId = (id: string) => capabilities().find((c) => c.id === id)!;
  it('a removal is marked destructive, a read is not', check(toTool(byId('remove_layer')).annotations.destructiveHint && !toTool(byId('evaluate')).annotations.destructiveHint && toTool(byId('evaluate'), true).annotations.destructiveHint));
  it('a tool says what it does to the project', check(toTool(byId('add_keyframe')).description.includes('(undoable)') && toTool(byId('evaluate')).description.includes('read-only') && toTool(byId('transaction_rollback')).description.includes('changes the project]')));
  it('the everyday list names real edit tools', check(EVERYDAY.has('add_keyframe')));
  it('results print sets and big numbers, and are cut before they flood a context', check(resultText({ a: new Set([1]), b: 2n }).includes('2') && resultText('x'.repeat(90_000)).includes('cut at 80,000')));
}

// --- what an agent is told when it guesses wrong -------------------------------------------
{
  const wrong = await s.invoke('add_keyframe', { nodeId: 'body', property: 'transform.scale', atMs: 0, value: 1 }).catch((e) => e);
  it('a near miss gets the few closest names, not every property', check(wrong.message.includes('transform.scale.x, transform.scale.y') && wrong.message.length < 260, wrong.message));
  it('and the way to list the rest', check(String(wrong.details.suggestion).includes('guide_get')));
  const far = await s.invoke('add_keyframe', { nodeId: 'body', property: 'zzz', atMs: 0, value: 1 }).catch((e) => e);
  it('a name like nothing gets the list without the numbered rows', check(far.message.includes('surface.yaw') && !far.message.includes('text.char.')));

  const t = await EditorSession.open(defaultProject());
  const held = await t.invoke('set_timeline', { durationMs: 2000 });
  it('a timeline its clips hold open says so', check(held.warnings.join().includes('6500ms, not 2000ms') || held.warnings.join().includes('clips'), held.warnings.join()));
  it('a longer one has nothing to say', check((await t.invoke('set_timeline', { durationMs: 9000 })).warnings.length === 0));
  it('nor does one that only sets the loop', check((await t.invoke('set_timeline', { loop: true })).warnings.length === 0));
  for (const b of t.project.timelines[0].blocks.map((x) => x.id)) await t.invoke('remove_block', { block: b });
  for (const [atMs, value] of [[0, 0], [1500, -90], [3000, -40]]) await t.invoke('add_keyframe', { nodeId: 'body', property: 'flatOffset.y', atMs, value });
  const keys = await t.invoke('set_timeline', { durationMs: 1200 });
  it('nor is a late key passed over', check(keys.warnings.join().includes('last keyframe'), keys.warnings.join()));
  const notes = (await t.invoke('critique', { request: 'a bounce that blinks' })).result as { notes: string[] };
  it('critique judges keys written one by one', check(notes.notes.some((n) => n.includes('a blink')) && notes.notes.some((n) => n.includes('body.flatOffset.y')), notes.notes.join(' | ')));
}
