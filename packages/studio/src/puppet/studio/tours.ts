import { flushSync } from 'react-dom';
import type { DriveStep } from 'driver.js';
import type { TourEntry } from '../../kit/TourMenu';
import { parse, type Puppet } from '../doc';
import { addLines, addPart, partOf, under } from '../edit';
import { current, edit, goTo, select, ui, type Page, type Tool } from './state';

/**
 * The Studio's tours. Each step takes you to the page it is about, and every page has its own.
 *
 * The first one builds a character with you: on an empty stage, Next does what the step describes if
 * you have not done it yourself, so it always ends on something alive. On a character you already
 * have, Next only shows you round — a tour must never draw on somebody's work.
 */
let building = false;

const body = (p = current()) => p.parts.find((x) => !x.parent && x.shape) ?? p.parts.find((x) => !x.parent);
/** poses, clips, inputs and states written as lines, put in the character */
const merge = (p: Puppet, text: string) => { const q = parse(`puppet x 100\n${text}`).puppet; for (const k of ['clips', 'poses', 'inputs', 'layers'] as const) for (const x of q[k]) if (!(p[k] as { name: string }[]).some((y) => y.name === x.name)) (p[k] as unknown[]).push(x); };

interface Where { page: Page; at: string; tool?: Tool; live?: boolean; tab?: 'layers' | 'library'; side?: 'left' | 'right' | 'top' | 'bottom' }
/** `act` is a click on the way, always made; `make` is a change to the character, made only while building one. */
function step(where: Where, title: string, description: string, more: { act?: () => void; done?: (p: Puppet) => boolean; make?: () => void } = {}): DriveStep {
  return {
    element: () => {
      flushSync(() => { goTo(where.page); ui({ live: !!where.live, tool: where.tool ?? 'select' }); });
      if (where.tab) flushSync(() => document.querySelector<HTMLElement>(`[data-tour="px-${where.tab}"]`)?.click());
      return document.querySelector(`[data-tour="${where.at}"]`) ?? document.body;
    },
    popover: {
      title, description, side: where.side, align: 'center',
      onNextClick: (_el, _step, { driver }) => { more.act?.(); if (building && more.make && !more.done?.(current())) more.make(); driver.moveNext(); },
    },
  };
}
const yours = ' <em>Try it now, or press Next and it is done for you.</em>';

