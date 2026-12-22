// esbuild plugin: answers the studio's `?raw` imports with the file's text. Vite does this itself
// and apps/api/src/loaders/raw.mjs does it under tsx; every plain esbuild bundle of the engine needs it.
import { readFile } from 'node:fs/promises';

export const raw = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, async (a) => {
      const r = await b.resolve(a.path.slice(0, -4), { resolveDir: a.resolveDir, kind: a.kind });
      return { path: r.path, namespace: 'raw' };
    });
    b.onLoad({ filter: /.*/, namespace: 'raw' }, async (a) => ({ contents: await readFile(a.path, 'utf8'), loader: 'text' }));
  },
};
