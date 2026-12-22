// the real Puppet Studio being used, a picture per step: studio.mjs draw|rig|animate|states
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'; import { open, sleep } from './cdp.mjs';
const page = process.argv[2], out = new URL(`./out/ui/${page}/`, import.meta.url).pathname, N = 50; mkdirSync(out, { recursive: true });
// its clock in our hands: a frame is a sixtieth of a second however long the picture takes
const CLOCK = `(() => { let now = 0, id = 0, q = new Map(); window.__adv = (ms) => { now += ms; const r = q; q = new Map(); for (const f of r.values()) f(now); }; window.requestAnimationFrame = (f) => { q.set(++id, f); return id; }; window.cancelAnimationFrame = (i) => { q.delete(i); }; performance.now = () => now; const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return /tour|seen/i.test(k) ? '1' : get.call(this, k); }; })()`;
const text = readFileSync(new URL('../../packages/studio/src/puppet/characters/bram.bloobypuppet', import.meta.url), 'utf8');
const p = await open(`${process.env.WEB ?? 'http://localhost:5173'}/harness.html`, 1440, 860, 1, page === 'states' ? CLOCK : '');
for (let i = 0; i < 80 && !(await p.run('!!window.__editor')); i++) await sleep(250);
await p.run(`localStorage.clear(); (() => { const e = window.__editor.getState(); e.loadProject({ ...e.project, id: 'film', name: 'Bram', puppet: ${JSON.stringify(text)} }); })()`);
await sleep(1200);
const click = (what) => p.run(`(() => { const b = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === ${JSON.stringify(what)}); b?.click(); return !!b; })()`);
const shut = async () => { if (page === 'states') { await sleep(200); await click('Got it'); for (let i = 0; i < 30; i++) await p.run('window.__adv(1000 / 60)'); return; } for (let i = 0; i < 4; i++) { await click('Got it'); await click('Skip'); await p.run(`document.querySelector('[role=dialog] [aria-label*=lose], [role=dialog] button[title*=lose]')?.click()`); await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(120); } };
await shut(); await click(page[0].toUpperCase() + page.slice(1)); await sleep(800); await shut();
const mouse = (type, x, y, more = {}) => p.send('Input.dispatchMouseEvent', { type, x, y, ...more }), hold = { button: 'left', buttons: 1 };
const snap = async (i) => { if (page === 'states') await p.run('window.__adv(1000 / 60)'); else await p.run('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))'); writeFileSync(`${out}${String(i).padStart(2, '0')}.jpg`, await p.shot({ format: 'jpeg', quality: 92 })); };
const ease = (k) => k * k * (3 - 2 * k), layer = (name) => p.run(`(() => { const r = [...document.querySelectorAll('*')].find((e) => !e.children.length && e.textContent.trim() === ${JSON.stringify(name)}); const b = r?.getBoundingClientRect(); return b && [b.x + 5, b.y + b.height / 2]; })()`);
const pick = async (name) => { const [x, y] = await layer(name); await mouse('mousePressed', x, y, { ...hold, clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 }); await sleep(250); };
// where each drag goes: [from, to]
const drag = async ([x, y], [X, Y], back = 0) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { ...hold, clickCount: 1 }); for (let i = 0; i < N; i++) { const u = i / (N - 1), k = back ? Math.sin(ease(u) * Math.PI * back) : ease(u); await mouse('mouseMoved', x + (X - x) * k, y + (Y - y) * k, hold); await snap(i); } await mouse('mouseReleased', X, Y, { button: 'left', clickCount: 1 }); };
if (page === 'draw') { await pick('pom'); await drag([692, 125], [745, 100], 1); }
if (page === 'rig') { await pick('head'); console.log('head picked'); await drag(JSON.parse(process.argv[3] ?? '[694,490]'), JSON.parse(process.argv[4] ?? '[760,470]'), 2); }
if (page === 'animate') { await click('sway'); await sleep(300); await drag([507, 554], [1120, 554]); }
if (page === 'states') { for (let i = 0; i < 40; i++) await p.run('window.__adv(1000 / 60)'); for (let i = 0; i < 70; i++) { if (i === 10) await click('Fire'); await sleep(15); await snap(i); } }
p.close();
