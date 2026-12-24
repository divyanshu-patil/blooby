// logos.mjs sheet <out.png> t t a:b:n…   moments side by side, or n of them from a to b (COLS, LOOKS, SIZE=1920x1080)
// logos.mjs clip <out.mp4> from to       frames, each the average of LOOKS pictures, all but lossless: logos.sh makes the film of them
// logos.mjs cues <out.json>              what is heard, and when
import { spawn } from 'node:child_process'; import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { open } from './cdp.mjs';
const [how, out, ...args] = process.argv.slice(2), rest = args.flatMap((a) => { const [from, to, n] = a.split(':').map(Number); return n ? Array.from({ length: n }, (_, i) => from + ((to - from) * i) / n) : [from]; }), [W, H] = (process.env.SIZE ?? '1920x1080').split('x').map(Number), looks = Number(process.env.LOOKS ?? 64), page = readFileSync(new URL('./logos.html', import.meta.url));
let got = null;
const server = createServer((q, r) => { if (q.method !== 'POST') return r.writeHead(200, { 'content-type': 'text/html' }).end(page); const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { got = Buffer.concat(b); r.writeHead(204).end(); }); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const start = async () => { const p = await open(`http://127.0.0.1:${server.address().port}/#film`, 640, 360); for (let i = 0; i < 200 && !(await p.run('typeof draw === "function"').catch(() => false)); i++) await new Promise((ok) => setTimeout(ok, 50)); await p.run(`size(${W}, ${H})`); return p; };
let p = await start();
/** a busy machine can take the GPU from a page, which then draws black: a new browser, and the same frame again */
const frame = async (t, tries = 5) => { try { got = null; await p.run(`send(${t}, ${looks}, '/frame')`); if (got?.length !== W * H * 4) throw new Error('no picture came'); return got; } catch (e) { if (!tries) throw e; console.error(`${t.toFixed?.(3) ?? t}: ${e.message.split('\n')[0]}, again`); p.close(); await new Promise((ok) => setTimeout(ok, 1500)); p = await start(); return frame(t, tries - 1); } };
const film = (o) => { const f = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '60', '-i', '-', ...o, out], { stdio: ['pipe', 'inherit', 'inherit'] }); const done = new Promise((ok, no) => f.on('close', (c) => (c ? no(new Error(`ffmpeg ${c}`)) : ok()))); return { put: (b) => new Promise((ok) => (f.stdin.write(b) ? ok() : f.stdin.once('drain', ok))), end: () => { f.stdin.end(); return done; } }; };
const t0 = Date.now(); let count = 0;
process.on('exit', () => p.close());
if (how === 'cues') writeFileSync(out, JSON.stringify(await p.run('({ end: END, cues: CUES })')));
if (how === 'sheet') { const cols = Number(process.env.COLS ?? 4), f = film(['-vf', `scale=${Math.floor(1920 / cols)}:-2:flags=area,tile=${cols}x${Math.ceil(rest.length / cols)}:padding=4:color=gray`, '-frames:v', '1']); for (const t of rest) { await f.put(await frame(t)); count++; } await f.end(); }
if (how === 'clip') { const [from, to] = rest.map(Number), f = film(['-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '3', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-threads', '2']); for (let i = Math.round(from * 60); i < Math.round(to * 60); i++) { await f.put(await frame(i / 60)); count++; } await f.end(); }
console.log(`${out}: ${count} frames, ${((Date.now() - t0) / Math.max(1, count)).toFixed(0)} ms each`);
p.close(); server.close(); setTimeout(() => process.exit(0), 500);