const draw: DriveStep[] = [
  step({ page: 'draw', at: 'px-tools', side: 'right' }, 'Pick a shape', 'These are the tools; rest the pointer on one and it says what it does. Take the <b>circle</b> (O) for a head.', { act: () => ui({ tool: 'ellipse' }) }),
  step({ page: 'draw', at: 'px-viewer', tool: 'ellipse' }, 'Draw the head', `Drag across the stage. <b>Shift</b> keeps it even, <b>Alt</b> draws from the middle.${yours}`, {
    done: (p) => p.parts.length > 0, make: () => select([edit((p) => addLines(p, 'head ellipse 230x210 at=0,20 fill=#8fd6c7 sticker=10,#fff,#0b2a2430')[0])]),
  }),
  step({ page: 'draw', at: 'px-inspector', side: 'left' }, 'Tune the shape', 'Everything about what is picked is here: size, a radius for each corner, smoothing, taper, bend, paint, outline and shadow. On the stage, the dots inside a corner round it too.'),
  step({ page: 'draw', at: 'px-library', tab: 'library', side: 'right' }, 'Give it a face', `The Library has eyes, mouths and cheeks that already blink and look around. Pick the head, then click <b>eyes</b> and <b>smile</b>.${yours}`, {
    done: (p) => p.parts.length > 2, make: () => edit((p) => { const b = body(p); if (b) addLines(p, 'use eyes y=-12 size=50\nuse smile y=52 w=54', b.id); }),
  }),
  step({ page: 'draw', at: 'px-layers', tab: 'layers', side: 'right' }, 'What is attached to what', 'The eyes sit <b>under</b> the head in this list, so they go wherever it goes. Drag one layer onto another to attach it, between two to put it in front or behind.'),
];
const rig: DriveStep[] = [
  step({ page: 'rig', at: 'px-page-rig', side: 'top' }, 'Rig: how it may move', 'Drawing is done; now each part gets a joint and a rule. No keyframes yet: rules work all the time, by themselves.'),
  step({ page: 'rig', at: 'px-viewer' }, 'Move it: drag the arrows', `What is picked has an orange <b>arrows</b> handle that moves it, with all it carries, and a <b>round arrow</b> that turns it. Or drag the drawing itself. Click the character to pick a part of it, click again to go one further in: head, eye, pupil. <em>Try it. Next adds a leaf on top, so there is something to swing.</em>`, {
    done: (p) => p.parts.some((x) => x.id.startsWith('leaf')), make: () => edit((p) => { const b = body(p); if (b) addLines(p, 'leaf drop 40x74 at=0,-128 pivot=0,34 fill=#3f8f6b z=-1', b.id); }),
  }),
  step({ page: 'rig', at: 'px-inspector', side: 'left' }, 'Give a part a rule', `Pick a part and add one. <b>Look</b> goes with the gaze, <b>Lag</b> trails behind like a hat, <b>Swing</b> hangs like an earring, <b>Limit</b> is where it must stop, <b>Grab</b> lets people drag it.${yours}`, {
    done: (p) => !!body(p)?.look, make: () => edit((p) => { const b = body(p); if (!b) return; b.look = [16, 12]; b.grab = 60; for (const x of under(p, b.id)) if (x.id.startsWith('leaf')) x.swing = [90, 5, 50]; }),
  }),
  step({ page: 'rig', at: 'px-live', side: 'top' }, 'Bring it to life', 'Press <b>Live</b> (L) at any moment and the rules run. Leave it on while you change numbers: you feel what each does.'),
  step({ page: 'rig', at: 'px-viewer', live: true }, 'Move the pointer over it', 'It looks at you, and what swings and lags follows after. Drag it, too. Press Next when you have had enough.'),
];
const pins: DriveStep[] = [
  step({ page: 'rig', at: 'px-tools', side: 'right' }, 'Pins: stretch an outline', 'A joint moves a whole part. A <b>pin</b> (N) takes hold of one point of its outline, so a beard, a cheek or a belly stretches from there.', { act: () => ui({ tool: 'pin' }) }),
  step({ page: 'rig', at: 'px-viewer', tool: 'pin' }, 'Pin it where it should hold', `Click the outline at each point you want: three or more is best. The outline runs through all of them.${yours}`, {
    done: (p) => p.parts.some((x) => x.pin), make: () => edit((p) => { const b = body(p), s = b?.shape; if (!b || !s) return; const w = (s.w ?? 200) / 2, h = (s.h ?? 200) / 2; for (const [id, at] of [['sideL', [-w, 0]], ['sideR', [w, 0]], ['chin', [0, h]]] as const) addPart(p, { id, parent: b.id, pin: true, at: [Math.round(at[0]), Math.round(at[1])] }); }),
  }),
  step({ page: 'rig', at: 'px-inspector', side: 'left' }, 'Hold one, let another go', `Pick a pin. <b>Goes with</b> holds it still on another part; a <b>Lag</b> rule lets just that point trail. Edges held and the middle lagging is how a beard is made.${yours}`, {
    act: () => { const pin = current().parts.find((x) => x.pin && x.id.startsWith('chin')) ?? current().parts.find((x) => x.pin); if (pin) select([pin.id]); },
    done: (p) => p.parts.some((x) => x.pin && (x.lag || x.on)), make: () => edit((p) => { const x = p.parts.find((y) => y.pin && y.id.startsWith('chin')); if (x) partOf(p, x.id)!.lag = [110, 6, 26]; }),
  }),
];
const animate: DriveStep[] = [
  step({ page: 'animate', at: 'px-new-clip', side: 'top' }, 'Make a clip', `A <b>clip</b> is a movement with a length: a wave, a nod, a breath. A <b>pose</b>, beside it, is one way to look. Press <b>+ Clip</b>.${yours}`, {
    done: (p) => p.clips.length > 0, make: () => { edit((p) => { p.clips.push({ name: 'nod', ms: 1000, tracks: [] }); }); ui({ on: { kind: 'clip', name: 'nod' }, at: 0 }); },
  }),
  step({ page: 'animate', at: 'px-ruler', side: 'top' }, 'Go to a moment', 'Click or drag along the ruler. What you change on the stage is recorded at the time you are at.', { act: () => ui({ at: 420 }) }),
  step({ page: 'animate', at: 'px-viewer' }, 'Move something there', `Drag a joint, or turn it with the knob. Each change writes a <b>key</b>, with one at the start to come from.${yours}`, {
    act: () => { const b = body(); if (b) select([b.id]); },
    done: (p) => p.clips.some((c) => c.tracks.length), make: () => edit((p) => { const b = body(p), c = p.clips[0]; if (!b || !c) return; merge(p, `clip tmp ${c.ms}\n  ${b.id}.y=0@0,18@${Math.round(c.ms * 0.3)},-14@${Math.round(c.ms * 0.55)},0@${c.ms}/back\n  ${b.id}.rot=0@0,-5@${Math.round(c.ms * 0.3)},4@${Math.round(c.ms * 0.55)},0@${c.ms}`); const t = p.clips.pop()!; c.tracks.push(...t.tracks); }),
  }),
  step({ page: 'animate', at: 'px-timeline', side: 'top' }, 'Shape the timing', 'Drag keys to move them, click between two to choose how it gets there: ease, back, spring, or your own curve in <b>Graph</b> (G). <b>Space</b> plays, J and K jump from key to key.', { act: () => ui({ playing: true }) }),
];
const states: DriveStep[] = [
  step({ page: 'states', at: 'px-states', side: 'top' }, 'States: when it does what', `Each card is something it can be doing: a pose, a clip, or both. The first is where it starts. Pull from a card’s dot to another to connect them.${yours}`, {
    done: (p) => p.layers.some((l) => l.states.length > 1),
    make: () => edit((p) => { const b = body(p), c = p.clips[0]?.name; if (!b || !c) return; p.layers = []; merge(p, `input poke trigger\nblink every=2.5..5\nstate idle\nstate hello play=${c} then=idle\non poke -> hello`); p.blink ??= { every: [2.5, 5], close: 70, open: 130, double: 0 }; b.tap = 'poke'; }),
  }),
  step({ page: 'states', at: 'px-inputs', side: 'right' }, 'Inputs: what your app says', 'A tap, a mood, a number from 0 to 100. Your app only sets these; the character decides what to do about it. Press or slide one here to try it.'),
  step({ page: 'states', at: 'px-viewer' }, 'Now tap it', 'It is the real thing on this page: tap it and it goes from state to state, exactly as it will in your app.'),
];
const deliver: DriveStep[] = [
  step({ page: 'deliver', at: 'px-deliver', side: 'left' }, 'Take it with you', 'Alive, for any web page: one file, nothing to install. Or as <b>.lottie</b> with its states inside, Lottie, a video, a GIF or a picture. The <b>.bloobypuppet</b> file is the character itself, as text.'),
];

