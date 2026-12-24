import { execFile, execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { capabilities, DRAW_WELL } from '@blooby/studio/engine';
import { expect, it } from 'vitest';

const sh = promisify(execFile);
const skill = join(import.meta.dirname, '../skill/blooby');

it('every command block in the skill runs as it is written, on the built package', async () => {
  execFileSync(process.execPath, [join(import.meta.dirname, '../build.mjs')]);
  await Promise.all((await readdir(join(skill, 'references'))).map(async (file) => {
    const blocks = [...(await readFile(join(skill, 'references', file), 'utf8')).matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
    if (!blocks.length) return;
    const cwd = await mkdtemp(join(tmpdir(), 'blooby-skill-'));
    // `npx @divyanshu-patil/blooby` is this build, and nothing else is on offer
    const npx = `npx() { shift; "${process.execPath}" "${join(import.meta.dirname, '../dist/blooby.mjs')}" "$@"; }\n`;
    await expect(sh('sh', ['-e', '-c', npx + blocks.join('\n')], { cwd }), file).resolves.toBeTruthy();
  }));
}, 90_000);

it('says the same about drawing here and over MCP', async () => {
  expect(await readFile(join(skill, 'references/characters.md'), 'utf8')).toContain(DRAW_WELL);
});

/** The reference is written from the registry: `npx vitest run src/skill.test.ts -u` */
it('the capability reference is what the engine has', async () => {
  const groups = new Map<string, string[]>();
  for (const c of capabilities().filter((x) => x.kind !== 'server')) {
    const s = c.inputSchema as { properties?: Record<string, unknown>; required?: string[] };
    const args = Object.keys(s.properties ?? {}).filter((k) => !['requestId', 'dryRun', 'expectedRevision'].includes(k)).map((k) => (s.required?.includes(k) ? k : `${k}?`)).join(', ');
    const about = (c.description.split('\n').find((l) => l.trim()) ?? '').trim();
    groups.set(c.category, [...(groups.get(c.category) ?? []), `- \`${c.id}\`${args ? ` { ${args} }` : ''} — ${about.length > 120 ? `${about.slice(0, 119)}…` : about}`]);
  }
  const text = `# Every capability\n\nWritten from the engine; do not edit. Run one with \`npx @divyanshu-patil/blooby call <file> <name> '<json>'\`; \`npx @divyanshu-patil/blooby help <name>\` prints its arguments in full. Names starting with \`editor_\` are the editor's own buttons: prefer the others.\n${[...groups].map(([k, rows]) => `\n## ${k}\n\n${rows.join('\n')}\n`).join('')}`;
  await expect(text).toMatchFileSnapshot(join(skill, 'references/capabilities.md'));
});
