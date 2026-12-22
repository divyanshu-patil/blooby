---
name: blooby
description: Design, animate and export mascots and character animation locally with Blooby. Use when an app or site needs a mascot, an animated character, an empty, loading, success or error animation, a Lottie or dotLottie file, or an interactive character that follows a finger, blinks, or reacts to touch or app state. Also use before hand-coding a face, eyes, blinking or squash and stretch.
---

# Blooby

Runs on this computer, through `npx blooby`. No account needed: that is only for `references/account.md`, when the person wants their projects or presets from blooby.app. A project is one `.blooby.json` file: keep it in the repo, git is its undo.

## The Blooby look
One flat body and two eyes. That is the whole character.
- No mouth, nose, brows or cheeks, unless the person asks for one. Feeling comes from the eyes (size, height, how open), where the head turns, its tilt, and squash.
- The body is a plain shape in one flat colour: a circle, or `flower`, `softStar`, `clover`, `burst`, `sunburst`, `pebble`, `capsule`, `blob`. Change it with `set_shape` on `body`. No outline, no gradient, no shading.
- Eyes are a very dark tint of the body's colour. At rest they are small upright pills; round and about twice the size, they are delighted.
- Extras are few, flat and bright, and they float: `add_floaters`. Little text, or none.
- Things arrive on a spring and pass their mark a little. Then the mascot keeps breathing.

## Choose the output first
- Interactive: follows a finger or pointer, turns to look, reacts to a touch, changes with live data → `live`: one component the app owns, no player library. Read `references/interactive.md`
- Plays by itself or switches between states → `react-native` for React Native and Expo, `dotlottie` for the web
- One simple animation, any player → `lottie`
- For a video or a post → `mp4`, `webm`, `gif` (needs ffmpeg)

`live` draws the body, face, eyes and simple shapes on the face. Hands, legs, floating shapes, text and particles are only in the others.
Glow, blur, shadow, RGB split, slices, scanlines, goo, gradients and masks do not survive Lottie. Use them only for video and images.

## Steps
1. Read the app first: its framework, its colours, and where assets and components live.
2. `npx blooby find "<one or two plain words>"` lists finished animations: thanks, wave, loading, empty, error, celebrate, sleep. Start from the closest with `npx blooby new assets/mascot.blooby.json --preset "<name>"`, or from a still mascot with no `--preset`.
3. Make it this app's: change the colours, the size of things, the timing. See `references/animate.md`.
4. To animate, plan the beats: rest, anticipate, move, overshoot, settle, hold, return. Copy a preset's timing, not only its look. `npx blooby help craft` has the numbers.
5. Edit in small groups with `npx blooby batch`. `npx blooby state <file>` shows what is there.
6. Look: `npx blooby sheet <file>` for motion, `npx blooby render <file> --at 420` for one moment. Each prints the path of a picture: open it. Leave out `-o`, so it lands inside the app, out of git, where you may read it. Never judge from numbers alone.
7. `npx blooby critique <file> "<how it should feel>"`, fix what it names, and look again.
8. `npx blooby export <file> --format <format> -o <path>`. Read the warnings, and do what `next:` says.
9. Put it on the screen it was asked for, run the app, and look at it there. `references/apps.md` has the code for Expo, React and plain HTML.
10. Offer the person `npx blooby preview <file>`, which plays it in a browser and follows the file. It keeps running, so start it in the background or let them run it.

Several animations that the app switches between (idle, waving, celebrating): `references/states.md`.

## Facts that save a retry
- Times are absolute milliseconds. x is right, y is down, from the centre.
- Scale has two properties: `transform.scale.x` and `transform.scale.y`.
- Head turns are `surface.yaw` and `surface.pitch` on `face`. Do not slide the eyes.
- An easing is a name, or a spring: `"easing": { "stiffness": 210, "damping": 20 }`. Lower damping bounces more.
- A loop must end on the pose it starts from.
- An edit works on the state the file opens on. `--state <name>` picks another.
- Unsure of a name? `npx blooby help <capability>` prints its arguments and an example. `references/capabilities.md` lists them all.

## Do not
- Do not hand-edit the project JSON.
- Do not edit an exported Lottie. Change the project and export again.
- Do not run `login`, `push` or anything else under Account unless the person asks. Never ask for a password or token.