export const FIRST_CHARACTER: TourEntry = {
  key: 'px-first', label: 'Make your first character', blurb: 'Every step, from an empty stage to a tap', steps: [
    { element: () => { building = !current().parts.length; flushSync(() => ui({ page: 'draw', live: false })); return document.querySelector('[data-tour="px-pages"]') ?? document.body; },
      popover: { title: 'Your first character', side: 'top', align: 'center', description: 'We make one together: draw it, rig it, pin it, animate it, give it states. You go through these <b>five pages</b> from left to right. It takes about three minutes; Escape stops, and <b>?</b> above has it again.' } },
    ...draw, ...rig, ...pins, ...animate, ...states, ...deliver,
    { popover: { title: 'That is a whole character', description: 'It looks, blinks, swings, stretches and answers a tap. Change anything about it, undo it all, or open an <b>Example</b> from the Library to see how a finished one is made.' }, element: () => { building = false; flushSync(() => ui({ page: 'draw', live: false })); return document.querySelector('[data-tour="px-viewer"]') ?? document.body; } },
  ],
};
/** a page's own tour only shows round */
const only = (steps: DriveStep[]): DriveStep[] => [{ ...steps[0], element: () => { building = false; return (steps[0].element as () => Element)(); } }, ...steps.slice(1)];
export const STUDIO_TOURS: TourEntry[] = [
  FIRST_CHARACTER,
  { key: 'px-draw', label: 'Draw', blurb: 'Shapes, faces and layers', steps: only(draw) },
  { key: 'px-rig', label: 'Rig and rules', blurb: 'Joints, and what makes each part move', steps: only(rig) },
  { key: 'px-pins', label: 'Pins', blurb: 'Stretch an outline from points you choose', steps: only(pins) },
  { key: 'px-animate', label: 'Animate', blurb: 'Clips, keys and timing', steps: only(animate) },
  { key: 'px-states', label: 'States', blurb: 'Taps, moods and numbers', steps: only(states) },
  { key: 'px-deliver', label: 'Deliver', blurb: 'Into your app, or as a file', steps: only(deliver) },
];
