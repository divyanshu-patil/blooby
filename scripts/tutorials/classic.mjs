// The round Blooby: a ready-made animation, recoloured, slowed down, and downloaded for an app.
import { sleep } from './chrome.mjs';
import { hands, studio } from './studio.mjs';

export default (o) => studio('classic', o, play);
export async function play({ b, step, skip }) {
  const { paint } = hands(b);
  step('Click **New project**, then **Blooby Classic**. Type `Hello` and press [[↵ Enter]].');
  await b.click('[data-tour="new-project"]'); await b.click('text=Blooby Classic'); await b.fill('#pname', 'Hello'); await b.press('Enter');
  await skip(async () => { await b.until(`!!document.querySelector('.preset, [title="Export"], .timeline, [data-tour="timeline"]')`).catch(() => {}); await sleep(1200); });
  step('On the left, under **Presets**, click one: here **Hii!**. It plays before you take it. There are 128.');
  await b.click('text=Hii!', { after: 2300 });
  step('Click **Add to project**. It is a clip on the timeline now, with every key it is made of below it.');
  await b.click('text=Add to project', { after: 900 });
  step('Press [[Space]] to play it, and [[Space]] again to stop.');
  await b.press(' ', { after: 2500 }); await b.press(' '); await b.press('Home');
  step('Click the mascot. Under **Design** on the right, click **Fill**, type `8ec5ff` and press [[↵ Enter]].');
  await b.click([700, 230], { after: 600 }); await paint('8ec5ff');
  step('Pull the right end of the clip to make it slower or quicker. All its keys come along.');
  await b.drag('.block-resize', [-220, 0, 'by'], { ms: 900, after: 700 });
  step('Drag one key to change when that happens, with [[⇧]] to pick several. [[⌘ Z]] takes it back.');
  await b.drag('js=[...document.querySelectorAll(".kfd")].filter((e) => e.getClientRects().length)[3]', [46, 0, 'by'], { ms: 600, after: 700 }); await b.press('Meta+z', { after: 700 });
  step('Press [[Space]] once more to see it.');
  await b.press('Home'); await b.press(' ', { after: 2400 }); await b.press(' ');
  step('Click **Export**. **.lottie** is one small file with the animation and its states; **Lottie JSON** is the animation alone. A film or a picture comes from here too.');
  await b.click('details.export > summary', { after: 900 });
  await b.move('js=[...document.querySelectorAll("button,[role=menuitem]")].find((x) => x.textContent.trim() === ".lottie" && x.getClientRects().length)'); await sleep(1800);
}
