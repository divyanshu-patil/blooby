// A coding agent makes the character: Claude Code in a small React app, with the page it is working on beside it.
// It is a real agent on your own plan: about ten minutes and a few dollars' worth of tokens each time this is filmed.
import { spawn } from 'node:child_process';
import { readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, film, sleep } from './chrome.mjs';
import { claude, terminal } from './terminal.mjs';

const ASK = 'Make a mascot for our mail app with Blooby: Pip, a small round owl with a letter tucked under one wing. Put him in the middle of the page in src/App.tsx, and keep his files beside it. He watches the pointer, hops when you click him, and a button sends him to sleep.';
const CHANGE = 'Lovely. Give him a red scarf, and make his eyes a little bigger.';

export default async function ({ cwd, out, root }) {
  // a React app that is already running, as yours would be
  for (const n of ['react', 'react-dom', 'vite', '@vitejs']) symlinkSync(join(root, 'apps/web/node_modules', n), join(cwd, 'node_modules', n));
  writeFileSync(join(cwd, 'vite.config.mjs'), "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n");
  writeFileSync(join(cwd, 'index.html'), '<!doctype html><title>my-app</title><div id="root"></div><script type="module" src="/src/main.tsx"></script>\n');
  writeFileSync(join(cwd, 'src/main.tsx'), "import { createRoot } from 'react-dom/client';\nimport App from './App';\n\ncreateRoot(document.getElementById('root')!).render(<App />);\n");
  writeFileSync(join(cwd, 'src/App.tsx'), "export default function App() {\n  return (\n    <main style={{ fontFamily: 'system-ui', textAlign: 'center', padding: 40 }}>\n      <h1>Inbox</h1>\n      <p>No mail today.</p>\n    </main>\n  );\n}\n");
  const port = '5197', vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], { cwd, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  process.on('exit', () => { try { process.kill(-vite.pid); } catch { /* gone */ } });
  await new Promise((ok, no) => { vite.stdout.on('data', (d) => /ready in/.test(d) && ok()); vite.on('exit', () => no(new Error('vite stopped'))); });

  const env = claude(cwd, ['Bash(npx blooby:*)', 'Bash(npx @divyanshu-patil/blooby:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Skill']);
  const b = await browser({ width: 1440, height: 900 }), t = await terminal(b, { cwd, cols: 84, rows: 42, side: true, env });
  await t.show(`http://127.0.0.1:${port}/`); await sleep(1500);
  await film(b, `${out}/agent`, async ({ step, skip }) => {
    step('Once per project: `init` puts Blooby’s guide where coding agents look for it.');
    await t.run('npx blooby init'); await sleep(900);
    step('Ask in plain words: who it is, where it goes, what it does when. Then [[↵ Enter]]. In an open Claude Code session you type only the sentence.');
    await t.type(`claude -p "${ASK}"`, 14); await sleep(700);
    const ran = t.enterAndWait(); await sleep(1200);
    step('It works for some minutes: it reads the guide, writes the drawing as text, looks at pictures of it, and exports. That wait is cut out here.');
    await skip(() => ran); await sleep(3500);
    if (!readdirSync(join(cwd, 'src')).some((f) => f.endsWith('.bloobypuppet'))) throw new Error(`no character was made:\n${t.text().slice(-1500)}`);
    step('He is on the page. Move the pointer, and he watches it. Click him, and he hops.');
    await b.move([900, 250], { ms: 700 }); await b.move([1290, 300], { ms: 900 }); await b.click([1075, 420], { after: 2200 });
    step('What it left in `src/`: the drawing as text, and the file made from it. Commit both.');
    await t.run('ls src'); await sleep(1500);
    step('Say what you want changed, as you would to a person. `-c` goes on with the same conversation.');
    await t.type(`claude -c -p "${CHANGE}"`, 22); await sleep(500);
    await skip(t.enterAndWait); await sleep(3800);
    step('It changed a few lines of the drawing and exported it again.');
    await b.move([950, 300], { ms: 700 }); await b.click([1075, 420], { after: 2600 });
  });
  t.stop(); b.close();
}
