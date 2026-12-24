# Architecture

```
 .bloobypuppet ── compile() ── Doc ── toBinary() ── .blooby          packages/studio/src/puppet
                                                      │
        ┌─────────────────────────────────────────────┘
        ▼
 Doc ─▶ Instance ─▶ Scene ─▶ Mesh ─▶ a renderer                      packages/native/cpp
 read    where all    what to   triangles
 once    parts are    draw      and curves
        ▲
        └── Player: props, the ref, the finger, the clock, events
                 ▲
        BloobyCanvas (iOS, Android): size, time, touches, a surface
                 ▲
        React Native  ·  NitroUI:  forty lines each
                 ▲
        src/api.ts: the props, the ref, and how they are said
```

## What is where

| | |
|---|---|
| `src/api.ts` | **Everything both hosts share**: props, ref, events, and how each is written as a line |
| `src/index.tsx`, `src/nitro-ui.tsx` | The component in each |
| `cpp/doc` | Reads and checks a `.blooby`. `schema.gen.hpp` is generated |
| `cpp/instance` | `runtime.js`, line for line: springs, gaze, clips, states and the mix between them |
| `cpp/player` | `player.js` without the page. Every control and event. The list of all ops is at the top of `player.hpp` |
| `cpp/scene` | One flat list of what to draw, and which of it has changed |
| `cpp/mesh` | That list as what a GPU takes. Knows of no platform |
| `cpp/shade.hpp` | What a pixel is. Included by the shaders of both platforms |
| `ios/shared` | `BloobyCanvas` (the view), `BloobyMetal` (iPhone), `BloobyPainter` (simulator, and what tests compare with) |
| `android/src/main/cpp` | `BloobyGL` (OpenGL ES 3.0), `BloobyJni` (the drawing thread, and what Kotlin calls) |
| `android/src/shared` | `BloobyCanvas` (the view), its clock and how it gets a file |
| `ios/react`, `android/src/react` | React Native's half |
| `ios/nitro`, `android/src/main/java` | NitroUI's half |
| `nitro-ui-bundler.js` | Puts an imported `.blooby` in NitroUI's bundle |
| `example`, `example-nitro` | An app for each, which installs the packed package |

`nitrogen/`, `lib/` and `cpp/schema.gen.hpp` are generated. The first two are not in git.

## One frame

1. The screen's clock ticks on the main thread. One clock for every character.
2. `Player::frame(ms)` moves the character on. Without anything new it stops here.
3. `Scene` lists what to draw. Outlines that have not changed are not sent again.
4. iOS: `Mesh` and the draw calls, on the same thread. Android: the list is handed over under a lock, and the drawing thread does the rest.
5. `Player::drain` tells what happened, and only then does JavaScript hear of it. When nothing happened, nothing is sent. `onProgress` is the exception: it is news on every frame, and only if somebody listens.

## Threads

| | iOS | Android |
|---|---|---|
| The engine | main | main |
| Reading a file | a background queue; `data:` at once | two threads; `data:` at once |
| Drawing | main, then the GPU | `blooby`, one for all of them |

A `Doc` never changes after it is read, so any number of characters and threads can share it. Everything else belongs to one thread.

## Memory

- **`Doc`**: one for each file in use, kept by `Library` for as long as a view shows it.
- **`Instance`, `Scene`**: one per view. Their arrays keep their room from frame to frame: about 0.02 allocations a frame.
- **Surfaces**: one per view, as large as the view, and larger if the character has reached out of it.
- **Android's cover picture**: one for all. It goes when no window is left.

## Errors

A file is checked in full before anything is made of it, so `Instance` can trust its indices. Nothing throws across a language border: `Library::load` answers with a character or a code and a message, and that is `onError`. A call for something that is not there answers `false`.

## Adding something

Start with the web: `runtime.js` is what the C++ is held to.

**A control or an event.** The type in `src/api.ts` and its line in `setupOf` or `Controller`; a case in `Player::apply` (and in `unsay`, for when the prop goes away). Tests: `api.test.ts` holds the lines to what C++ reads, `player.test.ts` what they do. Then the page `apps/web/src/features/docs/pages/native.md`.

**Something that can be animated.** `doc.ts`, `compile.ts` and `runtime.js` in the Studio; a field in `binary.ts`, and `-u` on its test; `doc.hpp`, `doc.cpp`, `instance.cpp`. `engine.test.ts` compares every character, and `test/mixed.ts` is the one with everything in it: add yours there.

**A shape or an effect.** If it can be an outline, `compile.ts` makes it one and nothing here changes. Otherwise a new op in `scene.hpp`, in `mesh.cpp`, in `shade.hpp` if pixels differ, and in `BloobyPainter`. `gpu.test.ts` compares the GPUs with CoreGraphics.

**A rule for states.** `STATE` or `MOVE` in `binary.ts`, `instance.cpp`, and a bit in `NEEDS` if an old player would do the wrong thing without it.

**A renderer.** Take a `Mesh`: see `BloobyGL.hpp` for all it has to do.

**Another framework or platform** (Flutter, a desktop, a game). Compile `cpp/`. Give `Player` a size, the time and touches; draw its `Scene`; pass on what `drain` tells. On iOS and Android wrap `BloobyCanvas` instead: `ios/react/BloobyView.mm` and `BloobyPackage.kt` show how little that is.
