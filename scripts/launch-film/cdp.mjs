// a headless Chrome of its own, driven over CDP
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
export async function open(url, W = 1920, H = 1080, scale = 1, before = '') {
  const dir = mkdtempSync(join(tmpdir(), 'launch-'));
  const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${W},${H}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--allow-file-access-from-files', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((ok) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = /127\.0\.0\.1:(\d+)/.exec(s); if (m) ok(m[1]); }); });
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok) => { ws.onopen = ok; });
  let id = 0; const wait = new Map();
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no, method]); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (m) => { const r = JSON.parse(m.data); if (r.id) { const [ok, no, what] = wait.get(r.id); wait.delete(r.id); r.error ? no(new Error(`${what}: ${r.error.message}`)) : ok(r.result); } else if (r.method === 'Runtime.exceptionThrown') console.error('page error', r.params.exceptionDetails.exception?.description ?? r.params.exceptionDetails.text); else if (r.method === 'Runtime.consoleAPICalled') console.error('page:', r.params.args.map((a) => a.value ?? a.description).join(' ')); };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: scale, mobile: false });
  if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
  await send('Page.navigate', { url });
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const shot = async (o = {}) => Buffer.from((await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, ...o })).data, 'base64');
  const close = () => { chrome.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* still closing */ } }, 300); };
  return { send, run, shot, close };
}
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
