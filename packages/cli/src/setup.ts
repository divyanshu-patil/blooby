import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homeDir, writeWhole } from './studio';

/** `blooby init` puts the skill where coding agents look; `blooby doctor` says what is missing. */

// dist/ and src/ both sit beside skill/
const SKILL = fileURLToPath(new URL('../skill/blooby', import.meta.url));

/**
 * Where each agent reads a repo's skills from, checked in their docs in December 2026:
 * .agents/skills is Codex, Cursor and most others; .claude/skills is Claude Code.
 */
const HOMES = ['.agents/skills/blooby', '.claude/skills/blooby'];

const POINTER = '## Mascots and animation\n\nThis repo uses Blooby for mascots, animated characters and Lottie files. Read `.agents/skills/blooby/SKILL.md` before making or changing one, and before hand-coding a face or eyes. `npx @divyanshu-patil/blooby --help` lists the commands.\n';

export const MCP_LINES = [
  'Claude Code:  claude mcp add blooby -- npx -y @divyanshu-patil/blooby mcp',
  'Codex:        codex mcp add blooby -- npx -y @divyanshu-patil/blooby mcp',
  'Cursor:       .cursor/mcp.json  { "mcpServers": { "blooby": { "command": "npx", "args": ["-y", "@divyanshu-patil/blooby", "mcp"] } } }',
];

async function filesUnder(dir: string): Promise<string[]> {
  return (await readdir(dir, { withFileTypes: true, recursive: true })).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)));
}

export async function init(repo: string, o: { force?: boolean; agentsMd?: boolean }) {
  const files: string[] = [], warnings: string[] = [];
  for (const home of HOMES) {
    for (const name of await filesUnder(SKILL)) {
      const to = join(repo, home, name), next = await readFile(join(SKILL, name), 'utf8');
      const old = await readFile(to, 'utf8').catch(() => null);
      if (old === next) continue;
      if (old !== null && !o.force) { warnings.push(`${to} is different from this version's, so it was left alone. --force replaces it.`); continue; }
      await writeWhole(to, next);
      files.push(to);
    }
  }
  const agents = join(repo, 'AGENTS.md');
  const old = await readFile(agents, 'utf8').catch(() => null);
  if (old === null) { await writeWhole(agents, POINTER); files.push(agents); }
  else if (!old.includes('skills/blooby')) {
    if (o.agentsMd) { await appendFile(agents, `${old.endsWith('\n') ? '' : '\n'}\n${POINTER}`); files.push(agents); }
    else warnings.push(`${agents} already exists, so it was left alone. --agents-md adds a short pointer to the skill for agents that do not read skills.`);
  }
  return { files, warnings };
}

export function ffmpegVersion(): string | null {
  try { return /version (\S+)/.exec(execFileSync('ffmpeg', ['-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))?.[1] ?? 'found'; } catch { return null; }
}
export const FFMPEG_HINT = process.platform === 'darwin' ? 'brew install ffmpeg' : process.platform === 'win32' ? 'winget install ffmpeg' : 'apt install ffmpeg, or your package manager\'s own';

export interface Check { name: string; ok: boolean; detail: string; required: boolean }

export async function doctor(repo: string): Promise<Check[]> {
  const major = Number(process.versions.node.split('.')[0]);
  let drawing = 'ready', draws = true;
  try { const { Resvg } = createRequire(import.meta.url)('@resvg/resvg-js'); new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>').render(); } catch (e) { draws = false; drawing = `@resvg/resvg-js does not load: ${(e as Error).message}. Reinstall blooby on this computer.`; }
  const ffmpeg = ffmpegVersion();
  const fonts = await readdir(join(homeDir(), 'fonts')).catch(() => []);
  const skill = HOMES.filter((h) => existsSync(join(repo, h, 'SKILL.md')));
  return [
    { name: 'node', ok: major >= 22, required: true, detail: `${process.versions.node}${major >= 22 ? '' : ' — 22 or later is needed'}` },
    { name: 'images', ok: draws, required: true, detail: drawing },
    { name: 'video', ok: !!ffmpeg, required: false, detail: ffmpeg ? `ffmpeg ${ffmpeg}` : `no ffmpeg — mp4, webm and gif need it: ${FFMPEG_HINT}` },
    { name: 'fonts', ok: true, required: false, detail: `${fonts.length} cached in ${dirname(join(homeDir(), 'fonts', 'x'))}; others are fetched the first time a text layer uses them` },
    { name: 'skill', ok: skill.length > 0, required: false, detail: skill.length ? skill.join(', ') : 'not in this folder — blooby init' },
  ];
}
