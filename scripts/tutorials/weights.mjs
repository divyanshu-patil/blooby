// Weights: how softly a bound shape bends, which bone has which point, and what must not bend at all.
import { sleep } from './chrome.mjs';
import { hands, open, studio } from './studio.mjs';

export const seed = { Pico: { puppet: `puppet Pico 480x480

body ellipse 186x193 at=-60,30 pivot=0,96 fill=#59b89c look=8,6
  earL ellipse 47x66 at=-55,-93 pivot=0,27 z=-1 fill=#3f9a80 twin=earR swing=120,7,35
  use gems size=37 gap=88 y=-11
  use smile y=32 w=56 h=16 width=6
  use cheeks y=16 gap=105 size=27
  hand group at=196,-92
  arm pen -86,-22:16 0,-19 58,-19 90,-26:20 90,26:20 58,19 0,19 -86,22:16 at=158,-6 fill=#3f9a80 skin=upper,fore
  upper bone 74 at=84,-6
    fore bone 74 ik=hand,-1
  watch rect 20x48 r=8 at=178,-58 rot=-32 fill=#2b2430
    dial ellipse 30x30 fill=#fbbf79
` } };
export default (o) => studio('weights', { ...o, seed }, play);
export async function play({ b, step, skip }) {
  const { part, at, onto, number } = hands(b), goal = `js=document.querySelector('.px-goal')`, share = (i) => `js=document.querySelectorAll('.px-share input')[${i}]`;
  step('Pico again, with an arm bound to two bones, `upper` and `fore`. Open it, press [[⌘ 2]] for **Rig** and select the arm.');
  await skip(() => open(b, 'Pico')); await b.press('Meta+2', { after: 600 }); await part('arm'); await sleep(900);
  step('**Blend** is how far the bend reaches round the elbow. At `0` it is a hard fold.');
  await number('Blend', 0); await sleep(1500);
  step('At `2` it is a rubber hose. `1` is where it starts, and right for most arms and legs.');
  await number('Blend', 2); await sleep(1500); await number('Blend', 1); await sleep(700);
  step('Click **Weights**. Every point of the outline is a pie of the bones that move it, and one point always adds up to 100%.');
  await b.click('text=Weights', { after: 1900 });
  step('Click a point on the inside of the elbow. The sliders say who has it: about half and half.');
  await b.click(elbow, { after: 1300 });
  step('Give all of it to `upper`, and the crook stays with the upper arm. The other bone gets what is left over.');
  await b.click(share(0), { dx: 0.97, after: 1500 });
  step('**Automatic** gives a point back to the bone nearest to it. With no point picked it does that for all of them.');
  await b.click('text=Automatic', { after: 1200 });
  step('Press [[Esc]] when you are done, and drag the hand to see it.');
  await b.press('Escape', { after: 500 }); await b.drag(goal, await at(340, 300), { ms: 1000, after: 500 }); await b.drag(goal, await at(376, 178), { ms: 900, after: 800 });
  step('A watch must not bend. So it is not bound: in **Layers**, drag `watch` onto `fore`. It stays where it is and hangs from that bone.');
  await onto('watch', 'fore'); await sleep(900);
  step('Drag the hand again. The arm bends, the watch turns with the forearm in one piece. That is the choice for every part: bound if it is soft, on a bone if it is hard.');
  await b.drag(goal, await at(330, 310), { ms: 1300, after: 500 }); await b.drag(goal, await at(410, 250), { ms: 1100, after: 400 }); await b.drag(goal, await at(376, 178), { ms: 1000, after: 1500 });
}
/** a point that two bones share */
const elbow = `js=[...document.querySelectorAll('.px-pie')].filter((g) => g.querySelectorAll('path').length > 1)[0]`;
