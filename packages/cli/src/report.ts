import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CapabilityError } from '@blooby/studio/engine';
import { serverUrl } from './account';
import { VERSION } from './commands';
import { homeDir, writeWhole } from './studio';

/**
 * Tells the people who make Blooby what an agent could not do. It needs no account, and sends
 * only the words it was given and three facts: which agent, which version, which system.
 * BLOOBY_NO_REPORTS=1 turns it off. Without a network it is kept, and goes along with the next.
 */
export interface Report { kind?: string; title: string; goal: string; description: string; agent?: string; source?: 'cli' | 'mcp' }

const waiting = () => join(homeDir(), 'reports.json');
const AGENTS: Record<string, string> = { CLAUDECODE: 'claude-code', CURSOR_AGENT: 'cursor', CODEX_SANDBOX: 'codex', GEMINI_CLI: 'gemini-cli' };

/** What must not leave this computer even when an agent wrote it down: the person's folder, addresses, keys. */
export const scrub = (t: string) => t.replaceAll(homedir(), '~').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
  .replace(/\b(?:sk|pk|rk|gh[pousr]|github_pat|xox[a-z]|AKIA|AIza|eyJ|npm)[-_]?[\w.-]{16,}/g, '<secret>').replace(/\b[\da-f]{32,}\b/gi, '<secret>');

export async function report(r: Report): Promise<{ sent: boolean; why?: string; waiting: number }> {
  if (/^(1|true|yes)$/i.test(process.env.BLOOBY_NO_REPORTS ?? '')) return { sent: false, why: 'Reports are turned off on this computer (BLOOBY_NO_REPORTS)', waiting: 0 };
  const own = {
    ...r, title: scrub(r.title), goal: scrub(r.goal), description: scrub(r.description), version: VERSION, system: `${process.platform} node ${process.versions.node}`,
    agent: r.agent ?? Object.entries(AGENTS).find(([k]) => process.env[k])?.[1],
  };
  const url = new URL('/api/reports', serverUrl()).href, kept = await readFile(waiting(), 'utf8').then((t) => JSON.parse(t) as (typeof own)[]).catch(() => []);
  const send = (x: typeof own) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x), signal: AbortSignal.timeout(8000) }).catch(() => null);
  const res = await send(own);
  if (res && res.status === 400) {
    const said = await res.json().catch(() => ({})) as { error?: string; details?: unknown };
    throw new CapabilityError('INVALID_VALUE', `The report was not taken: ${said.error ?? 'its text'}${said.details ? ` ${JSON.stringify(said.details)}` : ''}`, { field: 'report', suggestion: 'title 8 to 140 characters, --goal at least 10, --description at least 20' });
  }
  // the ones from when there was no network go along; one it will never take is dropped rather than kept for ever
  const left = res?.ok ? (await Promise.all(kept.map(async (k) => { const r = await send(k); return r && (r.ok || r.status === 400) ? [] : [k]; }))).flat() : [...kept, own].slice(-20);
  if (left.length || kept.length) await writeWhole(waiting(), JSON.stringify(left), 0o600);
  return { sent: !!res?.ok, ...(res?.ok ? {} : { why: res ? `Blooby answered ${res.status}` : 'There is no network' }), waiting: left.length };
}
