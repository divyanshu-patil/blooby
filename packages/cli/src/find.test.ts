import { capabilities, defaultProject, EditorSession } from '@blooby/studio/engine';
import { expect, it } from 'vitest';
import { run } from './commands';

it('finds and explains', async () => {
  const found = await run(['find', 'wave', 'hand']);
  expect(found.stdout).toContain('Hello Wave');
  expect((await run(['help'])).stdout).toContain('blooby new');
  expect((await run(['--help'])).code).toBe(0);
  expect((await run(['help', 'properties'])).stdout).toContain('surface.yaw');
  expect((await run(['help', 'add_keyframe'])).stdout).toContain('Example');
  // every example is a call the engine accepts the shape of
  const s = await EditorSession.open(defaultProject());
  for (const c of capabilities().filter((x) => x.kind !== 'server')) {
    const { example } = JSON.parse((await run(['help', c.id, '--json'])).stdout).result;
    const args = JSON.parse(/ '(.*)'$/s.exec(example)![1]);
    const e = await s.invoke(c.id, { ...args, ...(c.mutates && !c.id.startsWith('transaction') ? { dryRun: true } : {}) }).catch((x) => x);
    expect(['MISSING_ARGUMENT', 'INVALID_TYPE', 'INVALID_VALUE', 'UNKNOWN_ARGUMENT'], `${c.id}: ${e.message}`).not.toContain(e.code === 'UNKNOWN_ARGUMENT' && e.details.field === 'dryRun' ? '' : e.code);
  }
});
