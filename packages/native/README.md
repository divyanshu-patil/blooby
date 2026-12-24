# blooby-native

[![npm](https://img.shields.io/npm/v/blooby-native.svg)](https://www.npmjs.com/package/blooby-native) [![MIT](https://img.shields.io/badge/license-MIT-black.svg)](https://github.com/divyanshu-patil/blooby/blob/main/LICENSE)

A Blooby character in a React Native or NitroUI app, on iOS and Android: its states, inputs, springs, gaze and taps, drawn by the GPU at the speed of the screen. No JavaScript runs while it moves.

```tsx
import { Blooby } from 'blooby-native';
import nori from './assets/nori.blooby';

<Blooby source={nori} inputs={{ mood: 'happy' }} onComplete={(state) => {}} style={{ width: 240, height: 240 }} />
```

<img src="https://raw.githubusercontent.com/divyanshu-patil/blooby/main/docs/readme/native.webp" width="100%" alt="Three phone screens. Buddy the bear with buttons for his states, inputs and speed under him. Thirty characters at once, all moving. A long list with a character in every row." />

Make the file with `npx @divyanshu-patil/blooby export nori.bloobypuppet --format blooby -o assets/`, or on the Studio's Deliver page. It is 3 to 10 KB.

**All props, events, the ref, and a table for those who come from Lottie: [the documentation](https://blooby-editor.vercel.app/docs/native).**

## Install

**React Native** (New Architecture; not in Expo Go)

```sh
npm install blooby-native && cd ios && pod install
```

```js
// metro.config.js
config.resolver.assetExts.push('blooby');
```

**NitroUI**

```sh
bun add blooby-native
```

```json
{ "bundler": { "plugins": ["blooby-native/nitro-ui-bundler"] } }
```

in `app.json`. For TypeScript, in either: `/// <reference types="blooby-native/assets" />` once in the app.

## Use

| You want | Write |
|---|---|
| Its rules to decide | `inputs={{ mood: 'happy' }}` |
| To say the state yourself | `state="asleep"`, or `it.current.go('asleep')` |
| A trigger | `it.current.set('wave')` |
| What a Lottie view has | `autoPlay` `loop` `speed` `progress` `segment` `mode`, and on the ref `play()` `pause()` `stop()` `seek(ms)` |
| To know | `onLoad` `onError` `onState` `onEvent` `onTap` `onLoop` `onComplete` |
| Its own colours | `colors={{ skin: '#7cc4ff' }}` |

States mix into one another, they never cut. In a list, `pointer={false}` leaves the finger to the list.

## Versions

| | Works from | Built with | Seen running on |
|---|---|---|---|
| React Native | 0.82, not tried below 0.89 | 0.89.0 | iOS simulator |
| NitroUI | 0.7 | 0.7.0, Nitro 1.0.0-alpha nightly 137 | iOS simulator |
| iOS | 15.1 | Xcode 27 | simulator, and its Metal view [in a window on a Mac](docs/BENCHMARKS.md) |
| Android | API 24 (NitroUI: 26), OpenGL ES 3.0 | NDK 27.1 (NitroUI: 29), API 36 | not yet: both apps build |

## When something is wrong

`onError({ code, message })`. The view stays empty, and nothing else in the app is touched.

| `code` | What it is |
|---|---|
| `not-found` | No file there, or no network |
| `not-blooby` | Something else: a `.bloobypuppet` has to be exported first |
| `too-new` | Made by a newer Blooby than this player. Update the package |
| `too-large` | More than 16 MB unpacked, 4,096 parts or a million points |
| `damaged` | Cut off or changed on the way |
| `unsupported` | Android: a GPU without OpenGL ES 3.0 or half-float pictures |

## What it cannot do yet

- Blooby Classic projects (`.blooby.json`). They export as `.lottie`.
- React Native through Swift packages. It installs with CocoaPods; `Package.swift` is NitroUI's.
- Web. Use `--format web` there.
- On the iOS simulator it is drawn by CoreGraphics, since that GPU cannot read back what it has just drawn. An iPhone uses Metal. Speed on a simulator says nothing.

## For whoever works on it

| | |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | What is where, how a file becomes a frame, threads and memory, and how to add something |
| [DECISIONS](docs/DECISIONS.md) | Why it is so, and what was turned down |
| [FORMAT](docs/FORMAT.md) | What is in a `.blooby`, and what may change |
| [BENCHMARKS](docs/BENCHMARKS.md) | What was measured, and what was not |
| [RELEASING](docs/RELEASING.md) | Building, testing, the example apps, a release |

MIT
