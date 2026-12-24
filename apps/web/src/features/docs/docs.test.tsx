import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { docsFiles } from '../../../vite.docs';
import { Docs } from './Docs';
import { slug } from './markdown';
import { DOCS } from './pages';

Element.prototype.scrollTo = () => {}; // jsdom has none
const repo = join(import.meta.dirname, '../../../../../'), read = (path: string) => readFileSync(repo + path, 'utf8');
const page = (id: string) => read(`apps/web/src/features/docs/pages/${id}.md`);
const open = (id: string) => render(<MemoryRouter initialEntries={[`/docs/${id}`]}><Routes><Route path="/docs/:page" element={<Docs />} /></Routes></MemoryRouter>);
const headings = (id: string) => page(id).replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => /^#+ /.test(l)).map((l) => slug(l.replace(/^#+ /, '')));

describe.each(DOCS)('$id', ({ id, title, film }) => {
  it('opens, and leaves no markdown behind', () => {
    const { container } = open(id);
    expect(screen.queryByText('There is no such page')).toBeNull();
    expect(container.querySelector('article h1')).not.toBeNull();
    const words = container.querySelector('article')!.cloneNode(true) as HTMLElement;
    for (const x of words.querySelectorAll('code, pre, kbd')) x.remove();
    expect(words.textContent).not.toMatch(/\*\*|\]\(|\[\[|```/);
    expect(document.title).toContain(title);
  });

  it('links to pages and headings that are there', () => {
    for (const [, to, , at] of page(id).matchAll(/\]\(\/docs\/([\w-]+)(#([^)]*))?\)/g)) {
      expect(DOCS.map((d) => d.id), `${id} links to ${to}`).toContain(to);
      if (at) expect(headings(to), `${id} links to ${to}#${at}`).toContain(at);
    }
  });

  it('only names commands that exist', () => {
    const commands = read('packages/cli/src/commands.ts');
    for (const [, name] of page(id).matchAll(/npx (?:-y )?(?:@divyanshu-patil\/)?blooby(?:@latest)? ([a-z]+)/g)) expect(commands, `${id}: blooby ${name}`).toMatch(new RegExp(`async ${name}\\(|^  ${name}: `, 'm'));
  });

  // the native player is a component, and that page is about it
  if (id !== 'native') it('shows code people can use: the component exports are put away', () => expect(page(id)).not.toMatch(/\.fire\(|from 'react|<[A-Z]\w+ [^>]*\/>/));

  if (film) it('has its film, with steps in order', () => {
    for (const x of ['mp4', 'jpg']) expect(existsSync(`${repo}apps/web/public/docs/${film}.${x}`), `${film}.${x}`).toBe(true);
    const { seconds, steps } = JSON.parse(read(`apps/web/src/features/docs/films/${film}.json`)) as { seconds: number; steps: { t: number; text: string }[] };
    expect(steps.map((s) => s.t)).toEqual(steps.map((s) => s.t).sort((a, b) => a - b));
    expect(steps.at(-1)!.t).toBeLessThan(seconds);
    expect(page(id)).toContain('[[film]]');
  });
});

it('finds a word on any page', async () => {
  open('start');
  await userEvent.type(screen.getByRole('searchbox'), 'worklet nobody wrote');
  expect(screen.getByRole('heading', { name: /Nothing about/ })).toBeInTheDocument();
  await userEvent.clear(screen.getByRole('searchbox'));
  await userEvent.type(screen.getByRole('searchbox'), 'claude mcp add');
  expect(screen.getByRole('status')).toHaveTextContent('MCP');
});

it('says what the MCP limits really are', () => {
  const [renders, exports, calls] = [...read('apps/api/src/services/mcp/server.ts').matchAll(/^ {2}\{ re: .*? max: (\d+)/gm)].map((m) => m[1]);
  expect(page('help')).toContain(`${calls} calls, ${renders} pictures and ${exports} exports a minute`);
  expect(page('mcp')).toContain(`${calls} calls, ${renders} pictures, ${exports} exports`);
});

it('gives coding agents the same pages as text', () => {
  const files = docsFiles();
  for (const { id } of DOCS) {
    expect(files['llms.txt']).toContain(`/docs/${id}.md`);
    expect(files[`docs/${id}.md`]).not.toMatch(/\[\[(film|cards)/);
  }
});
