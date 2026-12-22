# The same character, by two agents

22 December 2026. Two fresh sessions of Claude Code with Claude Opus 5.6: no memory, no plugins, no other instructions, in the same
empty Vite + React app with the same [camera](shot.mjs) to look at the running page. Both got the brief below. One also had
Blooby installed (from a build of this repo, then `npx blooby init`), and one more line: *"Use the Blooby CLI to make him: npx blooby."*

| | Without Blooby | With Blooby |
|---|--:|--:|
| Tokens written | 73,959 | 42,849 |
| of those, thinking | 22,662 | 17,049 |
| Tokens read from cache | 1,887,722 | 1,968,731 |
| Tokens put in the cache | 134,101 | 133,607 |
| Tokens read fresh | 44 | 48 |
| Cost at list price | $2.93 | $2.32 |
| Time from start to finish | 13 min 14 s | 8 min 31 s |
| Turns | 100 | 67 |
| What it wrote, besides 72 lines of CSS each | 647 lines of TypeScript | a 185-line character file, 35 lines of TypeScript |
| The page, gzipped | 75.6 KB | 86.4 KB |

These are the numbers Claude Code printed at the end of each session (`claude -p --output-format stream-json`).

- Both finished without help, pass `npm run build`, and drew a new picture every 16.7 ms in our recording.
- They are different drawings of the same animal. Which one you like better is taste, and the one without Blooby is a very good panda.
- One run each is an example, not a benchmark: run it again and every number moves. Our computer was busy with other work, so
  take the times loosely.
- We wrote the brief, and we make Blooby. Blooby ships no panda and nothing like one.
- The agent with Blooby filed two reports of things that went wrong for it: pins that followed a part drawn later were late by a frame, and
  the still picture for reduced motion moved a little after each tap. Both are fixed since, and its way of making a tail is now in the skill.

What they made: [without](without), [with](with) (the `.bloobypuppet` is all of him; `Panda.tsx` is exported from it).

## The brief

> Make an animated character for our app, in src/App.tsx (add files as you like). The page shows only him, 420 px tall, centred on #f6f1ea, and one button under him.
>
> He is a red panda standing upright, full body, flat vector look without outlines: russet fur #c8553d; cream #fff1dc cheeks, eyebrow spots, muzzle and ear insides; dark brown #4a2a22 belly, arms and legs; a big bushy tail with darker stripes showing at one side; a green #3fa37a scarf with a loose end.
>
> What he does:
> - At rest he breathes, his tail sways and he blinks now and then. His head and eyes follow the mouse pointer; the ears, the scarf end and the tail trail behind and settle, as if they had weight.
> - Click him (give his element id="panda"): a small crouch, a hop, then one arm comes up, bends at the elbow and waves three times, his eyes closed in happy arches, and he goes back to rest. About two seconds in all.
> - The button (id="sleep") puts him to sleep and wakes him: eyes shut, the head sinks and tilts, breathing slows, and z's float up from him one after another until he is woken.
>
> It must move smoothly at 60 frames a second, go from one thing to another without jumps, and hold still for people who prefer reduced motion. `npm run shot` takes pictures of the running page: see scripts/shot.mjs. Look at your work with it, and improve it until you would ship it. `npm run build` must pass.
