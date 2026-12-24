import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Mounted } from '@blooby/studio';
import { Landing } from './Landing';
import { Answers, Crowd, Pocket, Scenes, type Place } from './Cast';
import { Ride } from './Ride';

/** Everything the page told a character, as `Dex drop=true`. The character itself is the real one. */
const said: string[] = [];
vi.mock('@blooby/studio', async (load) => {
  const real = await load<typeof import('@blooby/studio')>();
  const LiveCharacter = (p: Parameters<typeof real.LiveCharacter>[0]) => <real.LiveCharacter {...p} onReady={(m: Mounted) => {
    const set = m.set; m.set = (name, value = true) => { said.push(`${m.doc.n} ${name}=${value}`); return set(name, value); };
    p.onReady?.(m);
  }} />;
  return { ...real, LiveCharacter };
});

const { fetch } = globalThis;
beforeEach(() => { said.length = 0; globalThis.fetch = vi.fn(() => Promise.reject(new Error('offline'))); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); });
const { matchMedia, IntersectionObserver } = globalThis;
afterEach(() => { vi.useRealTimers(); Object.assign(globalThis, { matchMedia, IntersectionObserver, fetch }); });
const later = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
/** what they were told since the last time of asking */
const heard = () => said.splice(0);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const less = () => { globalThis.matchMedia = (() => ({ matches: true })) as never; };

const TWO: Place[] = [{ id: 'volt', x: 200, y: 0, h: 300, z: 1 }, { id: 'juno', x: 600, y: 90, h: 300, back: true }];

it('a crowd takes turns, goes back to walking after a full battery, and answers a click', () => {
  const { container } = render(<Crowd places={TWO} label="Two of them" every={1000} />);
  heard();
  later(1000);
  expect(heard()).toEqual(['Volt progress=100']);
  later(5200);
  expect(heard()).toContain('Volt progress=12');
  const juno = container.querySelectorAll('.lp-crowd-one')[1];
  heard(); fireEvent.click(juno); fireEvent.click(juno);
  expect(new Set(heard()).size).toBe(2);            // not the same thing twice
});

it('everybody cheers when there is reason to, and nobody moves by themselves for someone who asked for less motion', () => {
  less();
  const { rerender } = render(<Crowd places={TWO} label="Two of them" />);
  heard(); later(20_000);
  expect(heard()).toEqual([]);
  rerender(<Crowd places={TWO} label="Two of them" cheer />);
  later(500);
  expect(heard()).toEqual(['Volt progress=100', 'Juno cheer=true']);
});

it('waits for the ones who are not on screen yet', () => {
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} } as never;
  const { container } = render(<><Crowd places={TWO} label="Two of them" cheer /><Scenes /></>);
  later(3000);
  expect(container.querySelector('svg')).toBeNull();
  expect(heard()).toEqual([]);
});

it('Hoot covers its eyes for a password, unless it is shown, and minds how long it is', () => {
  render(<Answers />);
  const word = screen.getByLabelText('Password'), code = () => document.querySelector('.lp-code')!.textContent;
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@' } });
  expect(heard()).toContain('Hoot look=0.49,0.3');
  fireEvent.focus(word);
  expect(code()).toBe("hoot.set('cover', true)");
  fireEvent.click(screen.getByLabelText('Show password'));
  expect(code()).toBe("hoot.set('cover', false)");
  fireEvent.change(word, { target: { value: 'abc' } });
  heard(); press('Sign in');
  expect(heard()).toContain('Hoot nope=true');
  expect(screen.getByRole('status')).toHaveTextContent('Too short');
  fireEvent.change(word, { target: { value: 'abcdef' } });
  press('Sign in');
  expect(heard()).toContain('Hoot joy=true');
  expect(screen.getByRole('status')).toHaveTextContent('Welcome back');
  fireEvent.blur(word);
});

it('asks for the typeface of the words on the coin, or they stay blocks', () => {
  render(<Answers />);
  expect(vi.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url)).join()).toContain('baloo-2');
});

