import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { nextSteps } from './describe';
import { doctor, init } from './setup';

let dir = '';
const at = (name: string) => join(dir, name);
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'blooby-setup-')); });

it('says what is left to do in the app it exported into', async () => {
  await mkdir(at('app/assets'), { recursive: true });
  await writeFile(at('app/package.json'), JSON.stringify({ dependencies: { expo: '54', 'react-native': '1', 'lottie-react-native': '7' } }));
  expect(nextSteps('lottie', at('app/assets/m.json')).join()).toContain("require('./assets/m.json')");
  expect(nextSteps('lottie', at('app/assets/m.json')).join()).not.toContain('install');
  expect(nextSteps('dotlottie', at('app/assets/m.lottie'))[0]).toContain('npx expo install @lottiefiles/dotlottie-react-native');
  // ./Pip is pip.js on a disk that ignores case, so a component called like the character never loads
  await mkdir(at('site')); await writeFile(at('site/package.json'), JSON.stringify({ dependencies: { react: '19' } }));
  expect(nextSteps('puppet:web', at('site/src/pip.js'), { canvas: '1x1' }).join('\n')).toMatch(/file Pip: .*pip\.js\nimport mascot from '\.\/src\/pip\.js'/);
});

it('init installs the skill for every agent and never edits what is there', async () => {
  const repo = at('repo');
  await mkdir(repo);
  const first = await init(repo, {});
  expect(first.files.filter((f) => f.endsWith('SKILL.md')).length).toBe(2);
  expect(await readFile(join(repo, 'AGENTS.md'), 'utf8')).toContain('skills/blooby');
  expect(await init(repo, {})).toEqual({ files: [], warnings: [] });
  await writeFile(join(repo, '.claude/skills/blooby/SKILL.md'), 'mine');
  await writeFile(join(repo, 'AGENTS.md'), '# Ours');
  const again = await init(repo, {});
  expect(again.files).toEqual([]);
  expect(again.warnings.length).toBe(2);
  expect(await readFile(join(repo, 'AGENTS.md'), 'utf8')).toBe('# Ours');
  await init(repo, { force: true, agentsMd: true });
  expect(await readFile(join(repo, 'AGENTS.md'), 'utf8')).toMatch(/^# Ours\n\n## Mascots/);
  expect((await doctor(repo)).find((c) => c.name === 'skill')!.ok).toBe(true);
});
