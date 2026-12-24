// render.mjs sheet <out.png> t t t…      moments side by side
// render.mjs clip <out.mp4> from to      frames, each the average of several within half a frame: motion blur
// render.mjs card <out.png>               1200 × 630, what a link to the site shows (apps/web/public/og.png)
import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { open } from './cdp.mjs';
const [how, out, ...rest] = process.argv.slice(2), p = await open(new URL(`./out/${process.env.FILM ?? 'film'}.html`, import.meta.url).href, 1920, 1080);
for (let i = 0; i < 100 && !(await p.run('!!window.seek')); i++) await new Promise((ok) => setTimeout(ok, 50));
if (how === 'cues') { writeFileSync(out, JSON.stringify(await p.run('cues()'))); }
if (how === 'card') { await p.run('asCard(), seek(62.42)'); writeFileSync(out, await p.shot({ format: 'png', clip: { x: 0, y: 72, width: 1920, height: 1008, scale: 0.625 } })); }
if (how === 'sheet') {
  const dir = mkdtempSync(join(tmpdir(), 'sheet-')), cols = Number(process.env.COLS ?? 4), t0 = Date.now();
  for (const [i, t] of rest.entries()) { await p.run(`seek(${t})`); writeFileSync(join(dir, `${String(i).padStart(3, '0')}.jpg`), await p.shot({ format: 'jpeg', quality: 92 })); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '%03d.jpg'), '-vf', `scale=${Math.floor(1920 / cols)}:-1,tile=${cols}x${Math.ceil(rest.length / cols)}:padding=4:color=black`, '-frames:v', '1', out], { stdio: ['ignore', 'inherit', 'inherit'] });
  rmSync(dir, { recursive: true }); console.log(`${rest.length} in ${Date.now() - t0} ms`);
}
if (how === 'clip') {
  const [from, to] = rest.map(Number), FPS = 60, t0 = Date.now(), dir = mkdtempSync(join(tmpdir(), 'clip-')), runs = [];
  const look = async (t) => { await p.run(`seek(${t})`); return p.shot({ format: 'jpeg', quality: 96 }); };
  // a run of frames made of the same number of pictures is one ffmpeg: nothing is decoded twice for nothing
  let ff = null, size = 0, calm = 0, shots = 0;
  const end = async () => { if (!ff) return; ff.stdin.end(); await ff.done; ff = null; };
  const begin = (n) => { const file = join(dir, `${String(runs.length).padStart(4, '0')}.mp4`); runs.push(file); size = n; calm = 0; ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS * n), '-i', '-', ...(n > 1 ? ['-vf', `tmix=frames=${n},select='eq(mod(n,${n}),${n - 1})',setpts=N/(${FPS}*TB)`] : []), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', '-threads', '2', file], { stdio: ['pipe', 'inherit', 'inherit'] }); ff.done = new Promise((ok) => ff.on('close', ok)); };
  const put = (b) => new Promise((ok) => (ff.stdin.write(b) ? ok() : ff.stdin.once('drain', ok)));
  for (let f = Math.round(from * FPS); f < Math.round(to * FPS); f++) {
    const t = f / FPS, n = await p.run(`seek(${t}).then(speed)`);
    calm = n < size ? calm + 1 : 0;
    if (!ff || n > size || calm > 12) { await end(); begin(n); }
    for (let i = 0; i < n; i++) { const b = await look(t + (i / n) * 0.5 / FPS); shots++; for (let k = 0; k < size / n; k++) await put(b); }
  }
  await end(); writeFileSync(join(dir, 'list.txt'), runs.map((r) => `file '${r}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-c', 'copy', out]); rmSync(dir, { recursive: true });
  console.log(`${from}–${to}: ${shots} pictures, ${runs.length} runs, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
p.close(); setTimeout(() => process.exit(0), 500);
