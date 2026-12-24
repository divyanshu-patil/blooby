import { once } from 'node:events';
import express from 'express';
import { expect, it, vi } from 'vitest';

vi.mock('../config/redis.js', () => ({ redis: null }));
const { store } = await import('./rateLimiter.js');

it('uses the in-memory store when there is no redis', () => {
  expect(store('x')).toBeUndefined();
});

it('a new made-up token for every request does not buy a new budget', async () => {
  const { drawLimiter, oauthLimits, refusedLimiter } = await import('./rateLimiter.js');
  const app = express().use(express.json()).get('/open', drawLimiter, (_q, r) => { r.end(); }).get('/mine', refusedLimiter, (q, r) => { r.status(q.headers['x-good'] ? 200 : 401).end(); });
  const server = app.listen(0);
  await once(server, 'listening');
  const at = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const go = async (path: string, n: number, headers = (i: number): Record<string, string> => ({ authorization: `Bearer ${i}` })) => {
    const said: number[] = [];
    for (let i = 0; i < n; i += 20) said.push(...await Promise.all(Array.from({ length: Math.min(20, n - i) }, (_, k) => fetch(at + path, { headers: headers(i + k) }).then((r) => r.status))));
    return said;
  };
  const open = await go('/open', 70);
  expect(open.filter((s) => s === 200)).toHaveLength(60);
  expect(open.filter((s) => s === 429)).toHaveLength(10);
  // people who are signed in never count against the refusals …
  expect((await go('/mine', 200, () => ({ 'x-good': '1' }))).every((s) => s === 200)).toBe(true);
  // … and somebody guessing is stopped
  await go('/mine', 121);
  expect(await go('/mine', 1)).toEqual([429]);
  server.close();
  // everybody on Claude.ai has the same address: a refresh counts against the app that asks
  const key = (client_id?: string) => oauthLimits.token.keyGenerator({ body: { client_id }, ip: '1.2.3.4' } as never);
  expect(key('a')).not.toBe(key('b'));
  expect(key()).toBe('ip:1.2.3.4');
});
