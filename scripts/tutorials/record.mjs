// Films the tutorials: `node scripts/tutorials/record.mjs [name…] [--out folder]`. See README.md here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..'), args = process.argv.slice(2), o = args.indexOf('--out');
const out = o < 0 ? join(root, 'apps/web/public/docs') : resolve(args.splice(o, 2)[1]);
const names = args.length ? args : ['cli', 'agent', 'draw', 'animate', 'states', 'classic', 'connect'];
/** an empty React app with this repo's blooby in it: what a person has after `npm install -D @divyanshu-patil/blooby` */
export function app() {
  const cwd = join(mkdtempSync(join(tmpdir(), 'blooby-tutorial-')), 'my-app'); mkdirSync(join(cwd, 'src'), { recursive: true }); mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'my-app', private: true, dependencies: { react: '^19.2.0' } }, null, 2));
  writeFileSync(join(cwd, 'src/App.tsx'), 'export default function App() {\n  return <main />;\n}\n');
  execFileSync('ln', ['-s', join(root, 'packages/cli/dist/blooby.mjs'), join(cwd, 'node_modules/.bin/blooby')]);
  return cwd;
}
process.env.BLOOBY_HOME = mkdtempSync(join(tmpdir(), 'blooby-home-')); process.env.BLOOBY_NO_REPORTS = '1';
for (const name of names) { console.log(`\n${name}`); await (await import(`./${name}.mjs`)).default({ cwd: app(), out, root }); }
process.exit(0);
