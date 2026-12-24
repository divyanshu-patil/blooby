// The Studio being used, for rig.ts: node takes.mjs [name…] → out/take/<name>/. Every picture and when it was, where the
// pointer went, and the keys: the film moves its own camera over them and draws the pointer itself, so both stay sharp.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { studio } from '../tutorials/studio.mjs'; import { plays, seeds } from '../tutorials/stilt.mjs';

const root = resolve(import.meta.dirname, '../..'), out = join(import.meta.dirname, 'out/take');
async function shoot(b, to, play) {
  rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  const t0 = Date.now(), now = () => (Date.now() - t0) / 1000, frames = [], keys = [], steps = [], r = (v) => Math.round(v * 1000) / 1000;
  b.trace = []; b.pressed = (list) => keys.push([r(now()), list]);
  b.on['Page.screencastFrame'] = (f) => { void b.send('Page.screencastFrameAck', { sessionId: f.sessionId }); const t = r(f.metadata.timestamp - t0 / 1000), again = frames.length > 1 && t - frames.at(-2) < 0.034; if (again) frames.pop(); writeFileSync(join(to, `${String(frames.length).padStart(4, '0')}.jpg`), Buffer.from(f.data, 'base64')); frames.push(t); };
  await b.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });
  try { await play({ step: (text) => { steps.push([r(now()), text]); console.log(`${now().toFixed(1)}s  ${text}`); }, fast: (f) => f(), skip: (f) => f() }); await b.sleep(600); }
  finally { await b.send('Page.stopScreencast'); writeFileSync(join(to, 'take.json'), JSON.stringify({ long: r(now()), frames, keys, steps, trace: b.trace.map(([t, x, y, d]) => [r((t - t0) / 1000), Math.round(x * 10) / 10, Math.round(y * 10) / 10, d]) })); }
  console.log(`${to}: ${frames.length} pictures in ${now().toFixed(1)} s`);
}
const names = process.argv.slice(2);
for (const name of names.length ? names : Object.keys(plays)) await studio(name, { root, out, shoot, seed: seeds[name] }, plays[name]);
process.exit(0);
