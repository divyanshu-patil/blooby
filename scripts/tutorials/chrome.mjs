// A browser with somebody at it: real mouse and key events, filmed as they happen. The pointer and the keys
// pressed are drawn over the page, because a browser's own film has neither.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const APP = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const KEYS = { Enter: ['↵ Enter', 13, '\r'], Escape: ['Esc', 27], Backspace: ['⌫ Backspace', 8], Delete: ['Del', 46], ' ': ['Space', 32, ' '], Tab: ['⇥ Tab', 9], ArrowLeft: ['←', 37], ArrowRight: ['→', 39], ArrowUp: ['↑', 38], ArrowDown: ['↓', 40], Home: ['Home', 36], End: ['End', 35] };
const MODS = { Alt: [1, '⌥'], Control: [2, '⌃'], Meta: [4, '⌘'], Shift: [8, '⇧'] };

const OVERLAY = `(() => { if (window.__show || window !== top) return;
const css = \`#rec{position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:600 17px/1 ui-sans-serif,system-ui}#rec-p{position:absolute;left:0;top:0;width:22px;height:30px;filter:drop-shadow(0 1px 2px #0008);will-change:transform}
#rec-p.down svg{transform:scale(.86)}#rec i{position:absolute;width:44px;height:44px;margin:-22px;border-radius:50%;border:3px solid #fbbf79;animation:rec .5s ease-out forwards}@keyframes rec{from{transform:scale(.2);opacity:1}to{transform:scale(1);opacity:0}}
#rec-k{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);display:flex;gap:7px;opacity:0;transition:opacity .18s}#rec-k.on{opacity:1}#rec-k b{background:#1b1a1ff2;color:#fff;border:1px solid #ffffff38;border-bottom-width:3px;border-radius:9px;padding:11px 14px;min-width:16px;text-align:center;box-shadow:0 8px 24px #0006}\`;
const make = () => { if (document.getElementById('rec') || !document.documentElement) return; const r = document.createElement('div'); r.id = 'rec'; r.innerHTML = '<style>' + css + '</style><div id="rec-p"><svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2v21l5.4-5 3.6 8.4 4-1.8-3.6-8.2H19z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg></div><div id="rec-k"></div>'; document.documentElement.append(r); r.querySelector('#rec-p').style.transform = 'translate(' + (window.__at?.[0] ?? -50) + 'px,' + (window.__at?.[1] ?? -50) + 'px)'; };
let off; window.__show = { move(x, y) { make(); window.__at = [x, y]; document.getElementById('rec-p').style.transform = 'translate(' + (x - 2) + 'px,' + (y - 2) + 'px)'; }, down(on) { make(); document.getElementById('rec-p').classList.toggle('down', on); if (on) { const i = document.createElement('i'); i.style.left = window.__at[0] + 'px'; i.style.top = window.__at[1] + 'px'; document.getElementById('rec').append(i); setTimeout(() => i.remove(), 600); } },
keys(list) { make(); const k = document.getElementById('rec-k'); k.innerHTML = ''; for (const t of list) { const b = document.createElement('b'); b.textContent = t; k.append(b); } k.classList.add('on'); clearTimeout(off); off = setTimeout(() => k.classList.remove('on'), 1100); } }; })()`;

