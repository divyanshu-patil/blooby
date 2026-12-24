// A hop: a clip, keys typed at a moment, a key copied, and how it gets from one to the next.
import { sleep } from './chrome.mjs';
import { hands, open, PICO, studio } from './studio.mjs';

export const seed = { Pico: { puppet: PICO } };
export default (o) => studio('animate', { ...o, seed }, play);
export async function play({ b, step, skip, fast }) {
  const { say } = hands(b), right = async (n) => { for (let i = 0; i < n; i++) await b.press('Shift+ArrowRight', { after: 160 }); await sleep(250); };
  step('Open **Pico**, the character from the drawing tutorial. Any character will do.');
  await skip(() => open(b, 'Pico'));
  step('Click the body, then press [[⌘ 3]] for the **Animate** page.');
  await fast(() => b.click([720, 520])); await b.press('Meta+3', { after: 700 });
  step('Click **+ Clip**, type `hop` and press [[↵ Enter]]. A clip is one movement: values kept at moments.');
  await fast(async () => { await b.click('text=+ Clip', { after: 500 }); await b.type('hop'); }); await b.press('Enter', { after: 600 });
  step('Click the diamonds beside **Move Y** and **Squash**. Each keeps a key at 0, so the hop starts from rest.');
  await b.click('[aria-label="Key: Move Y"]'); await b.click('[aria-label="Key: Squash"]');
  step('Press [[⇧ →]] twice. The playhead goes 100 milliseconds at a time; without [[⇧]] it goes 10.');
  await right(2);
  step('Type `0.84` in **Squash** and press [[↵ Enter]]. That is the crouch before the jump, and the key is kept by itself.');
  await say('Squash', 0.84); await b.click('[aria-label="Key: Move Y"]');
  step('[[⇧ →]] three more times, to 500. Up in the air: **Move Y** `-90`, **Squash** `1.08`. Up is minus.');
  await right(3); await fast(async () => { await say('Move Y', -90); await say('Squash', 1.08); });
  step('[[⇧ →]] twice, to 700. It lands: **Move Y** `0`.');
  await right(2); await fast(() => say('Move Y', 0));
  step('The landing is the same crouch, so copy it: click the **Squash** key at 200, press [[⌘ C]], go to 700 and press [[⌘ V]].');
  await b.click(key('q', 200)); await b.press('Meta+c'); await right(5); await b.press('Meta+v', { after: 600 });
  step('[[⇧ →]] twice more, to 900: **Squash** `1`. It is at rest again.');
  await right(2); await fast(() => say('Squash', 1));
  step('Now how it gets there. Click the **Move Y** key at 500 and choose **Slows down**: quick off the ground, slow at the top.');
  await b.click(key('y', 500)); await b.click('text=Slows down', { after: 600 });
  step('The one at 700 gets **Speeds up**: it falls faster and faster.');
  await b.click(key('y', 700)); await b.click('text=Speeds up', { after: 600 });
  step('Press [[Space]] to play it. The ears swing by themselves: that is their rule, not a key.');
  await b.press('Home'); await b.press(' ', { after: 3300 }); await b.press(' ', { after: 300 });
  step('[[G]] shows each value as a curve you can pull. [[G]] again goes back to the keys.');
  await b.press('g', { after: 1700 }); await b.press('g', { after: 500 });
  step('Click the round arrows beside the clock to play it once instead of round and round. A reaction plays once.');
  await b.click('button[title^="Goes round"]', { after: 400 }); await b.press('Home'); await b.press(' ', { after: 1500 });
  step('Made a mistake? [[⌘ Z]] takes back one step, [[⇧ ⌘ Z]] puts it back.');
  await b.press('Meta+z', { after: 700 }); await b.press('Shift+Meta+z', { after: 900 });
}
const key = (prop, t) => `js=[...document.querySelectorAll('[data-key]')].find((k) => { const r = JSON.parse(k.dataset.key); return r.prop === '${prop}' && r.t === ${t}; })`;
