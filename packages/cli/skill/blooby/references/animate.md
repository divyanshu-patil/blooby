# Animating

## Colours and shape

```bash
npx blooby new mascot.blooby.json
npx blooby batch mascot.blooby.json '[
  { "capability": "set_svg_fill", "args": { "nodeId": "body", "color": "#ff8a5c" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeL", "color": "#2b1700" } },
  { "capability": "set_svg_fill", "args": { "nodeId": "eyeR", "color": "#2b1700" } }
]'
```

The layers of every mascot: `body`, `face`, `eyeL`, `eyeR`. A preset can bring more, such as `armL` and `armR`. Those have colours of their own, so recolour them with the body. `npx blooby state <file>` lists every layer and its colour.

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
npx blooby batch mascot.blooby.json '[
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
npx blooby sheet mascot.blooby.json --frames 8 -o hop.png
npx blooby critique mascot.blooby.json "a light hop with a soft landing"
```

`help properties` lists everything that can be keyed, and `help effects` the procedural motion (`add_modifier`: float, shake, pendulum, follow) that needs no keys at all.
