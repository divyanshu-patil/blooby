# States the app switches between

A project has several states, each with its own animation. The app never names an animation: it sets an **input**, and a rule decides which state plays. The change between two states is a blend, not a cut.

```bash
npx @divyanshu-patil/blooby new buddy.blooby.json
npx @divyanshu-patil/blooby batch buddy.blooby.json '[
  { "capability": "add_timeline", "args": { "name": "Happy" } },
  { "capability": "add_preset_to_timeline", "args": { "preset": "Hello Wave" } },
  { "capability": "add_input", "args": { "name": "mood", "type": "Numeric", "default": "0" } },
  { "capability": "add_rule", "args": { "input": "mood", "operator": "==", "value": 0, "state": "Idle" } },
  { "capability": "add_rule", "args": { "input": "mood", "operator": "==", "value": 1, "state": "Happy" } }
]'
npx @divyanshu-patil/blooby state buddy.blooby.json
npx @divyanshu-patil/blooby sheet buddy.blooby.json --state Happy -o happy.png
npx @divyanshu-patil/blooby export buddy.blooby.json --format dotlottie -o buddy.lottie
```

- `add_timeline` makes a state and opens the file on it. The state you want first when the app starts should be the first one, and is the default.
- Input types are `Boolean` ("is true", "is false"), `Numeric` (`==`, `>`, `<`), `String` (`==`) and `Event` ("fired").
- Give every value a rule, including the way back to rest.
- `add_rule` works from whatever state is current. `add_transition` is for one exact pair.
- In the app, set inputs. Do not call `play()`: it runs every state end to end.
- With `--format live` the same states become the `mood` prop. Each is one held pose: the component picks the longest-held moment, and `--pose Happy=1200` picks another.
