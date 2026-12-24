import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { run } from './commands';
import { createServer } from './mcp';
import { moments } from './puppet';

let dir = '';
const at = (name: string) => join(dir, name);
const go = async (...argv: string[]) => { const r = await run([...argv, '--json']); return { code: r.code, stderr: r.stderr, ...JSON.parse(r.stdout) }; };

/** the account, on this side of the wire */
const account = vi.hoisted(() => ({ doc: null as null | Record<string, unknown>, version: 0 }));
vi.mock('./account', () => ({
  cloud: async (id: string, a: { project?: Record<string, unknown>; name?: string }) => {
    if (id === 'project_list') return { result: { projects: [] } };
    if (id === 'project_push') { account.doc = { ...a.project, name: a.name }; account.version++; return { result: { projectId: '11111111-1111-1111-1111-111111111111', version: account.version, url: 'u' } }; }
    return { result: { projectId: '11111111-1111-1111-1111-111111111111', name: 'Pip', version: account.version, url: 'u', documentUrl: `data:application/json,${encodeURIComponent(JSON.stringify(account.doc))}` } };
  },
}));

beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'blooby-puppet-')); vi.stubEnv('BLOOBY_HOME', at('home')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

it('reads the moments it is asked for', () => {
  expect(moments(['12', '420ms', '1.2s'], 60, 2000)).toEqual([200, 420, 1200]);
  expect(moments(['30..90/20'], 60, 2000)).toEqual([500, 833.33, 1166.67, 1500]);
  expect(moments(['0s..1s/250ms'], 60, 2000)).toEqual([0, 250, 500, 750, 1000]);
  expect(moments([], 60, 800)).toHaveLength(8);
  for (const bad of ['x', '9..2', '0..9000/1']) expect(() => moments([bad], 60, 2000)).toThrow();
});

it('starts, looks at, measures, reviews, keeps and exports a character', async () => {
  expect((await go('new', at('pip.bloobypuppet'), '--from', 'pip')).files).toEqual([at('pip.bloobypuppet')]);
  expect(await go('new', at('pip.bloobypuppet'))).toMatchObject({ ok: false, error: { code: 'FILE_EXISTS' } });
  expect((await go('new', at('own.bloobypuppet'))).ok).toBe(true);
  const look = await go('look', at('own.bloobypuppet'), '0', '12', '30..60/10', '--do', 'poke@100', '-o', at('l.png'));
  expect((await readFile(look.files[0])).subarray(1, 4).toString()).toBe('PNG');
  for (const more of [['--part', 'face'], ['--onion', '--state', 'happy'], ['--clip', 'hop']]) expect((await go('look', at('own'), '0..600ms/200ms', ...more, '-o', at('l.png'))).ok, more.join(' ')).toBe(true);
  expect((await run(['look', at('own'), '0', '240ms', '--clip', 'hop', '--values', 'body,face'])).stdout).toMatch(/240ms\n {2}body: .*y -4/);
  for (const [when, says] of [['0', 1], ['600ms', 0]] as const) expect((await go('look', at('own'), when, '--do', 'look=1,0', '-o', at('l.png'))).warnings.filter((w: string) => w.includes('does not show yet'))).toHaveLength(says);
  expect((await go('look', at('own'), '0', '--state', 'nope')).error.code).toBe('INVALID_VALUE');
  // one look answers both: the picture, and what is wrong with it
  expect((await run(['look', at('own'), '0', '-o', at('l.png')])).stdout).toContain('critique: ');
  // against itself it is the same, against another it is not
  const pic = (await go('export', at('own'), '--format', 'png', '-o', at('own.png'))).files[0], same = await go('look', at('own'), '0', '--against', pic, '-o', at('a.png')), other = await go('look', at('pip.bloobypuppet'), '0', '--against', pic, '-o', at('a.png'));
  expect(Math.min(same.result.scores[0].outline, same.result.scores[0].colour)).toBeGreaterThan(98);
  expect(other.result.scores[0].outline).toBeLessThan(92);
  expect((await go('look', at('own'), '0', '--against', at('none.png'))).error.code).toBe('INVALID_VALUE');
  expect((await go('critique', at('own'))).ok).toBe(true);
  await writeFile(at('bad.bloobypuppet'), 'puppet Bad 100\nhead rekt 40\n');
  expect(JSON.stringify(await go('critique', at('bad.bloobypuppet')))).toContain('line 2');
  expect((await go('export', at('bad.bloobypuppet'), '--format', 'lottie')).error.code).toBe('PUPPET_PROBLEMS');
  for (const format of ['web', 'script', 'html', 'live', 'blooby', 'lottie', 'dotlottie', 'png', 'svg']) expect((await go('export', at('own'), '--format', format, '-o', at(`out/${format}/`))).files, format).toHaveLength(1);
  // an app's side of it is printed, so nobody opens the generated file for it
  expect((await run(['export', at('own'), '--format', 'web', '-o', at('out/')])).stdout).toMatch(/triggers: poke · states: idle, happy/);
  expect((await go('export', at('own'), '--format', 'react', '-o', at('out/'))).error.message).toContain('for now');
  expect((await run(['help', 'puppet', 'wave'])).stdout).toContain('clip wave');
  expect((await run(['help', 'look'])).stdout).toContain('--against');
  expect((await go('keep', at('own.bloobypuppet'), 'mine')).ok).toBe(true);
  expect((await go('new', at('two.bloobypuppet'), '--from', 'mine')).ok).toBe(true);
  expect(await readFile(at('two.bloobypuppet'), 'utf8')).toBe((await readFile(at('own.bloobypuppet'), 'utf8')).replace('puppet own', 'puppet Two'));   // the same, under its own name
});

it('goes to the account and comes back as the same text', async () => {
  const text = await readFile(at('pip.bloobypuppet'), 'utf8');
  expect((await go('push', at('pip.bloobypuppet'))).result).toMatchObject({ created: true, version: 1 });
  expect(account.doc).toMatchObject({ name: 'Pip', puppet: text, composition: { width: 480 } });
  expect((await go('push', at('pip.bloobypuppet'))).result.changed).toBe(false);
  expect((await go('pull', 'Pip', '-o', at('back'))).files).toEqual([at('back.bloobypuppet')]);
  expect(await readFile(at('back.bloobypuppet'), 'utf8')).toBe(text);
  expect((await go('push', at('bad.bloobypuppet'))).error.code).toBe('PUPPET_PROBLEMS');
  // changed on both sides: neither is lost
  await writeFile(at('pip.bloobypuppet'), `${text}\n// mine\n`); account.version = 5;
  expect((await go('pull', at('pip.bloobypuppet'))).error.code).toBe('LOCAL_CHANGES');
});

it('is made and changed over the local MCP server', async () => {
  const { server } = await createServer(dir), client = new Client({ name: 'test', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => { const r = await client.callTool({ name, arguments: args }) as { content: { type: string; text?: string }[] }; return { ...JSON.parse(r.content.find((c) => c.type === 'text')!.text!), image: r.content.some((c) => c.type === 'image') }; };
  expect((await call('project_create', { path: 'm.bloobypuppet', from: 'bram' })).ok).toBe(true);
  expect((await call('character_edit', { edits: [{ find: 'lag=110,9,17', replace: 'lag=90,8,20' }] })).ok).toBe(true);
  expect(await readFile(at('m.bloobypuppet'), 'utf8')).toContain('lag=90,8,20');
  await call('history_undo');
  expect(await readFile(at('m.bloobypuppet'), 'utf8')).toContain('lag=110,9,17');
  expect((await call('render_sequence', { state: 'laugh', do: 'look=1,0@200', frames: 3 })).image).toBe(true);
  expect((await call('set_property', { nodeId: 'body', property: 'size.x', value: 10 })).error.code).toBe('IS_A_CHARACTER');
  expect((await call('export', { format: 'dotlottie', path: 'm.lottie' })).result.files).toEqual([at('m.lottie')]);
  expect((await call('project_create', { path: 'n.bloobypuppet', from: '../x.svg' })).error.code).toBe('OUTSIDE_ROOT');
  await client.close();
});
