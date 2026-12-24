import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compOf } from '../core/comp';
import { sceneAt, type SceneItem, type Viewport } from '../core/scene';
import { Shapes } from '../ui/Mascot';
import type { Project } from '../core/types';
import { film } from '../puppet/frames';

/**
 * Frames as SVG, with no browser in sight — the raster exporter, the smoke test and the
 * MCP server's renders all start here. Same <Shapes> the stage draws: one renderer, so an
 * export or an agent's screenshot can't drift from what a person sees.
 */

/** The part of the composition to draw: a window onto it, in composition px. */
export interface FrameWindow { x: number; y: number; width: number; height: number }

export function sceneToSvg(scene: SceneItem[], background: string | null, view: Viewport, window?: FrameWindow): string {
  const body = renderToStaticMarkup(createElement(Shapes, { scene }));
  const bg = background ? `<rect width="${view.width}" height="${view.height}" fill="${background}"/>` : '';
  const w = window ?? { x: 0, y: 0, width: view.width, height: view.height };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.width}" height="${w.height}" viewBox="${w.x} ${w.y} ${w.width} ${w.height}">${bg}${body}</svg>`;
}

/** One frame of the project as an SVG at its own composition size (or a window onto it). */
export const frameSvg = (project: Project, ms: number, background: string | null, window?: FrameWindow) =>
  project.puppet
    ? film(project.puppet).at(ms, { bg: background, ...(window ? { box: [window.x, window.y, window.width, window.height] } : {}) })
    : sceneToSvg(sceneAt(project, ms, compOf(project)), background, compOf(project), window);

/**
 * A time label as strokes on seven segments. Live text would need the machine's fonts: seconds
 * to load where there are some, and a sheet with no times on it where there are none.
 */
const SEGMENTS: Record<string, string> = { a: 'M0 0h8', b: 'M8 0v7', c: 'M8 7v7', d: 'M0 14h8', e: 'M0 7v7', f: 'M0 0v7', g: 'M0 7h8' };
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const stamp = (text: string) => [...text].map((ch, i) => {
  // a nought is round: seven segments make it a box, which reads as a missing letter
  const d = ch === '0' ? 'M4 0a4 4 0 0 1 4 4v6a4 4 0 0 1-8 0V4a4 4 0 0 1 4-4' : ch === '.' ? 'M4 14h.01' : ch === 's' ? 'M6 7h-6v3.5h6v3.5h-6' : [...DIGITS[Number(ch)]].map((k) => SEGMENTS[k]).join('');
  return `<path transform="translate(${i * 13} 0)" d="${d}"/>`;
}).join('');

/**
 * Several moments on one sheet, left to right then down, each labelled with its time — how
 * an agent sees motion in a single image instead of a dozen round trips.
 */
export const contactSheetSvg = (project: Project, times: number[], background: string | null, columns = 4): string =>
  sheetSvg(times.map((t) => ({ svg: frameSvg(project, t, background), at: t })), compOf(project), columns);

/** Drawn frames in a grid, each under its time. A frame may be several drawn over each other, the last one solid. */
export function sheetSvg(frames: { svg: string | string[]; at: number }[], size: { width: number; height: number }, columns = 4, cell = 240): string {
  // `cell` is how wide one will be seen: the times stay readable whatever the canvas is
  const cols = Math.max(1, Math.min(columns, frames.length)), rows = Math.ceil(frames.length / cols), u = (size.width / cell) * 0.62, label = 28 * u;
  let n = 0;
  // each frame names its own clips and gradients: on one page they need names of their own
  const place = (svg: string, x: number, y: number) => { const p = `s${n++}-`; return svg.replace(/^<svg /, `<svg x="${x}" y="${y}" `).replace(/\bid="/g, `id="${p}`).replace(/url\(#/g, `url(#${p}`).replace(/href="#/g, `href="#${p}`); };
  const cells = frames.map(({ svg, at }, i) => {
    const x = (i % cols) * size.width, y = Math.floor(i / cols) * (size.height + label), all = [svg].flat();
    const inner = all.map((s, k) => (k < all.length - 1 ? `<g opacity="${(0.12 + (0.3 * k) / all.length).toFixed(2)}">${place(s, x, y + label)}</g>` : place(s, x, y + label))).join('');
    return `<g transform="translate(${x + 10 * u} ${y + 7 * u}) scale(${u})" fill="none" stroke="#6b6b76" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${stamp(`${(Math.max(0, at) / 1000).toFixed(2)}s`)}</g>${inner}`
      + `<rect x="${x + u / 2}" y="${y + label + u / 2}" width="${size.width - u}" height="${size.height - u}" fill="none" stroke="#d4d4da" stroke-width="${u}"/>`;
  });
  const width = cols * size.width, height = rows * (size.height + label);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fafafa"/>${cells.join('')}</svg>`;
}
