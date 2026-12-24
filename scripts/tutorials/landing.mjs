// The Studio on the landing page: its five pages, a few seconds each, and four things from close by. No words, no keys: the page has those.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from './chrome.mjs';
import { seed as arm } from './weights.mjs';
import { hands, open, studio } from './studio.mjs';

const example = (name) => ({ puppet: readFileSync(join(import.meta.dirname, `../../packages/studio/src/puppet/characters/${name}.bloobypuppet`), 'utf8') }), Volt = example('volt'), Mika = example('mika');
const tab = (name) => `js=[...document.querySelectorAll('.px-tab')].find((x) => x.textContent.replace('×', '').trim() === '${name}')`, bar = 'input[type=range][aria-label="progress"]', part = (b, id) => hands(b).part(id), of = (name) => `js=[...document.querySelectorAll('.px-cardname')].find((x) => x.querySelector('b').textContent === '${name}')`;
/** opens it on a page, before the film begins */
const on = async (b, name, page) => { await open(b, name); if (page > 1) await b.press(`Meta+${page}`, { after: 700 }); };

/** what is open when it starts, what is done, and which piece of the window is shown: x, y, wide, high */
export const clips = {
  'studio-draw': { start: async (b) => { await b.click('[data-tour="new-project"]'); await b.click('text=Blooby Puppet'); await b.click('text=An empty stage'); await b.fill('#pname', 'Pico'); await b.press('Enter'); await b.until(`!!document.querySelector('.px-begin')`); await sleep(700); }, async play({ b, fast }) {
    const { name, paint } = hands(b);
    await b.press('o'); await b.drag([565, 265], [875, 585], { ms: 700 }); await fast(() => name('body'), 5); await fast(() => paint('59b89c'), 3);
    await b.click('text=gems', { after: 350 }); await b.click('text=smile', { after: 350 }); await b.click('text=cheeks', { after: 450 });
    await b.press('Escape'); await b.press('o'); await b.drag([590, 215], [668, 325], { ms: 600 }); await fast(async () => { await name('earL'); await paint('3f9a80'); }, 5); await b.click('text=⇋ Mirror', { after: 300 }); await b.press('Shift+{', { after: 500 });
    await b.press('l', { after: 200 }); for (const at of [[1000, 300], [560, 560], [900, 640], [720, 430]]) await b.move(at, { ms: 480 });
  } },
  'studio-rig': { seed: { Volt }, start: async (b) => { await on(b, 'Volt', 2); await part(b, 'torso'); await b.pinch([700, 690], 0.35); }, async play({ b }) {
    const { at } = hands(b);
    await sleep(400); await b.drag(await at(240, 566), [0, 62, 'by'], { ms: 1100, after: 300 }); await b.press('Meta+z', { after: 300 });
    await b.drag(await at(271, 658), [96, -84, 'by'], { ms: 1100, after: 400 }); await b.press('Meta+z', { after: 300 });
    await part(b, 'carry'); await b.drag(await at(246, 526), [10, -150, 'by'], { ms: 1200, after: 300 }); await b.drag(await at(253, 429), [60, 90, 'by'], { ms: 900, after: 500 }); await b.press('Meta+z', { after: 200 }); await b.press('Meta+z', { after: 500 });
  } },
  'studio-animate': { seed: { Volt }, start: async (b) => { await on(b, 'Volt', 3); await b.click(tab('toss')); await part(b, 'battery'); await b.press('Home'); }, async play({ b }) {
    await b.press(' ', { after: 2100 }); await b.press('Home', { after: 200 }); await b.press(' ', { after: 520 }); await b.press(' ', { after: 200 }); await b.click('text=Onion skin', { after: 1100 }); await b.press('g', { after: 900 });
    await b.press('g', { after: 300 }); await b.click('text=Onion skin'); await b.click(tab('walk'), { after: 200 }); await b.press(' ', { after: 2600 }); await b.press(' ');
  } },
  'studio-states': { seed: { Volt }, start: (b) => on(b, 'Volt', 4), async play({ b }) {
    await sleep(700); await b.drag(bar, [40, 0, 'by'], { dx: 0.06, ms: 1300, after: 500 }); await b.click(bar, { dx: 0.99, after: 5400 }); await b.click(bar, { dx: 0.02, after: 1200 });
  } },
  'studio-deliver': { seed: { Volt }, start: (b) => on(b, 'Volt', 5), async play({ b }) {
    for (const p of [[300, 200], [560, 600]]) await b.move(p, { ms: 600 });
    await b.click(of('JavaScript'), { after: 2000 }); await b.click(of('JavaScript'), { after: 300 }); await b.move(of('dotLottie')); await sleep(700);
    await b.ev(`document.querySelector('.px-big').scrollIntoView({ block: 'center', behavior: 'smooth' })`); await sleep(600); await b.move('text=MP4'); await sleep(500); await b.move('text=GIF'); await sleep(900);
  } },
  weights: { crop: [500, 60, 940, 588], seed: { Pico: { puppet: arm.Pico.puppet.replace(/^  watch.*\n.*dial.*\n/m, '') } }, start: async (b) => { await on(b, 'Pico', 2); await part(b, 'arm'); }, async play({ b }) {
    const { at } = hands(b), goal = `js=document.querySelector('.px-goal')`;
    await b.click('text=Weights', { after: 700 }); await b.click(`js=[...document.querySelectorAll('.px-pie')].filter((g) => g.querySelectorAll('path').length > 1)[0]`, { after: 500 }); await b.drag('js=document.querySelector(".px-share input")', [34, 0, 'by'], { ms: 900, after: 700 }); await b.click('text=Automatic', { after: 500 }); await b.press('Escape', { after: 300 });
    await b.drag(goal, await at(330, 300), { ms: 900, after: 200 }); await b.drag(goal, await at(410, 250), { ms: 900, after: 200 }); await b.drag(goal, await at(376, 178), { ms: 800, after: 300 }); await part(b, 'arm'); await sleep(500);
  } },
  reach: { crop: [330, 300, 800, 500], seed: { Volt }, start: async (b) => { await on(b, 'Volt', 2); await b.pinch([700, 700], 0.55); await part(b, 'footF'); await sleep(300); }, async play({ b }) {
    const { at } = hands(b);
    await b.drag(await at(271, 658), [110, -120, 'by'], { ms: 1200, after: 250 }); await b.press('Meta+z', { after: 300 });
    await part(b, 'torso'); await b.drag(await at(240, 566), [0, 84, 'by'], { ms: 1200, after: 350 }); await b.drag(await at(240, 566 + 48), [70, -40, 'by'], { ms: 900, after: 500 }); await b.press('Meta+z', { after: 200 }); await b.press('Meta+z', { after: 600 });
  } },
  input: { crop: [0, 44, 880, 550], seed: { Volt }, start: async (b) => { await on(b, 'Volt', 4); await b.pinch([694, 330], 0.4); }, async play({ b }) {
    await sleep(400); await b.drag(bar, [52, 0, 'by'], { dx: 0.06, ms: 1500, after: 700 }); await b.drag(bar, [-30, 0, 'by'], { dx: 0.6, ms: 900, after: 700 }); await b.drag(bar, [44, 0, 'by'], { dx: 0.28, ms: 1100, after: 700 }); await b.click(bar, { dx: 0.02, after: 1100 });
  } },
  live: { crop: [300, 50, 800, 500], seed: { Mika }, start: async (b) => { await on(b, 'Mika', 2); await b.press('l'); await b.pinch([694, 330], 0.25); }, async play({ b }) {
    for (const p of [[420, 180], [980, 200], [1010, 470], [560, 500], [380, 330], [700, 120], [960, 420], [694, 300]]) await b.move(p, { ms: 620 }); await sleep(500);
  } },
};
export const make = (name) => ({ out, root }) => { const c = clips[name]; return studio(name, { root, out, seed: c.seed, strip: false, crop: c.crop, start: c.start }, c.play); };
