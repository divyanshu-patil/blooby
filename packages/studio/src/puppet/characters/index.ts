import bram from './bram.puppet?raw';
import juno from './juno.puppet?raw';
import lotl from './lotl.puppet?raw';
import otis from './otis.puppet?raw';
import pip from './pip.puppet?raw';

/** Characters to start from. Each is a whole .puppet file: read one to see how a thing is done. */
export const CHARACTERS: { id: string; name: string; tagline: string; tags: string[]; text: string }[] = [
  { id: 'bram', name: 'Bram', tagline: 'a bearded head in a knitted hat: calm, happy, cross, sleepy, laughs when tapped', tags: ['head', 'avatar', 'face', 'beard', 'hat', 'person', 'mood', 'laugh', 'sticker'], text: bram },
  { id: 'juno', name: 'Juno', tagline: 'curly hair and swinging hoops: winks, gasps, cheers; hats and glasses to switch', tags: ['head', 'avatar', 'face', 'hair', 'person', 'wink', 'glasses', 'outfit', 'sticker'], text: juno },
  { id: 'otis', name: 'Otis', tagline: 'a baker whose whole face follows a 0–10 dial, for ratings and progress', tags: ['head', 'avatar', 'face', 'person', 'moustache', 'rating', 'dial', 'food', 'sticker'], text: otis },
  { id: 'pip', name: 'Pip', tagline: 'a puffin on a scalloped badge: locked, unlocking, progress stitched round it', tags: ['badge', 'achievement', 'bird', 'animal', 'locked', 'unlock', 'progress', 'sticker'], text: pip },
  { id: 'lotl', name: 'Lotl', tagline: 'an axolotl in a water drop: gills that swing, waves, blows bubbles', tags: ['badge', 'achievement', 'water', 'animal', 'wave', 'sticker'], text: lotl },
];
