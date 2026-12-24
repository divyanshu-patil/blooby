import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { beforeAll, expect, it } from 'vitest';
import { docs, file, play, tool } from './tool';

/** A file from anywhere: whatever is in it, reading it ends in a character or in words, never in a crash. Run with the address and undefined-behaviour sanitizers on */
const run = promisify(execFile);
let bin = '';
beforeAll(async () => { bin = await tool(true); }, 180_000);

it('refuses, with a reason, what is cut short, changed, newer or too large', async () => {
  const good = await file('good', docs.pip), bytes = readFileSync(good);
  const why = (change: (b: Buffer) => Buffer | void) => { const b = Buffer.from(bytes), at = `${good}.bad`; writeFileSync(at, change(b) ?? b); return play(bin, at, [])[0]; };
  expect(why(() => Buffer.alloc(0))).toEqual({ error: 'not-blooby' });
  expect(why((b) => { b[0] = 1; })).toEqual({ error: 'not-blooby' });
  expect(why((b) => { b[4] = 9; })).toEqual({ error: 'too-new' });
  expect(why((b) => { b[11] = 0x80; })).toEqual({ error: 'too-new' });
  expect(why((b) => { b[15] = 0x7f; })).toEqual({ error: 'too-large' });
  expect(why((b) => { b[40] ^= 1; })).toEqual({ error: 'damaged' });
  for (const n of [5, 19, 20, 21, 200, bytes.length - 1]) expect(why((b) => b.subarray(0, n))).toHaveProperty('error');
});

// 6,000 ways each: changed under the checksum, so it is the reading of every field that has to stand it, and then the playing of what came out
it.concurrent.each(['buddy', 'mika', 'stilt', 'pip', 'dex', 'volt'])('stands a broken %s', async (id) => {
  const { stdout } = await run(bin, ['chew', await file(`chew-${id}`, docs[id])], { timeout: 110_000 });
  expect(Number(stdout)).toBeGreaterThan(0);
}, 120_000);
