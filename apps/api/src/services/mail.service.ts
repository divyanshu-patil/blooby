import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { mailRepository } from '../repositories/mail.repository.js';
import { copilotService } from './copilot.service.js';
import { HttpError } from '../utils/httpError.js';
import type { SendMailDto } from '../dtos/mail/index.js';

/**
 * Update emails: an admin links their own Gmail (OAuth, gmail.send only), drafts a note with
 * the copilot's model pool, and sends it to every account that has not unsubscribed — one
 * message per person, as "<admin name> via Blooby", with a personal unsubscribe link.
 *
 * Sending is paged (BATCH people per request) so no single request outlives a serverless
 * timeout; the admin page drives the pages and shows progress.
 */

type Admin = { id: string; email: string | null; name?: string | null };

/** Per-purpose keys derived from the server secret, so one never doubles as another. */
const keyFor = (label: string) => createHash('sha256').update(`blooby:${label}:${env.SUPABASE_SECRET_KEY}`).digest();

/** AES-256-GCM, for the Gmail refresh token at rest. */
export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyFor('mail-token'), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}
export function unseal(sealed: string) {
  const [iv, tag, data] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', keyFor('mail-token'), iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(data!), d.final()]).toString('utf8');
}

/** HMAC-signed strings: the OAuth state and unsubscribe links. */
const mac = (s: string) => createHmac('sha256', keyFor('mail-sign')).update(s).digest('base64url');
export const sign = (s: string) => `${s}.${mac(s)}`;
export function verify(signed: string): string | null {
  const i = signed.lastIndexOf('.');
  if (i <= 0) return null;
  const body = signed.slice(0, i), got = Buffer.from(signed.slice(i + 1)), want = Buffer.from(mac(body));
  return got.length === want.length && timingSafeEqual(got, want) ? body : null;
}

// --- the message --------------------------------------------------------------------------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** RFC 2047 encoded-word: any Unicode, and no way for a newline to start a new header. */
const word = (s: string) => `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');

export function toHtml(body: string, unsubscribeUrl: string) {
  const paras = body.trim().split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0d0d0d">$1</a>')}</p>`).join('');
  return '<!doctype html><html><body style="margin:0;padding:24px;background:#faf9f5">'
    + '<div style="max-width:560px;margin:0 auto;font:16px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0d0d0d">'
    + paras
    + `<p style="margin:32px 0 0;font-size:12px;color:#717171">You’re getting this because you have a blooby account. <a href="${esc(unsubscribeUrl)}" style="color:#717171">Unsubscribe</a></p>`
    + '</div></body></html>';
}

