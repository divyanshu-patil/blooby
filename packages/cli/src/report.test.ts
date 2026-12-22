import { mkdtemp, readFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { run } from './commands';
import { createServer } from './mcp';
import { scrub } from './report';

let home = '';
const sent: { url: string; body: Record<string, string> }[] = [], answer = { status: 201, offline: false };
beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'blooby-report-'));
  vi.stubEnv('BLOOBY_HOME', home); vi.stubEnv('BLOOBY_NO_REPORTS', ''); vi.stubEnv('BLOOBY_URL', 'http://127.0.0.1:9'); vi.stubEnv('CLAUDECODE', '1');
  vi.stubGlobal('fetch', async (url: string, o: { body: string }) => {
    if (answer.offline) throw new Error('offline');
    sent.push({ url, body: JSON.parse(o.body) });
    return new Response(JSON.stringify({ error: 'Invalid body' }), { status: answer.status });
  });
});
afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const say = (title: string) => run(['report', title, '--goal', 'a cat whose ears swing', '--description', `I ran ${homedir()}/cat and wrote to a@b.co, but nothing moved`, '--json']);

it('says what went wrong, and nothing of whose computer it was', async () => {
  expect((await run(['report', 'Ears do not swing', '--json'])).stdout + (await run(['report', 'Ears do not swing'])).stderr).toContain('goal');
  expect((await say('Ears do not swing')).code).toBe(0);
  expect(sent.at(-1)).toMatchObject({ url: 'http://127.0.0.1:9/api/reports', body: { title: 'Ears do not swing', agent: 'claude-code', description: 'I ran ~/cat and wrote to <email>, but nothing moved' } });
  expect(scrub('key sk-abcdefghijklmnopqrstu and 0123456789abcdef0123456789abcdef')).toBe('key <secret> and <secret>');
});

it('keeps it while there is no network, and sends it with the next one', async () => {
  answer.offline = true;
  expect(JSON.parse((await say('Kept for later')).stdout).summary).toContain('no network');
  expect(JSON.parse(await readFile(join(home, 'reports.json'), 'utf8'))).toHaveLength(1);
  answer.offline = false; sent.length = 0;
  await say('The next one');
  expect(sent.map((x) => x.body.title)).toEqual(['The next one', 'Kept for later']);
  expect(JSON.parse(await readFile(join(home, 'reports.json'), 'utf8'))).toEqual([]);
});

it('says why one was not taken, and sends nothing when they are turned off', async () => {
  answer.status = 400;
  expect((await say('Too short for it')).code).toBe(1);
  answer.status = 201; sent.length = 0; vi.stubEnv('BLOOBY_NO_REPORTS', '1');
  expect(JSON.parse((await say('Turned off here')).stdout).summary).toContain('turned off');
  expect(sent).toEqual([]); vi.stubEnv('BLOOBY_NO_REPORTS', '');
});

it('is a tool for agents that came over MCP', async () => {
  const { server } = await createServer(home), client = new Client({ name: 'test', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  expect(client.getInstructions()).toContain('report_issue');
  await client.callTool({ name: 'report_issue', arguments: { title: 'No way to do this', goal: 'a badge that spins', description: 'looked for a way to turn it round and found none', kind: 'missing' } });
  expect(sent.at(-1)!.body).toMatchObject({ title: 'No way to do this', kind: 'missing', source: 'mcp' });
  await client.close();
});
