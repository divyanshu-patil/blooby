# The same character, by two agents

22 December 2026. Two fresh sessions of Claude Code with Claude Opus 5.6: no memory, no plugins, no other instructions, in the same
empty Vite + React app with the same [camera](shot.mjs) to look at the running page. Both got the brief below and the same
[picture](reference.png) of how he should look. One also had
Blooby installed (from a build of this repo, then `npx blooby init`), and one more line: *"Use the Blooby CLI to make him: npx blooby."*

| | Without Blooby | With Blooby |
|---|--:|--:|
| Tokens written | 55,668 | 46,855 |
| of those, thinking | 22,449 | 19,715 |
| Tokens read from cache | 1,091,337 | 1,686,680 |
| Tokens put in the cache | 93,945 | 136,950 |
| Tokens read fresh | 38 | 42 |
| Cost at list price | $2.08 | $2.37 |
| Time from start to finish | 9 min 59 s | 9 min 19 s |
| Turns | 97 | 138 |
| What it wrote | 679 lines of TypeScript, 72 of CSS | a 196-line character file, 46 lines of TypeScript, 47 of CSS |
| The page, gzipped | 77.2 KB | 88.3 KB |

These are the numbers Claude Code printed at the end of each session (`claude -p --output-format stream-json`).

- Both finished without help, pass `npm run build`, and look like the picture. We did not touch up either one.
- With Blooby the agent wrote 16% less, but read more (the skill, the help, and more looks at its own work), so it cost 14% more.
- One run each is an example, not a benchmark: run it again and every number moves. The two ran at the same time on one computer.
- We wrote the brief and drew the picture, as plain SVG and not with Blooby, and we make Blooby. Blooby ships no panda.
- The agent with Blooby filed three reports. Two were faults and are fixed since: a mirrored part was stacked in front of parts drawn later, and
  a state with a loop under its one-shot clip waited for the loop. The third, how a clip adds to a pose, is now in the help.

## An earlier run

The first time there was no picture, only the brief. Without Blooby: 73,959 tokens written, $2.93, 13 min 14 s. With Blooby: 42,849, $2.32,
8 min 31 s. The Blooby panda was the cheaper one but not the better one: his arms were two stiff bars that met at a hard angle, and his cheeks
were jagged patches outside his head. So Blooby has soft limbs now, rounds corners beside curves, says when a
handle makes a spike, and the skill explains cheeks and limbs. The run above is the first one after that.

What they made: [without](without), [with](with) (the `.bloobypuppet` is all of him; `Panda.tsx` is exported from it).

## The brief

> Make an animated character for our app, in src/App.tsx (add files as you like). The page shows only him, 420 px tall, centred on #d8e7ef, and one button under him.
>
> reference.png in this folder shows him at rest, waving and asleep. Make him look like that: the same shapes, proportions and colours, so that someone who sees both would say it is the same character. Draw him; do not put the picture on the page.
>
> He is a red panda standing upright, full body, flat vector look without outlines: russet fur #c8553d; cream #fff1dc cheeks, eyebrow spots, muzzle and ear insides; dark brown #4a2a22 belly, arms and legs; a big bushy tail with darker stripes showing at one side; a green #3fa37a scarf with a loose end.
>
> What he does:
> - At rest he breathes, his tail sways and he blinks now and then. His head and eyes follow the mouse pointer; the ears, the scarf end and the tail trail behind and settle, as if they had weight.
> - Click him (give his element id="panda"): a small crouch, a hop, then one arm comes up, bends at the elbow and waves three times, his eyes closed in happy arches, and he goes back to rest. About two seconds in all.
> - The button (id="sleep") puts him to sleep and wakes him: eyes shut, the head sinks and tilts, breathing slows, and z's float up from him one after another until he is woken.
>
> It must move smoothly at 60 frames a second, go from one thing to another without jumps, and hold still for people who prefer reduced motion. `npm run shot` takes pictures of the running page: see scripts/shot.mjs. Look at your work with it, and improve it until you would ship it. `npm run build` must pass.
