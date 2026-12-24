// An arm that bends: drawn, given bones, bound to them, made to reach, animated by its hand, and exported.
import { sleep } from './chrome.mjs';
import { hands, open, PICO, studio } from './studio.mjs';

export const seed = { Pico: { puppet: PICO } };
export default (o) => studio('rig', { ...o, seed }, play);
export async function play({ b, step, skip, fast }) {
  const { name, number, paint, part, at, rule, time, say, key } = hands(b), tip = (i) => `js=document.querySelectorAll('.px-tip')[${i}]`, goal = `js=document.querySelector('.px-goal')`;
  step('Open **Pico**, the character from the first film. It has no arms yet.');
  await skip(() => open(b, 'Pico'));
  step('Select the body, press [[R]], and drag one long shape down from the shoulder. No joint, no second piece. It is on the body, so it goes where the body goes.');
  await part('body'); await b.press('r'); await b.drag(await at(330, 226), await at(362, 392), { ms: 800 });
  await fast(async () => { await number('Radius', 16); await name('arm'); await paint('3f9a80'); });

  step('Press [[B]] for the **Bone** tool. Click the shoulder, the elbow, then the hand. Each click ends a bone, and the next one starts at its tip.');
  await b.press('b', { after: 900 });
  await b.click(await at(346, 242), { after: 700 }); await b.click(await at(349, 309), { after: 900 }); await b.click(await at(346, 378), { after: 1100 });
  step('[[Esc]] ends the chain and [[V]] is the arrow again. Call the bones `upper` and `fore`.');
  await b.press('Escape', { after: 500 }); await b.press('v', { after: 500 });
  await fast(async () => { await part('bone'); await name('upper'); await b.click('js=[...document.querySelectorAll(".px-row")].find((r) => /^bone/.test(r.querySelector(".px-name")?.textContent))', { dx: 0.4 }); await name('fore'); });
  step('Pull the tip of `upper`. `fore` hangs from it and comes along. The arm itself stays: nothing ties it to them yet. [[⌘ Z]] takes it back.');
  await b.drag(tip(0), [74, -44, 'by'], { ms: 1000, after: 1000 }); await b.press('Meta+z', { after: 700 });

  step('Select the arm and click **Bind to bones**. It takes the bones that lie inside it. Each has its own colour.');
  await part('arm'); await sleep(400); await b.click('text=Bind to bones', { after: 1600 });
  step('Pull the same tip again. Now the shape bends at the elbow, in one piece.');
  await b.drag(tip(0), [74, -44, 'by'], { ms: 1000, after: 500 }); await b.drag(tip(1), [40, -74, 'by'], { ms: 1000, after: 1400 });
  await b.press('Meta+z', { after: 350 }); await b.press('Meta+z', { after: 700 });

  step('To place a hand you would have to turn both bones. **IK** does that part: select `fore` and click **IK**. A target appears at the hand.');
  await part('fore'); await sleep(300); await rule('IK'); await sleep(900);
  step('Drag the target. The hand goes there and both bones follow.');
  await b.drag(goal, await at(420, 176), { ms: 1300, after: 900 });
  step('An elbow points down when a hand is up: select `fore` and click **Flip bend**.');
  await part('fore'); await sleep(300); await b.click('text=Flip bend', { after: 1500 });
  step('Drag the target down to where the arm rests, and call it `hand`. That is the rig: one long shape, two bones, one hand to hold it by.');
  await b.drag(goal, await at(350, 376), { ms: 1000, after: 500 }); await fast(async () => { await part('foreTarget'); await name('hand'); });

  step('[[⌘ 3]] is **Animate**. Click **Clip**, call it `wave`, press [[↵ Enter]], and make it 1600 ms long. Only `hand` needs keys: the bones work out the rest.');
  await b.press('Meta+3', { after: 700 });
  await fast(async () => { await b.click('text=+ Clip', { after: 400 }); await b.type('wave'); await b.press('Enter', { after: 500 }); await b.click('text=Clip', { after: 400 }); await number('Length', 1600); await part('hand'); });
  step('At 0 it rests: `0` for **Move X** and **Move Y**. [[⇧ →]] goes on a tenth of a second; at 200 drag the hand out to the side. A drag keeps a key by itself.');
  await say('Move X', 1); await say('Move X', 0); await time(200); await b.drag(goal, await at(466, 268), { ms: 900, after: 700 });
  step('At 400 up. Out first and then up is an arc, and arms move in arcs.');
  await time(400); await b.drag(goal, await at(428, 150), { ms: 800, after: 700 });
  step('At 600 to the left and at 800 to the right: one wave.');
  await time(600); await b.drag(goal, await at(376, 136), { ms: 700, after: 400 }); await time(800); await b.drag(goal, await at(428, 150), { ms: 700, after: 500 });
  step('The second wave is a copy. Click the keys at 600, with [[⇧]] those at 800 too, press [[⌘ C]], go to 1000 and press [[⌘ V]].');
  await b.click(key('hand', 'x', 600)); for (const [p, t] of [['y', 600], ['x', 800], ['y', 800]]) await b.click(key('hand', p, t), { modifiers: 8, after: 200 });
  await b.press('Meta+c'); await time(1000); await b.press('Meta+v', { after: 900 });
  step('Down the way it came: copy the keys at 200 to 1400, and those at 0 to 1600, the end.');
  await fast(async () => { for (const [from, to] of [[200, 1400], [0, 1600]]) { await b.click(key('hand', 'x', from)); await b.click(key('hand', 'y', from), { modifiers: 8 }); await b.press('Meta+c'); await time(to); await b.press('Meta+v', { after: 600 }); } });
  step('Press [[Space]]. You moved one hand; the elbow, the arm and its bend came by themselves.');
  await b.press(' ', { after: 5000 }); await b.press(' ');

  step('A clip needs a reason to play. [[⌘ 4]] is **States**: **Make the first one** plays `wave`.');
  await b.press('Meta+4', { after: 800 }); await b.click('.px-time .btn.tonal', { after: 1600 });
  step('[[⌘ 5]] is **Deliver**, everything it can be saved as. **JavaScript** is alive in any page and follows the pointer: click it for the lines to paste.');
  await b.press('Meta+5', { after: 1100 }); await b.click(card('JavaScript'), { after: 2600 });
  step('The size on the right downloads it. **dotLottie** and **Lottie** are for the player an app may have already, and below are **MP4**, **GIF**, **PNG** and **SVG**.');
  await b.move(`${card('JavaScript')}.closest('header').querySelector('.btn')`); await sleep(900); await b.click(card('JavaScript'), { after: 500 }); await b.move(card('dotLottie')); await sleep(1000);
  await b.ev(`document.querySelector('.px-big').scrollIntoView({ block: 'center', behavior: 'smooth' })`); await sleep(800); await b.move('text=MP4'); await sleep(700); await b.move('text=GIF'); await sleep(1500);
}
const card = (name) => `js=[...document.querySelectorAll('.px-cardname')].find((x) => x.querySelector('b').textContent === '${name}')`;
