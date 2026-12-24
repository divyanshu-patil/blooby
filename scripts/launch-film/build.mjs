import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const here = new URL('.', import.meta.url).pathname, repo = join(here, '../..'), { build } = createRequire(`${repo}/packages/cli/package.json`)('esbuild'), { raw } = await import(`${repo}/packages/studio/raw-plugin.mjs`);
const viaAlias = { name: 'alias', setup(b) { b.onResolve({ filter: /^(studio|fonts)\// }, (a) => a.path.endsWith('?raw') ? null : b.resolve(a.path.replace(/^studio\//, './').replace(/^fonts\//, './'), { kind: a.kind, resolveDir: a.path.startsWith('studio/') ? `${repo}/packages/studio/src` : `${homedir()}/.blooby/fonts` })); } };
const name = process.env.FILM ?? 'film';
mkdirSync(`${here}out`, { recursive: true });
await build({ entryPoints: [`${here}${name}.ts`], outfile: `${here}out/${name}.js`, bundle: true, format: 'iife', platform: 'browser', target: 'chrome120', loader: { '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'text' }, define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, plugins: [viaAlias, raw], logLevel: 'warning' });
writeFileSync(`${here}out/${name}.html`, `<!doctype html><meta charset="utf-8"><body><script src="${name}.js"></script>`);
