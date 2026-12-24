// What it does when: two states, a trigger, a tap, and the files an app takes.
import { sleep } from './chrome.mjs';
import { hands, open, PICO, studio } from './studio.mjs';

export const seed = { Pico: { puppet: `${PICO}
clip breathe 3200 loop
  body.q=1@0,1.03@1600,1@3200

clip hop 1000
  body.y=0@0,0@200,-90@500/out,0@700/in
  body.q=1@0,.84@200,1.08@500,.84@700,1@900
` } };
export default (o) => studio('states', { ...o, seed }, play);
export async function play({ b, step, skip }) {
  const { choose, word } = hands(b);
  step('Open **Pico** again. It has the `hop` from the last tutorial and a slow `breathe`.');
  await skip(() => open(b, 'Pico'));
  step('Press [[⌘ 4]] for the **States** page and click **Make the first one**. It is called `idle` and plays `breathe`.');
  await b.press('Meta+4', { after: 800 }); await b.click('.px-time .btn.tonal', { after: 900 });
  step('Click **State**. In the panel on the right name it `hops`, press [[↵ Enter]], and under **Does** pick **hop**.');
  await b.click('js=[...document.querySelectorAll(".px-time .btn.tonal")].find((x) => x.textContent.trim() === "State")', { after: 600 });
  await word('Name', 'hops'); await b.click('js=[...document.querySelectorAll(".px-side button")].find((x) => x.textContent.trim() === "hop")', { after: 500 });
  step('Under **Then**, set **Goes to** to **idle**. When the hop is over it goes back by itself.');
  await choose('Goes to', 'idle');
  step('On the left, under **Add an input**, click **Trigger**. Inputs are all your app ever sees. This one is called `poke`.');
  await b.click('text=Trigger', { after: 900 });
  step('Drag from the dot on **idle** to **hops**. The line says when it happens: on `poke`.');
  await b.drag('js=[...document.querySelectorAll(".px-node-card")].find((x) => x.textContent.includes("idle")).querySelector(".px-port")', card('hops'), { ms: 900, after: 900 });
  step('Try it: **Fire** beside `poke`. It hops and comes back to `idle`; the green dot shows where it is.');
  await b.click('text=Fire', { after: 1700 });
  step('Make a tap do the same: press [[⌘ 2]], click the body, and add the **Tap** rule. It fires `poke`.');
  await b.press('Meta+2', { after: 600 }); await b.click([700, 560]); await b.click('text=Tap', { after: 900 });
  step('Back on **States** with [[⌘ 4]], tap the character itself.');
  await b.press('Meta+4', { after: 600 }); await b.click([694, 330], { after: 1700 });
  step('Press [[⌘ 5]] for **Deliver**. Pick what your app is made with; the card shows the lines to paste.');
  await b.press('Meta+5', { after: 900 });
  await b.click('js=[...document.querySelectorAll(".px-cardname")].find((x) => x.querySelector("b").textContent === "React")', { after: 1500 });
  step('Click the size on the right to download it. `Pico.tsx` is one file with nothing to install; `it.current.fire("poke")` is your button, your game or your server making it hop.');
  await b.move('js=[...document.querySelectorAll(".px-card")].find((x) => x.querySelector("b").textContent === "React").querySelector("header > button:last-child, header .btn")'); await sleep(2200);
}
const card = (name) => `js=[...document.querySelectorAll('.px-node-card')].find((x) => x.querySelector('b')?.textContent === '${name}')`;
