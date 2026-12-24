import { execFileSync } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { CapabilityError, sheetSvg } from '@blooby/studio/engine';
import { FFMPEG_HINT, ffmpegVersion } from './setup';
import { png } from './studio';

/** `look --against`: our frames beside a reference's, moment by moment, with how much of the outline and the colour agree. */

const bad = (message: string, suggestion: string) => new CapabilityError('INVALID_VALUE', message, { field: 'against', suggestion });
const PICTURE = /\.(png|jpe?g|webp|gif)$/i, FILM = /\.(mp4|mov|webm|m4v|mkv)$/i, N = 240;
type Box = [number, number, number, number];
interface Shot { href: string; paper: string; w: number; h: number; box: Box; mask: Uint8Array; px: Uint8Array }

/** The reference at each moment: frames of a film, a folder's pictures in order, or one picture for all. */
async function reference(path: string, times: number[]): Promise<{ data: Buffer; type: string }[]> {
  const full = resolve(path), what = await stat(full).catch(() => { throw bad(`There is no ${full}.`, 'A picture, a video, or a folder of pictures.'); });
  const type = (f: string) => ({ '.png': 'png', '.webp': 'webp', '.gif': 'gif' })[extname(f).toLowerCase()] ?? 'jpeg';
  if (what.isDirectory()) {
    const all = (await readdir(full)).filter((f) => PICTURE.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (all.length < times.length) throw bad(`There are ${all.length} pictures in ${full} for ${times.length} moments.`, 'One picture for each moment, in the order of their names.');
    return Promise.all(times.map(async (_, i) => ({ data: await readFile(join(full, all[i])), type: type(all[i]) })));
  }
  if (FILM.test(full)) {
    if (!ffmpegVersion()) throw new CapabilityError('NO_FFMPEG', 'Reading a video needs ffmpeg.', { suggestion: FFMPEG_HINT });
    return times.map((t) => {
      const data = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t / 1000), '-i', full, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 28 });
      if (!data.length) throw bad(`${path} has no frame at ${Math.round(t)}ms.`, 'Ask for moments inside it.');
      return { data, type: 'png' };
    });
  }
  if (!PICTURE.test(full)) throw bad(`${path} is not a picture or a video.`, 'png, jpg, webp, gif, mp4, mov, webm, or a folder of pictures.');
  const one = { data: await readFile(full), type: type(full) };
  return times.map(() => one);
}

