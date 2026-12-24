import { randomBytes } from 'node:crypto';
import { watch } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname } from 'node:path';
import { activeTimeline, compOf, film, PLAYER } from '@blooby/studio/engine';
import { openPuppet, problemLines, puppetPath } from './puppet';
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
footer,#states{display:flex;flex-wrap:wrap;gap:8px;align-items:center}footer{padding:12px 16px}#at{flex:1;min-width:160px;accent-color:#c77700}
label{font-size:13px}input[type=number]{width:64px}input[type=number],select{font:inherit;padding:4px 6px;border:1px solid #8886;border-radius:8px;background:none;color:inherit}
button{font:inherit;padding:8px 14px;border:0;border-radius:20px;background:#8882;color:inherit;cursor:pointer}button[aria-pressed=true]{background:#fbbf79;color:#2b1700}
output{font-variant-numeric:tabular-nums;min-width:5em}
</style><main id="stage" role="img" aria-label="The mascot, playing"></main>
<footer><button id="play">Pause</button><input id="at" type="range" min="0" value="0" aria-label="Time"><output id="time"></output><label>from <input id="from" type="number" min="0" step="10"></label><label>to <input id="to" type="number" min="0" step="10"></label><label>speed <select id="speed"><option>0.1<option>0.25<option>0.5<option selected>1<option>2</select></label><span id="states"></span><button id="dark">Background</button></footer>
<script nonce="${nonce}">
const $=(id)=>document.getElementById(id);let film,playing=true,shown=-1,want;
const show=(i)=>{if(i===shown)return;shown=i;$('stage').innerHTML=film.frames[i];$('at').value=i;$('time').textContent=(i/film.fps).toFixed(2)+' s'};
async function load(){const r=await fetch('/film'+(want?'?state='+encodeURIComponent(want):''));const d=await r.json();
 if(!r.ok){$('stage').textContent=d.error;return}film=d;shown=-1;$('at').max=d.frames.length-1;document.title=d.name+' · Blooby';
 $('states').replaceChildren(...(d.states.length>1?d.states:[]).map((s)=>{const b=document.createElement('button');b.textContent=s;b.setAttribute('aria-pressed',s===d.state);b.onclick=()=>{want=s;load()};return b}));if(!playing)show(0)}
const range=()=>{const n=film.frames.length,a=Math.min(n-1,Math.round(($('from').value||0)/1000*film.fps)),b=$('to').value?Math.min(n,Math.round($('to').value/1000*film.fps)):n;return[a,Math.max(a+1,b)]};
let last=0,head=0;requestAnimationFrame(function tick(t){if(film&&playing){const[a,b]=range();head+=(t-last)/1000*film.fps*$('speed').value;if(head<a||head>=b)head=a+Math.max(0,head-a)%(b-a);show(Math.floor(head))}last=t;requestAnimationFrame(tick)});
addEventListener('keydown',(e)=>{if(/INPUT|SELECT/.test(e.target.tagName)&&e.target.id!=='at')return;const d={ArrowLeft:-1,ArrowRight:1,',':-1,'.':1}[e.key];if(d){e.preventDefault();play(false);show((shown+d+film.frames.length)%film.frames.length)}else if(e.key===' '){e.preventDefault();play(!playing)}});
const play=(on)=>{playing=on;$('play').textContent=on?'Pause':'Play';if(on)head=Math.max(0,shown)};
$('play').onclick=()=>play(!playing);$('at').oninput=(e)=>{play(false);show(+e.target.value)};$('dark').onclick=()=>document.body.classList.toggle('dark');
new EventSource('/changes').onmessage=load;load();
</script>`;

/** A puppet, alive: its inputs as controls, its states as buttons, and any stretch of it frame by frame. */
const puppetPage = (nonce: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blooby preview</title>
<style nonce="${nonce}">
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;height:100vh;display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr) 300px;font:14px/1.4 system-ui;background:#1b1917;color:#e9e4dc}
main{display:grid;place-items:center;padding:20px;min-height:0;background:var(--bg,#f3efe9);touch-action:none}main{overflow:hidden}#stage{width:100%;height:100%;min-height:0}
aside{overflow:auto;padding:16px;border-left:1px solid #0006;background:#262320}h2{font:600 11px system-ui;letter-spacing:.06em;color:#a79e92;margin:18px 0 8px}h2:first-child{margin-top:0}
button,select,input[type=number]{font:inherit;color:inherit;background:#3a3530;border:0;border-radius:8px;padding:6px 11px;cursor:pointer}button[aria-pressed=true]{background:#fbbf79;color:#2b1700}button:focus-visible,input:focus-visible{outline:2px solid #fbbf79;outline-offset:2px}
.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}.row label{width:84px;color:#c9c0b4}input[type=range]{flex:1;min-width:80px;accent-color:#fbbf79}input[type=number]{width:72px}input[type=color]{width:34px;height:26px;padding:0;border:0;border-radius:6px;background:none}
#notes{white-space:pre-wrap;color:#ffb3a1}footer{grid-column:1/3;background:#262320;border-top:1px solid #0006;padding:10px 16px}#strip{display:flex;gap:8px;overflow:auto;padding-top:10px}#strip:empty{display:none}
#strip figure{margin:0;flex:none;width:112px;cursor:pointer}#strip div{background:var(--bg,#f3efe9);border-radius:8px;overflow:hidden}#strip svg{display:block;width:112px;height:auto}figcaption{font-variant-numeric:tabular-nums;color:#a79e92;font-size:12px;text-align:center;padding-top:3px}
#on{position:relative;width:100%;height:100%}#on svg{position:absolute;inset:0;width:100%;height:100%}output{font-variant-numeric:tabular-nums;min-width:9em}
@media(max-width:760px){body{grid-template:minmax(0,1fr) auto auto/1fr}aside{max-height:34vh;border:0}footer{grid-column:1}}
</style>
<main><div id="stage"></div></main><aside><h2>States</h2><div class="row" id="states"></div><h2>Inputs</h2><div id="inputs"></div><h2>Colours</h2><div class="row" id="colors"></div><h2 id="nh" hidden>To fix</h2><div id="notes" role="status"></div></aside>
<footer><div class="row"><button id="live" aria-pressed="true">Live</button><button id="frames" aria-pressed="false">Frame by frame</button><span id="ruler" class="row" hidden style="flex:1;margin:0"><button id="back" title="One frame back (←)">◀</button><button id="run" title="Play or pause (space)">Play</button><button id="next" title="One frame on (→)">▶</button><input id="at" type="range" min="0" value="0" aria-label="Frame"><output id="time"></output></span>
<select id="speed" aria-label="Speed"><option value=".1">0.1×<option value=".25">0.25×<option value=".5">0.5×<option value="1" selected>1×<option value="2">2×</select></div>
<div class="row" id="range" hidden><label for="from">from frame</label><input id="from" type="number" min="0" value="0"><label for="to" style="width:auto">to</label><input id="to" type="number" min="1"><label for="every" style="width:auto">every</label><input id="every" type="number" min="1" value="6"><button id="onion" aria-pressed="false">Onion skin</button></div><div id="strip"></div></footer>
<script type="module" nonce="${nonce}">
${PLAYER.replace(/<\/script/gi, '<\\/script')}
const $=(id)=>document.getElementById(id),el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
let d,m,mode='live',state,reel=[],at=0,running=false,kept={},onion=false;
const STEP=1000/60;
async function load(){const r=await fetch('/puppet');const x=await r.json();if(!r.ok){$('nh').hidden=false;$('notes').textContent=x.error;return}
 $('nh').hidden=!x.problems.length;$('notes').textContent=x.problems.join('\\n');d=x.doc;document.title=d.n+' · Blooby';
 const root=document.documentElement.style;root.setProperty('--bg',d.bg||'#f3efe9');
 state=state&&states().includes(state)?state:states()[0];controls();mode==='live'?live():film(true)}
const states=()=>[...new Set(d.layers.flatMap((l)=>l.states.map((s)=>s.n)))];
const mark=()=>{for(const b of $('states').children)b.setAttribute('aria-pressed',b.textContent===state)};
function controls(){
 $('states').replaceChildren(...states().map((s)=>el('button',{textContent:s,onclick(){state=s;mark();mode==='live'?m.go(s):film()}})));mark();
 const send=(n,v)=>{kept[n]=v;if(mode==='live')m.set(n,v);else film()};
 $('inputs').replaceChildren(...d.in.filter((i)=>i.n!=='blink').sort((a,b)=>/^(look|turn|hover|press)/.test(a.n)-/^(look|turn|hover|press)/.test(b.n)).map((i)=>{const row=el('div',{className:'row'},el('label',{textContent:i.n}));
  if(i.t==='t')row.append(el('button',{textContent:'Fire',onclick(){mode==='live'?m.set(i.n):0}}));
  else if(i.t==='c')row.append(...i.o.map((o,k)=>el('button',{textContent:o,onclick(){send(i.n,o)}})));
  else if(i.t==='b'){const c=el('input',{type:'checkbox',checked:!!(kept[i.n]??i.v)});c.onchange=()=>send(i.n,c.checked);row.append(c)}
  else{const c=el('input',{type:'range',min:i.a,max:i.b,step:(i.b-i.a)/200,value:kept[i.n]??i.v});c.setAttribute('aria-label',i.n);c.oninput=()=>send(i.n,+c.value);c.ondblclick=()=>{c.value=i.v;send(i.n,i.v)};row.append(c)}return row}));
 $('colors').replaceChildren(...Object.entries(d.names).map(([n,i])=>{const c=el('input',{type:'color',value:String(d.cols[i]).slice(0,7),title:n});c.oninput=()=>{d.cols[i]=c.value;m?.color(n,c.value)};return c}))}
function live(){m?.stop();$('stage').replaceChildren();m=mount($('stage'),d,{state,inputs:kept,always:true,onState:(s)=>{state=s;mark()}});m.speed(+$('speed').value)}
function film(keep){m?.stop();m=null;const st=start(d,{state,inputs:kept}),s=d.layers.flatMap((l)=>l.states).find((x)=>x.n===state),ms=Math.max(1500,s?s.for||s.ms||0:0)+(s&&s.then>=0?600:0),n=Math.min(720,Math.round(ms/STEP));reel=[];
 for(let i=0;i<n;i++){reel.push(markup(d,st,{id:'f'+i,bg:null}));tick(d,st,STEP)}
 $('at').max=n-1;if(!keep||!$('to').value||+$('to').value>=n)$('to').value=n-1;show(Math.min(at,n-1));strip()}
const pick=()=>{const a=Math.max(0,+$('from').value||0),b=Math.min(reel.length-1,+$('to').value||0),e=Math.max(1,+$('every').value||1),o=[];for(let i=a;i<=b&&o.length<120;i+=e)o.push(i);return o};
function show(i){at=i;$('at').value=i;$('time').textContent='frame '+i+' · '+Math.round(i*STEP)+' ms';
 $('stage').innerHTML='<div id="on">'+(onion?pick().filter((k)=>k!==i).map((k)=>reel[k].replace('<svg ','<svg opacity=".16" ')).join(''):'')+reel[i]+'</div>'}
function strip(){$('strip').replaceChildren(...pick().map((i)=>{const f=el('figure',{onclick(){run(false);show(i)}},el('div',{innerHTML:reel[i].replaceAll('"f'+i+'-','"g'+i+'-').replaceAll('#f'+i+'-','#g'+i+'-')}),el('figcaption',{textContent:i+' · '+Math.round(i*STEP)+' ms'}));return f}))}
const run=(on)=>{running=on;$('run').textContent=on?'Pause':'Play'};let last=0,head=0;
requestAnimationFrame(function go(t){if(running&&mode!=='live'){const a=Math.max(0,+$('from').value||0),b=Math.max(a+1,Math.min(reel.length-1,+$('to').value||0));head+=(t-last)/STEP*$('speed').value;if(head<a||head>b)head=a;show(Math.floor(head))}last=t;requestAnimationFrame(go)});
const turn=(x)=>{mode=x;for(const k of['live','frames'])$(k).setAttribute('aria-pressed',k===x);$('ruler').hidden=$('range').hidden=x==='live';if(x==='live'){$('strip').replaceChildren();live()}else{run(false);film()}};
$('live').onclick=()=>turn('live');$('frames').onclick=()=>turn('frames');$('run').onclick=()=>{head=at;run(!running)};const step=(k)=>{run(false);show((at+k+reel.length)%reel.length)};$('back').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('at').oninput=(e)=>{run(false);show(+e.target.value)};for(const k of['from','to','every'])$(k).onchange=()=>{strip();show(at)};$('onion').onclick=()=>{onion=!onion;$('onion').setAttribute('aria-pressed',onion);show(at)};$('speed').onchange=()=>m?.speed(+$('speed').value);
addEventListener('keydown',(e)=>{if(mode==='live'||/INPUT|SELECT/.test(e.target.tagName))return;const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k){e.preventDefault();step(k)}else if(e.key===' '){e.preventDefault();head=at;run(!running)}});
new EventSource('/changes').onmessage=load;load();
</script>`;

export async function preview(file: string, state?: string, port = 0): Promise<{ url: string; server: Server }> {
  const puppet = puppetPath(file), path = puppet ?? projectPath(file);
  await (puppet ? openPuppet(path) : openProject(path));   // a wrong path is an error here, not a blank page there
  const nonce = randomBytes(12).toString('base64'), open = new Set<ServerResponse>();
  const server = createServer(async (req, res) => {
    const at = (server.address() as AddressInfo).port;
    // another website whose name is pointed at this computer sends its own name here
    if (![`127.0.0.1:${at}`, `localhost:${at}`].includes(req.headers.host ?? '')) { res.writeHead(403).end(); return; }
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/changes') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }).write(':\n\n');
      open.add(res); res.on('close', () => open.delete(res));
    } else if (url.pathname === '/puppet' && puppet) {
      const [code, body] = await openPuppet(path).then((o) => [200, { doc: film(o.text).doc, problems: problemLines(o.problems) }] as const, (e: Error) => [422, { error: e.message }] as const);
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    } else if (url.pathname === '/film' && !puppet) {
      const [code, body] = await movie(path, url.searchParams.get('state') ?? state).then((m) => [200, m] as const, (e: Error) => [422, { error: e.message }] as const);
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    } else if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'` }).end(puppet ? puppetPage(nonce) : page(nonce));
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
