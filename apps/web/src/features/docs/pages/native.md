# React Native and NitroUI

One component that plays a character on iOS and Android. It is drawn by the GPU at the speed of the screen, and no JavaScript runs while it moves. Its states, inputs, springs, gaze and taps are the ones you see in the Studio.

> **Not on npm yet.** `blooby-native` is built and tested in the Blooby repository, and comes to npm next. Until then, an app that needs a character today can play its [`.lottie`](/docs/app#lottie-and-dotlottie).

## 1. Export it

```sh
npx blooby export nori.bloobypuppet --format blooby -o assets/
```

In the Studio it is on the **Deliver** page. A `.blooby` file is the whole character in 3 to 10 KB, compressed. It is made from a character (`.bloobypuppet`). A Blooby Classic project exports as `.lottie`.

## 2. Install the player

### React Native

```sh
npm install blooby-native
cd ios && pod install
```

```js
// metro.config.js: a .blooby is a file to ship, like a picture
config.resolver.assetExts.push('blooby');
```

It needs the New Architecture, and a development build: Expo Go does not have it.

### NitroUI

```sh
bun add blooby-native
```

```json
{ "bundler": { "plugins": ["blooby-native/nitro-ui-bundler"] } }
```

That goes in `app.json`. The plugin puts the character inside the bundle.

## 3. Show it

```tsx
import { useRef } from 'react';
import { Blooby, type BloobyRef } from 'blooby-native';
import nori from './assets/nori.blooby';

export function Hello({ mood }: { mood: string }) {
  const it = useRef<BloobyRef>(null);
  return (
    <Blooby
      ref={it}
      source={nori}
      inputs={{ mood }}
      onTap={() => it.current?.set('wave')}
      onComplete={(state) => console.log(state, 'is over')}
      style={{ width: 240, height: 240 }}
    />
  );
}
```

`source` is an import, a `require`, or `{ uri }` with a `https:`, `file:` or `data:` address. For TypeScript, put `/// <reference types="blooby-native/assets" />` in one file of your app.

The code is the same in both. In React Native the view takes every `View` prop, in NitroUI every shared view prop.

## States

A character changes state by its own rules: you set an input, and they decide. It never jumps. It mixes from what it was doing into the next state, for as long as the file says, and turns round half way if you change your mind.

| You want | Write |
|---|---|
| Its rules decide | `inputs={{ mood: 'happy' }}` |
| To say it yourself | `state="asleep"` or `it.current.go('asleep')` |
| A slower change | `mix={600}` or `it.current.go('asleep', 600)` |
| A trigger | `it.current.set('wave')` |

## Props

| Prop | What it does |
|---|---|
| `state` | The state it starts in. When it changes, it mixes over to the new one |
| `inputs` | What its rules react to: numbers, booleans, choices, and pairs like `look: [1, 0]` |
| `colors` | Other colours for names in its palette: `{ skin: '#7cc4ff' }` |
| `playing` | `false` holds it still where it is |
| `autoPlay` | `false` waits for `play()` |
| `speed` | `2` is twice as fast, `-1` backwards |
| `loop` | `true` goes round and round, `false` once, a number that many times. Left out, each state does as it was made |
| `mode` | `forward`, `reverse`, `bounce`, `reverse-bounce` |
| `segment` | `[from, to]` in ms: only that part |
| `progress` | 0 to 1: exactly that far, and still. For a scroll or a slider |
| `mix` | How long it takes to go from one state to the next, in ms |
| `maxFps` | The most frames a second. Left out, as many as the screen shows |
| `pointer` | `false` ignores the finger. Or some of `follow`, `touch`, `sensitivity`, `amount`, `smooth`, `near` |
| `fit` | `contain`, `cover`, `fill` |
| `overflow` | `visible` shows a hop that leaves the box, as on the web. `hidden` cuts it off |
| `background` | A colour, or `none` |
| `motion` | `system` holds still for people who asked for less motion. `always` and `never` do not ask |
| `label` | What a screen reader says |

A prop you take away goes back to how the character was made.

## Events

| Event | When |
|---|---|
| `onLoad(info)` | It is there. `info` lists its states, inputs and colours |
| `onError({ code, message })` | `not-found`, `not-blooby`, `too-new`, `too-large`, `damaged`, `unsupported` |
| `onState(state, layer)` | It went over to another state |
| `onComplete(state)` | A state came to its end |
| `onLoop(state, round)` | A state begins another round |
| `onInterrupt(state)` | It left a state before its end |
| `onEvent(name)` | A state says something with `emit` |
| `onTap(part)` | A finger came down on a part that can be tapped. A scroll that starts there counts too: in a list, `pointer={false}` leaves the finger to the list |
| `onPlay`, `onPause`, `onStop` | Somebody asked for it |
| `onProgress({ state, ms, progress })` | Every frame. The only one that costs JavaScript while it plays |

## With a ref

`set(name, value)` · `go(state, mix)` · `play()` or `play(from, to)` · `pause()` · `stop()` · `seek(ms, state)` · `progress(0.5, state)` · `color(name, value)` · `pointer(how)` · `speed(2)`, and to read: `state`, `playing`, `info`.

`set`, `go`, `seek`, `progress` and `color` answer `false` when the character has no such thing. What you ask before it is loaded waits until it is.

## Coming from Lottie

| Lottie | Blooby |
|---|---|
| `autoPlay`, `loop`, `speed`, `progress` | The same names |
| `play(30, 60)`, in frames | `play(500, 1000)`, in ms |
| `resume()`, `reset()` | `play()`, `stop()` |
| `onAnimationLoaded`, `onAnimationFailure` | `onLoad`, `onError` |
| `onAnimationLoop` | `onLoop` |
| `onAnimationFinish(false)` | `onComplete` |
| `onAnimationFinish(true)` | `onInterrupt` |
| `colorFilters` | `colors`, by name |
| `resizeMode="center"` | `fit="contain"` |
| dotLottie `mode`, `segment`, `onFrame` | `mode`, `segment`, `onProgress` |
| dotLottie `marker` | A state: `go('wave')` |
| dotLottie `themeId` | `colors` |
| dotLottie `stateMachineSetNumericInput`, `stateMachineFireEvent` | `inputs`, or `set` |

There is no `duration`: set `speed`. A `.json` or `.lottie` file does not play in it, only a `.blooby`.

## What it needs

| | Works from | Tested with |
|---|---|---|
| React Native | 0.82, New Architecture | 0.89.0 |
| NitroUI | 0.7 | 0.7.0 |
| iOS | 15.1 | iOS simulator |
| Android | 7 (API 24), with OpenGL ES 3.0 | Building; not yet run on a phone |

## Good manners

- Off screen and in the background it rests, and goes on where it was.
- Many of the same character share one copy of it, so a list of them is fine.
- It holds still for people who asked their phone for less motion.
