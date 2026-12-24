// Pictures of the page as it runs, in headless Chrome.
//   npm run shot -- out.png                      after 500 ms
//   npm run shot -- out.png --at 300,600,900     several moments, side by side in one picture
//   --click "<css>@200"   clicks that element 200 ms in (again for more)
//   --move 0.2,0.1@100    puts the pointer there, as a part of the page's width and height
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const a = process.argv.slice(2), out = a.find((x) => x.endsWith('.png')) ?? 'shot.png', all = (k) => a.flatMap((x, i) => (x === k ? [a[i + 1]] : []));
const when = (x) => { const i = x.lastIndexOf('@'); return { what: x.slice(0, i), at: Number(x.slice(i + 1)) }; };
const times = (all('--at')[0] ?? '500').split(',').map(Number), W = 560, H = 620;
const does = [...times.map((at) => ({ at, shot: true })), ...all('--click').map((x) => ({ click: when(x).what, at: when(x).at })), ...all('--move').map((x) => ({ move: when(x).what.split(',').map(Number), at: when(x).at }))].sort((x, y) => x.at - y.at);
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const home = mkdtempSync(join(tmpdir(), 'shot-'));
process.on('exit', () => { chrome.kill('SIGKILL'); rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, `--window-size=${W},${H}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((ok) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = /127\.0\.0\.1:(\d+)/.exec(s); if (m) ok(m[1]); }); });
const open = async () => { const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => { ws.onopen = ok; }); let id = 0; const wait = new Map(); ws.onmessage = (m) => { const r = JSON.parse(m.data); if (r.id) { wait.get(r.id)(r.result ?? r); wait.delete(r.id); } else if (r.method === 'Runtime.exceptionThrown') console.log('page error:', r.params.exceptionDetails.exception?.description ?? r.params.exceptionDetails.text); }; return (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); }); };
const page = await open(), view = { width: W, height: H, deviceScaleFactor: 1, mobile: false };
await page('Runtime.enable'); await page('Page.enable'); await page('Emulation.setDeviceMetricsOverride', view); await page('Page.navigate', { url });
const late = setTimeout(() => { console.log('the page drew nothing in #root within 15 seconds'); chrome.kill(); process.exit(1); }, 15000);
for (;;) { const r = await page('Runtime.evaluate', { expression: 'document.readyState==="complete"&&!!document.querySelector("#root")?.childElementCount' }); if (r.result?.value) break; await new Promise((ok) => setTimeout(ok, 30)); }
clearTimeout(late);
const t0 = Date.now(), shots = [];
for (const d of does) {
  await new Promise((ok) => setTimeout(ok, Math.max(0, d.at - (Date.now() - t0))));
  if (d.shot) shots.push((await page('Page.captureScreenshot', { format: 'png' })).data);
  else if (d.move) await page('Input.dispatchMouseEvent', { type: 'mouseMoved', x: d.move[0] * W, y: d.move[1] * H });
  else {
    const at = (await page('Runtime.evaluate', { returnByValue: true, expression: `(()=>{const r=document.querySelector(${JSON.stringify(d.click)})?.getBoundingClientRect();return r&&[r.x+r.width/2,r.y+r.height/2]})()` })).result?.value;
    if (!at) { console.log(`nothing matches ${d.click}`); continue; }
    for (const type of ['mousePressed', 'mouseReleased']) await page('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
  }
}
if (shots.length === 1) writeFileSync(out, Buffer.from(shots[0], 'base64'));
else {
  const two = await open(), cols = Math.min(4, shots.length), rows = Math.ceil(shots.length / cols), w = 300, h = Math.round((w * H) / W);
  await two('Emulation.setDeviceMetricsOverride', { ...view, width: cols * w, height: rows * h });
  await two('Runtime.evaluate', { awaitPromise: true, expression: `document.body.style.cssText='margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)';Promise.all(${JSON.stringify(shots)}.map((d)=>{const i=new Image();i.width=${w};i.src='data:image/png;base64,'+d;document.body.append(i);return i.decode()}))` });
  writeFileSync(out, Buffer.from((await two('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}
console.log(`wrote ${out}: ${times.join(', ')} ms`);
chrome.kill(); await server.close(); process.exit(0);
