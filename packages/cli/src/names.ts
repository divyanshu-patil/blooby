import { COMPONENTS } from '@blooby/studio/components';

/** Every export format. On its own so `--help` does not load the engine. */
export const FORMATS = ['lottie', 'dotlottie', ...(COMPONENTS ? ['react-native', 'live'] : []), 'png', 'svg', 'mp4', 'webm', 'gif'];
/** … and what a .bloobypuppet file has besides */
export const PUPPET_FORMATS = [...(COMPONENTS ? ['live', 'react', 'react-native'] : []), 'web', 'script', 'html', 'blooby', 'lottie', 'dotlottie', 'png', 'svg', 'mp4', 'webm', 'gif'];
/** put away for now (engine/components.ts). `live` of a character still works: it is `web` */
export const away = (format: string, character: boolean) => !COMPONENTS && (/^react(-native)?$/.test(format) || (format === 'live' && !character));