export async function browser({ width = 1280, height = 800, pointer = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'tutorial-'));
  const p = spawn(APP, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, `--window-size=${width},${height}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = () => { p.kill('SIGKILL'); rmSync(home, { recursive: true, force: true, maxRetries: 5 }); };
  process.on('exit', gone);
  const port = await new Promise((ok) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = /127\.0\.0\.1:(\d+)/.exec(s); if (m) ok(m[1]); }); });
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl);
  await once(ws, 'open');
  let id = 0; const wait = new Map(), on = {}, errors = [];
  ws.onmessage = (m) => {
    const r = JSON.parse(m.data);
    if (r.id) { wait.get(r.id)?.(r.result ?? r); wait.delete(r.id); return; }
    // "Leave site?" and the like stop the page until somebody answers
    if (r.method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: true });
    if (r.method === 'Runtime.exceptionThrown') errors.push(r.params.exceptionDetails.exception?.description ?? r.params.exceptionDetails.text);
    if (r.method === 'Runtime.consoleAPICalled' && r.params.type === 'error') errors.push(r.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400));
    on[r.method]?.(r.params);
  };
  const send = (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  await Promise.all([send('Runtime.enable'), send('Page.enable'), send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1.5, mobile: false }), send('Emulation.setFocusEmulationEnabled', { enabled: true }), send('Browser.setDownloadBehavior', { behavior: 'deny' })]);
  if (pointer) await send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded',()=>{${OVERLAY}});${OVERLAY}` });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}\n${expression.slice(0, 200)}`); return r.result?.value; };
  const until = async (expression, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await ev(expression).catch(() => false)) return; throw new Error(`waited ${ms} ms for ${expression}`); };
  /** what to point at: a selector, `text=Create project` for what it says, or `js=` and an expression for the rest */
  const find = (what) => (what.startsWith('js=') ? `(${what.slice(3)})` : what.startsWith('text=') ? `[...document.querySelectorAll('button,a,label,summary,[role=tab],[role=radio],[role=button],[role=option],li,h3,span,b')].filter(e=>e.getClientRects().length&&(e.textContent.trim()===${JSON.stringify(what.slice(5))}||e.getAttribute('aria-label')===${JSON.stringify(what.slice(5))}))[0]` : `document.querySelector(${JSON.stringify(what)})`);
  let at = [width * 0.6, height * 0.55];
  const mouse = (type, more = {}) => send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: type === 'mouseMoved' && !more.buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...more });
  const show = (call) => (pointer ? ev(`window.__show?.${call}`).catch(() => {}) : null);
  const b = {
    send, ev, until, errors, sleep, on, width, height,
    async goto(url) { await send('Page.navigate', { url }); await sleep(120); await until('document.readyState==="complete"'); },
    shot: async (file) => { const d = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); if (file) writeFileSync(file, d); return d; },
    async place(what, dx = 0.5, dy = 0.5) {
      if (Array.isArray(what)) return what;
      await until(`!!${find(what)}`);
      await ev(`${find(what)}.scrollIntoView({block:'nearest',inline:'nearest'})`);
      const r = await ev(`(()=>{const r=${find(what)}.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
      return [r[0] + r[2] * dx, r[1] + r[3] * dy];
    },
    /** an arm's way of getting there: fast, then slower, a little off the straight line */
    async move(what, { ms, buttons = 0, dx, dy } = {}) {
      const to = await b.place(what, dx, dy), from = at, far = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(6, Math.round((ms ?? Math.min(900, 260 + far * 0.75)) / 16)), bow = Math.min(40, far * 0.06);
      for (let i = 1; i <= n; i++) { const k = i / n, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, s = Math.sin(Math.PI * e) * bow; at = [from[0] + (to[0] - from[0]) * e + s * 0.5, from[1] + (to[1] - from[1]) * e - s]; await Promise.all([mouse('mouseMoved', buttons ? { buttons } : {}), show(`move(${at[0]},${at[1]})`), sleep(16)]); }
    },
    async click(what, o = {}) { await b.move(what, o); await sleep(120); for (let i = 1; i <= (o.count ?? 1); i++) { await show('down(true)'); await mouse('mousePressed', { clickCount: i, buttons: 1, modifiers: o.modifiers ?? 0 }); await sleep(70); await mouse('mouseReleased', { clickCount: i, modifiers: o.modifiers ?? 0 }); await show('down(false)'); await sleep(60); } await sleep(o.after ?? 350); },
    async drag(from, to, o = {}) { await b.move(from, { dx: o.dx, dy: o.dy }); await sleep(150); await show('down(true)'); await mouse('mousePressed', { buttons: 1 }); await sleep(100); const end = Array.isArray(to) && to[2] === 'by' ? [at[0] + to[0], at[1] + to[1]] : to; await b.move(end, { buttons: 1, ms: o.ms ?? 900 }); await sleep(120); await mouse('mouseReleased'); await show('down(false)'); await sleep(o.after ?? 350); },
    /** `Meta+z`, `p`, `ArrowRight` */
    async press(combo, { after = 450, quiet } = {}) {
      const parts = combo === '+' ? ['+'] : combo.split('+'), key = parts.pop(), mods = parts.reduce((n, m) => n | MODS[m][0], 0), [label, code, text] = KEYS[key] ?? [key.toUpperCase(), key.toUpperCase().charCodeAt(0), key];
      if (!quiet) await show(`keys(${JSON.stringify([...parts.map((m) => MODS[m][1]), label])})`);
      const k = { key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : /^\d$/.test(key) ? `Digit${key}` : key, windowsVirtualKeyCode: code, modifiers: mods };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(text && !(mods & 6) ? { text } : {}) }); await sleep(60);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }); await sleep(after);
    },
    async type(text, { ms = 46, after = 300 } = {}) { for (const c of text) { await send('Input.insertText', { text: c }); await sleep(ms * (0.6 + Math.random() * 0.8)); } await sleep(after); },
    /** replaces what is in a field */
    async fill(what, text, o) { await b.click(what, { count: 3, after: 150 }); await b.type(text, o); },
    async close() { const closed = once(p, 'close'); p.kill(); await closed; gone(); },
  };
  return b;
}