export function mime(m: { fromName: string; fromEmail: string; to: string; subject: string; body: string; unsubscribeUrl: string }) {
  if (/[\r\n<>]/.test(m.to + m.fromEmail)) throw HttpError.badRequest('Refusing an address with a line break or angle bracket in it.');
  const boundary = `b_${randomUUID()}`;
  const text = `${m.body.trim()}\n\n—\nYou’re getting this because you have a blooby account.\nUnsubscribe: ${m.unsubscribeUrl}\n`;
  return [
    `From: ${word(m.fromName)} <${m.fromEmail}>`,
    `To: ${m.to}`,
    `Subject: ${word(m.subject)}`,
    'MIME-Version: 1.0',
    `List-Unsubscribe: <${m.unsubscribeUrl}>`,
    'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(text),
    `--${boundary}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(toHtml(m.body, m.unsubscribeUrl)),
    `--${boundary}--`, '',
  ].join('\r\n');
}

export const unsubscribeUrl = (userId: string) => `${env.publicApiUrl}/api/mail/unsubscribe?t=${encodeURIComponent(sign(userId))}`;
export const senderName = (a: Admin) => `${a.name?.trim() || a.email?.split('@')[0] || 'The blooby team'} via Blooby`;

// --- Google -------------------------------------------------------------------------------
const configured = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const redirectUri = () => `${env.publicApiUrl}/api/mail/google/callback`;
const adminPage = (q: string) => `${env.ADMIN_URL.replace(/\/+$/, '')}/emails?${q}`;
const STATE_TTL_MS = 10 * 60_000;

async function googleToken(params: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, string>;
  if (!r.ok) throw Object.assign(HttpError.upstream(`Google said: ${j.error_description ?? j.error ?? r.status}`), { grant: j.error });
  return j;
}

async function accessToken(mailer: { adminId: string; refreshToken: string }) {
  const dead = async () => {
    await mailRepository.removeMailer(mailer.adminId);
    return HttpError.badRequest('Gmail access has expired or was revoked. Link the account again.');
  };
  let refresh: string;
  try { refresh = unseal(mailer.refreshToken); } catch { throw await dead(); } // the server secret changed
  try {
    return (await googleToken({ grant_type: 'refresh_token', refresh_token: refresh })).access_token!;
  } catch (e) {
    if ((e as { grant?: string }).grant === 'invalid_grant') throw await dead(); // revoked at Google
    throw e;
  }
}

async function gmailSend(token: string, raw: string) {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: Buffer.from(raw, 'utf8').toString('base64url') }),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    throw Object.assign(new Error(j.error?.message ?? `Gmail answered ${r.status}`), { status: r.status });
  }
}

// --- recipients -----------------------------------------------------------------------------
const BATCH = 25;

async function usersPage(page: number, perPage: number) {
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
  if (error) throw HttpError.upstream(`Could not load accounts: ${error.message}`);
  const confirmed = data.users.filter((u) => u.email && u.email_confirmed_at);
  const out = await mailRepository.optedOut(confirmed.map((u) => u.id));
  return { list: confirmed.filter((u) => !out.has(u.id)).map((u) => ({ id: u.id, email: u.email! })), last: data.users.length < perPage };
}

async function countRecipients() {
  let n = 0;
  for (let page = 1; ; page++) {
    const { list, last } = await usersPage(page, 1000);
    n += list.length;
    if (last) return n;
  }
}

// --- drafting -------------------------------------------------------------------------------
/** An Ollama Cloud model the copilot's key pool can reach. */
const DRAFT_MODEL = 'gpt-oss:120b';
const draftShape = z.object({ subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(20_000) });

const draftPrompt = (signOff: string) => [
  'You write short update emails from the team behind blooby, a browser studio for animating app mascots and exporting them as Lottie.',
  'Write for the people who use it: plain, warm, specific, sentence case, addressing the reader as "you".',
  'Say what they can do now and where to find it. No hype words (revolutionary, supercharge, game-changing), no emoji, no markdown, no HTML.',
  'Keep the body under 180 words, in short paragraphs separated by a blank line. Do not add an unsubscribe line; one is added for you.',
  `Sign off with: ${signOff}`,
  'Answer as JSON: {"subject": "...", "body": "..."}. The subject is under 70 characters.',
].join('\n');

// --- the service --------------------------------------------------------------------------
export const mailService = {
  async status(admin: Admin) {
    const mailer = configured() ? await mailRepository.mailer(admin.id) : null;
    return {
      configured: configured(),
      account: mailer ? { email: mailer.email } : null,
      fromName: senderName(admin),
      recipients: mailer ? await countRecipients() : null,
    };
  },

  connectUrl(adminId: string) {
    if (!configured()) throw HttpError.badRequest('Gmail is not set up on this server: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri(),
      response_type: 'code',
      scope: 'openid email https://www.googleapis.com/auth/gmail.send',
      access_type: 'offline',
      prompt: 'consent', // always hand back a refresh token, even on a re-link
      state: sign(`${adminId}.${Date.now() + STATE_TTL_MS}`),
    });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
  },

  /** Google's redirect lands here. Returns where to send the browser next. */
  async callback(q: { code?: string; state?: string; error?: string }) {
    if (q.error) return adminPage(`gmail=error&reason=${encodeURIComponent(q.error)}`);
    const state = q.state ? verify(q.state) : null;
    const [adminId, exp] = state?.split('.') ?? [];
    if (!adminId || !q.code || Number(exp) < Date.now() || !(await mailRepository.isAdmin(adminId))) {
      return adminPage('gmail=error&reason=expired');
    }
    try {
      const t = await googleToken({ grant_type: 'authorization_code', code: q.code, redirect_uri: redirectUri() });
      // the id_token came straight from Google's token endpoint over TLS, so its claims are Google's word
      const claims = JSON.parse(Buffer.from(t.id_token!.split('.')[1]!, 'base64url').toString('utf8')) as { email?: string; email_verified?: boolean };
      if (!t.refresh_token || !claims.email || !claims.email_verified) return adminPage('gmail=error&reason=no_access');
      await mailRepository.saveMailer(adminId, claims.email, seal(t.refresh_token));
      return adminPage('gmail=connected');
    } catch {
      return adminPage('gmail=error&reason=exchange');
    }
  },

  async disconnect(adminId: string) {
    const mailer = await mailRepository.mailer(adminId);
    await mailRepository.removeMailer(adminId);
    if (mailer) {
      try {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(unseal(mailer.refreshToken))}`, { method: 'POST' });
      } catch { /* the row is gone; an unrevoked grant can be removed at myaccount.google.com */ }
    }
  },

  async draft(admin: Admin, brief: string) {
    const res = (await copilotService.chat({
      model: DRAFT_MODEL,
      messages: [
        { role: 'system', content: draftPrompt(admin.name?.split(/\s+/)[0] || 'The blooby team') },
        { role: 'user', content: brief },
      ],
      format: { type: 'object', properties: { subject: { type: 'string' }, body: { type: 'string' } }, required: ['subject', 'body'] },
      options: { temperature: 0.6 },
    })) as { message?: { content?: string } };
    try {
      return draftShape.parse(JSON.parse(res.message?.content ?? ''));
    } catch {
      throw HttpError.upstream('The model answered with something that is not a draft. Try again.');
    }
  },

  /** One page of recipients (or just the admin, for a test). The page loops on `next`. */
  async send(admin: Admin, dto: SendMailDto) {
    const mailer = await mailRepository.mailer(admin.id);
    if (!mailer) throw HttpError.badRequest('Link a Gmail account first.');
    const token = await accessToken(mailer);

    const page = dto.test
      ? { list: [{ id: admin.id, email: mailer.email }], last: true }
      : await usersPage(dto.page, BATCH);

    let sent = 0;
    let halted: string | null = null;
    const failed: { email: string; error: string }[] = [];
    for (const r of page.list) {
      try {
        await gmailSend(token, mime({
          fromName: senderName(admin), fromEmail: mailer.email, to: r.email,
          subject: dto.test ? `[Test] ${dto.subject}` : dto.subject, body: dto.body, unsubscribeUrl: unsubscribeUrl(r.id),
        }));
        sent++;
      } catch (e) {
        const status = (e as { status?: number }).status;
        const message = e instanceof Error ? e.message : String(e);
        // auth, quota and rate limits stop everything: the next address would fail the same way
        if (status === 401 || status === 403 || status === 429) { halted = message; break; }
        failed.push({ email: r.email, error: message });
      }
    }
    return { sent, failed, halted, next: halted || page.last ? null : dto.page + 1 };
  },

  /** true when the link was genuine and the person is now unsubscribed */
  async unsubscribe(token: string) {
    const id = verify(token);
    if (!id) return false;
    await mailRepository.unsubscribe(id);
    return true;
  },
};
