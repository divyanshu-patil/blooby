// A character from an empty stage, in the Studio: shapes, a face, a mirrored part, and the rules that make it look at you.
import { app } from './app.mjs';
import { browser, film, sleep } from './chrome.mjs';

export default async function ({ root, out }) {
  const a = await app(root), b = await browser({ width: 1440, height: 900 });
  try {
    await b.goto(`${a.url}/privacy`); await b.ev(a.signIn); await b.goto(`${a.url}/projects`); await b.until(`!!document.querySelector('.first')`); await sleep(900);
    const name = async (to) => { await b.fill(`input[title*='Its name']`, to); await b.press('Enter'); };
    const paint = async (hex) => { await b.click('[aria-label^="Fill colour"]'); await b.fill('[aria-label="Fill hex"]', hex); await b.press('Enter'); await b.press('Escape', { quiet: true }); };
    await film(b, `${out}/draw`, async ({ step, skip }) => {
      step('Click **New project**, then **Blooby Puppet**, then **An empty stage**.');
      await b.click('[data-tour="new-project"]'); await b.click('text=Blooby Puppet'); await b.click('text=An empty stage');
      step('Give it a name and press [[↵ Enter]].');
      await b.fill('#pname', 'Pico'); await b.press('Enter');
      await skip(async () => { await b.until(`!!document.querySelector('.px-begin')`); await sleep(700); });
      step('Press [[O]] for the ellipse tool and drag on the stage. This is the body.');
      await b.press('o'); await b.drag([565, 265], [875, 585], { ms: 1100 });
      step('Name it at the top right: type `body` and press [[↵ Enter]]. Rules and animations will call it that.');
      await name('body');
      step('Click the colour under **Paint**, type `59b89c` and press [[↵ Enter]].');
      await paint('59b89c');
      step('On the left, under **Ready-made parts**, click **gems** for eyes, then **smile**, then **cheeks**. They go on the body, in the right size, and already blink.');
      await b.click('text=gems', { after: 600 }); await b.click('text=smile', { after: 600 }); await b.click('text=cheeks', { after: 800 });
      step('Press [[Esc]] until the body is selected: each press goes up to what a part hangs on.');
      await b.press('Escape'); await sleep(300);
      step('Press [[O]] again and drag a small ear at the top left. Name it `earL`.');
      await b.press('o'); await b.drag([590, 215], [668, 325], { ms: 800 }); await name('earL'); await paint('3f9a80');
      step('Click **Mirror**. The other ear is now a copy that follows this one.');
      await b.click('text=⇋ Mirror', { after: 700 });
      step('Press [[[]] to send the ears behind the body.');
      await b.press('[', { after: 800 });
      step('Press [[⌘ 2]] for the **Rig** page. This is where parts get their rules.');
      await b.press('Meta+2', { after: 700 });
    });
    await b.shot(`${out}/draw-end.png`);
    console.log(b.errors, [...a.projects.values()].at(-1)?.data?.puppet);
  } catch (e) { await b.shot(`${out}/fail.png`); throw e; } finally { a.stop(); await b.close(); }
}
