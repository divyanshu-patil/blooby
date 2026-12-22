import { randomBytes } from 'node:crypto';
import { watch } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname } from 'node:path';
import { activeTimeline, compOf } from '@blooby/studio/engine';
import { loadFonts, openProject, projectPath, showState } from './studio';

/** `blooby preview`: the project playing in a browser, on this computer only, redrawn when the file changes. */

const FPS = 30;

async function movie(file: string, state?: string) {
  const o = await openProject(file);
  if (state) await showState(o, state);
  const p = o.session.project, tl = activeTimeline(p), comp = compOf(p);
  await loadFonts(p);
  const frames: string[] = [];
  for (let t = 0; t < tl.timelineDurationMs; t += 1000 / FPS) frames.push(await o.session.frameSvg(t, {}));
  return { name: p.name, width: comp.width, height: comp.height, states: p.timelines.map((t) => t.name), state: tl.name, fps: FPS, frames };
}

const page = (nonce: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blooby preview</title>
<style nonce="${nonce}">
body{margin:0;min-height:100vh;display:flex;flex-direction:column;font:15px/1.4 system-ui;background:#fff;color:#222}
body.dark{background:#17130e;color:#eee}
main{flex:1;display:grid;place-items:center;min-height:0;padding:16px}main svg{width:min(90vw,72vh);height:auto;display:block}
footer,#states{display:flex;flex-wrap:wrap;gap:8px;align-items:center}footer{padding:12px 16px}input{flex:1;min-width:160px;accent-color:#c77700}
button{font:inherit;padding:8px 14px;border:0;border-radius:20px;background:#8882;color:inherit;cursor:pointer}button[aria-pressed=true]{background:#fbbf79;color:#2b1700}
output{font-variant-numeric:tabular-nums;min-width:5em}
</style><main id="stage" role="img" aria-label="The mascot, playing"></main>
<footer><button id="play">Pause</button><input id="at" type="range" min="0" value="0" aria-label="Time"><output id="time"></output><span id="states"></span><button id="dark">Background</button></footer>
<script nonce="${nonce}">
const $=(id)=>document.getElementById(id);let film,playing=true,began=0,shown=-1,want;
const show=(i)=>{if(i===shown)return;shown=i;$('stage').innerHTML=film.frames[i];$('at').value=i;$('time').textContent=(i/film.fps).toFixed(2)+' s'};
async function load(){const r=await fetch('/film'+(want?'?state='+encodeURIComponent(want):''));const d=await r.json();
 if(!r.ok){$('stage').textContent=d.error;return}film=d;shown=-1;began=performance.now();$('at').max=d.frames.length-1;document.title=d.name+' · Blooby';
 $('states').replaceChildren(...(d.states.length>1?d.states:[]).map((s)=>{const b=document.createElement('button');b.textContent=s;b.setAttribute('aria-pressed',s===d.state);b.onclick=()=>{want=s;load()};return b}));if(!playing)show(0)}
requestAnimationFrame(function tick(t){if(film&&playing)show(Math.floor(Math.max(0,t-began)/1000*film.fps)%film.frames.length);requestAnimationFrame(tick)});
const play=(on)=>{playing=on;$('play').textContent=on?'Pause':'Play';if(on)began=performance.now()-Math.max(0,shown)/film.fps*1000};
$('play').onclick=()=>play(!playing);$('at').oninput=(e)=>{play(false);show(+e.target.value)};$('dark').onclick=()=>document.body.classList.toggle('dark');
new EventSource('/changes').onmessage=load;load();
</script>`;

export async function preview(file: string, state?: string, port = 0): Promise<{ url: string; server: Server }> {
  const path = projectPath(file);
  await openProject(path);   // a wrong path is an error here, not a blank page there
  const nonce = randomBytes(12).toString('base64'), open = new Set<ServerResponse>();
  const server = createServer(async (req, res) => {
    const at = (server.address() as AddressInfo).port;
    // another website whose name is pointed at this computer sends its own name here
    if (![`127.0.0.1:${at}`, `localhost:${at}`].includes(req.headers.host ?? '')) { res.writeHead(403).end(); return; }
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/changes') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }).write(':\n\n');
      open.add(res); res.on('close', () => open.delete(res));
    } else if (url.pathname === '/film') {
      const [code, body] = await movie(path, url.searchParams.get('state') ?? state).then((m) => [200, m] as const, (e: Error) => [422, { error: e.message }] as const);
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    } else if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'` }).end(page(nonce));
    } else res.writeHead(404).end();
  });
  server.listen(port, '127.0.0.1');
  await new Promise<void>((ok, no) => { server.once('listening', ok); server.once('error', no); });
  // the folder, not the file: a save replaces the file, and a watch on the old one goes quiet
  let soon: NodeJS.Timeout | undefined;
  const watcher = watch(dirname(path), (_, name) => {
    if (name && name !== basename(path)) return;
    clearTimeout(soon); soon = setTimeout(() => { for (const r of open) r.write('data: changed\n\n'); }, 60);
  });
  server.on('close', () => watcher.close());
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, server };
}
