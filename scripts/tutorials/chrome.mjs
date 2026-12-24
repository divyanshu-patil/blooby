// A browser with somebody at it: real mouse and key events, filmed as they happen. The pointer is drawn over the page,
// because a browser's own film has none. What is being done and the keys pressed go in a strip of their own under it, so nothing is covered.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// a dry run goes quicker: BLOOBY_PACE=.3
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms * (Number(process.env.BLOOBY_PACE) || 1)));
const APP = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const KEYS = { Enter: ['↵ Enter', 13, '\r'], Escape: ['Esc', 27], Backspace: ['⌫ Backspace', 8], Delete: ['Del', 46], ' ': ['Space', 32, ' '], Tab: ['⇥ Tab', 9], ArrowLeft: ['←', 37], ArrowRight: ['→', 39], ArrowUp: ['↑', 38], ArrowDown: ['↓', 40], Home: ['Home', 36], End: ['End', 35] };
/** 8 as [⇧] */
const held = (n) => Object.values(MODS).flatMap(([bit, sign]) => (n & bit ? [sign] : []));
const MODS = { Alt: [1, '⌥'], Control: [2, '⌃'], Meta: [4, '⌘'], Shift: [8, '⇧'] };

const OVERLAY = `(() => { if (window.__show || window !== top) return;
const css = \`#rec{position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:600 17px/1 ui-sans-serif,system-ui}#rec-p{position:absolute;left:0;top:0;width:22px;height:30px;filter:drop-shadow(0 1px 2px #0008);will-change:transform}
#rec-p.down svg{transform:scale(.86)}#rec i{position:absolute;width:44px;height:44px;margin:-22px;border-radius:50%;border:3px solid #fbbf79;animation:rec .5s ease-out forwards}@keyframes rec{from{transform:scale(.2);opacity:1}to{transform:scale(1);opacity:0}}\`;
const make = () => { if (document.getElementById('rec') || !document.documentElement) return; const r = document.createElement('div'); r.id = 'rec'; r.innerHTML = '<style>' + css + '</style><div id="rec-p"><svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2v21l5.4-5 3.6 8.4 4-1.8-3.6-8.2H19z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg></div>'; document.documentElement.append(r); r.querySelector('#rec-p').style.transform = 'translate(' + (window.__at?.[0] ?? -50) + 'px,' + (window.__at?.[1] ?? -50) + 'px)'; };
window.__show = { move(x, y) { make(); window.__at = [x, y]; document.getElementById('rec-p').style.transform = 'translate(' + (x - 2) + 'px,' + (y - 2) + 'px)'; }, down(on) { make(); document.getElementById('rec-p').classList.toggle('down', on); if (on) { const i = document.createElement('i'); i.style.left = window.__at[0] + 'px'; i.style.top = window.__at[1] + 'px'; document.getElementById('rec').append(i); setTimeout(() => i.remove(), 600); } } }; })()`;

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
  /** where the pointer went and what it did, for whoever asks: [ms, x, y, down 1 · up 2 · went 0] */
  const went = (what = 0) => b.trace?.push([Date.now(), at[0], at[1], what]);
  const mouse = (type, more = {}) => (went(type === 'mousePressed' ? 1 : type === 'mouseReleased' ? 2 : 0), send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: type === 'mouseMoved' && !more.buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...more }));
  const show = (call) => (pointer ? ev(`window.__show?.${call}`).catch(() => {}) : null);
  const b = {
    send, ev, until, errors, sleep, on, width, height,
    async goto(url) { await send('Page.navigate', { url }); await sleep(120); await until('document.readyState==="complete"', 30_000); },
    shot: async (file) => { const d = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); if (file) writeFileSync(file, d); return d; },
    async place(what, dx = 0.5, dy = 0.5) {
      if (Array.isArray(what)) return what;
      await until(`!!${find(what)}`);
      await ev(`${find(what)}.scrollIntoView({block:'nearest',inline:'nearest'})`);
      const r = await ev(`(()=>{const r=${find(what)}.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
      return [r[0] + r[2] * dx, r[1] + r[3] * dy];
    },
    /** an arm's way of getting there: fast, then slower, a little off the straight line */
    async move(what, { ms, buttons = 0, modifiers = 0, dx, dy } = {}) {
      const to = await b.place(what, dx, dy), from = at, far = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(6, Math.round((ms ?? Math.min(900, 260 + far * 0.75)) / 16)), bow = Math.min(40, far * 0.06);
      for (let i = 1; i <= n; i++) { const k = i / n, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, s = Math.sin(Math.PI * e) * bow; at = [from[0] + (to[0] - from[0]) * e + s * 0.5, from[1] + (to[1] - from[1]) * e - s]; await Promise.all([mouse('mouseMoved', { modifiers, ...(buttons ? { buttons } : {}) }), show(`move(${at[0]},${at[1]})`), sleep(16)]); }
    },
    async click(what, o = {}) { await b.move(what, o); await sleep(120); if (o.modifiers) b.pressed?.([...held(o.modifiers), 'click']); for (let i = 1; i <= (o.count ?? 1); i++) { await show('down(true)'); await mouse('mousePressed', { clickCount: i, buttons: 1, modifiers: o.modifiers ?? 0 }); await sleep(70); await mouse('mouseReleased', { clickCount: i, modifiers: o.modifiers ?? 0 }); await show('down(false)'); await sleep(60); } await sleep(o.after ?? 350); },
    async drag(from, to, o = {}) { await b.move(from, { dx: o.dx, dy: o.dy }); await sleep(150); if (o.modifiers) b.pressed?.([...held(o.modifiers), 'drag']); await show('down(true)'); await mouse('mousePressed', { buttons: 1, modifiers: o.modifiers ?? 0 }); await sleep(100); const end = Array.isArray(to) && to[2] === 'by' ? [at[0] + to[0], at[1] + to[1]] : to; await b.move(end, { buttons: 1, ms: o.ms ?? 900, modifiers: o.modifiers }); await sleep(120); await mouse('mouseReleased', { modifiers: o.modifiers ?? 0 }); await show('down(false)'); await sleep(o.after ?? 350); },
    /** picks a row up and lets it go on another: the browser's own drag and drop, which the mouse alone does not start here */
    async carry(from, to, o = {}) {
      await b.move(from); const start = at, end = await b.place(to, o.dx, o.dy), got = new Promise((ok) => { on['Input.dragIntercepted'] = (e) => ok(e.data); });
      await send('Input.setInterceptDrags', { enabled: true }); await show('down(true)'); await mouse('mousePressed', { buttons: 1 }); await sleep(90);
      for (let i = 1; i < 4; i++) { at = [start[0] + i * 3, start[1] + i * 2]; await mouse('mouseMoved', { buttons: 1 }); }
      const data = await got, over = (type) => (went(), send('Input.dispatchDragEvent', { type, x: at[0], y: at[1], data }));
      await over('dragEnter');
      for (let i = 1, n = 38; i <= n; i++) { const k = i / n, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; at = [start[0] + (end[0] - start[0]) * e, start[1] + (end[1] - start[1]) * e]; await Promise.all([over('dragOver'), show(`move(${at[0]},${at[1]})`), sleep(16)]); }
      await sleep(260); await over('drop'); await mouse('mouseReleased'); await show('down(false)'); await send('Input.setInterceptDrags', { enabled: false }); await sleep(o.after ?? 450);
    },
    /** a pinch at a point: above 0 goes closer */
    async pinch(where, much, { ms = 500 } = {}) { await b.move(where); const n = Math.round(ms / 25); for (let i = 0; i < n; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at[0], y: at[1], deltaX: 0, deltaY: (-much * 125) / n, modifiers: 2 }); await sleep(25); } await sleep(250); },
    /** `Meta+z`, `p`, `ArrowRight` */
    async press(combo, { after = 450, quiet } = {}) {
      const parts = combo === '+' ? ['+'] : combo.split('+'), key = parts.pop(), mods = parts.reduce((n, m) => n | MODS[m][0], 0), [label, code, text] = KEYS[key] ?? [key.toUpperCase(), key.toUpperCase().charCodeAt(0), key];
      if (!quiet) b.pressed?.([...parts.map((m) => MODS[m][1]), label]);
      const k = { key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : /^\d$/.test(key) ? `Digit${key}` : key, windowsVirtualKeyCode: code, modifiers: mods };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(text && !(mods & 6) ? { text } : {}) }); await sleep(60);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }); await sleep(after);
    },
    async type(text, { ms = 46, after = 300 } = {}) { for (const c of text) { await send('Input.insertText', { text: c }); await sleep(ms * (0.6 + Math.random() * 0.8)); } await sleep(after); },
    /** replaces what is in a field */
    async fill(what, text, o) { await b.click(what, { count: 3, after: 150 }); await b.type(text, o); },
    async close() { const closed = once(p, 'exit'), stuck = setTimeout(() => p.kill('SIGKILL'), 2500); p.kill(); await closed; clearTimeout(stuck); gone(); } // work that is not saved yet has it ask first, and nobody is there to answer,
  };
  return b;
}

const STRIP = 112;
const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[\[(.+?)\]\]/g, (_, k) => k.split(' ').map((x) => `<kbd>${x}</kbd>`).join(' ')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
const CSS = `body{margin:0;width:1440px;height:${STRIP}px;box-sizing:border-box;display:flex;align-items:center;gap:26px;padding:0 30px;background:#201f25;color:#d9d3cb;font:400 20px/1.42 ui-sans-serif,system-ui;overflow:hidden}p{flex:1;margin:0;max-height:88px;overflow:hidden;text-wrap:pretty}b{color:#fff;font-weight:600}
code,p kbd{font:500 18px ui-monospace,monospace;color:#fbbf79}p kbd{font-family:ui-sans-serif,system-ui}#k{display:flex;gap:10px;align-items:center}#k kbd{min-width:34px;padding:0 19px;font:600 36px/66px ui-sans-serif,system-ui;text-align:center;color:#201f25;background:#fbbf79;border-radius:14px;box-shadow:inset 0 -5px 0 #0003}#k i{font:600 24px ui-sans-serif,system-ui;color:#fbbf79}#x{padding:4px 12px;border-radius:20px;font:600 17px/24px ui-sans-serif,system-ui;background:#38363f;color:#d9d3cb}`;

/**
 * Films a browser while `play` runs. What `step` is told goes under the film, with the second it happened.
 * `fast` is for what anybody has done before: walking there, typing a name. What is Blooby's own stays at the speed it was done.
 */
export async function film(b, out, play, { strip = true, crop } = {}) {
  mkdirSync(dirname(out), { recursive: true });
  const dir = mkdtempSync(`${out}-frames-`), frames = [], steps = [], keys = [], tidy = () => rmSync(dir, { recursive: true, force: true });
  process.on('exit', tidy);
  let first;
  b.on['Page.screencastFrame'] = (f) => { b.send('Page.screencastFrameAck', { sessionId: f.sessionId }); const t = f.metadata.timestamp; first ??= t; const last = frames.at(-1); if (last && t - first - last[1] < 0.03) { writeFileSync(last[0], Buffer.from(f.data, 'base64')); return; } const file = join(dir, `${String(frames.length).padStart(6, '0')}.jpg`); writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push([file, t - first]); };
  const roll = () => b.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: b.width * 1.5, maxHeight: b.height * 1.5, everyNthFrame: 1 });
  await roll();
  // stretches that go by faster: [from, to, times as fast], in seconds as it was done. A wait nobody needs to watch is infinitely fast
  const t0 = Date.now(), raw = () => (Date.now() - t0) / 1000, warps = [], seen = (t) => t - warps.reduce((n, [a, z, k]) => n + Math.max(0, Math.min(t, z) - a) * (1 - 1 / k), 0), now = () => seen(raw());
  const warp = async (k, f) => { const w = [raw(), Infinity, k]; warps.push(w); try { return await f(); } finally { w[1] = raw(); } };
  let quick = false;
  b.pressed = (list) => { const t = now(), last = keys.at(-1); if (last && last.list.join() === list.join() && t - last.t < 1.6) { last.n++; last.t = t; last.at.push(t); } else keys.push({ t, list, n: 1, at: [t] }); };
  await play({
    step: (text) => { steps.push({ t: now(), text }); console.log(`${now().toFixed(1)}s  ${text}`); },
    fast: async (f, k = 3) => { if (quick) return f(); quick = true; try { return await warp(k, f); } finally { quick = false; } },
    skip: async (f, keep = 500) => {
      const job = f(); let over = false; void job.then(() => { over = true; }, () => { over = true; });
      await Promise.race([job, sleep(keep)]); if (over) return job;
      await b.send('Page.stopScreencast'); await warp(Infinity, () => job); await roll();
    },
  });
  await sleep(900);
  // what a step did stays up until its words can have been read
  const end = raw(), over = seen(end), holds = steps.map((s, i) => { const until = steps[i + 1]?.t ?? over; return [until, strip ? Math.max(0, Math.min(6, 1.2 + s.text.length / 22) - (until - s.t)) : 0]; }), at = (t) => t + holds.reduce((n, [u, more]) => n + (t >= u - 0.001 ? more : 0), 0), long = at(over);
  for (const s of steps) s.t = Math.round(at(s.t) * 10) / 10;
  for (const k of keys) { k.at = k.at.map(at); k.t = k.at.at(-1); }
  await b.send('Page.stopScreencast');
  const list = (name, shots) => { writeFileSync(join(dir, name), shots.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (shots[i + 1]?.[1] ?? long) - t).toFixed(4)}`).join('\n') + `\nfile '${shots.at(-1)[0]}'\n`); return ['-f', 'concat', '-safe', '0', '-i', join(dir, name)]; };
  const ff = async (...a) => { const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] }); const [code] = await once(p, 'close'); if (code) throw new Error('ffmpeg failed'); };
  const big = list('list.txt', frames.map(([f, t]) => [f, at(seen(t))])), code = ['-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', `${out}.mp4`];
  if (!strip) await ff(...big, '-vf', `fps=30,scale=1440:-2:flags=lanczos,${crop ? `crop=${[crop[2], crop[3], crop[0], crop[1]].join(':')},scale=1120:-2:flags=lanczos,` : ''}format=yuv420p`, ...code);
  else {
    // what the strip says, whenever that changes: a key stays for two seconds and a half, then fades
    const HOLD = 2.5, FADE = 0.4, moments = new Set([0, ...steps.map((s) => s.t), ...warps.filter((w) => w[2] < 99).flatMap(([a, z]) => [at(seen(a)), at(seen(z))])]);
    keys.forEach((k, i) => { for (const t of k.at) moments.add(t); const gone = Math.min(k.t + HOLD, keys[i + 1]?.at[0] ?? Infinity); for (let j = 0; j <= 6; j++) if (gone + (FADE * j) / 6 < (keys[i + 1]?.at[0] ?? Infinity)) moments.add(gone + (FADE * j) / 6); });
    await b.goto('about:blank'); await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: STRIP, deviceScaleFactor: 1, mobile: false });
    await b.ev(`document.head.innerHTML = ${JSON.stringify(`<style>#rec{display:none}${CSS}</style>`)}`);
    const made = new Map(), shots = [];
    for (const t of [...moments].filter((x) => x < long).sort((x, y) => x - y)) {
      const s = steps.findLast((x) => x.t <= t + 0.06), k = keys.findLast((x) => x.at[0] <= t + 0.001), n = k?.at.filter((x) => x <= t + 0.001).length, past = k ? t - (k.at.findLast((x) => x <= t + 0.001) + HOLD) : 1, alpha = past <= 0.001 ? 1 : Math.max(0, 1 - past / FADE), w = warps.find(([a, z, q]) => q < 99 && t >= at(seen(a)) - 0.001 && t < at(seen(z)) - 0.02);
      const body = `<p>${html(s?.text ?? '')}</p>${alpha ? `<div id="k" style="opacity:${alpha.toFixed(2)}">${k.list.map((x) => `<kbd>${x}</kbd>`).join('')}${n > 1 ? `<i>× ${n}</i>` : ''}</div>` : ''}${w ? `<span id="x">${w[2]}× speed</span>` : ''}`;
      if (!made.has(body)) { const file = join(dir, `s${made.size}.png`); await b.ev(`document.body.innerHTML = ${JSON.stringify(body)}`); await b.shot(file); made.set(body, file); }
      shots.push([made.get(body), t]);
    }
    await ff(...big, ...list('strip.txt', shots), '-filter_complex', `[0]fps=30,scale=1440:${Math.round((b.height * 1440) / b.width)}:flags=lanczos,setsar=1[a];[1]fps=30,scale=1440:${STRIP},setsar=1[b];[a][b]vstack=shortest=1,format=yuv420p`, ...code);
  }
  await ff('-ss', String(Math.max(0, long * 0.62)), '-i', `${out}.mp4`, '-frames:v', '1', '-q:v', '4', `${out}.jpg`);
  writeFileSync(`${out}.json`, `${JSON.stringify({ seconds: Math.round(long), steps }, null, 1)}\n`);
  tidy();
  console.log(`${out}.mp4  ${frames.length} frames, ${long.toFixed(1)}s`);
}