const resvg = () => createRequire(import.meta.url)('@resvg/resvg-js').Resvg as new (svg: string) => { render(): { pixels: Uint8Array }; getBBox(): { width: number; height: number } | undefined };
const image = (href: string, w: number, h: number, more = '') => `<image href="${href}" width="${w}" height="${h}" ${more}/>`;
const pixels = (inner: string) => new (resvg())(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${inner}</svg>`).render().pixels;
/** what stands out from the corners is the character */
function masked(px: Uint8Array): Uint8Array {
  const c = [0, N - 1, N * (N - 1), N * N - 1].map((i) => [...px.subarray(i * 4, i * 4 + 4)]), bg = c[0].map((_, k) => c.map((x) => x[k]).sort((a, b) => a - b)[1]);
  return Uint8Array.from({ length: N * N }, (_, i) => (Math.abs(px[i * 4] - bg[0]) + Math.abs(px[i * 4 + 1] - bg[1]) + Math.abs(px[i * 4 + 2] - bg[2]) + Math.abs(px[i * 4 + 3] - bg[3]) > 44 ? 1 : 0));
}
function bounds(m: Uint8Array): Box {
  let a = N, b = N, c = -1, d = -1;
  for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % N, y = (i / N) | 0; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x + 1); d = Math.max(d, y + 1); }
  return c < 0 ? [0, 0, N, N] : [a, b, c, d];
}
/** laid out in a square, and on the first moment its character found: `to` puts that where the other's is */
function shoot(data: Buffer, type: string, to?: string, crop?: number[]): Shot {
  let href = `data:image/${type};base64,${data.toString('base64')}`;
  if (crop) href = `data:image/png;base64,${Buffer.from(png(`<svg xmlns="http://www.w3.org/2000/svg" width="${crop[2]}" height="${crop[3]}" viewBox="${crop.join(' ')}"><image href="${href}"/></svg>`, N * 2)).toString('base64')}`;
  const size = new (resvg())(`<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="${href}"/></svg>`).getBBox();
  if (!size?.width) throw bad('That picture cannot be read.', 'Save it as a PNG.');
  const s = N / Math.max(size.width, size.height), w = size.width * s, h = size.height * s;
  // its own paper goes on to the edge of the square: a corner pixel, stretched
  const paper = pixels(image(href, w, h)), at = (x: number, y: number) => { const i = (Math.min(N - 1, Math.floor(y)) * N + Math.min(N - 1, Math.floor(x))) * 4; return `rgba(${paper[i]},${paper[i + 1]},${paper[i + 2]},${(paper[i + 3] / 255).toFixed(3)})`; };
  const own = at(1, 1), px = pixels(`<rect width="${N}" height="${N}" fill="${own}"/>${to ? `<g transform="${to}">${image(href, w, h)}</g>` : image(href, w, h)}`), mask = masked(px);
  return { href, paper: own, w, h, box: bounds(mask), mask, px };
}
const AREA = ['top left', 'top', 'top right', 'left', 'middle', 'right', 'bottom left', 'bottom', 'bottom right'];

export async function against(path: string, times: number[], ours: string[], width: number) {
  // ref.mp4#40,0,500,480 is that part of it, in its own pixels
  const [, file, part] = /^(.*?)(?:#([\d.,]+))?$/.exec(path)!, crop = part?.split(',').map(Number);
  if (crop && (crop.length !== 4 || crop.some((v) => !Number.isFinite(v)) || !(crop[2] > 0 && crop[3] > 0))) throw bad(`#${part} is not a part of a picture.`, `${file}#x,y,width,height`);
  const refs = await reference(file, times), theirs = refs.map((r) => shoot(r.data, r.type, undefined, crop)), first = shoot(Buffer.from(png(ours[0], N * 2)), 'png');
  // once, on the first moment: after that a difference in place is a difference
  const [a, b] = [theirs[0].box, first.box], k = (a[3] - a[1]) / Math.max(1, b[3] - b[1]);
  const to = `translate(${(a[0] + a[2]) / 2 - (k * (b[0] + b[2])) / 2} ${a[1] - k * b[1]}) scale(${k})`;
  const tall = Math.ceil(theirs[0].h), lines: string[] = [], scores: { at: number; outline: number; colour: number }[] = [], cells: { svg: string; at: number }[][] = [[], [], []];
  times.forEach((t, i) => {
    const r = theirs[i], o = shoot(Buffer.from(png(ours[i], N * 2)), 'png', to), diff = new Uint8Array(N * N);
    let both = 0, any = 0, off = 0; const where = new Array(9).fill(0), [x0, y0, x1, y1] = r.box;
    for (let j = 0; j < N * N; j++) {
      if (!r.mask[j] && !o.mask[j]) continue;
      any++;
      const wrong = r.mask[j] !== o.mask[j], gap = (Math.abs(r.px[j * 4] - o.px[j * 4]) + Math.abs(r.px[j * 4 + 1] - o.px[j * 4 + 1]) + Math.abs(r.px[j * 4 + 2] - o.px[j * 4 + 2])) / 765;
      if (!wrong) { both++; off += gap; }
      diff[j] = wrong ? (r.mask[j] ? 1 : 2) : gap > 0.12 ? 3 : 0;
      if (diff[j]) { const cx = Math.max(0, Math.min(2, Math.floor((((j % N) - x0) / (x1 - x0)) * 3))), cy = Math.max(0, Math.min(2, Math.floor((((j / N | 0) - y0) / (y1 - y0)) * 3))); where[cy * 3 + cx]++; }
    }
    const outline = Math.round((1000 * both) / Math.max(1, any)) / 10, colour = Math.round(1000 * (1 - off / Math.max(1, both))) / 10, worst = where.indexOf(Math.max(...where));
    scores.push({ at: Math.round(t), outline, colour });
    lines.push(`${Math.round(t)}ms  outline ${outline}%  colour ${colour}%${Math.max(...where) > any * 0.01 ? `  most different: ${AREA[worst]}` : ''}`);
    const page = (inner: string, paper = '#fff') => `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${tall}" viewBox="0 0 ${N} ${tall}"><rect width="${N}" height="${tall}" fill="${paper}"/>${inner}</svg>`;
    const runs = ['', '', '', ''];
    for (let y = 0; y < N; y++) for (let x = 0, s = 0; x < N; x = s) { const v = diff[y * N + x]; s = x + 1; while (s < N && diff[y * N + s] === v) s++; if (v) runs[v] += `M${x} ${y}h${s - x}v1h${x - s}z`; }
    cells[0].push({ at: t, svg: page(image(r.href, r.w, r.h)) });
    cells[1].push({ at: t, svg: page(`<g transform="${to}">${image(o.href, o.w, o.h)}</g>`, r.paper) });
    cells[2].push({ at: t, svg: page(`<g opacity=".25">${image(r.href, r.w, r.h)}</g><path d="${runs[1]}" fill="#e5484d"/><path d="${runs[2]}" fill="#3b82f6"/><path d="${runs[3]}" fill="#f5a524"/>`) });
  });
  const mean = (key: 'outline' | 'colour') => (scores.reduce((n, s) => n + s[key], 0) / scores.length).toFixed(1);
  return {
    summary: `outline ${mean('outline')}%, colour ${mean('colour')}% like ${path}`,
    text: `${lines.join('\n')}\nRows: the reference, ours, the difference (red is missing here, blue is too much, orange is another colour). Both were lined up on the first moment.`,
    scores, png: png(sheetSvg(cells.flat(), { width: N, height: tall }, times.length, width / times.length), width),
  };
}
