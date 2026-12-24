// Your first character, from an empty folder to a component: a terminal on the left, `blooby preview` on the right.
import { browser, film, sleep } from './chrome.mjs';
import { terminal } from './terminal.mjs';

export default async function ({ cwd, out }) {
  const b = await browser({ width: 1440, height: 810 }), t = await terminal(b, { cwd, cols: 84, rows: 38, side: true });
  let page;
  await film(b, `${out}/cli`, async ({ step, skip }) => {
    step('Make a character file. `--from buddy` starts you with a whole animal that already waves, hops and sleeps.');
    await t.run('npx blooby new nori.bloobypuppet --from buddy');
    await sleep(900);
    step('Open it in your browser with `preview`. The `&` keeps the prompt free. Leave the page open: it follows the file.');
    await t.type('npx blooby preview nori.bloobypuppet &'); await t.enter();
    await skip(async () => { await t.until(/http:\/\/\S+:\d+\S*/); await sleep(900); });
    page = /http:\/\/[^\s\x1b]+/.exec(t.text())[0];
    await t.show(page); await sleep(1600); await t.enter(); await sleep(400);
    step('Click the character. It hops, because the file says `tap=poke` and `on poke -> hops`.');
    await b.click([1105, 400], { after: 1500 });
    step('Open the file in any editor. Here it is `nano`. The `colors` line has every colour once, by name.');
    await t.type('nano nori.bloobypuppet'); await t.enter(); await sleep(900);
    const key = async (label, raw, n = 1, ms = 120) => { await b.ev(`window.__show.keys([${JSON.stringify(label)}])`); for (let i = 0; i < n; i++) { t.raw(raw); await sleep(ms); } };
    step('Press [[↓]] twice to reach the colours, then [[→]] to the number after `fur=#`.');
    await key('↓', '\x1b[B', 2, 260); await key('→', '\x1b[C', 'colors fur=#'.length, 45); await sleep(500);
    step('Press [[Del]] six times, type `7cc47f`, and the fur is green. Do the same for `limb`.');
    await key('Del', '\x1b[3~', 6, 110); await t.type('7cc47f', 110);
    await key('→', '\x1b[C', ' limb=#'.length, 45); await key('Del', '\x1b[3~', 6, 90); await t.type('5fae68', 110); await sleep(300);
    step('Save with [[⌃ O]] and [[↵ Enter]]. The page beside it has already changed.');
    await b.ev(`window.__show.keys(['⌃','O'])`); t.raw('\x0f'); await sleep(700); await b.ev(`window.__show.keys(['↵ Enter'])`); t.raw('\r'); await sleep(1700);
    step('Leave the editor with [[⌃ X]].');
    await b.ev(`window.__show.keys(['⌃','X'])`); t.raw('\x18'); await sleep(900);
    step('Ask what is wrong with it. `look` makes a small picture of the moments you name and prints notes with it.');
    await t.run('npx blooby look nori.bloobypuppet 0 300ms 600ms --state waves'); await sleep(1400);
    step('Export. `live` picks what fits this app, so a React project gets a component. The last lines are all you need: its inputs, its triggers, and the line to paste.');
    await t.run('npx blooby export nori.bloobypuppet --format live -o src/'); await sleep(3200);
  });
  t.stop(); b.close();
}
