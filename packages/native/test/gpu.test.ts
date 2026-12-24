import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { MIXED } from './mixed';
import { docs, file, root } from './tool';

const run = promisify(execFile), out = join(tmpdir(), 'blooby-native-test'), paint = join(out, 'paint'), gl = join(out, 'gl');
interface Seen { name: string; states: { state: string; most: number; off: number }[] }
let files: string[] = [];

/** A few levels where an edge crosses a pixel. Only the ends of dashes are further: CoreGraphics puts those up to a pixel off along a long outline, and we do not (docs/DECISIONS.md) */
const wrong = (seen: Seen[]) => seen.flatMap((c) => c.states.filter((s) => (['Pip', 'Lotl'].includes(c.name) ? s.off > 1000 : s.most > 24)).map((s) => ({ name: c.name, ...s })));

/**
 * What a phone's GPU draws, drawn by this Mac's with the same shaders, against CoreGraphics, which is what Safari draws with: every state of every character.
 * Anywhere but on a Mac there is nothing to compare with. A machine without a GPU says nothing, and that is told apart from passing.
 */
describe.runIf(process.platform === 'darwin')('the GPU draws what Safari does', () => {
  beforeAll(async () => {
    files = await Promise.all(Object.entries({ ...docs, mixed: compile(parse(MIXED).puppet) }).map(([id, d]) => file(`gpu-${id}`, d)));
    await Promise.all(['paint', 'gl'].map((what) => run('sh', [join(root, 'test/mac.sh'), what, join(out, what)])));
  }, 170_000);

  it('on an iPhone', async ({ skip }) => {
    const seen = JSON.parse((await run(paint, ['compare', '600', ...files])).stdout) as Seen[];
    if (!seen.length) return skip('no GPU here');
    expect(seen.length).toBe(files.length); expect(wrong(seen)).toEqual([]);
  }, 120_000);

  // `turns`: with so little room that a character is drawn a part at a time, as a big one is on a small GPU
  it.each(['draw', 'turns'])('on Android: %s', async (how) => {
    const to = join(out, `gl-${how}`);
    mkdirSync(to, { recursive: true });
    const drawn = JSON.parse((await run(gl, [how, '600', to, ...files])).stdout) as Seen[];
    if (!drawn.length) return;   // no GPU: said above
    const seen = JSON.parse((await run(paint, ['against', '600', to, ...files])).stdout) as Seen[];
    expect(seen.length).toBe(files.length); expect(wrong(seen)).toEqual([]);
  }, 120_000);
});
