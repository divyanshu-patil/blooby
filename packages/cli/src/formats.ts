import { buildLive, CapabilityError, type ExportedFile } from '@blooby/studio/engine';
import { dirname, resolve } from 'node:path';
import { appOf } from './describe';
import { PUT_AWAY } from '@blooby/studio/components';
import { away } from './names';
import { exportTo, type Made, type OpenFile } from './studio';
import { exportVideo, VIDEO } from './video';

/** The one way to make a file of any format (names.ts lists them). */
export async function makeFile(o: OpenFile, format: string, out: string | undefined, a: Record<string, unknown>, strict?: boolean): Promise<Made> {
  if (away(format, false)) throw new CapabilityError('INVALID_VALUE', PUT_AWAY, { field: 'format', suggestion: '--format dotlottie keeps every state and input for a dotLottie player. What must follow a pointer is a character: blooby new x.bloobypuppet --from buddy' });
  if (VIDEO.includes(format)) return exportVideo(o, format, out, a);
  if (format === 'live') return exportTo(o, format, out, a, strict, () => live(o, out, a));
  return exportTo(o, format, out, a, strict);
}

/** For React Native or for the web: as asked, or as the app it is going into is. */
function live(o: OpenFile, out: string | undefined, a: Record<string, unknown>): ExportedFile {
  const deps = appOf(resolve(out ?? '.', 'x'))?.deps ?? appOf(dirname(o.path))?.deps ?? {};
  const target = (a.target as string | undefined) ?? (deps['react-native'] || !deps.react ? 'react-native' : 'react');
  if (target !== 'react-native' && target !== 'react') throw new CapabilityError('INVALID_VALUE', `There is no target "${target}".`, { field: 'target', suggestion: '--target react-native, or --target react' });
  try { return buildLive(o.session.project, { target, poses: a.poses as Record<string, number> | undefined }); } catch (e) {
    throw new CapabilityError('INVALID_VALUE', (e as Error).message, { field: 'pose', suggestion: '--pose Happy=1200 takes the pose of the state Happy at 1200ms. blooby state <file> lists the states.' });
  }
}
