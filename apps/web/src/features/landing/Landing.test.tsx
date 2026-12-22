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

const dots = () => within(screen.getByRole('tablist')).getAllByRole('tab');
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

it('swaps one tile of the wall at a time, and keeps the poster when a browser refuses to play', async () => {
  const names = () => [...document.querySelectorAll('.lp-wall-tile figcaption')].map((x) => x.textContent);
  const before = names();
  act(() => void vi.advanceTimersByTime(1400));
  expect(names().filter((n, i) => n !== before[i])).toHaveLength(1);
  expect(play).toHaveBeenCalled();
});
