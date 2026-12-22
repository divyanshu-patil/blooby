import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(cleanup);

/**
 * jsdom implements none of these, and they are called on mount — matchMedia for the
 * reduced-motion check, ResizeObserver for every panel that measures itself, and
 * IntersectionObserver for what rests while it is scrolled away. Here everything is on screen.
 */
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false, media: query, onchange: null,
  addListener: () => {}, removeListener: () => {},
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
}));
vi.stubGlobal('ResizeObserver', class {
  observe() {} unobserve() {} disconnect() {}
});
vi.stubGlobal('IntersectionObserver', class {
  constructor(private seen: (e: object[]) => void) {}
  observe(target: Element) { this.seen([{ target, isIntersecting: true }]); }
  unobserve() {} disconnect() {}
});
// jsdom has the media element but not the playing
Object.assign(HTMLMediaElement.prototype, { play: () => Promise.resolve(), pause: () => {} });