it('every control sets the input its line of code names', () => {
  render(<Answers />);
  const codes = () => [...document.querySelectorAll('.lp-code')].map((c) => c.textContent);
  fireEvent.change(screen.getByLabelText(/Battery/), { target: { value: '100' } });
  fireEvent.change(screen.getByLabelText(/Rating/), { target: { value: '2' } });
  press('cross'); press('Unlock'); press('Flip it'); press('Gasp');
  expect(heard()).toEqual(expect.arrayContaining(['Volt progress=100', 'Otis mood=2', 'Bram mood=cross', 'Pip locked=false', 'Streak flip=true', 'Juno wow=true']));
  expect(codes()).toEqual(expect.arrayContaining(["volt.set('progress', 100)", "otis.set('mood', 2)", "bram.set('mood', 'cross')", "pip.set('locked', false)", "streak.set('flip')", "juno.set('wow')"]));
  press('none');
  expect(codes().at(-1)).toBe("juno.set('hat', 'none')");
  fireEvent.click(screen.getByLabelText('Glasses'));
  expect(codes().at(-1)).toBe("juno.set('glasses', false)");
  press('Lock again');
  expect(heard()).toEqual(expect.arrayContaining(['Juno hat=none', 'Juno glasses=false', 'Pip locked=true']));
});

it('each scene plays once by itself, one after another, and again when asked', () => {
  render(<Scenes />);
  heard(); later(6000);
  expect(heard()).toEqual(['Dex drop=true', 'Mika trick=true', 'Suki slurp=true']);
  press('Do the trick');
  expect(heard()).toEqual(['Mika trick=true']);
});

it('Stilt minds his slider, shows as many bones as the page says he has, and his film plays only while it is open', () => {
  const dialog = HTMLDialogElement.prototype; dialog.showModal = function () { this.open = true; }; dialog.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
  const frames = new Map<number, FrameRequestCallback>(); let n = 0;
  vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => { frames.set(++n, step); return n; }); vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const { container } = render(<MemoryRouter><Ride /></MemoryRouter>);
  expect(heard()).toContain('Stilt progress=42');
  fireEvent.change(screen.getByLabelText(/Progress/), { target: { value: '100' } });
  expect(heard()).toContain('Stilt progress=100');
  expect(container.querySelector('.lp-code')!.textContent).toBe("stilt.set('progress', 100)");
  press('Show his bones');
  act(() => { for (const [n, step] of [...frames]) { frames.delete(n); step(performance.now()); } });
  expect(container.querySelectorAll('.lp-ride-him polygon')).toHaveLength(11);
  expect(screen.getByText(/Stilt has eleven bones/)).toBeInTheDocument();
  press('Hide his bones');
  expect(container.querySelector('.lp-ride-him polygon')).toBeNull();
  const film = () => container.querySelector('video');
  expect(film()).toBeNull();
  fireEvent.click(screen.getByTitle(/in two minutes, with sound/)); expect(film()!.getAttribute('src')).toBe('/docs/stilt.mp4');
  fireEvent.click(film()!); expect(film()).not.toBeNull();
  fireEvent.click(screen.getByTitle('Close the film')); expect(film()).toBeNull();
  fireEvent.click(screen.getByTitle(/in two minutes, with sound/)); fireEvent.click(container.querySelector('dialog')!); expect(film()).toBeNull();
  vi.unstubAllGlobals();
});

it('the ones at the bottom of the page cheer while you reach for the button', () => {
  render(<MemoryRouter><Landing /></MemoryRouter>);
  expect(document.querySelector('.lp-wordmark svg')).toBeTruthy();
  const last = screen.getAllByRole('link', { name: 'Start for free' }).at(-1)!;
  heard(); fireEvent.mouseEnter(last); later(600);
  expect(heard()).toEqual(expect.arrayContaining(['Lotl poke=true', 'Hoot joy=true', 'Juno cheer=true']));
  fireEvent.mouseLeave(last); fireEvent.focus(last); fireEvent.blur(last);
});

it('the phone app wakes Pip when the day is done, and its code says the same', () => {
  const { container } = render(<Pocket />), code = () => container.querySelector('pre')!.textContent!;
  expect(code()).toContain('progress: 1 / 3'); expect(code()).toContain('locked: true');
  fireEvent.click(screen.getByLabelText('Walk outside')); heard();
  fireEvent.click(screen.getByLabelText('Ten pages'));
  expect(heard()).toContain('Pip locked=false');
  expect(code()).toContain('progress: 3 / 3'); expect(code()).toContain('locked: false');
  expect(screen.getByRole('status')).toHaveTextContent('Pip is yours');
});
