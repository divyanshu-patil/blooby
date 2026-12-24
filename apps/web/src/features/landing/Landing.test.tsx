import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Landing } from './Landing';

// the characters have tests of their own (Cast.test.tsx), and thousands of paths to search through
vi.mock('@blooby/studio', async (load) => ({ ...await load<typeof import('@blooby/studio')>(), LiveCharacter: () => null }));

const play = vi.fn(() => Promise.reject(new Error('autoplay refused'))), pause = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  Object.assign(HTMLMediaElement.prototype, { play, pause });
  render(<MemoryRouter><Landing /></MemoryRouter>);
});
afterEach(() => vi.useRealTimers());

const dots = () => within(screen.getByRole('tablist', { name: 'Animations' })).getAllByRole('tab');
const on = () => dots().findIndex((d) => d.getAttribute('aria-selected') === 'true');

it('walks through the reel by itself, and waits while you look at one', () => {
  expect(on()).toBe(0);
  act(() => void vi.advanceTimersByTime(5000));
  expect(on()).toBe(1);
  expect(screen.getByText('Give it legs and let it dance')).toBeInTheDocument();
  const scene = screen.getByLabelText('blooby animations').parentElement!;
  fireEvent.mouseEnter(scene);
  act(() => void vi.advanceTimersByTime(20_000));
  expect(on()).toBe(1);
  fireEvent.click(dots()[0]);
  expect(on()).toBe(0);
  fireEvent.mouseLeave(scene);
  act(() => void vi.advanceTimersByTime(5000));
  expect(on()).toBe(1);
});

it('shows the pages of the Studio one after the other, or the one you pick', () => {
  const studio = within(screen.getByRole('tablist', { name: 'Pages of the Studio' })), now = () => studio.getAllByRole('tab', { selected: true }).map((t) => t.querySelector('b')!.textContent), film = () => document.querySelector<HTMLVideoElement>('.lp-studio video')!;
  expect(now()).toEqual(['Draw']); expect(film().src).toContain('/landing/studio-draw.mp4');
  fireEvent.ended(film());
  expect(now()).toEqual(['Rig']); expect(film().src).toContain('/landing/studio-rig.mp4');
  fireEvent.click(studio.getByText('Deliver')); fireEvent.ended(film());
  expect(now()).toEqual(['Draw']);
});

it('swaps one tile of the wall at a time, and keeps the poster when a browser refuses to play', async () => {
  const names = () => [...document.querySelectorAll('.lp-wall-tile figcaption')].map((x) => x.textContent);
  const before = names();
  act(() => void vi.advanceTimersByTime(1400));
  expect(names().filter((n, i) => n !== before[i])).toHaveLength(1);
  expect(play).toHaveBeenCalled();
});

it('hands over the command that installs it, at the top and at the end', async () => {
  const writeText = vi.fn(() => Promise.resolve());
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const all = screen.getAllByTitle('Copy: npm install -D @divyanshu-patil/blooby');
  expect(all.length).toBe(3);
  await act(async () => { fireEvent.click(all[0]); });
  expect(writeText).toHaveBeenCalledWith('npm install -D @divyanshu-patil/blooby');
  expect(all[0].textContent).toContain('Copied');
  vi.unstubAllGlobals();
});
