import { createHash } from 'node:crypto';
import type { Request } from 'express';
import rateLimit, { ipKeyGenerator, type Options, type Store } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';

/**
 * Where the counts live.
 *
 * In memory, a limit of 60 saves a minute is 60 PER INSTANCE: scale to three and it is
 * silently 180, which is not what the number says. Shared, it means what it says however
 * many instances are running, and a restart no longer resets everyone's budget.
 *
 * Without Redis this returns undefined and express-rate-limit uses its own memory store,
 * which is the behaviour this server has always had.
 *
 * `passOnStoreError` is the other half: if Redis is unreachable the request is ALLOWED
 * through rather than 500ing. A rate limiter is there to protect against abuse, and
 * failing every request because the thing that counts them is down is a worse outage than
 * the one it would prevent.
 */
/**
 * A RedisStore that survives Redis being down when it starts.
 *
 * The stock store loads its Lua scripts once, at init, and keeps the promise. If Redis is not
 * there yet, that promise is REJECTED for good: every later EVALSHA awaits it and rethrows
 * the connection error, never the NOSCRIPT that would make it reload — so the limiter stays
 * off (quietly, thanks to passOnStoreError) even after Redis comes back. Here a load that
 * fails resolves to a sha no script has; the first call once Redis answers gets NOSCRIPT,
 * and the store's own retry loads the script for real.
 */
const UNLOADED = '0000000000000000000000000000000000000000';
class ResilientRedisStore extends RedisStore {
  override loadIncrementScript(key?: string) { return super.loadIncrementScript(key).catch(() => UNLOADED); }
  override loadGetScript(key?: string) { return super.loadGetScript(key).catch(() => UNLOADED); }
}

export function store(prefix: string): Store | undefined {
  const client = redis;
  if (!client) return undefined;
  return new ResilientRedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (...args: string[]) => client.call(...(args as [string, ...string[]])) as Promise<never>,
  });
}

/**
 * Who a request counts against.
 *
 * Not the IP address. These limiters run before any route has authenticated anyone, and an
 * address is the wrong unit anyway: behind a load balancer every user shares one, and an
 * office or a phone network puts hundreds of people on a handful. So a request that carries
 * a credential is counted against THAT credential — the token identifies the caller even
 * though this layer has not verified it, and a forged one only limits itself. It is hashed,
 * so no token is ever a key in the limiter's memory.
 *
 * Anonymous requests fall back to the address, through `ipKeyGenerator` so that an IPv6
 * client cannot walk its own /64 for a fresh bucket each time. A made-up token does get a bucket of its
 * own, which is why `addressLimiter` and `refusedLimiter` stand behind this. That address is only as
 * truthful as TRUST_PROXY — see config/envSchema.ts.
 */
export function caller(req: Request): string {
  const auth = req.headers.authorization ?? '';
  if (auth.startsWith('Bearer ')) return `t:${createHash('sha256').update(auth.slice(7)).digest('base64url').slice(0, 24)}`;
  return `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

/**
 * The address, whatever token comes with it. For what nobody has to sign in for: there the token is
 * never checked, so a script that makes up a new one for every request would get a new budget each time.
 */
export const address = (req: Request): string => `ip:${ipKeyGenerator(req.ip ?? '')}`;

const limiter = (name: string, limit: number, error: string, o: Partial<Options> = {}) => rateLimit({
  windowMs: 60_000, limit, store: store(name), passOnStoreError: true, keyGenerator: caller,
  standardHeaders: 'draft-7', legacyHeaders: false, message: { error, code: 'rate_limited' }, ...o,
});
const SLOWER = 'Too many requests. Slow down and try again shortly.';

/**
 * In front of everything. One machine, however many tokens it makes up. High, because the servers
 * of Claude and ChatGPT speak for all their people from a few addresses, and so does an office.
 */
export const addressLimiter = limiter('address', 6000, SLOWER, { keyGenerator: address });
/** Only what was refused for its token counts: guessing tokens, or making them up to dodge the limits below. */
export const refusedLimiter = limiter('refused', 120, SLOWER, { keyGenerator: address, skipSuccessfulRequests: true, requestWasSuccessful: (_req, res) => res.statusCode !== 401 });

/** The same for /mcp, where every new connection starts with one refusal, and Claude's come from few addresses. */
export const refusedMcpLimiter = limiter('refused-mcp', 1200, SLOWER, { keyGenerator: address, skipSuccessfulRequests: true, requestWasSuccessful: (_req, res) => res.statusCode !== 401 });

/** Broad ceiling per caller — abuse protection, not per-route tuning. */
export const generalLimiter = limiter('general', 600, SLOWER);

/**
 * Saves are the expensive path: each one writes a full project to S3. Autosave is
 * debounced client-side, but a client with a bug (or none at all) must not be able to
 * hammer the bucket, so the ceiling is enforced here too — per person, so one busy
 * editor cannot spend everybody else's saves.
 */
export const writeLimiter = limiter('write', 60, 'Too many saves in a short period. Your work is safe — retry shortly.');

/** New rows and new objects in the bucket: a project, a copy, a preset, something to moderate, an access token. */
export const createLimiter = limiter('create', 30, 'That is a lot of new things in one minute. Wait a moment, then go on.');
/** Lists anybody may read. Each is a query. */
export const publicLimiter = limiter('public', 240, SLOWER, { keyGenerator: address });
/** Pictures for link previews: each is drawn here, on the thread everybody else is waiting for. */
export const drawLimiter = limiter('draw', 60, SLOWER, { keyGenerator: address });
/** Copilot turns: each one spends a model key. */
export const chatLimiter = limiter('chat', 40, 'The Copilot has had a lot of requests from you this minute. Give it a moment.');
/** Page views, sent by anybody's browser, and rows in the database. */
export const viewLimiter = limiter('views', 120, 'Too many events.', { keyGenerator: address });
/** Problem reports: no account, and a row each. */
export const reportLimiter = limiter('reports', 20, 'Too many reports. Try again in a few minutes.', { keyGenerator: address, windowMs: 10 * 60_000 });

/**
 * Signing in an AI app. The SDK's own limits are per address and small: 50 token refreshes in a quarter of
 * an hour, 20 new apps in an hour. Every person on Claude.ai comes from the same few addresses, so with a
 * few hundred of them those lock people out. Here a refresh counts against the app that asks.
 */
const appOf = (req: Request) => { const id = (req.body as { client_id?: unknown } | undefined)?.client_id; return typeof id === 'string' ? `c:${createHash('sha256').update(id).digest('base64url').slice(0, 24)}` : address(req); };
const oauth = (name: string, limit: number, minutes: number, keyGenerator: (req: Request) => string) => ({ windowMs: minutes * 60_000, limit, store: store(name), passOnStoreError: true, keyGenerator });
export const oauthLimits = { register: oauth('oauth-register', 300, 60, address), token: oauth('oauth-token', 60, 15, appOf), revoke: oauth('oauth-revoke', 60, 15, appOf) };
