// The robot with the battery, a piece at a time. Each film opens it with the one thing missing that the film makes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from './chrome.mjs';
import { hands, open, studio } from './studio.mjs';

const VOLT = readFileSync(join(import.meta.dirname, '../../packages/studio/src/puppet/characters/volt.bloobypuppet'), 'utf8');
/** without the blocks and lines that start like this: a clip goes with its keys, a part with what is on it */
export const without = (text, ...starts) => { let deep = -1; return text.split('\n').filter((l) => { const d = l.search(/\S/); if (d < 0) return true; if (deep >= 0 && d > deep) return false; deep = starts.some((s) => l.trim().startsWith(s)) ? d : -1; return deep < 0; }).join('\n'); };
export const put = (text, from, to) => { if (!text.includes(from)) throw new Error(`Volt has no "${from}" any more`); return text.replace(from, to); };
// the stars are for the last film only: without them the list of layers fits
const PLAIN = without(VOLT, 'sparks group', 'clip burst'), still = without(PLAIN, 'state ', 'on ', 'clip ', 'pose ');

export const seeds = {
  // the front leg as three loose plates, where they are on the bones; the right arm not there yet
  bones: { Volt: { puppet: put(without(still, 'thighF bone', 'progress'), '    hips rect', `    thighFPlate rect 80x32 r=16 at=39.3,127.2 rot=62 fill=shell z=-1
    shinFPlate rect 74x28 r=14 at=40.8,170.3 rot=114 fill=shell z=-1
      stripeF rect 9x28 r=0 at=8,0 fill=shade mask=^
    kneeF ellipse 34x34 at=50.5,148.4 fill=leaf z=-1
      capF ellipse 14x14 fill=shell
    hips rect`).replace(' twin=armR', '') } },
  reach: { Volt: { puppet: put(still, ' ik=footF', '') } },
  walk: { Volt: { puppet: still } },
  battery: { Volt: { puppet: without(still, 'low rect', 'full rect', 'input progress') } },
  toss: { Volt: { puppet: without(PLAIN, 'state ', 'on ', 'clip toss', 'clip cheer') } },
  states: { Volt: { puppet: without(VOLT, 'state ', 'on ') } },
};
const make = (name, play) => (o) => studio(`volt-${name}`, { ...o, seed: seeds[name] }, play);
export const ofState = (name) => `js=[...document.querySelectorAll('.px-node-card')].find((x) => x.querySelector('b')?.textContent === '${name}')`, port = (name) => `${ofState(name)}.querySelector('.px-port')`, chip = (name) => `js=[...document.querySelectorAll('.px-side .px-chips button')].find((x) => x.textContent.trim() === '${name}')`;
/** a new clip, so long, going round or not */
export const clip = async (b, name, ms, loop = true) => { const { number } = hands(b); await b.click('text=+ Clip', { after: 400 }); await b.type(name); await b.press('Enter', { after: 400 }); if (!(await b.ev(`!![...document.querySelectorAll('label.px-f')].find((l) => l.firstElementChild?.textContent === 'Length')`))) await b.click('text=Clip', { after: 400 }); await number('Length', ms); if (!loop) await b.click('[title^="Goes round and round"]', { after: 300 }); };

