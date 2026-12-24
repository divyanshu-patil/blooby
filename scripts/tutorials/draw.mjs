// A character from an empty stage, in the Studio: shapes, a face, a mirrored part, and the rules that make it look at you.
import { sleep } from './chrome.mjs';
import { hands, studio } from './studio.mjs';

export default (o) => studio('draw', o, play);
export async function play({ b, step, skip, fast }) {
  const { name, paint, number } = hands(b);
  step('Click **New project**, then **Blooby Puppet**, then **An empty stage**.');
  await fast(async () => { await b.click('[data-tour="new-project"]'); await b.click('text=Blooby Puppet'); await b.click('text=An empty stage'); }, 2);
  step('Give it a name and press [[↵ Enter]].');
  await fast(() => b.fill('#pname', 'Pico')); await b.press('Enter');
  await skip(async () => { await b.until(`!!document.querySelector('.px-begin')`); await sleep(700); });
  step('Press [[O]] for the ellipse tool and drag on the stage. This is the body.');
  await b.press('o'); await b.drag([565, 265], [875, 585], { ms: 1100 });
  step('Name it at the top right: type `body` and press [[↵ Enter]]. Rules and animations will call it that.');
  await fast(() => name('body'));
  step('Click the colour under **Paint**, type `59b89c` and press [[↵ Enter]].');
  await fast(() => paint('59b89c'));
  step('On the left, under **Ready-made parts**, click **gems** for eyes, then **smile**, then **cheeks**. They go on the body, in the right size, and already blink.');
  await b.click('text=gems', { after: 600 }); await b.click('text=smile', { after: 600 }); await b.click('text=cheeks', { after: 800 });
  step('Press [[Esc]] until the body is selected: each press goes up to what a part hangs on.');
  await b.press('Escape'); await sleep(300);
  step('Press [[O]] again and drag a small ear at the top left. Name it `earL`.');
  await b.press('o'); await b.drag([590, 215], [668, 325], { ms: 800 }); await fast(async () => { await name('earL'); await paint('3f9a80'); });
  step('Click **Mirror**. The other ear is now a copy that follows this one.');
  await b.click('text=⇋ Mirror', { after: 700 });
  step('Press [[⇧ []] to put both ears behind the body.');
  await b.press('Shift+{', { after: 800 });
  step('Press [[⌘ 2]] for the **Rig** page. A rule says how a part moves by itself, so nobody has to animate it.');
  await b.press('Meta+2', { after: 900 });
  step('With the ear picked, click **Swing** under **Add a rule**. It now hangs from its joint and turns when the head moves.');
  await b.click('text=Swing', { after: 700 });
  step('Set **Joint Y** to `30`: the joint goes to the bottom of the ear, where it meets the head.');
  await b.press('Meta+1', { after: 500 }); await number('Joint Y', 30); await b.press('Meta+2', { after: 500 });
  step('Press [[Esc]] to go up to the body, and click **Look**. The whole head turns to the pointer; the eyes had this rule from the start.');
  await b.press('Escape'); await b.click('text=Look', { after: 700 });
  step('Press [[L]] for **Live** and move the mouse about. It looks at you, blinks, and the ears swing along.');
  await b.press('l', { after: 500 });
  for (const at of [[620, 260], [1000, 330], [900, 640], [560, 600], [960, 260], [720, 430]]) await b.move(at, { ms: 620 });
  await sleep(900);
  step('It is saved as you go: the green dot at the top says so. Press [[⌘ S]] to save at once.');
  await b.press('Meta+s', { after: 1400 });
}
