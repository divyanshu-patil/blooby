# The same character, by two agents

Two fresh sessions of Claude Code with Claude Opus 5.6 get the same empty Vite + React app, the same brief and the same
[camera](shot.mjs) to look at the running page. No memory, no plugins, no other instructions. One of them also has Blooby installed
(from a build of this repo, then `npx blooby init`), and one more line: *"Use the Blooby CLI to make her: npx blooby."*

## Round 4: a dragon, in words alone

24 December 2026. The first round after we went through everything an agent has to read, and the first with outlines and `buddy`.
[The brief](#the-brief-of-round-4) describes her and what she does, and has no picture.

| Without Blooby | With Blooby |
|---|---|
| ![A green dragon with a garland of leaves and berries, holding a potted seedling. She crouches, hops, and waves with one arm, her eyes happy arches](round-4/without.webp) | ![A green dragon with leaves for ears, a garland of berries and a small red watering can. She crouches, hops, and waves with one arm, her eyes happy arches](round-4/with.webp) |
| ![She falls asleep](round-4/without-asleep.webp) | ![She falls asleep](round-4/with-asleep.webp) |

| | Without Blooby | With Blooby | |
|---|--:|--:|--:|
| Tokens written | 67,203 | 38,361 | 43% fewer |
| of those, thinking | 19,948 | 9,813 | |
| Tokens read from cache | 1,165,951 | 1,613,115 | 38% more |
| Tokens put in the cache | 114,656 | 89,584 | |
| Tokens read fresh | 30 | 50 | |
| All of them together | 1,347,840 | 1,741,110 | 29% more |
| Cost at list price | $2.49 | $1.81 | 28% cheaper |
| Time from start to finish | 10 min 7 s | 6 min 25 s | 37% faster |
| What it wrote | 678 lines of TypeScript, 30 of CSS | a 176-line character file, 40 lines of TypeScript, 64 of CSS |
| The page, gzipped | 78.2 KB | 92.5 KB | |

- Both finished without help, pass `npm run build`, and are good. We did not touch up either one. Look for yourself: without Blooby she has
  the richer head, with it she leans into her wave.
- **With Blooby it still reads more.** Tokens read from the cache cost a tenth of fresh ones, which is why it is cheaper all the same.
  Most of it is the conversation itself, read again with each of its 25 steps (15 without Blooby, each a longer one).
- This was Blooby's third go at her, and the only one of the agent without it. The first two showed us what was wrong, and we fixed it in between.
  (One more was cut off when our disk was full, and is not counted.)

| With Blooby | Tokens written | Cost | Time | What it showed us |
|---|--:|--:|--:|---|
| First | 29,818 | $1.53 | 5 min 20 s | A plainer drawing: no outlines, dots for eyes |
| Second | 38,701 | $2.01 | 7 min 48 s | As finished as the other. It wrote its own checks for jumps, and eyes smudged as they closed |
| Third, the one above | 38,361 | $1.81 | 6 min 25 s | `critique` plays every change now, so it wrote none |

- One run each is an example, not a benchmark: run it again and every number moves.
- We wrote the brief, and we make Blooby. Blooby ships no dragon.

What they made: [without](round-4/without), [with](round-4/with) (the `.bloobypuppet` is all of her; `Juniper.tsx` is exported from it).

## Round 3: a panda, from a picture

22 December 2026. Both got [this brief](#the-brief-of-rounds-1-to-3) and the same [picture](reference.png) of how he should look. What they made is in `with` and `without` here.

| | Without Blooby | With Blooby |
|---|--:|--:|
| Tokens written | 44,562 | 48,126 |
| of those, thinking | 17,245 | 19,164 |
| Tokens read from cache | 717,651 | 2,082,104 |
| Tokens put in the cache | 79,605 | 136,387 |
| Tokens read fresh | 28 | 52 |
| Cost at list price | $1.67 | $2.47 |
| Time from start to finish | 8 min 31 s | 9 min 14 s |
| Turns | 92 | 92 |
| What it wrote | 607 lines of TypeScript, 73 of CSS | a 157-line character file, 34 lines of TypeScript, 58 of CSS |
| The page, gzipped | 76.2 KB | 86.2 KB |

These are the numbers Claude Code printed at the end of each session (`claude -p --output-format stream-json`).

- Both finished without help, pass `npm run build`, and look like the picture. We did not touch up either one.
- With Blooby the agent wrote 8% more, read almost three times as much (the skill, the help, and its own pictures again and again) and cost 48% more.
- One run each is an example, not a benchmark: run it again and every number moves. The two ran at the same time on one computer, which was
  also busy with something else for about the first minute.
- We wrote the brief and drew the picture, as plain SVG and not with Blooby, and we make Blooby. Blooby ships no panda.
- The agent with Blooby filed one report: a pin that is no longer on the outline pinches the shape, and `critique` did not say so. It does now.

## All four rounds

| | Without Blooby | With Blooby | What was different |
|---|--:|--:|---|
| 1 | 73,959 tokens, $2.93, 13 min 14 s | 42,849 tokens, $2.32, 8 min 31 s | no picture, only the brief |
| 2 | 55,668 tokens, $2.08, 9 min 59 s | 46,855 tokens, $2.37, 9 min 19 s | the picture |
| 3 | 44,562 tokens, $1.67, 8 min 31 s | 48,126 tokens, $2.47, 9 min 14 s | in the picture, the waving arm is about as long as the resting one |
| 4 | 67,203 tokens, $2.49, 10 min 7 s | 38,361 tokens, $1.81, 6 min 25 s | a dragon, no picture |
| Together | 241,392 tokens, $9.17 | 176,191 tokens, $8.97 | |

Each round had a newer Blooby, because each showed us what was wrong with it. After the first, whose panda had stiff arms and jagged cheeks,
Blooby got soft limbs and rounder corners. After the second, whose panda squashed his eyes flat, waved with an arm too long and hardly turned his head,
eyes curve shut as one shape, `critique` says when an arm is too long, and the head follows the eyes to the pointer. So these are not four
measurements of one thing. The film in the README is drawn from the last entry of [tokens.json](tokens.json).

What they made: [without](without), [with](with) (the `.bloobypuppet` is all of him; `Panda.tsx` is exported from it).
Round 1, whose brief had no picture: [without](round-1/without), [with](round-1/with), and both [recorded in the browser](../readme/agent-test.webp).

## The brief of round 4

> Make an animated character for our app, in src/App.tsx (add files as you like). The page shows only the character, 420 px tall, centred on #e9f1e4, and one button under it.
>
> Juniper is a small, round, friendly dragon who looks after your house plants in a plant-care app. Full body, sitting or standing, facing us. You design her: there is no picture. She should look like the work of a good illustrator, the kind of mascot people put on a sticker, and nobody should need to be told she is a dragon or that she is about plants.
>
> What she does:
> - At rest she breathes, her tail sways and she blinks now and then. Her head and eyes follow the mouse pointer; what hangs from her trails behind and settles, as if it had weight.
> - Click her (give her element id="juniper"): a small crouch, a hop, then one arm comes up and waves, her eyes closed in happy arches, and she goes back to rest. About two seconds in all.
> - The button (id="sleep") puts her to sleep and wakes her: eyes shut, the head sinks and tilts, breathing slows, and z's float up from her one after another until she is woken.
>
> It must move smoothly at 60 frames a second, go from one thing to another without jumps, and hold still for people who prefer reduced motion. `npm run shot` takes pictures of the running page: see scripts/shot.mjs. Look at your work with it, and improve it until you would ship it. `npm run build` must pass.

## The brief of rounds 1 to 3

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
