import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, rmdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { auth, discoverOAuthServerInfo, refreshAuthorization, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { OAuthClientInformationMixed, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { CapabilityError } from '@blooby/studio/engine';
import { VERSION } from './commands';
import { writeWhole } from './studio';

/**
 * The person's Blooby account, for the commands that ask for it. Signing in is the same OAuth
 * an AI app goes through (apps/api/src/services/mcp/auth.service.ts): the person approves it on
 * Blooby's own page, sees it under AI apps, and can disconnect it there. Nothing else in this
 * package reads this file or opens a connection.
 */

/** ponytail: the deployment's own address; swap it when the API has a domain of its own. */
const SERVER = 'https://blooby-opal.vercel.app/mcp';

interface Account { server: string; client: OAuthClientInformationMixed; tokens: OAuthTokens; expiresAt: number }

export const configDir = () => join(process.env.XDG_CONFIG_HOME ?? (process.platform === 'win32' ? process.env.APPDATA ?? homedir() : join(homedir(), '.config')), 'blooby');
const accountFile = () => join(configDir(), 'account.json');
const read = async (): Promise<Account | null> => readFile(accountFile(), 'utf8').then((t) => JSON.parse(t) as Account).catch(() => null);
/** a login is a secret: readable by this person only */
const write = (a: Account) => writeWhole(accountFile(), JSON.stringify(a, null, 2), 0o600);
const stamp = (tokens: OAuthTokens) => ({ tokens, expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000 });

const NOT_LINKED = () => new CapabilityError('NOT_LINKED', 'No Blooby account is linked to this computer.', { suggestion: 'blooby login — the person approves it in their browser. Everything local works without it.' });

/** An address a login may be sent to: https, or this computer. */
export function serverUrl(asked = process.env.BLOOBY_URL): string {
  if (!asked) return SERVER;
  const url = URL.canParse(asked) ? new URL(asked) : null;
  if (!url || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
    throw new CapabilityError('INVALID_VALUE', `"${asked}" is not an https address.`, { field: 'server', suggestion: `The one Blooby uses is ${SERVER}.` });
  }
  if (url.pathname === '/') url.pathname = '/mcp';
  return url.href;
}

function openBrowser(url: string) {
  const [cmd, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : ['xdg-open', url];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => { /* the address is printed as well */ }).unref();
}

const page = (title: string, text: string) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:17px/1.5 system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h1>${title}</h1><p>${text}</p></div>`;

export async function login(o: { server?: string; show: (url: string) => void; open?: (url: string) => void; waitMs?: number }) {
  const server = serverUrl(o.server), state = randomBytes(16).toString('base64url');
  let answer!: (code: string) => void, refuse!: (e: Error) => void;
  const code = new Promise<string>((ok, no) => { answer = ok; refuse = no; });
  code.catch(() => { /* awaited below; this keeps an early refusal from being unhandled */ });

  // the browser comes back here with the answer: this computer only, one path, our own state
  const http = createServer((req, res) => {
    const q = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (q.pathname !== '/callback' || q.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
    const got = q.searchParams.get('code');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }).end(got ? page('Linked', 'You can close this tab and go back to the terminal.') : page('Not linked', 'Nothing was linked. You can close this tab.'));
    if (got) answer(got); else refuse(new CapabilityError('DECLINED', 'The link was declined in the browser.', { suggestion: 'blooby login starts again.' }));
  });
  await new Promise<void>((ok, no) => { http.once('error', no); http.listen(0, '127.0.0.1', ok); })
    .catch((e: Error) => { throw new CapabilityError('NOT_ALLOWED', `This program may not wait for the browser's answer (${e.message}).`, { suggestion: 'An agent in a sandbox cannot do this step: the person runs npx blooby login in their own terminal.' }); });
  const redirectUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}/callback`;
  const late = setTimeout(() => refuse(new CapabilityError('TIMED_OUT', 'Nobody approved the link in time.', { suggestion: 'blooby login starts again.' })), o.waitMs ?? 5 * 60_000);

  let client: OAuthClientInformationMixed | undefined, verifier = '', tokens: OAuthTokens | undefined;
  const provider: OAuthClientProvider = {
    redirectUrl, state: () => state,
    clientMetadata: { client_name: 'Blooby command line', redirect_uris: [redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' },
    clientInformation: () => client, saveClientInformation: (c) => { client = c; },
    tokens: () => undefined, saveTokens: (t) => { tokens = t; },
    saveCodeVerifier: (v) => { verifier = v; }, codeVerifier: () => verifier,
    redirectToAuthorization: (url) => { o.show(url.href); (o.open ?? openBrowser)(url.href); },
  };
  try {
    await auth(provider, { serverUrl: server }).catch((e: Error) => { throw new CapabilityError('UNREACHABLE', `${new URL(server).host} did not answer: ${e.message}`, { suggestion: 'Check the connection, then blooby login again.' }); });
    await auth(provider, { serverUrl: server, authorizationCode: await code });
    await write({ server, client: client!, ...stamp(tokens!) });
  } finally { clearTimeout(late); http.close(); http.closeAllConnections(); }
}

/** Forget the login here, and end it on the server when it can be reached. */
export async function logout(): Promise<boolean> {
  const a = await read();
  if (!a) return false;
  await rm(accountFile(), { force: true });
  const { authorizationServerUrl, authorizationServerMetadata: m } = await discoverOAuthServerInfo(a.server).catch(() => ({ authorizationServerUrl: '', authorizationServerMetadata: undefined }));
  const at = (m as { revocation_endpoint?: string } | undefined)?.revocation_endpoint;
  if (authorizationServerUrl && at) {
    await fetch(at, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: a.tokens.refresh_token ?? a.tokens.access_token, client_id: a.client.client_id }) }).catch(() => {});
  }
  return true;
}

/**
 * One process at a time. A refresh token works once, and the server ends the whole login when one
 * comes back twice — which is what two commands refreshing together would look like.
 */
async function alone<T>(f: () => Promise<T>): Promise<T> {
  const lock = join(configDir(), 'refresh.lock');
  for (let i = 0; ; i++) {
    try { await mkdir(lock); break; } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      const age = await stat(lock).then((s) => Date.now() - s.mtimeMs, () => 0);
      if (age > 30_000 || i > 200) await rmdir(lock).catch(() => {});   // left by one that was stopped
      await new Promise((ok) => setTimeout(ok, 100));
    }
  }
  try { return await f(); } finally { await rmdir(lock).catch(() => {}); }
}

const fresh = (a: Account) => a.expiresAt - Date.now() > 60_000;

/** Where to call, and with what. BLOOBY_TOKEN is a personal token from the editor's MCP tab, for machines with no browser. */
async function credentials(): Promise<{ server: string; token: string }> {
  if (process.env.BLOOBY_TOKEN) return { server: serverUrl(), token: process.env.BLOOBY_TOKEN };
  let a = await read();
  if (!a) throw NOT_LINKED();
  if (!fresh(a)) {
    a = await alone(async () => {
      const now = await read();   // another command may have done it while this one waited
      if (!now) throw NOT_LINKED();
      if (fresh(now)) return now;
      const { authorizationServerUrl, authorizationServerMetadata: metadata } = await discoverOAuthServerInfo(now.server);
      const tokens = await refreshAuthorization(authorizationServerUrl, { metadata, clientInformation: now.client, refreshToken: now.tokens.refresh_token!, resource: new URL(now.server) })
        .catch((e: Error & { errorCode?: string }) => { throw /^invalid_/.test(e.errorCode ?? '') ? new CapabilityError('NOT_LINKED', 'The link to Blooby has ended.', { suggestion: 'blooby login links it again.' })
          : new CapabilityError('UNREACHABLE', `${new URL(now.server).host} did not answer: ${e.message.slice(0, 200)}`, { suggestion: 'Check the connection and run it again.' }); });
      const next = { ...now, ...stamp(tokens) };
      await write(next);
      return next;
    });
  }
  return { server: a.server, token: a.tokens.access_token };
}

export interface CloudResult { summary: string; result: Record<string, unknown>; warnings: string[]; images: Uint8Array[] }

/** One capability on the account's server. Its refusals arrive as the same errors the local engine gives. */
export async function cloud(capability: string, args: Record<string, unknown> = {}): Promise<CloudResult> {
  const { server, token } = await credentials();
  const client = new Client({ name: 'blooby-cli', version: VERSION });
  let r: { content: { type: string; text?: string; data?: string }[] };
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(server), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
    r = await client.callTool({ name: 'invoke', arguments: { capability, args } }) as typeof r;
  } catch (e) {
    const x = e as Error & { code?: number };
    if (x.code === 401 || x.name === 'UnauthorizedError') throw new CapabilityError('NOT_LINKED', 'Blooby no longer accepts this login.', { suggestion: process.env.BLOOBY_TOKEN ? 'BLOOBY_TOKEN is wrong, expired or revoked: make a new one in the editor, MCP tab.' : 'blooby login links it again.' });
    throw new CapabilityError('UNREACHABLE', `${new URL(server).host} did not answer: ${x.message.slice(0, 200)}`, { suggestion: 'Check the connection and run it again. Everything local works without it.' });
  } finally { await client.close().catch(() => {}); }
  const said = JSON.parse(r.content.find((c) => c.type === 'text')?.text ?? '{}') as { ok?: boolean; summary?: string; result?: Record<string, unknown>; warnings?: string[]; error?: { code: string; message: string } & Record<string, unknown> };
  if (said.error) {
    const { code, message, ...details } = said.error;
    throw new CapabilityError(code, message, code === 'UNKNOWN_CAPABILITY' && /^project_pu/.test(capability) ? { suggestion: 'This Blooby server is older than this command. Update it, or run blooby cloud call capabilities_search to see what it has.' } : details);
  }
  return { summary: said.summary ?? '', result: said.result ?? {}, warnings: said.warnings ?? [], images: r.content.filter((c) => c.type === 'image').map((c) => new Uint8Array(Buffer.from(c.data!, 'base64'))) };
}
