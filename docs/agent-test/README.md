# The same character, by two agents

22 December 2026. Two fresh sessions of Claude Code with Claude Opus 5.6: no memory, no plugins, no other instructions, in the same
empty Vite + React app with the same [camera](shot.mjs) to look at the running page. Both got the brief below and the same
[picture](reference.png) of how he should look. One also had
Blooby installed (from a build of this repo, then `npx blooby init`), and one more line: *"Use the Blooby CLI to make him: npx blooby."*

This is the third round, whose pandas are in `with` and `without` here. The first one, in the README's film and recording, is in [round-1](round-1);
all three are [below](#all-three-rounds).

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
- The agent with Blooby filed one report, not fixed yet: a pin that is no longer on the outline pinches the shape, and `critique` does not say so.

## All three rounds

| | Without Blooby | With Blooby | What was different |
|---|--:|--:|---|
| 1 | 73,959 tokens, $2.93, 13 min 14 s | 42,849 tokens, $2.32, 8 min 31 s | no picture, only the brief |
| 2 | 55,668 tokens, $2.08, 9 min 59 s | 46,855 tokens, $2.37, 9 min 19 s | the picture |
| 3 | 44,562 tokens, $1.67, 8 min 31 s | 48,126 tokens, $2.47, 9 min 14 s | in the picture, the waving arm is about as long as the resting one |
| Together | 174,189 tokens, $6.68 | 137,830 tokens, $7.16 | |

Each round had a newer Blooby, because each showed us what was wrong with it. After the first, whose panda had stiff arms and jagged cheeks,
Blooby got soft limbs and rounder corners. After the second, whose panda squashed his eyes flat, waved with an arm too long and hardly turned his head,
eyes curve shut as one shape, `critique` says when an arm is too long, and the head follows the eyes to the pointer. So these are not three
measurements of one thing. The film in the README is drawn from the first entry of [tokens.json](tokens.json).

What they made: [without](without), [with](with) (the `.bloobypuppet` is all of him; `Panda.tsx` is exported from it).
Round 1, whose brief had no picture: [without](round-1/without), [with](round-1/with).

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
