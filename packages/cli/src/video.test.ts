import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { run } from './commands';
import { preview } from './preview';
import { ffmpegVersion } from './setup';

let dir = '';
const at = (name: string) => join(dir, name);
const go = async (...argv: string[]) => { const r = await run([...argv, '--json']); return { code: r.code, ...JSON.parse(r.stdout) }; };
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'blooby-video-'));
  await run(['new', at('m')]);
  // something moving on every frame
  await run(['batch', at('m'), JSON.stringify([0, 1000].map((atMs) => ({ capability: 'add_keyframe', args: { nodeId: 'body', property: 'flatOffset.x', atMs, value: atMs / 5, easing: 'linear' } })))]);
});
afterEach(() => { vi.unstubAllEnvs(); });

it.skipIf(!ffmpegVersion())('a 60 fps mp4 has sixty different frames in a second', async () => {
  const made = await go('export', at('m'), '--format', 'mp4', '--fps', '60', '--to', '1000', '--scale', '0.25', '-o', at('m.mp4'));
  expect(made).toMatchObject({ ok: true, files: [at('m.mp4')], result: { frames: 60, fps: 60, width: 180, durationMs: 1000 } });
  const frames = execFileSync('ffmpeg', ['-v', 'error', '-i', at('m.mp4'), '-f', 'framemd5', '-'], { encoding: 'utf8' }).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').at(-1));
  expect(new Set(frames).size).toBe(60);
  expect((await go('export', at('m'), '--format', 'webm', '--background', 'transparent', '--fps', '10', '--scale', '0.25', '-o', at('v/'))).files).toEqual([at('v/m.webm')]);
  expect((await go('export', at('m'), '--format', 'gif', '--scale', '0.25', '-o', at('m.gif'))).result.fps).toBe(25);
  // an ffmpeg that fails leaves nothing behind
  await mkdir(at('taken.mp4'));
  expect((await go('export', at('m'), '--format', 'mp4', '--fps', '5', '--scale', '0.25', '-o', at('taken.mp4'))).ok).toBe(false);
  expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
});

it('with no ffmpeg it writes the frames, and says how to get one', async () => {
  vi.stubEnv('PATH', at('empty'));
  const r = await go('export', at('m'), '--format', 'mp4', '--fps', '5', '--to', '1000', '--scale', '0.25', '-o', at('n.mp4'));
  expect(r).toMatchObject({ ok: false, code: 1, error: { code: 'NO_FFMPEG' }, files: [at('n-frames/frame-0000.png'), at('n-frames/frame-0004.png')] });
  expect(r.error.suggestion).toContain('ffmpeg');
  expect((await readdir(at('n-frames'))).length).toBe(5);
});

it('refuses what a video cannot be', async () => {
  for (const [flags, field] of [[['mp4', '--background', 'transparent'], 'background'], [['gif', '--fps', '60'], 'fps'], [['mp4', '--scale', '9'], 'scale'], [['mp4', '--from', '900', '--to', '100'], 'to']] as const) {
    expect((await go('export', at('m'), '--format', ...flags, '-o', at('no.x'))).error, flags.join(' ')).toMatchObject({ code: 'INVALID_VALUE', field });
  }
});

it('previews on this computer only, and follows the file', async () => {
  await expect(preview(at('gone'))).rejects.toMatchObject({ code: 'NO_FILE' });
  const { url, server } = await preview(at('m'));
  const { address, port } = server.address() as AddressInfo;
  expect(address).toBe('127.0.0.1');
  const html = await fetch(url);
  expect(html.headers.get('content-security-policy')).toContain("default-src 'none'");
  expect(await html.text()).toContain('<title>Blooby preview</title>');
  const film = await (await fetch(`${url}film`)).json() as { frames: string[]; states: string[] };
  expect(film.states).toEqual(['Idle']);
  expect(new Set(film.frames).size).toBeGreaterThan(20);
  expect((await fetch(`${url}film?state=nope`)).status).toBe(422);
  expect((await fetch(`${url}etc/passwd`)).status).toBe(404);
  // a page elsewhere whose name resolves here
  const other = get({ host: '127.0.0.1', port, path: '/film', headers: { host: 'evil.example' } });
  expect((await once(other, 'response'))[0].statusCode).toBe(403);

  const events = (await fetch(`${url}changes`)).body!.getReader();
  await events.read();
  await writeFile(at('m.blooby.json'), await readFile(at('m.blooby.json'), 'utf8'));
  expect(new TextDecoder().decode((await events.read()).value)).toContain('changed');
  await events.cancel();
  server.closeAllConnections(); server.close();
});
