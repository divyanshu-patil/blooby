import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { DOCS } from './src/features/docs/pages.ts';

const SITE = 'https://blooby-editor.vercel.app', dir = join(import.meta.dirname, 'src/features/docs/');

/** The same pages for coding agents, as they are written: /docs/cli.md and the rest, and /llms.txt to find them. */
export function docsFiles(): Record<string, string> {
  const files: Record<string, string> = {}, films = new Set(readdirSync(`${dir}pages`));
  for (const d of DOCS) {
    if (!films.has(`${d.id}.md`)) continue;
    let text = readFileSync(`${dir}pages/${d.id}.md`, 'utf8');
    if (d.film) { try { const { steps } = JSON.parse(readFileSync(`${dir}films/${d.film}.json`, 'utf8')) as { steps: { text: string }[] }; text = text.replace('[[film]]', steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n')); } catch { continue; } }
    files[`docs/${d.id}.md`] = text.replace('[[cards]]', DOCS.filter((x) => x.film).map((x) => `- [${x.title}](/docs/${x.id}): ${x.about}`).join('\n')).replace(/\[\[(.+?)\]\](?!\])/g, '$1').replace(/\]\(\/docs\/([\w-]+)(#[^)]*)?\)/g, `](${SITE}/docs/$1.md$2)`);
  }
  files['llms.txt'] = `# Blooby

> Animated characters for apps, made as text: \`npx @divyanshu-patil/blooby\`. A character is one short .bloobypuppet file that exports to React, React Native, plain JavaScript, Lottie or video. No account needed.

For a coding agent the skill is shorter than these pages: \`npx skills add divyanshu-patil/blooby\`, or \`npx @divyanshu-patil/blooby init\` in the project. Then: \`npx blooby new x.bloobypuppet --from buddy\`, change the text, \`npx blooby look x.bloobypuppet\`, \`npx blooby export x.bloobypuppet --format live -o src/\`.

## Docs

${DOCS.filter((d) => files[`docs/${d.id}.md`]).map((d) => `- [${d.title}](${SITE}/docs/${d.id}.md): ${d.about}`).join('\n')}
`;
  return files;
}

export const docs = (): Plugin => ({
  name: 'blooby-docs',
  generateBundle() { for (const [fileName, source] of Object.entries(docsFiles())) this.emitFile({ type: 'asset', fileName, source }); },
  configureServer(server) {
    server.middlewares.use((req, res, next) => { const text = docsFiles()[(req.url ?? '').slice(1).split('?')[0]]; if (!text) return next(); res.setHeader('content-type', 'text/plain; charset=utf-8'); res.end(text); });
  },
});
