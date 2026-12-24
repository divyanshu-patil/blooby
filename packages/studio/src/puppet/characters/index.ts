import bram from './bram.bloobypuppet?raw';
import buddy from './buddy.bloobypuppet?raw';
import dex from './dex.bloobypuppet?raw';
import hoot from './hoot.bloobypuppet?raw';
import juno from './juno.bloobypuppet?raw';
import lotl from './lotl.bloobypuppet?raw';
import mika from './mika.bloobypuppet?raw';
import otis from './otis.bloobypuppet?raw';
import pip from './pip.bloobypuppet?raw';
import stilt from './stilt.bloobypuppet?raw';
import streak from './streak.bloobypuppet?raw';
import suki from './suki.bloobypuppet?raw';
import volt from './volt.bloobypuppet?raw';

/** Characters to start from. Each is a whole .bloobypuppet file: read one to see how a thing is done. */
export const CHARACTERS: { id: string; name: string; tagline: string; tags: string[]; text: string }[] = [
  { id: 'buddy', name: 'Buddy', tagline: 'a whole animal to dress: arms, legs, tail and face that already wave, hop, cheer, sulk and sleep', tags: ['body', 'animal', 'bear', 'cat', 'dog', 'fox', 'mascot', 'starter', 'arms', 'legs', 'wave', 'jump', 'cheer', 'sleep', 'sad'], text: buddy },
  { id: 'bram', name: 'Bram', tagline: 'a bearded head in a knitted hat: calm, happy, cross, sleepy, laughs when tapped', tags: ['head', 'avatar', 'face', 'beard', 'hat', 'person', 'mood', 'laugh', 'sticker'], text: bram },
  { id: 'juno', name: 'Juno', tagline: 'curly hair and swinging hoops: winks, gasps, cheers; hats and glasses to switch', tags: ['head', 'avatar', 'face', 'hair', 'person', 'wink', 'glasses', 'outfit', 'sticker'], text: juno },
  { id: 'mika', name: 'Mika', tagline: 'a magician who taps her hat until a rabbit climbs out: a six-second scene, a bow and a wink', tags: ['person', 'magic', 'hat', 'rabbit', 'wand', 'hands', 'scene', 'surprise', 'reveal', 'celebrate', 'sticker'], text: mika },
  { id: 'dex', name: 'Dex', tagline: 'a DJ who scratches on the beat, builds up and drops it; stops with playing=off, lights follow the volume', tags: ['person', 'music', 'player', 'headphones', 'record', 'hands', 'scene', 'volume', 'beat', 'party', 'celebrate'], text: dex },
  { id: 'suki', name: 'Suki', tagline: 'eats a bowl of ramen: noodles up, a long slurp, fogged glasses, bliss', tags: ['person', 'food', 'ramen', 'glasses', 'steam', 'hands', 'scene', 'order', 'delivery', 'waiting', 'happy'], text: suki },
  { id: 'otis', name: 'Otis', tagline: 'a baker whose whole face follows a 0–10 dial, for ratings and progress', tags: ['head', 'avatar', 'face', 'person', 'moustache', 'rating', 'dial', 'food', 'sticker'], text: otis },
  { id: 'pip', name: 'Pip', tagline: 'a puffin on a scalloped badge: locked, unlocking, progress stitched round it', tags: ['badge', 'achievement', 'bird', 'animal', 'locked', 'unlock', 'progress', 'sticker'], text: pip },
  { id: 'lotl', name: 'Lotl', tagline: 'an axolotl in a water drop: gills that swing, waves, blows bubbles', tags: ['badge', 'achievement', 'water', 'animal', 'wave', 'sticker'], text: lotl },
  { id: 'volt', name: 'Volt', tagline: 'a robot rigged with elbows and knees: walks with a battery that fills, then throws and catches it', tags: ['robot', 'body', 'walk', 'rig', 'ik', 'arms', 'legs', 'progress', 'loading', 'upload', 'celebrate'], text: volt },
  { id: 'stilt', name: 'Stilt', tagline: 'a stork who delivers by bike: rides, sprints and sets the parcel down as progress goes up, and waves when tapped', tags: ['bird', 'animal', 'body', 'bike', 'delivery', 'order', 'tracking', 'progress', 'rig', 'ik', 'legs', 'wings', 'walk', 'loading', 'celebrate'], text: stilt },
  { id: 'hoot', name: 'Hoot', tagline: 'an owl for a sign-in form: reads along, covers its eyes for the password, shakes its head, cheers', tags: ['owl', 'bird', 'animal', 'login', 'password', 'form', 'wings', 'cover', 'celebrate'], text: hoot },
  { id: 'streak', name: 'Streak', tagline: 'a coin with a fox on it: tossed in, laughs on hover, a tap flips it over', tags: ['coin', 'badge', 'streak', 'achievement', 'fox', 'animal', 'flip', '3d', 'hover', 'confetti'], text: streak },
];
