import { execFileSync, execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CHARACTERS } from '../../studio/src/puppet/characters';
import { toBinary } from '../../studio/src/puppet/binary';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';

export const root = join(import.meta.dirname, '..');
const out = join(tmpdir(), 'blooby-native-test');
const run = promisify(execFile);
const sources = () => readdirSync(join(root, 'cpp')).filter((f) => f.endsWith('.cpp')).map((f) => join(root, 'cpp', f));
const newest = () => Math.max(...['cpp', 'test'].flatMap((d) => readdirSync(join(root, d)).filter((f) => /pp$/.test(f)).map((f) => statSync(join(root, d, f)).mtimeMs)));

/** The C++ as a command (`test/tool.cpp`), built when it has changed. `checked`: with the address and undefined-behaviour sanitizers. */
export async function tool(checked = false): Promise<string> {
  mkdirSync(out, { recursive: true });
  const to = join(out, checked ? 'tool-checked' : 'tool');
  if (!existsSync(to) || statSync(to).mtimeMs < newest()) await run(process.env.CXX ?? 'c++', ['-std=c++20', '-ffp-contract=off', ...(checked ? ['-O1', '-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all'] : ['-O2']), '-Wall', '-Wextra', join(root, 'test/tool.cpp'), ...sources(), '-lz', '-o', to]);
  return to;
}

export const docs = Object.fromEntries(CHARACTERS.map((c) => [c.id, compile(parse(c.text).puppet)]));
export async function file(name: string, doc: Parameters<typeof toBinary>[0]): Promise<string> { mkdirSync(out, { recursive: true }); const to = join(out, `${name}.blooby`); writeFileSync(to, await toBinary(doc)); return to; }
/** Runs a script of lines, and gives back what each line that answers said */
export const play = (tool: string, file: string, script: string[]): unknown[] => execFileSync(tool, ['play', file], { input: `${script.join('\n')}\n`, maxBuffer: 1 << 30, encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => (l.startsWith('<svg') ? l : JSON.parse(l)));
export const read = (path: string) => readFileSync(join(root, path), 'utf8');
