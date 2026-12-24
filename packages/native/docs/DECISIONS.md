# Decisions

Each with what was turned down. The code is right where this is not: change this in the same commit.

## One engine in C++, and the web's stays

`cpp/` is a port of `runtime.js` and `player.js`, line for line and in the same order, so a change there has an obvious place here. The web keeps its own: 20 KB of JavaScript beats a WebAssembly file for one character on a page. What makes two engines bearable is `test/engine.test.ts`: it runs the same long script through both, for every character and kit, and wants **the same numbers**.

*Turned down.* A web view (memory, start-up, no shared touch). Reanimated and SVG (JavaScript on every frame, and one native view per part). Baking to frames or Lottie (loses gaze, springs, inputs). Skia (a very large library in every app, for shapes we can draw ourselves).

## The same arithmetic, to the last digit

Everything is a `double`, as in JavaScript, and it is compiled with `-ffp-contract=off`: a fused multiply-add rounds once where JavaScript rounds twice. Sines come from the system's library, which may differ in the last bit; nothing on screen depends on it.

## One package, two thin adapters

React Native gets a plain Fabric component, NitroUI a bare Nitro HybridView. Both are wrappers of about forty lines round the same native view (`BloobyCanvas`), and the same `Player`.

*Turned down.* Nitro for React Native too: it would make `nitro-core` something every app has to install, to save one small file. Two packages: two versions to keep in step.

## A narrow waist

Between TypeScript and the engine there are two strings, one call and one event:

- `source`, and `setup`: every prop as lines of `op name text x y`
- `call(op, name, text, x, y)` for the ref
- `told(type, name, detail)` for every event

A new control is a type in `src/api.ts` and a case in `Player::apply`. No Swift, Objective-C, Kotlin, Java or codegen changes, on either host.

`setup` is declared, not commanded: only lines that were not there before are done, and a line that has gone puts things back as they were made.

## A format of our own

Numbers come back as the very same `double`, and the table in `binary.ts` is the format: writer, reader and the C++ header all come from it. The Studio's characters take 3.6 to 9.6 KB. See [FORMAT](FORMAT.md).

*Turned down.* Deflated JSON: 16 to 34% larger for the same characters, and every field would still have to be checked by hand in C++. FlatBuffers: a compiler and a library, for a table we have already.

## Drawn by us, on the GPU

`Scene` is a flat list of what to draw. `Mesh` turns it into triangles and curves any GPU can take. `BloobyMetal` and `BloobyGL` hand that over. What a pixel is (edges, gradients, dashes, blends) is said once, in `cpp/shade.hpp`, which both shader languages include.

- **iOS: Metal, in one pass.** Clips and layers live in the memory of the tile being drawn, so they cost no textures.
- **Android: OpenGL ES 3.0.** It has no such memory to rely on, so covers are drawn first into one shared picture. Vulkan would allow it, on fewer phones, for much more code.
- **iOS simulator: CoreGraphics.** Its GPU cannot read back what it has just drawn. It is also what the GPU is compared with in the tests.

*Turned down.* CoreGraphics on iPhones: 10 to 20 ms a frame for a busy character, where 120 a second leaves 8. Android's hardware Canvas: `clipPath` has jagged edges.

## Edges are exact, not sampled

How much of a pixel a shape covers is worked out, not guessed from four or eight samples. It is smooth at any size and needs no multisampled picture.

## Where dashes end

Our dashes are within 0.06% of the true length along a curve. CoreGraphics drifts, so near the end of a long dashed outline (Pip, Lotl) a dash can end up to a pixel from where Safari puts it. We kept ours: it is the more exact, and copying an error would tie us to one version of one library.

## What leaves its box is seen

On the web a hop goes past the element's edge. Here a view has a surface, so the surface is made larger when the character reaches out, in steps of an eighth, and does not shrink again until another character is shown. `overflow="hidden"` turns that off.

On Android a surface is never resized: the system would stretch the last picture for a frame. A larger one takes its place and the old one stays until the new one has something to show.

## One clock, and one thread that draws

All characters move on one display link, on the main thread, and are drawn in one go. On Android the drawing itself is on one thread of ours with one OpenGL context, since there it can block; a frame is handed over under a lock, and one that comes too late is replaced by the next. Swaps do not wait for the screen (`eglSwapInterval 0`), or thirty views would wait thirty times.

## Rest

Off screen, in the background, stopped or at the end of what it does, it asks for no frames. It goes on from where it was and does not catch up.

## Less motion

With the system's setting on, a character is shown where each thing ends, not on the way there, as on the web. `onComplete` is told at once, so an app that waits for it does not hang.
