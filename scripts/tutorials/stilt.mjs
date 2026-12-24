// The stork on the bike: IK, copying, letting go, and states, a piece at a time. scripts/launch-film/rig.ts makes the film of them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from './chrome.mjs';
import { hands, open } from './studio.mjs';
import { clip, ofState, port, put, without } from './volt.mjs';

const STILT = readFileSync(join(import.meta.dirname, '../../packages/studio/src/puppet/characters/stilt.bloobypuppet'), 'utf8');
const NAME = 'Stilt', still = put(without(STILT, 'state ', 'on ', 'layer ', 'clip ', 'pose ', 'use burst', 'input ', 'zip', 'gift group'), ' tap=hello', ''), rest = put(without(STILT, 'state ', 'on ', 'layer ', 'clip wave', 'zip', 'gift group', 'clip rush', 'clip deliver', 'clip proud', 'use burst', 'pose fast', 'pose glad', 'input '), ' tap=hello', '');
// 288,402 → 384.5,462.7 → 365,575: the hip, the knee and the ankle on the canvas
const HIP = [288, 402], KNEE = [384.5, 462.7], ANKLE = [365, 575];
const seeds = {
  // the front leg without its bones, and its feathers loose
  leg: put(put(without(still, 'thighF bone'), ' skin=thighF,shinF', '\n    feathersF ellipse 108x62 at=-8,63.9 rot=32.2 fill=cream'), 'wheelB group at=-165,225 copy=crank,rot,2', 'wheelB group at=-165,225'),
  copy: put(put(rest, 'wheelB group at=-165,225 copy=crank,rot,2', 'wheelB group at=-165,225'), 'wheelF group at=165,225 copy=crank,rot,2', 'wheelF group at=165,225'),
  neck: put(still, ' ik=head,bones:3,soft:10', ''),
  letgo: rest,
  deliver: STILT,
  // one way through, so the picture of it is a line
  states: `${without(STILT, 'on ', 'layer ', 'state hands', 'state hello', 'input hello').replace(' tap=hello', '')}\non progress>0 in waiting -> riding\non progress>=100 in sprinting -> arriving\n`,
};
for (const k of Object.keys(seeds)) seeds[k] = { [NAME]: { puppet: put(seeds[k], 'puppet Stilt 800x720', 'puppet Stilt 800x720 bg=#8fd3ee') } };
export { seeds };

export const plays = {
  async leg({ b, step, skip, fast }) {
    const { part, at, name, onto, rule, say, time, ease, key } = hands(b);
    await skip(() => open(b, NAME));
    step('rig'); await b.press('Meta+2', { after: 600 }); await part('torso'); await sleep(300);
    await b.pinch(await at(330, 500), 0.75, { ms: 700 });
    step('bones'); await b.press('b', { after: 700 }); await b.click(await at(...HIP), { after: 600 }); await b.click(await at(...KNEE), { after: 600 }); await b.click(await at(...ANKLE), { after: 900 });
    await b.press('Escape', { after: 350 }); await b.press('v', { after: 350 });
    step('names'); await part('bone'); await name('thighF'); await part('bone2'); await name('shinF');
    step('bind'); await part('legF'); await sleep(300); await b.click('text=Bind to bones', { after: 1200 });
    step('hang'); await onto('feathersF', 'thighF'); await sleep(500);
    step('ik'); await part('shinF'); await sleep(300); await rule('IK'); await sleep(1200);
    step('clip'); await b.press('0', { after: 500 }); await b.press('Meta+3', { after: 700 }); await clip(b, 'pedal', 1000); await part('crank'); await sleep(300);
    step('first'); await say('Rotate', 1); await say('Rotate', 0); await sleep(300);
    step('last'); await time(1000); await say('Rotate', 360); await b.click(key('crank', 'rot', 1000), { after: 300 }); await ease('Even'); await sleep(400);
    step('play'); await b.press(' ', { after: 4200 }); await b.press(' ');
  },

  async copy({ b, step, skip }) {
    const { part, rule, choose, number } = hands(b);
    await skip(() => open(b, NAME)); await b.press('Meta+2', { after: 600 });
    step('back'); await part('wheelB'); await sleep(300); await rule('Copy'); await choose('Of', 'crank'); await number('Amount', 2); await sleep(500);
    step('front'); await part('wheelF'); await sleep(300); await rule('Copy'); await choose('Of', 'crank'); await number('Amount', 2); await sleep(700);
    step('play'); await b.press('Meta+3', { after: 900 }); await b.press(' ', { after: 4200 }); await b.press(' ');
  },

  async neck({ b, step, skip }) {
    const { part, at, rule, number, fold } = hands(b);
    await skip(() => open(b, NAME)); await b.press('Meta+2', { after: 600 });
    await fold('neck2'); step('ik'); await part('neck3'); await sleep(300); await rule('IK'); await sleep(900);
    step('three'); await number('Bones', 3); await sleep(900);
    step('drag'); await part('torso'); await sleep(400); await b.drag(await at(272, 372), [0, 46, 'by'], { ms: 900, after: 100 }); await b.drag(await at(272, 418), [0, -84, 'by'], { ms: 1100, after: 100 }); await b.drag(await at(272, 334), [0, 38, 'by'], { ms: 900, after: 900 });
  },

  async letgo({ b, step, skip }) {
    const { part, say, keep, time } = hands(b);
    await skip(() => open(b, NAME)); await b.press('Meta+3', { after: 700 }); await clip(b, 'wave', 1500);
    step('hold'); await part('fore'); await sleep(300); await keep('IK'); await keep('Rotate'); await part('arm'); await keep('Rotate');
    step('off'); await time(300); await say('Rotate', 166); await part('fore'); await say('IK', 0); await sleep(500); await say('Rotate', 120); await sleep(300);
    step('wave'); await time(500); await say('Rotate', 70); await time(700); await say('Rotate', 122); await time(900); await say('Rotate', 70); await time(1100); await say('Rotate', 122); await keep('IK'); await part('arm'); await keep('Rotate');
    step('on'); await time(1500); await say('Rotate', 0); await part('fore'); await say('Rotate', 0); await say('IK', 1); await sleep(500);
    step('play'); await b.press(' ', { after: 4700 }); await b.press(' ');
  },

  async states({ b, step, skip }) {
    const { choose } = hands(b), bar = 'input[type=range][aria-label="progress"]';
    await skip(() => open(b, NAME));
    step('page'); await b.press('Meta+4', { after: 1500 });
    step('line'); await b.drag(port('riding'), ofState('sprinting'), { ms: 1000, after: 800 });
    step('when'); await choose('What is looked at', 'progress'); await choose('Compared with', '>='); await b.fill('.px-test input', '80'); await b.press('Enter', { after: 900 });
    step('try'); await b.drag(bar, [60, 0, 'by'], { dx: 0.03, ms: 1200, after: 2200 }); await b.click(bar, { dx: 0.86, after: 2600 }); await b.click(bar, { dx: 0.99, after: 4600 });
  },

  async deliver({ b, step, skip }) {
    const card = (name) => `js=[...document.querySelectorAll('.px-cardname')].find((x) => x.querySelector('b').textContent === '${name}')`;
    await skip(() => open(b, NAME));
    step('page'); await b.press('Meta+5', { after: 1300 }); await b.click(card('JavaScript'), { after: 2600 });
    step('rest'); await b.click(card('JavaScript'), { after: 500 }); await b.move(card('dotLottie')); await sleep(1000); await b.ev(`document.querySelector('.px-big').scrollIntoView({ block: 'center', behavior: 'smooth' })`); await sleep(800); await b.move('text=MP4'); await sleep(1500);
  },
};
