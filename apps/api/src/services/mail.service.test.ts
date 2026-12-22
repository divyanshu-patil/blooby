import { afterEach, expect, it, vi } from 'vitest';

const repo = {
  mailer: vi.fn(), saveMailer: vi.fn(), removeMailer: vi.fn(), optedOut: vi.fn(async () => new Set<string>()),
  unsubscribe: vi.fn(), isAdmin: vi.fn(async () => true),
};
vi.mock('../repositories/mail.repository.js', () => ({ mailRepository: repo }));
const listUsers = vi.fn();
vi.mock('../config/supabase.js', () => ({ supabaseAdmin: { auth: { admin: { listUsers } } } }));
vi.mock('./copilot.service.js', () => ({ copilotService: { chat: vi.fn() } }));

const { env } = await import('../config/env.js');
const { copilotService } = await import('./copilot.service.js');
const { mailService, mime, seal, sign, toHtml, unseal, verify, senderName } = await import('./mail.service.js');

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const decode = (raw: string, part: number) => Buffer.from(raw.split(/--b_[^\r\n]+\r\n/)[part]!.split('\r\n\r\n')[1]!.replace(/\r\n/g, ''), 'base64').toString('utf8');

it('signs, and refuses a tampered signature', () => {
  const s = sign('user-1');
  expect(verify(s)).toBe('user-1');
  expect(verify(s.replace('user-1', 'user-2'))).toBeNull();
  expect(verify('nope')).toBeNull();
  expect(verify('user-1.short')).toBeNull();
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
  expect(senderName({ id: 'a', email: null })).toBe('The blooby team via Blooby');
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

/** What a person's own mailbox and the accounts behind it look like to the service. */
const client = (id = 'client', secret = 'shh') => Object.assign(env, { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret });
const mailer = (refreshToken = seal('r')) => repo.mailer.mockResolvedValue({ adminId: 'admin-1', email: 'ann@gmail.com', refreshToken });
const answers = (...rs: (Response | Error)[]) => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => { const r = rs.shift()!; if (r instanceof Error) throw r; return r; });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
const news = { subject: 'Hi', body: 'News', page: 1, test: true };

it('says whether Gmail is set up, linked, and how many people it would reach', async () => {
  client('', '');
  expect(await mailService.status(admin)).toEqual({ configured: false, account: null, fromName: 'Ann via Blooby', recipients: null });
  expect(() => mailService.connectUrl('admin-1')).toThrow(/not set up/);
  client();
  repo.mailer.mockResolvedValue(null);
  expect(await mailService.status(admin)).toMatchObject({ configured: true, account: null, recipients: null });
  mailer();
  const page = (n: number) => ({ data: { users: Array.from({ length: n }, (_, i) => ({ id: `u${i}`, email: `u${i}@x.io`, email_confirmed_at: 'y' })) }, error: null });
  listUsers.mockResolvedValueOnce(page(1000)).mockResolvedValueOnce(page(2));
  expect(await mailService.status(admin)).toMatchObject({ account: { email: 'ann@gmail.com' }, recipients: 1002 });
  listUsers.mockResolvedValueOnce({ data: { users: [] }, error: { message: 'down' } });
  await expect(mailService.status(admin)).rejects.toThrow('Could not load accounts: down');
});

it('links Gmail: out to Google with a signed state, and back with a sealed token', async () => {
  client();
  const url = new URL(mailService.connectUrl('admin-1').url), state = url.searchParams.get('state')!;
  expect(url.searchParams.get('scope')).toContain('gmail.send');
  const id = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
  answers(json({ refresh_token: 'rt', id_token: id({ email: 'ann@gmail.com', email_verified: true }) }));
  expect(await mailService.callback({ code: 'c', state })).toMatch(/emails\?gmail=connected$/);
  const [who, email, sealed] = repo.saveMailer.mock.calls[0]!;
  expect([who, email, unseal(sealed as string)]).toEqual(['admin-1', 'ann@gmail.com', 'rt']);

  repo.saveMailer.mockClear();
  answers(json({ refresh_token: 'rt', id_token: id({ email: 'ann@gmail.com', email_verified: false }) }));
  expect(await mailService.callback({ code: 'c', state })).toContain('reason=no_access');
  answers(json({ error: 'invalid_client' }, 401));
  expect(await mailService.callback({ code: 'c', state })).toContain('reason=exchange');
  expect(await mailService.callback({ error: 'access_denied' })).toContain('reason=access_denied');
  expect(await mailService.callback({ code: 'c' })).toContain('reason=expired');
  expect(await mailService.callback({ code: 'c', state: sign('admin-1.1') })).toContain('reason=expired');
  repo.isAdmin.mockResolvedValueOnce(false);
  expect(await mailService.callback({ code: 'c', state })).toContain('reason=expired');
  expect(repo.saveMailer).not.toHaveBeenCalled();
});

it('unlinks even when Google cannot be reached', async () => {
  mailer();
  const fetch = answers(new Error('offline'));
  await mailService.disconnect('admin-1');
  expect(repo.removeMailer).toHaveBeenCalledWith('admin-1');
  expect(fetch.mock.calls[0]![0]).toContain('/revoke?token=r');
  repo.mailer.mockResolvedValue(null);
  await mailService.disconnect('admin-1');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('drafts with the copilot, and refuses an answer that is not a draft', async () => {
  const chat = vi.mocked(copilotService.chat);
  chat.mockResolvedValueOnce({ message: { content: '{"subject":" New ","body":"Hello"}' } } as never);
  expect(await mailService.draft(admin, 'curved text')).toEqual({ subject: 'New', body: 'Hello' });
  expect(JSON.stringify(chat.mock.calls[0])).toContain('Sign off with: Ann');
  chat.mockResolvedValueOnce({} as never);
  await expect(mailService.draft({ id: 'a', email: null }, 'x')).rejects.toThrow(/not a draft/);
  expect(JSON.stringify(chat.mock.calls[1])).toContain('Sign off with: The blooby team');
});

it('forgets a link Google no longer honours, and keeps one it only failed to answer', async () => {
  repo.mailer.mockResolvedValue(null);
  await expect(mailService.send(admin, news)).rejects.toThrow('Link a Gmail account first.');
  mailer();
  answers(json({ error: 'invalid_grant', error_description: 'Token has been revoked' }, 400));
  await expect(mailService.send(admin, news)).rejects.toThrow(/expired or was revoked/);
  expect(repo.removeMailer).toHaveBeenCalledTimes(1);
  answers(new Response('busy', { status: 503 }));
  await expect(mailService.send(admin, news)).rejects.toThrow('Google said: 503');
  expect(repo.removeMailer).toHaveBeenCalledTimes(1);
  mailer('a.b.c'); // sealed with a server secret that has since changed
  await expect(mailService.send(admin, news)).rejects.toThrow(/expired or was revoked/);
  expect(repo.removeMailer).toHaveBeenCalledTimes(2);
});

it('names the addresses that failed and carries on to the rest', async () => {
  mailer();
  listUsers.mockResolvedValue({ data: { users: [1, 2, 3].map((i) => ({ id: `u${i}`, email: `u${i}@x.io`, email_confirmed_at: 'y' })) }, error: null });
  const thrown = vi.fn(async (url: string) => {
    if (url.includes('/token')) return json({ access_token: 'at' });
    if (thrown.mock.calls.length === 2) return new Response('no', { status: 400 });
    if (thrown.mock.calls.length === 3) throw 'socket closed';
    return json({});
  });
  vi.stubGlobal('fetch', thrown);
  expect(await mailService.send(admin, { ...news, test: false })).toEqual({
    sent: 1, halted: null, next: null, failed: [{ email: 'u1@x.io', error: 'Gmail answered 400' }, { email: 'u2@x.io', error: 'socket closed' }],
  });
});
