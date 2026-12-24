// A film made in the Studio: the real app, signed in to an empty practice account, and the moves every such film uses.
import { app } from './app.mjs';
import { browser, film, sleep } from './chrome.mjs';

export async function studio(name, { root, out, seed = {}, start, shoot = film, ...opts }, play) {
  const a = await app(root), b = await browser({ width: 1440, height: 900, pointer: shoot === film });
  for (const [called, data] of Object.entries(seed)) a.seed(called, data);
  // somebody saving a file must not reload what is being filmed
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const W = WebSocket; window.WebSocket = function (u, p) { return /^vite/.test(p) ? { addEventListener() {}, send() {}, close() {} } : new W(u, p); }; }` });
  try {
    await b.goto(`${a.url}/privacy`); await b.ev(a.signIn);
    await b.goto(`${a.url}/projects`); await b.until(`!!document.querySelector('.first, .project-card, [data-tour="new-project"]')`); await sleep(900);
    await start?.(b);
    await shoot(b, `${out}/${name}`, (f) => play({ a, b, ...f }), opts);
    if (b.errors.length) throw new Error(`the page said:\n${b.errors.join('\n')}`);
  } catch (e) { await b.shot(`${out}/${name}-failed.png`); throw e; } finally { a.stop(); await b.close(); }
}

/** what a person does over and over in the Studio */
/** the character drawn in the first Studio film: the later ones start with it on the dashboard */
export const PICO = `puppet Pico 480x480

body ellipse 206x213 at=0,20 pivot=0,106 fill=#59b89c look=8,6
  earL ellipse 52x73 at=-60.5,-103 pivot=0,30 z=-1 fill=#3f9a80 twin=earR swing=120,7,35
  use gems size=41.2 gap=98.5 y=-12.5
  use smile y=35.8 w=62.7 h=17.9 width=6.3
  use cheeks y=17.9 gap=116.4 size=30.5
`;
/** opens a project from the dashboard */
export async function open(b, name) { await b.click(`js=[...document.querySelectorAll('.card')].find((c) => c.querySelector('.card-name')?.textContent.trim() === ${JSON.stringify(name)})`); await b.until(`!!document.querySelector('.px-stage, .px-tabs')`); await sleep(900); }

export const hands = (b) => ({
  name: async (to) => { await b.fill('input[aria-label^="Its name"]', to); await b.press('Enter'); },
  paint: async (hex) => { await b.click('[aria-label^="Fill colour"]'); await b.fill('[aria-label="Fill hex"]', hex); await b.press('Enter'); await b.press('Escape', { quiet: true }); },
  /** the number beside a label in the panel on the right */
  number: async (label, to) => { await b.fill(`js=[...document.querySelectorAll('label.px-f')].find((l) => l.firstElementChild?.textContent === ${JSON.stringify(label)})?.querySelector('input:not([type=range])')`, String(to)); await b.press('Enter'); },
  /** a value at this moment, on the Animate page: a key is kept by itself */
  say: async (label, to) => { await b.fill(`js=[...document.querySelectorAll('.px-key')].find((l) => l.querySelector('span')?.textContent === ${JSON.stringify(label)})?.querySelector('input')`, String(to)); await b.press('Enter'); },
  /** the diamond beside a value: a key with what it is now */
  keep: (label) => b.click(`js=[...document.querySelectorAll('.px-key')].find((l) => l.querySelector('span')?.textContent === ${JSON.stringify(label)})?.querySelector('button')`, { after: 200 }),
  /** how the picked keys are reached */
  ease: (name) => b.click(`js=[...document.querySelectorAll('.px-eases button')].find((x) => x.textContent === ${JSON.stringify(name)})`, { after: 350 }),
  /** folds a group open, or shut */
  fold: (id) => b.click(`js=[...document.querySelectorAll('.px-row')].find((r) => r.querySelector('.px-name')?.textContent === ${JSON.stringify(id)})?.querySelector('.px-twirl')`, { after: 350 }),
  /** a field for words */
  word: async (label, to) => { await b.fill(`js=[...document.querySelectorAll('label.px-f')].find((l) => l.firstElementChild?.textContent === ${JSON.stringify(label)})?.querySelector('input')`, to); await b.press('Enter'); },
  /** one of a list. The list itself is drawn by the system, which a browser's film cannot see: so it is picked with the pointer on it */
  choose: async (label, to) => { const it = `[...document.querySelectorAll('label.px-f')].find((l) => l.firstElementChild?.textContent === ${JSON.stringify(label)} || l.title === ${JSON.stringify(label)})?.querySelector('select') ?? document.querySelector('select[aria-label="${label}"]')`; await b.until(`!!${`(${it})`}`); await b.ev(`window.__list = ${it}, 0`); /* a tooltip takes the title away while the pointer is there */ await b.move('js=window.__list'); await sleep(350); await b.ev(`(() => { const e = window.__list, o = [...e.options].find((x) => x.textContent.trim() === ${JSON.stringify(to)} || x.value === ${JSON.stringify(to)}); if (!o) throw new Error('no ${to}: ' + [...e.options].map((x) => x.textContent)); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, o.value); e.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(700); },
  /** where a point of the character's canvas is in the window */
  at: (x, y) => b.ev(`(() => { const p = document.querySelector('.px-plate').getBoundingClientRect(), w = parseInt(document.querySelector('.topbar > .px-note').textContent); return [p.x + ${x} * p.width / w, p.y + ${y} * p.width / w]; })()`),
  /** one more rule for what is picked */
  rule: (label) => b.click(`js=[...document.querySelectorAll('.px-addrules button')].find((x) => x.querySelector('b').textContent === ${JSON.stringify(label)})`, { after: 700 }),
  /** the playhead, a tenth of a second at a time */
  time: async (ms) => { const t = await b.ev(`document.querySelector('.px-clock').textContent`), by = Math.round((ms - (Number(t.slice(0, 2)) * 1000 + Number(t.slice(3)))) / 100); for (let i = 0; i < Math.abs(by); i++) await b.press(by > 0 ? 'Shift+ArrowRight' : 'Shift+ArrowLeft', { after: 110 }); await sleep(250); },
  /** a key on the timeline */
  key: (target, prop, t) => `js=[...document.querySelectorAll('[data-key]')].find((k) => { const r = JSON.parse(k.dataset.key); return r.target === '${target}' && r.prop === '${prop}' && r.t === ${t}; })`,
  /** puts one row of the Layers list on another */
  onto: (id, to) => { const r = (x) => `js=[...document.querySelectorAll('.px-row')].find((r) => r.querySelector('.px-name')?.textContent === ${JSON.stringify(x)})`; return b.carry(r(id), r(to), { after: 700 }); },
  row: (id) => `js=[...document.querySelectorAll('.px-row')].find((r) => r.querySelector('.px-name')?.textContent === ${JSON.stringify(id)})`,
  /** a row of the Layers list */
  part: (id) => b.click(`js=[...document.querySelectorAll('.px-row')].find((r) => r.querySelector('.px-name')?.textContent === ${JSON.stringify(id)})`, { dx: 0.4 }),
});
