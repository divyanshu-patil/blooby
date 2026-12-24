import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';
import { MIXED } from './mixed';
import { docs, file, root } from './tool';

/**
 * What an iPhone draws, drawn by this Mac's GPU with the same shaders, against CoreGraphics, which is what Safari draws with.
 * Anywhere but on a Mac there is nothing to draw it with. A machine without a GPU says nothing, and that is told apart from passing.
 */
it.runIf(process.platform === 'darwin')('an iPhone\'s GPU draws what Safari does, in every state of every character', async ({ skip }) => {
  const paint = join(tmpdir(), 'blooby-native-test/paint');
  execFileSync('sh', [join(root, 'test/mac.sh'), paint]);
  const files = await Promise.all(Object.entries({ ...docs, mixed: compile(parse(MIXED).puppet) }).map(([id, d]) => file(`gpu-${id}`, d)));
  const seen = JSON.parse(execFileSync(paint, ['compare', '600', ...files], { encoding: 'utf8' })) as { name: string; states: { state: string; most: number; off: number }[] }[];
  if (!seen.length) return skip('no GPU here');
  expect(seen.length).toBe(files.length);
  // A few levels where an edge crosses a pixel. Only the ends of dashes are further: CoreGraphics puts those up to a pixel off along a long outline, and we do not (docs/DECISIONS.md)
  const dashed = ['Pip', 'Lotl'];
  expect(seen.flatMap((c) => c.states.filter((s) => (dashed.includes(c.name) ? s.off > 1000 : s.most > 24)).map((s) => ({ name: c.name, ...s })))).toEqual([]);
}, 120_000);
