// A terminal window with a real shell behind it (python's pty, so nothing to compile), drawn by xterm.js.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { sleep } from './chrome.mjs';

const PTY = `import os,pty,sys,select,struct,fcntl,termios
pid,fd=pty.fork()
if pid==0: os.execvp(sys.argv[3],sys.argv[3:])
fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack('HHHH',int(sys.argv[2]),int(sys.argv[1]),0,0))
while True:
  r,_,_=select.select([fd,0],[],[])
  try:
    if fd in r:
      d=os.read(fd,65536)
      if not d: break
      os.write(1,d)
    if 0 in r:
      d=os.read(0,65536)
      if not d: break
      os.write(fd,d)
  except OSError: break`;
const X = 'https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0';

const plain = (s) => s.replace(/\x1b\[[?\d;]*[a-zA-Z]|\x1b[=>]/g, '').replace(/[\r\u2800-\u28ff]/g, '');
export async function terminal(b, { cwd, title = 'my-app', env = {}, cols = 100, rows = 27, side = false, run = ['zsh', '-f', '-o', 'no_prompt_sp'] }) {
  // from a server of its own: a page at about:blank may not frame something on this computer
  const page = `<!doctype html><title>terminal</title><link rel=stylesheet href="${X}/css/xterm.css"><style>
body{margin:0;height:100vh;background:#f3e3d3;display:flex;gap:20px;align-items:stretch;justify-content:center;padding:24px;box-sizing:border-box;font:500 14px ui-sans-serif,system-ui}
section{border-radius:14px;box-shadow:0 30px 70px -20px #0009;overflow:hidden;display:flex;flex-direction:column}#w{background:#17161b;flex:0 0 auto}#s{flex:1;background:#fff}
header{height:40px;flex:none;display:flex;align-items:center;gap:8px;padding:0 16px;color:#a5a2ab}header u{width:12px;height:12px;border-radius:50%;background:#ff5f57}header u:nth-child(2){background:#febc2e}header u:nth-child(3){background:#28c840}header span{flex:1;text-align:center;margin-right:52px}
#s header{background:#e9e7e3}#s header span{background:#fff;color:#555;border-radius:8px;padding:6px 12px;text-align:left;margin:0 0 0 8px;min-height:15px}#t{padding:6px 16px 16px}iframe{flex:1;border:0}</style>
<section id=w><header><u></u><u></u><u></u><span>${title}</span></header><div id=t></div></section>${side ? '<section id=s><header><u></u><u></u><u></u><span id=url></span></header><iframe id=side></iframe></section>' : ''}`;
  const server = createServer((_q, r) => r.setHeader('content-type', 'text/html').end(page)); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  await b.goto(`http://127.0.0.1:${server.address().port}/`);
  await b.ev(`new Promise((ok,no)=>{const s=document.createElement('script');s.src='${X}/lib/xterm.js';s.onload=ok;s.onerror=no;document.head.append(s)})`);
  await b.ev(`(()=>{window.term=new Terminal({cols:${cols},rows:${rows},fontSize:${side ? 13 : 16},lineHeight:1.25,fontFamily:'ui-monospace,Menlo,monospace',cursorBlink:true,theme:{background:'#17161b',foreground:'#e9e6ef',cursor:'#fbbf79',green:'#8fd694',yellow:'#fbbf79',cyan:'#8ec7ff',brightBlack:'#8a8792'}});term.open(document.getElementById('t'));term.focus()})()`);
  const p = spawn('python3', ['-u', '-c', PTY, String(cols), String(rows), ...run], { cwd, env: { ...process.env, TERM: 'xterm-256color', PS1: `%F{yellow}${title}%f $ `, ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
  let seen = '';
  p.stdout.on('data', (d) => { seen += d; void b.ev(`term.write(Uint8Array.from(atob('${d.toString('base64')}'),c=>c.charCodeAt(0)))`); });
  const t = {
    text: () => seen,
    until: async (re, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (re.test(plain(seen))) return; throw new Error(`the terminal never said ${re}\n${seen.slice(-600)}`); },
    async type(line, ms = 34) { for (const c of line) { p.stdin.write(c); await sleep(ms * (0.5 + Math.random())); } await sleep(350); },
    async enter() { await b.ev(`window.__show?.keys(['↵ Enter'])`); p.stdin.write('\r'); await sleep(120); },
    /** Enter on what is typed, and the prompt back: as long as it takes */
    async enterAndWait() { seen = ''; await t.enter(); await t.until(new RegExp(`${title} \\$ $`), 1e6); },
    raw: (s) => p.stdin.write(s),
    /** types a command, runs it, and waits for the prompt to come back */
    async run(line, { wait = true, ms } = {}) { await t.type(line, ms); seen = ''; await t.enter(); if (wait) await t.until(new RegExp(`${title} \\$ $`), 40000); await sleep(500); },
    show: (url) => b.ev(`document.getElementById('side').src=${JSON.stringify(url)};document.getElementById('url').textContent=${JSON.stringify(url.replace(/^https?:\/\/|\/$/g, ''))}`),
    stop: () => { p.kill(); server.close(); },
  };
  await sleep(500);
  return t;
}

/** What a terminal needs to run a real Claude Code that may do these things without asking, and has nothing of the person's own: no settings, plugins, servers or memory. */
export function claude(cwd, allow, servers = '') {
  const bin = join(cwd, '../bin'), run = `PATH="${process.env.PATH}" exec claude`; mkdirSync(bin);
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\n[ "$1" = mcp ] && ${run} "$@"\n${run} --allowedTools ${allow.map((x) => `'${x}'`).join(' ')} --permission-mode acceptEdits --setting-sources project --strict-mcp-config ${servers} --model claude-opus-5-6 --max-budget-usd 6 "$@"\n`, { mode: 0o755 });
  return { ...process.env, PATH: `${bin}:${process.env.PATH}`, CLAUDECODE: '', CLAUDE_CODE_ENTRYPOINT: '' };
}