export const plays = {
  async bones({ b, step, skip, fast }) {
    const { part, at, name, onto } = hands(b);
    step('**Volt** is drawn, but the front leg is only three plates lying next to each other: lift the thigh and the shin stays behind. Open it and press [[⌘ 2]] for **Rig**.');
    await skip(() => open(b, 'Volt')); await b.press('Meta+2', { after: 700 }); await part('torso'); await sleep(500);
    step('Pinch, or [[⌘]] and the wheel, to get close to the leg.');
    await b.pinch(await at(285, 690), 1.05, { ms: 700 }); await sleep(500);
    step('With the torso selected press [[B]], so the leg will hang from it. Click the hip, the knee and the ankle.');
    await b.press('b', { after: 700 }); await b.click(await at(268, 572), { after: 700 }); await b.click(await at(290.5, 614.4), { after: 800 }); await b.click(await at(271, 658.2), { after: 1000 });
    step('[[Esc]], [[V]], and a name for each: `thighF` and `shinF`.');
    await b.press('Escape', { after: 400 }); await b.press('v', { after: 400 });
    await fast(async () => { await part('bone'); await name('thighF'); await part('bone2'); await name('shinF'); });
    step('Armour does not bend, so it is not bound to the bones: it hangs from them. In **Layers** drag `thighFPlate` onto `thighF`. It stays exactly where it was.');
    await onto('thighFPlate', 'thighF'); await sleep(700);
    step('The same for the shin and the knee, both onto `shinF`: a knee cap goes where the shin goes.');
    await fast(async () => { await onto('shinFPlate', 'shinF'); await onto('kneeF', 'shinF'); }, 2);
    step('Pull the knee. The whole leg goes with it, plates and all.');
    await b.drag(await at(290.5, 614.4), [96, -52, 'by'], { ms: 1100, after: 500 }); await b.drag(await b.ev(`(() => { const r = [...document.querySelectorAll('.px-tip')].map((x) => x.getBoundingClientRect()).sort((p, q) => q.y - p.y)[0]; return [r.x + r.width / 2, r.y + r.height / 2]; })()`), [70, 0, 'by'], { ms: 900, after: 900 });
    await b.press('Meta+z', { after: 300 }); await b.press('Meta+z', { after: 600 });
    step('The left arm has its bones already. Press [[0]] to see all of him, select `armL` and click **Mirror**: the other arm, bones and plates, that follows this one.');
    await b.press('0', { after: 700 }); await part('armL'); await sleep(500); await b.click('text=⇋ Mirror', { after: 2200 });
  },

  async reach({ b, step, skip }) {
    const { part, at, rule } = hands(b);
    step('Volt’s feet are groups of their own, on the ground and not on the legs. Open him, press [[⌘ 2]] and go close.');
    await skip(() => open(b, 'Volt')); await b.press('Meta+2', { after: 700 }); await part('shinF'); await b.pinch(await at(265, 690), 0.95, { ms: 700 }); await sleep(500);
    step('With `shinF` selected click **IK**. There is a foot right where the shin ends, so it takes that as its target.');
    await rule('IK'); await sleep(1500);
    step('Drag the foot. The knee works itself out.');
    await b.drag(await at(271, 658), [74, -92, 'by'], { ms: 1300, after: 900 }); await b.press('Meta+z', { after: 700 });
    step('A knee has one way to bend. **Flip bend** turns it round, for a bird or a horse. Volt’s was right the first time, so click it again.');
    await part('shinF'); await sleep(300); await b.click('text=Flip bend', { after: 1500 }); await b.click('text=Flip bend', { after: 900 });
    step('What the feet are for: select the `torso` and push it down. The feet stay on the ground and both knees bend. That is a crouch, in one drag.');
    await part('torso'); await sleep(400); await b.drag(await at(240, 566), [0, 66, 'by'], { ms: 1300, after: 1000 }); await b.press('Meta+z', { after: 700 });
    step('His hands are held in the same way. Press [[0]], select `carry`, the battery with both hands on it, and lift it. The arms follow.');
    await b.press('0', { after: 600 }); await part('carry'); await sleep(400); await b.drag(await at(246, 526), [0, -96, 'by'], { ms: 1400, after: 700 }); await b.drag(await at(246, 430), [46, 60, 'by'], { ms: 1000, after: 900 });
    await b.press('Meta+z', { after: 300 }); await b.press('Meta+z', { after: 900 });
  },

  async walk({ b, step, skip, fast }) {
    const { part, at, say, time, key, ease, keep } = hands(b);
    step('A walk is one foot, done once. Open Volt, press [[⌘ 3]] and make a clip `walk` of 800 ms, two steps, that goes round.');
    await skip(() => open(b, 'Volt')); await b.press('Meta+3', { after: 700 }); await fast(async () => { await clip(b, 'walk', 800); await b.pinch(await at(240, 690), 0.5, { ms: 500 }); await part('footF'); });
    step('**Contact.** At 0 the front foot is ahead and on its heel: **Move X** `36`, **Rotate** `-16`.');
    await say('Move X', 36); await say('Rotate', -16); await keep('Move Y'); await sleep(700);
    step('At 100 it is flat: **Rotate** `0`. At 400, half way, it is behind: **Move X** `-36`.');
    await time(100); await say('Rotate', 0); await time(300); await keep('Rotate'); await time(400); await say('Move X', -36); await keep('Move Y'); await sleep(500);
    step('While it is down the ground carries it along, at one speed. Click the key at 400 and pick **Even**.');
    await b.click(key('footF', 'x', 400), { after: 600 }); await ease('Even'); await sleep(900);
    step('**Lift.** Off the toes at 500, `26`; up and forward at 600: **Move Y** `-40`. At 800 it is back where it began.');
    await fast(async () => { await time(500); await say('Rotate', 26); await time(600); await say('Move Y', -40); await say('Rotate', 14); await time(800); await say('Move X', 36); await say('Move Y', 0); await say('Rotate', -16); }, 2); await sleep(600);
    step('The back foot does the same half a round later. [[⌘ A]] and [[⌘ C]] copy the keys, then select `footB`, go to 400 and press [[⌘ V]].');
    await b.press('Meta+a', { after: 600 }); await b.press('Meta+c'); await part('footB'); await fast(() => time(400)); await b.press('Meta+v', { after: 1200 });
    step('The clip goes round, so what ran over its end came in at the start. Both feet walk.');
    await b.press(' ', { after: 3400 }); await b.press(' ', { after: 300 }); await b.press('Home');
    step('The weight: the `torso` sinks as a foot takes it, `11` at 100, and is highest as the other one passes, `-4` at 300.');
    await part('torso'); await fast(async () => { await say('Move Y', 4); await time(100); await say('Move Y', 11); await time(300); await say('Move Y', -4); await time(800); await say('Move Y', 4); }, 2);
    step('Twice a round, so copy those three to 400. The feet stay on the ground while the body moves: that is what the targets are for.');
    await b.click(key('torso', 'y', 0)); for (const t of [100, 300]) await b.click(key('torso', 'y', t), { modifiers: 8, after: 200 }); await b.press('Meta+c'); await fast(() => time(400)); await b.press('Meta+v', { after: 700 });
    step('Press [[Space]]. Two feet and a torso; knees, hips and arms have not one key.');
    await b.press(' ', { after: 5600 }); await b.press(' ');
  },

  async battery({ b, step, skip, fast }) {
    const { part, at, name, choose, rule, number, word, fold } = hands(b), bar = 'input[type=range][aria-label="progress"]';
    step('Volt’s battery is empty: a glass, `well`, in a dark case. Open him and select the glass.');
    await skip(() => open(b, 'Volt')); await fast(async () => { await fold('battery'); await part('well'); await b.pinch(await at(246, 526), 0.6, { ms: 500 }); });
    step('Press [[R]] and draw a block over all of the glass. Call it `level`, and pick `amber` from his own colours.');
    await b.press('r'); await b.drag(await at(160, 490), await at(332, 562), { ms: 900 }); await fast(() => name('level')); await choose('Fill: from the palette', 'amber');
    step('It should show only inside the glass. Under **Mask and blend** set **Only inside** to `well`. Nothing seems to change, but its edges are cut now.');
    await b.click('text=Mask and blend', { after: 400 }); await choose('Only inside', '^'); await sleep(1300);
    step('How full is not a clip: your app knows it. Press [[⌘ 4]], click **Number**, call it `progress` and let it go to 100.');
    await b.press('Meta+4', { after: 700 }); await b.click('text=Number', { after: 700 }); await fast(async () => { await word('Name', 'progress'); await number('Most', 100); }, 2);
    step('Press [[⌘ 2]], select `level` and click **Drive**. An input moves a part, all the time and with no keys.');
    await b.press('Meta+2', { after: 600 }); await part('level'); await rule('Drive'); await sleep(700);
    step('`progress` moves **Move X**, from `-172`, left of the glass and out of sight, to `0`, all the way in.');
    await choose('The input that moves it', 'progress'); await choose('What it moves', 'x'); await b.fill(value(0), '-172'); await b.press('Enter'); await b.fill(value(1), '0'); await b.press('Enter', { after: 900 });
    step('Back to [[⌘ 4]]. Pull `progress`, as your app will. It arrives on a spring, which **Stiffness** and **Damping** set.');
    await b.press('Meta+4', { after: 400 }); await b.press('0', { quiet: true }); await b.drag(bar, [34, 0, 'by'], { dx: 0.08, ms: 1300, after: 1100 }); await b.drag(bar, [-16, 0, 'by'], { dx: 0.62, ms: 800, after: 900 }); await b.click(bar, { dx: 0.96, after: 1400 });
    step('[[⌘ 5]], **JavaScript**: the line for your app is `m.set("progress", 100)`.');
    await b.press('Meta+5', { after: 900 }); await b.press('0', { quiet: true }); await b.click(delivered('JavaScript'), { after: 3000 });
  },

  async toss({ b, step, skip, fast }) {
    const { part, say, time, key, ease, keep } = hands(b), all = (t, list) => async () => { await time(t); for (const [k, v] of list) await say(k, v); };
    step('The throw. Open Volt, press [[⌘ 3]] and make a clip `toss`: 1700 ms, played once.');
    await skip(() => open(b, 'Volt')); await b.press('Meta+3', { after: 700 }); await fast(async () => { await clip(b, 'toss', 1700, false); await part('battery'); });
    step('First the battery, by itself. Keep **Move Y** at 300, `-330` at 800, `0` again at 1300.');
    await time(300); await keep('Move Y'); await keep('Rotate'); await fast(() => time(800)); await say('Move Y', -330); await fast(() => time(1300)); await say('Move Y', 0); await sleep(500);
    step('What is thrown slows down on its way up and speeds up coming down. Click the key at 800 and pick **Slows down**, the one at 1300 and pick **Speeds up**.');
    await b.click(key('battery', 'y', 800), { after: 500 }); await ease('Slows down'); await b.click(key('battery', 'y', 1300), { after: 500 }); await ease('Speeds up'); await sleep(500);
    step('And one turn in the air: **Rotate** `360` at 1300, **Even**, since nothing in the air slows a spin.');
    await say('Rotate', 360); await b.click(key('battery', 'rot', 1300), { after: 400 }); await ease('Even'); await b.press('Home'); await b.press(' ', { after: 2100 }); await b.press(' ', { quiet: true });
    step('Now what throws it. `torso` down at 300, the crouch: `30`. Up and past at 500: `-6`. The feet are IK targets, so the knees bend.');
    await part('torso'); await b.press('Home'); await keep('Move Y'); await fast(async () => { await time(300); await say('Move Y', 30); await time(500); await say('Move Y', -6); await time(800); await say('Move Y', 0); }, 2);
    step('Landing: still at 1200, `30` at 1400 as he takes the weight, up again at 1700. Without this it lands like paper.');
    await fast(async () => { await time(1200); await keep('Move Y'); await time(1400); await say('Move Y', 30); await time(1700); await say('Move Y', 0); }, 2);
    step('The hands let go. Select `handL`: **Both sides** is on, so the right one does the same the other way round. Up and open at 500, back at 1300.');
    await part('handL'); await fast(async () => { await time(300); for (const k of ['Move X', 'Move Y', 'Rotate']) await keep(k); }); await fast(all(500, [['Move X', -62], ['Move Y', -134], ['Rotate', -90]]), 1.5); await fast(async () => { await time(1100); for (const k of ['Move X', 'Move Y', 'Rotate']) await keep(k); await all(1300, [['Move X', 0], ['Move Y', 0], ['Rotate', 0]])(); });
    step('And he watches it. [[Esc]] until nothing is on anything, then **Gaze Y**: `-1` is up, at 700, and `0.6` at 1300, where it lands. Head, eyes and antennae follow by their own rules.');
    for (let i = 0; i < 4; i++) await b.press('Escape', { after: 160 }); await fast(async () => { await b.press('Home'); await keep('Gaze Y'); await time(700); await say('Gaze Y', -1); await time(900); await keep('Gaze Y'); await time(1300); await say('Gaze Y', 0.6); await time(1700); await say('Gaze Y', 0); }, 2);
    step('[[Home]] and [[Space]]. Crouch, throw, wait, catch, settle.');
    for (let i = 0; i < 2; i++) { await b.press('Home', { quiet: i > 0 }); await b.press(' ', { after: 2700, quiet: i > 0 }); }
  },

  async states({ b, step, skip, fast }) {
    const { word, choose } = hands(b), bar = 'input[type=range][aria-label="progress"]', add = 'js=[...document.querySelectorAll(".px-time .btn.tonal")].find((x) => x.textContent.trim() === "State")', test = async (op, n) => { await choose('What is looked at', 'progress'); await choose('Compared with', op); await b.fill('.px-test input', String(n)); await b.press('Enter', { after: 500 }); };
    step('He can walk, toss and cheer, but nobody has said when. Open him, press [[⌘ 4]] and click **Make the first one**. Call it `walking`.');
    await skip(() => open(b, 'Volt')); await b.press('Meta+4', { after: 800 }); await b.click('.px-time .btn.tonal', { after: 700 }); await b.click('.px-node-card', { after: 400 }); await word('Name', 'walking');
    step('A second one with **State**: `cheering`. It looks like `joy`, and does `cheer` and `burst` at the same time.');
    await b.click(add, { after: 500 }); await word('Name', 'cheering'); await b.click(chip('joy')); await b.click(chip('cheer')); await b.click(chip('burst'), { after: 700 });
    step('**Tells the app** sends your app a word when he gets here, to play a sound or to give the prize: `celebrate`.');
    await word('Tells the app', 'celebrate'); await sleep(600);
    step('The third, `tossing`, does `toss` with the pose `watch`. Under **Then** it **Goes to** `cheering` by itself, once the clip is over.');
    await fast(async () => { await b.click(add, { after: 500 }); await word('Name', 'tossing'); await b.click(chip('watch')); await b.click(chip('toss')); }, 2); await choose('Goes to', 'cheering'); await sleep(900);
    step('Drag from the dot of `walking` to `tossing`. The line holds a condition: `progress`, `>=`, `100`.');
    await b.drag(port('walking'), ofState('tossing'), { ms: 900, after: 700 }); await test('>=', 100); await sleep(600);
    step('And a way back, from `cheering` to `walking`: `progress` `<` `100`.');
    await b.drag(port('cheering'), ofState('walking'), { ms: 900, after: 700 }); await test('<', 100); await sleep(500);
    step('Now be the app. Pull `progress` up to 100. The battery fills, he throws it, catches it and cheers.');
    await b.drag(bar, [30, 0, 'by'], { dx: 0.06, ms: 1500, after: 900 }); await b.click(bar, { dx: 0.99, after: 5200 });
    step('Back to 0, and he walks again. Nobody told him to: the states did.');
    await b.click(bar, { dx: 0.02, after: 3000 });
    step('[[⌘ 5]]. **JavaScript** is all of this in one file, and one line runs it: `m.set("progress", 100)`. **dotLottie** has the same states for a Lottie player.');
    await b.press('Meta+5', { after: 900 }); await b.click(delivered('JavaScript'), { after: 2400 }); await b.move(`${delivered('JavaScript')}.closest('header').querySelector('.btn')`); await sleep(1200); await b.move(delivered('dotLottie')); await sleep(1400);
  },
};
const delivered = (name) => `js=[...document.querySelectorAll('.px-cardname')].find((x) => x.querySelector('b').textContent === '${name}')`, value = (i) => `js=document.querySelectorAll('.px-vals input')[${i}]`;
export const bones = make('bones', plays.bones), reach = make('reach', plays.reach), walk = make('walk', plays.walk), battery = make('battery', plays.battery), toss = make('toss', plays.toss), states = make('states', plays.states);
