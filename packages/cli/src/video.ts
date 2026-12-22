import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { activeTimeline, CapabilityError, compOf } from '@blooby/studio/engine';
import { FFMPEG_HINT, ffmpegVersion } from './setup';
import { loadFonts, png, writeWhole, type Made, type OpenFile } from './studio';

/** Video: the same frames as every other export, piped to the ffmpeg on this computer. */

export const VIDEO = ['mp4', 'webm', 'gif'];

const ENCODE: Record<string, string[]> = {
  // yuv420p needs even sides; bt709 is written down so a player does not have to guess, and shift, the colours
  mp4: ['-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart'],
  webm: ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '24', '-b:v', '0', '-row-mt', '1', '-auto-alt-ref', '0'],
  gif: ['-filter_complex', 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0'],
};

/** Something to film: its canvas, how long it is, and its frames at some moments in order. */
export interface Film { name: string; width: number; height: number; ms: number; background?: string; frames(times: number[], background: string | null): string[] | Promise<string[]> }

export async function exportVideo(o: OpenFile, format: string, out: string | undefined, a: Record<string, unknown>): Promise<Made> {
  const { session } = o;
  await loadFonts(session.project);
  return encode({
    name: basename(o.path).replace(/(\.blooby)?\.json$/, ''), ...compOf(session.project), ms: activeTimeline(session.project).timelineDurationMs,
    frames: async (times, background) => { const all: string[] = []; for (const t of times) all.push(await session.frameSvg(t, { background })); return all; },
  }, format, out, a);
}

export async function encode(film: Film, format: string, out: string | undefined, a: Record<string, unknown>): Promise<Made> {
  const comp = film;
  const bad = (field: string, message: string, suggestion: string) => new CapabilityError('INVALID_VALUE', message, { field, suggestion });
  const fps = (a.fps as number | undefined) ?? (format === 'gif' ? 25 : 60), scale = (a.scale as number | undefined) ?? (a.width as number | undefined ?? comp.width) / comp.width;
  const most = format === 'gif' ? 50 : 120, width = Math.round(comp.width * scale);
  if (!(fps >= 1 && fps <= most)) throw bad('fps', `${format} takes 1 to ${most} frames a second, not ${fps}.`, `--fps ${most / 2}`);
  if (!(width >= 64 && width <= 2400)) throw bad('scale', `That is ${width}px wide; 64 to 2400 can be drawn.`, `--width 2400 at most, or --scale ${(2400 / comp.width).toFixed(2)}`);
  const clear = a.background === 'transparent' || a.background === 'none';
  if (clear && format !== 'webm') throw bad('background', `${format} cannot be transparent.`, 'Use --format webm, or give a colour: --background "#ffffff"');
  const from = (a.fromMs as number | undefined) ?? 0, to = (a.toMs as number | undefined) ?? film.ms;
  const count = Math.round(((to - from) / 1000) * fps);
  if (count < 1) throw bad('to', `There is nothing between ${from}ms and ${to}ms.`, '--to must be later than --from');

  const frames = await film.frames(Array.from({ length: count }, (_, i) => from + (i * 1000) / fps), clear ? null : (a.background as string | undefined) ?? film.background ?? '#ffffff');
  const draw = (i: number) => png(frames[i], width);

  let path = resolve(out ?? '.');
  if (/[\\/]$/.test(out ?? './') || !extname(path)) path = join(path, `${film.name}.${format}`);
  if (!ffmpegVersion()) {
    const folder = path.slice(0, -extname(path).length) + '-frames', name = (i: number) => join(folder, `frame-${String(i).padStart(4, '0')}.png`);
    for (let i = 0; i < count; i++) await writeWhole(name(i), draw(i));
    throw new CapabilityError('NO_FFMPEG', `There is no ffmpeg on this computer, so the ${count} frames were written as PNG files instead of ${basename(path)}.`, { suggestion: `${FFMPEG_HINT}, then run this again`, files: [name(0), ...(count > 1 ? [name(count - 1)] : [])] });
  }

  await mkdir(dirname(path), { recursive: true });
  // written beside its place and moved there whole, like every other file
  const tmp = join(dirname(path), `.${process.pid}.${basename(path)}.tmp`);
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-', ...ENCODE[format], '-f', format, tmp], { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '', gone = false;
  ff.stderr.on('data', (d) => { said += d; });
  ff.stdin.on('error', () => { gone = true; });   // it stopped reading; its exit code says why
  const closed = once(ff, 'close') as Promise<[number]>;
  try {
    for (let i = 0; i < count && !gone; i++) if (!ff.stdin.write(draw(i))) await Promise.race([once(ff.stdin, 'drain'), closed]);
    ff.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new CapabilityError('FFMPEG_FAILED', `ffmpeg could not write ${format}: ${said.trim().split('\n').slice(-3).join(' ')}`, { suggestion: 'Try another format, or a full build of ffmpeg.' });
    await rename(tmp, path);
  } finally { ff.kill(); await rm(tmp, { force: true }); }
  return { files: [path], warnings: [], info: { frames: count, fps, width, durationMs: Math.round((count * 1000) / fps) } };
}
