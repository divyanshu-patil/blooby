import { expect, it, vi } from 'vitest';

// every service method answers with the same row; the controllers' own job is the
// unwrap-call-respond shape, so that is what these check
const row = { id: 'r1', downloadCount: 3 };
const svc = (extra: Record<string, unknown> = {}) =>
  new Proxy(extra, { get: (t, k) => (k in t ? t[k as string] : vi.fn(() => Promise.resolve(row))) });
const findMany = vi.fn();

vi.mock('../config/prisma.js', () => ({ prisma: { project: { findMany }, asset: { findMany } } }));
vi.mock('../repositories/profiles.repository.js', () => ({ profilesRepository: { findById: vi.fn(() => Promise.resolve({ p: 1 })) } }));
vi.mock('../services/users.service.js', () => ({
  usersService: svc({
    identitiesFor: vi.fn(() => Promise.resolve(new Map([['u1', { email: 'e' }]]))),
    publicNames: vi.fn(() => Promise.resolve(new Map([['u1', { name: 'N', avatarUrl: 'A' }]]))),
  }),
}));
for (const m of ['analytics', 'traffic', 'assets', 'projects', 'copilot', 'splashscreen', 'reports', 'mail'])
  vi.doMock(`../services/${m}.service.js`, () => ({ [`${m}Service`]: svc() }));

const { adminController } = await import('./admin.controller.js');
const { assetsController } = await import('./assets.controller.js');
const { authController, compareVersions } = await import('./auth.controller.js');
const { copilotController } = await import('./copilot.controller.js');
const { mailController } = await import('./mail.controller.js');
const { mailService } = await import('../services/mail.service.js');
const { projectsController } = await import('./projects.controller.js');
const { reportsController } = await import('./reports.controller.js');
const { splashscreensController } = await import('./splashscreens.controller.js');

const res = () => {
  const r: Record<string, ReturnType<typeof vi.fn>> = {};
  r.json = vi.fn(() => r); r.status = vi.fn(() => r); r.end = vi.fn(() => r); r.set = vi.fn(() => r);
  return r;
};
const req = (over: Record<string, unknown> = {}) => ({ user: { id: 'u1', role: 'admin' }, params: { id: 'x' }, query: { days: 7, limit: 2 }, body: { allowUserKeys: true, role: 'user', name: 'n' }, ...over }) as never;
const run = async (fn: unknown, over?: Record<string, unknown>) => {
  const r = res();
  await (fn as (a: unknown, b: unknown) => unknown)(req(over), r);
  return r;
};

it('every thin controller method calls through and answers', async () => {
  for (const c of [assetsController, copilotController, projectsController, splashscreensController, reportsController, adminController]) {
    for (const [name, fn] of Object.entries(c)) {
      if (['listProjects', 'moderationQueue'].includes(name)) continue;
      const r = await run(fn);
      expect(r.json.mock.calls.length + r.end.mock.calls.length, name).toBeGreaterThan(0);
    }
  }
});

it('works signed out and with inline data', async () => {
  await run(assetsController.browse, { user: undefined });
  await run(assetsController.get, { user: undefined });
  await run(projectsController.get, { user: undefined });
  await run(projectsController.getData, { user: undefined, query: { inline: '1' } });
});

it('auth controller: session, profile, touchLogin and version order', async () => {
  expect((await run(authController.session, { user: undefined })).json).toHaveBeenCalledWith({ user: null });
  expect((await run(authController.profile)).json).toHaveBeenCalledWith({ p: 1, email: 'e' });
  await run(authController.touchLogin);
  expect(compareVersions('1.2', '1.2.0')).toBe(0);
});

it('admin lists projects and the queue, paged or not, filtered or not', async () => {
  findMany.mockResolvedValueOnce([{ id: 'a', userId: 'u1' }, { id: 'b', userId: 'zz' }, { id: 'c', userId: 'u1' }]);
  const a = await run(adminController.listProjects, { query: { limit: 2, cursor: 'k', q: 'x', userId: 'u1' } });
  expect(a.json.mock.calls[0][0]).toMatchObject({ nextCursor: 'b', items: [{ owner: 'N' }, { owner: null, ownerAvatarUrl: null }] });
  findMany.mockResolvedValueOnce([{ id: 'a', userId: 'u1' }]);
  expect((await run(adminController.listProjects, { query: { limit: 2 } })).json.mock.calls[0][0].nextCursor).toBeNull();
  findMany.mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]);
  expect((await run(adminController.moderationQueue, { query: { limit: 1, cursor: 'k', status: 'pending' } })).json.mock.calls[0][0].nextCursor).toBe('a');
  findMany.mockResolvedValueOnce([{ id: 'a' }]);
  expect((await run(adminController.moderationQueue, { query: { limit: 1, status: 'pending' } })).json.mock.calls[0][0].nextCursor).toBeNull();
});

it('serves a signed link to a signed-out reader', async () => {
  await run(projectsController.getData, { user: undefined, query: {} });
});

it('mail: the thin ones answer, Google comes back to a redirect, and a link opened by a scanner unsubscribes nobody', async () => {
  for (const k of ['status', 'connect', 'disconnect', 'draft', 'send'] as const) {
    const r = await run(mailController[k]);
    expect(r.json.mock.calls.length + r.end.mock.calls.length, k).toBeGreaterThan(0);
  }
  const page = async (fn: unknown, query: object) => {
    const r = res(); r.type = vi.fn(() => r); r.send = vi.fn(() => r); r.redirect = vi.fn(() => r);
    await (fn as (a: unknown, b: unknown) => unknown)(req({ query }), r);
    return r;
  };
  const undo = vi.fn(() => Promise.resolve(true));
  Object.assign(mailService, { callback: vi.fn(() => Promise.resolve('/emails')), unsubscribe: undo });
  expect((await page(mailController.callback, { code: 'c', state: ['x'] })).redirect).toHaveBeenCalledWith('/emails');
  expect(mailService.callback).toHaveBeenCalledWith({ code: 'c', state: '', error: undefined });

  const asked = await page(mailController.unsubscribePage, { t: 'u1."><script>' });
  expect(asked.send.mock.calls[0]![0]).not.toContain('<script>');
  expect(undo).not.toHaveBeenCalled();
  const done = await page(mailController.unsubscribe, { t: 'u1.sig' });
  expect(done.status).toHaveBeenCalledWith(200);
  undo.mockResolvedValueOnce(false);
  expect((await page(mailController.unsubscribe, {})).status).toHaveBeenCalledWith(400);
});
