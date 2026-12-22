#!/usr/bin/env node
/**
 * `blooby` — one process per command. Results go to stdout, everything else to stderr, and
 * the exit code is 0 only when the thing asked for was done.
 */
// the engine logs upgrades with console.info, which is stdout: a stray line there breaks --json and MCP
console.log = console.info = console.warn = console.error;
// Node 25+ warns when a page's localStorage is touched without a file for it; the store copes without
Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });

const { run } = await import('./commands');
const { code, stdout, stderr, stay } = await run(process.argv.slice(2));
if (stderr) process.stderr.write(stderr);
const done = () => { if (!stay) process.exit(code); };
if (stdout) process.stdout.write(stdout, done); else done();

export {};
