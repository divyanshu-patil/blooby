import { afterEach, expect, it, vi } from 'vitest';

const repo = {
  mailer: vi.fn(), saveMailer: vi.fn(), removeMailer: vi.fn(), optedOut: vi.fn(async () => new Set<string>()),
  unsubscribe: vi.fn(), isAdmin: vi.fn(async () => true),
};
vi.mock('../repositories/mail.repository.js', () => ({ mailRepository: repo }));
const listUsers = vi.fn();
vi.mock('../config/supabase.js', () => ({ supabaseAdmin: { auth: { admin: { listUsers } } } }));
vi.mock('./copilot.service.js', () => ({ copilotService: { chat: vi.fn() } }));

const { mailService, mime, seal, sign, toHtml, unseal, verify, senderName } = await import('./mail.service.js');

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const decode = (raw: string, part: number) => Buffer.from(raw.split(/--b_[^\r\n]+\r\n/)[part]!.split('\r\n\r\n')[1]!.replace(/\r\n/g, ''), 'base64').toString('utf8');

it('signs, and refuses a tampered signature', () => {
  const s = sign('user-1');
  expect(verify(s)).toBe('user-1');
  expect(verify(s.replace('user-1', 'user-2'))).toBeNull();
  expect(verify('nope')).toBeNull();
});

it('encrypts the refresh token at rest', () => {
  const sealed = seal('1//refresh');
  expect(sealed).not.toContain('refresh');
  expect(unseal(sealed)).toBe('1//refresh');
});

it('builds a message that is safe to send', () => {
  const raw = mime({ fromName: 'Ann “Ä” via Blooby', fromEmail: 'ann@gmail.com', to: 'bo@x.io', subject: 'New: curved\r\nBcc: evil@x.io', body: 'Hi <b>you</b>\n\nhttps://blooby.app', unsubscribeUrl: 'https://api/u?t=1' });
  expect(raw).toMatch(/^From: =\?UTF-8\?B\?[^\r\n]+\?= <ann@gmail\.com>\r\n/);
  expect(raw).not.toMatch(/^Bcc:/m); // the subject is an encoded word, so its newline cannot start a header
  expect(raw).toContain('List-Unsubscribe: <https://api/u?t=1>');
  expect(decode(raw, 1)).toContain('Unsubscribe: https://api/u?t=1');
  expect(decode(raw, 2)).toContain('Hi &lt;b&gt;you&lt;/b&gt;');
  expect(() => mime({ fromName: 'a', fromEmail: 'a@b.c', to: 'x@y.z\r\nBcc: q@r.s', subject: 's', body: 'b', unsubscribeUrl: 'u' })).toThrow();
});

it('links URLs and escapes everything else in the HTML', () => {
  const html = toHtml('See https://blooby.app\n\n<script>', 'https://u');
  expect(html).toContain('<a href="https://blooby.app"');
  expect(html).not.toContain('<script>');
});

it('names the sender "<name> via Blooby"', () => {
  expect(senderName({ id: 'a', email: 'ann@x.io', name: 'Ann Lee' })).toBe('Ann Lee via Blooby');
  expect(senderName({ id: 'a', email: 'ann@x.io', name: null })).toBe('ann via Blooby');
});

const admin = { id: 'admin-1', email: 'ann@x.io', name: 'Ann' };
function google(gmail: (n: number) => Response) {
  let n = 0;
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => url.includes('oauth2.googleapis.com/token')
    ? new Response(JSON.stringify({ access_token: 'at' }))
    : gmail(n++));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('sends a page to everyone opted in and confirmed, and says where the next page is', async () => {
  repo.mailer.mockResolvedValue({ adminId: 'admin-1', email: 'ann@gmail.com', refreshToken: seal('r') });
  const users = Array.from({ length: 25 }, (_, i) => ({ id: `u${i}`, email: `u${i}@x.io`, email_confirmed_at: i === 3 ? null : 'yes' }));
  listUsers.mockResolvedValue({ data: { users }, error: null });
  repo.optedOut.mockResolvedValueOnce(new Set(['u4']));
  const fetch = google(() => new Response('{}'));
  const r = await mailService.send(admin, { subject: 'Hi', body: 'News', page: 1, test: false });
  expect(r).toEqual({ sent: 23, failed: [], halted: null, next: 2 });
  expect(fetch.mock.calls.filter(([u]) => String(u).includes('gmail')).length).toBe(23);
});

it('stops at a quota error instead of failing every address after it', async () => {
  repo.mailer.mockResolvedValue({ adminId: 'admin-1', email: 'ann@gmail.com', refreshToken: seal('r') });
  listUsers.mockResolvedValue({ data: { users: [1, 2, 3].map((i) => ({ id: `u${i}`, email: `u${i}@x.io`, email_confirmed_at: 'y' })) }, error: null });
  google((n) => n === 1 ? new Response(JSON.stringify({ error: { message: 'Daily sending quota exceeded' } }), { status: 429 }) : new Response('{}'));
  const r = await mailService.send(admin, { subject: 'Hi', body: 'News', page: 1, test: false });
  expect(r).toEqual({ sent: 1, failed: [], halted: 'Daily sending quota exceeded', next: null });
});

it('sends a test only to the admin, marked as a test', async () => {
  repo.mailer.mockResolvedValue({ adminId: 'admin-1', email: 'ann@gmail.com', refreshToken: seal('r') });
  const fetch = google(() => new Response('{}'));
  const r = await mailService.send(admin, { subject: 'Hi', body: 'News', page: 1, test: true });
  expect(r.sent).toBe(1);
  expect(listUsers).not.toHaveBeenCalled();
  const raw = Buffer.from(JSON.parse(fetch.mock.calls.at(-1)![1]!.body as string).raw, 'base64url').toString('utf8');
  expect(raw).toContain('To: ann@gmail.com');
  expect(raw).toContain(`Subject: =?UTF-8?B?${Buffer.from('[Test] Hi').toString('base64')}?=`);
});

it('unsubscribes only with a genuine link', async () => {
  expect(await mailService.unsubscribe(sign('u9'))).toBe(true);
  expect(repo.unsubscribe).toHaveBeenCalledWith('u9');
  expect(await mailService.unsubscribe('u9.forged')).toBe(false);
});

it('refuses an OAuth callback whose state was not signed here', async () => {
  const to = await mailService.callback({ code: 'c', state: 'admin-1.9999999999999.bad' });
  expect(to).toContain('gmail=error');
  expect(repo.saveMailer).not.toHaveBeenCalled();
});