/** Films a browser while `play` runs. What `step` is told goes under the film, with the second it happened. */
export async function film(b, out, play) {
  mkdirSync(dirname(out), { recursive: true });
  const dir = mkdtempSync(`${out}-frames-`), frames = [], steps = [], tidy = () => rmSync(dir, { recursive: true, force: true });
  process.on('exit', tidy);
  let first;
  b.on['Page.screencastFrame'] = (f) => { b.send('Page.screencastFrameAck', { sessionId: f.sessionId }); const t = f.metadata.timestamp; first ??= t; const last = frames.at(-1); if (last && t - first - last[1] < 0.03) { writeFileSync(last[0], Buffer.from(f.data, 'base64')); return; } const file = join(dir, `${String(frames.length).padStart(6, '0')}.jpg`); writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push([file, t - first]); };
  const roll = () => b.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: b.width * 1.5, maxHeight: b.height * 1.5, everyNthFrame: 1 });
  await roll();
  const t0 = Date.now(), cuts = [];
  // a wait nobody needs to watch: after a moment of it `skip` stops the camera until it is over
  const now = () => (Date.now() - t0 - cuts.reduce((n, c) => n + c[1] - c[0], 0)) / 1000;
  await play({ step: (text) => { steps.push({ t: Math.round(now() * 10) / 10, text }); console.log(`${now().toFixed(1)}s  ${text}`); }, skip: async (f, keep = 500) => {
    const job = f(); let over = false; void job.then(() => { over = true; }, () => { over = true; });
    await Promise.race([job, sleep(keep)]); if (over) return job;
    const a = Date.now() - t0; await b.send('Page.stopScreencast'); await job; await roll(); cuts.push([a, Date.now() - t0]);
  } });
  await sleep(900);
  const end = (Date.now() - t0) / 1000;
  await b.send('Page.stopScreencast');
  const gone = (t) => cuts.reduce((n, [a, z]) => n + Math.max(0, Math.min(t * 1000, z) - a) / 1000, 0), when = frames.map(([f, t]) => [f, t - gone(t)]);
  writeFileSync(join(dir, 'list.txt'), when.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (when[i + 1]?.[1] ?? end - gone(end)) - t).toFixed(4)}`).join('\n') + `\nfile '${when.at(-1)[0]}'\n`);
  const ff = async (...a) => { const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] }); const [code] = await once(p, 'close'); if (code) throw new Error('ffmpeg failed'); };
  await ff('-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-vf', 'fps=30,scale=1440:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', `${out}.mp4`);
  await ff('-ss', String(Math.max(0, now() * 0.62)), '-i', `${out}.mp4`, '-frames:v', '1', '-q:v', '4', `${out}.jpg`);
  writeFileSync(`${out}.json`, `${JSON.stringify({ seconds: Math.round(end - gone(end)), steps }, null, 1)}\n`);
  tidy();
  console.log(`${out}.mp4  ${frames.length} frames, ${(end - gone(end)).toFixed(1)}s`);
}
