// The real web app on this computer, with a server behind it that lives in memory: an empty practice account.
// Nothing here can reach the cloud: every address the app knows is this one.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export async function app(root) {
  const user = { id: randomUUID(), email: 'nori@example.com', role: 'user', name: 'Nori', avatarUrl: null, lastSeenRelease: '9999.12.31' }, projects = new Map(), t0 = new Date().toISOString();
  const session = { access_token: `${b64({ alg: 'none' })}.${b64({ sub: user.id, exp: 4e9 })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 9e6, expires_at: 4e9, user: { id: user.id, email: user.email, aud: 'authenticated', app_metadata: {}, user_metadata: { full_name: user.name }, created_at: t0 } };
  const row = (p) => ({ id: p.id, userId: user.id, name: p.name, thumbnailUrl: null, s3Key: '', s3Bucket: '', currentVersion: p.version, sizeBytes: JSON.stringify(p.data).length, checksum: null, visibility: 'private', createdAt: t0, updatedAt: p.at, lastOpenedAt: p.at });
  const api = createServer(async (q, r) => {
    const url = new URL(q.url, 'http://x'), path = url.pathname, say = (code, body) => { r.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': q.headers.origin ?? '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': q.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': '*' }); r.end(body === undefined ? undefined : JSON.stringify(body)); };
    if (q.method === 'OPTIONS') return say(204);
    let raw = Buffer.alloc(0); for await (const c of q) raw = Buffer.concat([raw, c]);
    if (q.headers['content-encoding'] === 'gzip') raw = gunzipSync(raw);
    const body = raw.length ? JSON.parse(raw) : {}, id = /^\/api\/projects\/([^/]+)/.exec(path)?.[1], p = projects.get(id), make = (name, data) => { const n = { id: randomUUID(), name, data, version: 1, at: new Date().toISOString() }; projects.set(n.id, n); return n; };
    if (path === '/auth/v1/token') return say(200, session);
    if (path === '/auth/v1/user') return say(200, session.user);
    if (path.startsWith('/rest/') || path.startsWith('/auth/')) return say(200, []);
    if (path === '/api/auth/session') return say(200, { user: q.headers.authorization ? user : null });
    if (path === '/api/projects' && q.method === 'POST') return say(201, row(make(body.name, body.project ?? null)));
    if (path === '/api/projects') return say(200, { items: [...projects.values()].reverse().map(row), nextCursor: null });
    if (p && path.endsWith('/data') && q.method === 'PUT') { p.data = body.project; p.version++; p.at = new Date().toISOString(); return say(200, { version: p.version, sizeBytes: raw.length, checksum: '', savedAt: p.at }); }
    if (p && path.endsWith('/data')) return say(200, { project: row(p), data: p.data, canEdit: true, isOwner: true });
    if (p && path.endsWith('/duplicate')) return say(201, row(make(`${p.name} copy`, p.data)));
    if (p && q.method === 'DELETE') { projects.delete(id); return say(204); }
    if (p) { if (body.name) p.name = body.name; return say(200, row(p)); }
    if (path === '/api/mcp/overview') return say(200, { serverUrl: 'https://blooby-opal.vercel.app/mcp', capabilityVersion: '1', capabilityCount: 255, scopes: {}, modes: {}, tokens: [], connections: [], recent: [] });
    if (path === '/api/mcp/live') return say(200, { projects: [], proposals: [] });
    if (path === '/api/copilot/config') return say(200, { allowUserKeys: true, hasServerKeys: false });
    if (path === '/api/splashscreen/active') return say(200, null);
    if (path === '/api/community/insights') return say(200, { topAssets: [], topCreators: [] });
    if (q.method === 'GET') return say(200, { items: [], nextCursor: null });
    return say(204);
  });
  api.listen(0, '127.0.0.1'); await once(api, 'listening');
  const here = `http://127.0.0.1:${api.address().port}`;
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', process.env.TUTORIAL_PORT ?? '5199', '--strictPort'], { cwd: join(root, 'apps/web'), env: { ...process.env, VITE_API_URL: here, VITE_SUPABASE_URL: here, VITE_SUPABASE_PUBLISHABLE_KEY: 'practice' }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  // whatever goes wrong, it does not stay behind
  process.on('exit', () => { try { process.kill(-vite.pid); } catch { /* gone */ } });
  const url = await new Promise((ok, no) => { let s = ''; vite.stdout.on('data', (d) => { s += d; const m = /http:\/\/127\.0\.0\.1:\d+/.exec(s.replace(/\x1b\[[\d;]*m/g, '')); if (m) ok(m[0]); }); vite.on('exit', () => no(new Error(`vite stopped: ${s}`))); });
  return {
    url, projects, user, seed: (name, data) => { const n = { id: randomUUID(), name, data, version: 1, at: new Date().toISOString() }; projects.set(n.id, n); return n; },
    /** what a browser that has signed in holds */
    signIn: `localStorage.setItem('sb-127-auth-token', ${JSON.stringify(JSON.stringify(session))});for (const k of ['web','editor','px-first','first-character']) localStorage.setItem('blooby.tour.' + k, '1')`,
    stop: () => { api.close(); try { process.kill(-vite.pid); } catch { /* gone */ } },
  };
}
