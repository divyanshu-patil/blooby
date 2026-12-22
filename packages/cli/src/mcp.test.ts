import { mkdir, mkdtemp, readFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeAll, expect, it } from 'vitest';
import { run } from './commands';
import { createServer } from './mcp';

let dir = '';
const at = (name: string) => join(dir, name);
const key = (atMs: number, value: number) => JSON.stringify({ nodeId: 'body', property: 'flatOffset.y', atMs, value });
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'blooby-mcp-')); await run(['new', at('a')]); });

it('serves the same studio over MCP, inside its folder only', async () => {
  const root = at('mcp');
  await mkdir(root);
  const { server } = await createServer(root);
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: { type: string; text?: string; data?: string }[] };
    return { ...JSON.parse(r.content.find((c) => c.type === 'text')!.text!), image: r.content.find((c) => c.type === 'image')?.data };
  };
  const tools = (await client.listTools()).tools;
  const names = tools.map((t) => t.name);
  expect(names).toEqual(expect.arrayContaining(['project_open', 'project_create', 'export', 'render_frame', 'render_sequence', 'add_keyframe', 'search_presets', 'get_preset', 'invoke']));
  // nothing of the account, and no word of a tool that is not here
  for (const cloud of ['project_list', 'export_start', 'job_get', 'preset_search', 'preset_save']) {
    expect(names).not.toContain(cloud);
    expect(client.getInstructions(), cloud).not.toContain(cloud);
    expect(tools.map((t) => t.description).join(), cloud).not.toContain(cloud);
  }
  expect((await call('guide_get', { topic: 'workflow' })).result).toContain('search_presets');
  expect((await call('add_keyframe', JSON.parse(key(0, 0)))).error.code).toBe('NO_PROJECT');

  expect((await call('project_create', { path: 'm.blooby.json', preset: 'Hello Wave' })).ok).toBe(true);
  await call('add_keyframe', JSON.parse(key(300, -12.5)));
  expect(await readFile(join(root, 'm.blooby.json'), 'utf8')).toContain('-12.5');
  await call('history_undo');
  expect(await readFile(join(root, 'm.blooby.json'), 'utf8')).not.toContain('-12.5');
  expect((await call('render_frame', { atMs: 300 })).image).toBeTruthy();
  expect((await call('render_sequence', { frames: 2 })).image).toBeTruthy();
  expect((await call('invoke', { capability: 'editor_add_timeline', args: { name: 'Sad' } })).ok).toBe(true);
  expect((await call('export', { format: 'dotlottie', path: 'out/m.lottie' })).result.files).toEqual([join(root, 'out/m.lottie')]);

  // the file moved on: nothing is written, nothing half-applied stays behind
  await run(['call', join(root, 'm'), 'add_keyframe', key(700, 77.25)]);
  expect((await call('add_keyframe', JSON.parse(key(800, 8)))).error.code).toBe('FILE_CHANGED');
  expect((await call('project_open', { path: 'm.blooby.json' })).ok).toBe(true);
  expect((await call('add_keyframe', JSON.parse(key(800, 8)))).ok).toBe(true);
  expect(await readFile(join(root, 'm.blooby.json'), 'utf8')).toContain('77.25');

  await symlink(dir, join(root, 'link'));
  for (const path of ['../a.blooby.json', at('a.blooby.json'), 'link/a.blooby.json']) expect((await call('project_open', { path })).error.code, path).toBe('OUTSIDE_ROOT');
  expect((await call('export', { format: 'svg', path: '../x.svg' })).error.code).toBe('OUTSIDE_ROOT');
  await client.close();
});
