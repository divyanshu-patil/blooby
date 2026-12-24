import { expect, it, vi } from 'vitest';

// a face whose every letter is a square, and which has no ☃
const face = { unitsPerEm: 1000, ascender: 800, descender: -200, advance: () => 500, kern: () => 0, outline: (c: string) => (c === '☃' ? null : c === ' ' ? '' : 'M0 0h1v1Z') };
vi.mock('@blooby/studio/engine', async (orig) => ({ ...(await orig<object>()), loadFont: async () => true, fontData: () => face }));
const { defaultProject } = await import('@blooby/studio/engine');
const { ogService } = await import('./og.service.js');

/** The server in the cloud has no fonts: live text on a card is drawn there as nothing. */
it('writes a card in outlines, so it needs no font on the machine', () => {
  const svg = ogService.projectSvg(defaultProject(), 'My mascot', 'Made with blooby');
  expect(svg).not.toContain('<text');
  expect(svg.split('M0 0h1v1Z').length - 1).toBe('bloobyMymascotMadewithblooby'.length);
});

it('leaves a letter the face does not have to the machine', () => {
  expect(ogService.projectSvg(defaultProject(), 'Snow ☃', 'x')).toContain('>Snow ☃</text>');
});

it('shows the character of a puppet project, not the round mascot', () => {
  const svg = ogService.projectSvg({ ...defaultProject(), puppet: 'puppet Pico 300x200\nbody ellipse 100 fill=#12ab34' }, 'Pico', 'x');
  expect(svg).toContain('rgb(18,171,52)');
  expect(svg).toContain('viewBox="0 0 300 200"');
});
