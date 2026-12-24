// Films the tutorials: `node scripts/tutorials/record.mjs [name…] [--out folder]`. See README.md here.
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..'), args = process.argv.slice(2), o = args.indexOf('--out');
const out = o < 0 ? join(root, 'apps/web/public/docs') : resolve(args.splice(o, 2)[1]);
const tmp = mkdtempSync(join(tmpdir(), 'blooby-tutorial-')), films = join(root, 'apps/web/src/features/docs/films');
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const names = args.length ? args : ['cli', 'agent', 'draw', 'animate', 'rig', 'weights', 'states', 'volt-bones', 'volt-reach', 'volt-walk', 'volt-battery', 'volt-toss', 'volt-states', 'classic', 'connect', ...['studio-draw', 'studio-rig', 'studio-animate', 'studio-states', 'studio-deliver', 'weights', 'reach', 'input', 'live'].map((x) => `landing-${x}`)];
/** an empty React app with this repo's blooby in it: what a person has after `npm install -D @divyanshu-patil/blooby` */
export function app() {
  const cwd = join(mkdtempSync(join(tmp, 'app-')), 'my-app'); mkdirSync(join(cwd, 'src'), { recursive: true }); mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'my-app', private: true, dependencies: { react: '^19.2.0' }, devDependencies: { '@divyanshu-patil/blooby': '^0.1.1' } }, null, 2));
  writeFileSync(join(cwd, 'src/App.tsx'), 'export default function App() {\n  return <main />;\n}\n');
  mkdirSync(join(cwd, 'node_modules/@divyanshu-patil'));
  symlinkSync(join(root, 'packages/cli'), join(cwd, 'node_modules/@divyanshu-patil/blooby')); symlinkSync('../@divyanshu-patil/blooby/dist/blooby.mjs', join(cwd, 'node_modules/.bin/blooby'));
  return cwd;
}
process.env.BLOOBY_HOME = join(tmp, 'home'); process.env.BLOOBY_NO_REPORTS = '1';
for (const name of names) {
  console.log(`\n${name}`);
  const max = name === 'agent' ? 20 : 6, late = setTimeout(() => { console.error(`${name} took more than ${max} minutes`); process.exit(1); }, max * 60_000);
  const [set, part] = /^(volt|landing)-(.+)/.exec(name)?.slice(1) ?? [name], film = await import(`./${set}.mjs`);
  if (set === 'landing') { const to = o < 0 ? join(root, 'apps/web/public/landing') : out; await film.make(part)({ out: to, root }); rmSync(join(to, `${part}.json`)); clearTimeout(late); continue; }
  await (part ? film[part] : film.default)({ cwd: app(), out, root });
  clearTimeout(late);
  // the page reads the steps at build time, the film from the server
  if (o < 0 && existsSync(join(out, `${name}.json`))) { mkdirSync(films, { recursive: true }); renameSync(join(out, `${name}.json`), join(films, `${name}.json`)); }
}
process.exit(0);
