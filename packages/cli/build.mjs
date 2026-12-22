// The published tool: the studio engine and this package in plain ESM for Node, no TypeScript and
// no loader. Only resvg stays outside — it is a native binary npm picks per platform.
import { build } from 'esbuild';
import { chmod, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { raw } from '@blooby/studio/raw-plugin';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const { version } = JSON.parse(await readFile(at('package.json'), 'utf8'));
await rm(at('dist'), { recursive: true, force: true });
await build({
  entryPoints: { blooby: at('src/main.ts') },
  outdir: at('dist'),
  outExtension: { '.js': '.mjs' },
  chunkNames: '[name]-[hash]',
  bundle: true, splitting: true, minify: true,
  platform: 'node', format: 'esm', target: 'node22',
  external: ['@resvg/resvg-js'],
  define: { 'process.env.NODE_ENV': '"production"', __VERSION__: JSON.stringify(version) },
  // CommonJS deps bundled into ESM still call require()
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  plugins: [raw],
});
await chmod(at('dist/blooby.mjs'), 0o755);
