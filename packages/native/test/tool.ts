import { execFileSync, execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { CHARACTERS } from '../../studio/src/puppet/characters';
import { toBinary } from '../../studio/src/puppet/binary';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';

export const root = join(import.meta.dirname, '..');
const out = join(tmpdir(), 'blooby-native-test');
const run = promisify(execFile);
const sources = () => readdirSync(join(root, 'cpp')).filter((f) => f.endsWith('.cpp')).map((f) => join(root, 'cpp', f));
const time = (path: string) => (existsSync(path) ? statSync(path).mtimeMs : 0);
const headers = () => Math.max(...['cpp', 'test'].flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith('.hpp')).map((f) => time(join(root, d, f)))));

/** The C++ as a command (`test/tool.cpp`). `checked`: with the address and undefined-behaviour sanitizers. `test/setup.ts` builds them, once, before the tests that use them. */
export async function tool(checked = false): Promise<string> { return join(out, checked ? 'tool-checked' : 'tool'); }

/** Only what has changed, side by side */
export async function build(checked: boolean): Promise<void> {
  mkdirSync(out, { recursive: true });
  const cxx = process.env.CXX ?? 'c++', to = await tool(checked), shared = headers();
  const how = ['-std=c++20', '-ffp-contract=off', ...(checked ? ['-O1', '-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all'] : ['-O2']), '-Wall', '-Wextra'];
  const made = await Promise.all([join(root, 'test/tool.cpp'), ...sources()].map(async (from) => {
    const o = `${to}-${basename(from)}.o`, fresh = time(o) > Math.max(shared, time(from));
    if (!fresh) await run(cxx, [...how, '-c', from, '-o', o]);
    return { o, fresh };
  }));
  if (made.some((m) => !m.fresh) || !existsSync(to)) await run(cxx, [...how, ...made.map((m) => m.o), '-lz', '-o', to]);
}

export const docs = Object.fromEntries(CHARACTERS.map((c) => [c.id, compile(parse(c.text).puppet)]));
export async function file(name: string, doc: Parameters<typeof toBinary>[0]): Promise<string> { mkdirSync(out, { recursive: true }); const to = join(out, `${name}.blooby`); writeFileSync(to, await toBinary(doc)); return to; }
/** Runs a script of lines, and gives back what each line that answers said */
export const play = (tool: string, file: string, script: string[]): unknown[] => execFileSync(tool, ['play', file], { input: `${script.join('\n')}\n`, maxBuffer: 1 << 30, encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => (l.startsWith('<svg') ? l : JSON.parse(l)));
export const read = (path: string) => readFileSync(join(root, path), 'utf8');
