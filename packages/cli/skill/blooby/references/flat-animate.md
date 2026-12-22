# Animating

## Colours and shape

```bash
npx @divyanshu-patil/blooby new mascot.blooby.json
npx @divyanshu-patil/blooby batch mascot.blooby.json '[
  { "capability": "set_svg_fill", "args": { "nodeId": "body", "color": "#ff8a5c" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeL", "color": "#2b1700" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeR", "color": "#2b1700" } }
]'
```

The body can be another shape: `set_shape` on `body` with `flower`, `softStar`, `clover`, `burst`, `sunburst`, `pebble`, `capsule` or `blob`. The same shapes go in `add_layer` and `add_floaters`, and two keys holding different shapes morph.

The layers of every mascot: `body`, `face`, `eyeL`, `eyeR`. A preset can bring more, such as `armL` and `armR`. Those have colours of their own, so recolour them with the body. `npx @divyanshu-patil/blooby state <file>` lists every layer and its colour.

## Timing

| Move | Milliseconds | Easing |
|---|---|---|
| Blink, shut and open | 70 and 110 | easeIn, easeOut |
| Anticipation, the small move the other way first | 120 to 200 | easeOut |
| The move | 200 to 350 | easeOut |
| Overshoot and settle | 120, then 200 | easeInOut |
| A pose held long enough to read | 400 or more | |
| Breathing, one cycle | 2400 to 3200 | easeInOut |

A key's easing shapes the way out of that key. Keep volume: when `squish.y` goes down, `squish.x` goes up. Never move everything on the same frame: eyes lead, the head follows, the body last.

## A hop that lands softly

```bash
npx @divyanshu-patil/blooby batch mascot.blooby.json '[
  { "capability": "set_timeline", "args": { "durationMs": 1600, "loop": true } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.y", "atMs": 0, "value": 1, "easing": "easeOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.y", "atMs": 180, "value": 0.86, "easing": "easeOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.y", "atMs": 330, "value": 1.1, "easing": "easeInOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.y", "atMs": 680, "value": 0.9, "easing": "easeInOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.y", "atMs": 900, "value": 1 } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.x", "atMs": 0, "value": 1, "easing": "easeOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.x", "atMs": 180, "value": 1.12, "easing": "easeOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.x", "atMs": 330, "value": 0.93, "easing": "easeInOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.x", "atMs": 680, "value": 1.08, "easing": "easeInOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "squish.x", "atMs": 900, "value": 1 } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "flatOffset.y", "atMs": 180, "value": 0, "easing": "easeOut" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "flatOffset.y", "atMs": 430, "value": -90, "easing": "easeIn" } },
  { "capability": "add_keyframe", "args": { "nodeId": "body", "property": "flatOffset.y", "atMs": 660, "value": 0 } }
]'
npx @divyanshu-patil/blooby sheet mascot.blooby.json --frames 8 -o hop.png
npx @divyanshu-patil/blooby critique mascot.blooby.json "a light hop with a soft landing"
```

## Thanks: shapes that spring out and float round it

The whole moment is one preset. `Thanks` arrives, celebrates and leaves in 3.5 seconds. `Thanks Loop` arrives and stays: its first 2 seconds are the arrival, and the 10 after that repeat without a seam. In lottie-web that is `anim.playSegments([[0, 60], [60, 360]], true)` with `loop: true`.

Recolour it and change the word:

```bash
npx @divyanshu-patil/blooby new thanks.blooby.json --preset "Thanks"
npx @divyanshu-patil/blooby batch thanks.blooby.json '[
  { "capability": "set_svg_fill", "args": { "nodeId": "body", "color": "#3edd9b" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeL", "color": "#02241a" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeR", "color": "#02241a" } },
  { "capability": "set_text_color", "args": { "nodeId": "Thanks!", "color": "#12332a" } },
  { "capability": "set_text", "args": { "nodeId": "Thanks!", "content": "Saved!" } }
]'
npx @divyanshu-patil/blooby sheet thanks.blooby.json -o thanks.png
```

Or float shapes round a mascot you already have, and tune them:

```bash
npx @divyanshu-patil/blooby new reward.blooby.json
npx @divyanshu-patil/blooby batch reward.blooby.json '[
  { "capability": "set_timeline", "args": { "durationMs": 4000 } },
  { "capability": "set_shape", "args": { "nodeId": "body", "shape": "flower" } },
  { "capability": "add_floaters", "args": { "name": "Ring", "distance": 250, "size": 64, "lapSeconds": 10, "stiffness": 210, "damping": 14, "shapes": [
    { "shape": "clover", "color": "#a48af8", "name": "Clover" },
    { "shape": "star", "color": "#fe786c", "name": "Star" },
    { "shape": "sunburst", "color": "#23b8d2", "name": "Sun", "delay": 200, "damping": 0.6 }
  ] } },
  { "capability": "set_property", "args": { "nodeId": "Ring", "property": "fx.pulse", "value": 20 } },
  { "capability": "set_property", "args": { "nodeId": "Star", "property": "ring.distance", "value": 1.2 } },
  { "capability": "set_property", "args": { "nodeId": "Star", "property": "ring.spin", "value": -2 } }
]'
npx @divyanshu-patil/blooby sheet reward.blooby.json -o reward.png
```

| To move | Set on | Properties |
|---|---|---|
| All of them | the group | `fx.amplitude` px out, `fx.frequency` laps a second, `fx.spin` degrees a second, `fx.pulse` % of size, `fx.sway` px, `fx.staggerMs` between arrivals, or any transform |
| The spring they arrive on | the group | `fx.stiffness` (faster), `fx.damping` (lower bounces more), `fx.mass` (heavier) |
| One of them | that shape | `ring.distance`, `ring.spin`, `ring.pulse`, `ring.stiffness`, `ring.damping` times the group's; `ring.angle` degrees and `ring.delay` ms added to it; or its own keys |

Each can be keyed too, with `add_keyframe`. For a loop, set the duration first and pass `"loop": true`: there is no arrival, and the end meets the start.

`help properties` lists everything that can be keyed, and `help effects` the procedural motion (`add_modifier`: float, shake, pendulum, follow) that needs no keys at all.
