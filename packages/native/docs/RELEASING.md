# Building, testing, releasing

## Every day

```sh
pnpm --filter blooby-native typecheck   # runs nitrogen first
pnpm --filter blooby-native test        # needs a C++20 compiler and zlib
pnpm --filter blooby-native lint
```

| Test | Holds |
|---|---|
| `files` | Good files, cut ones, too large ones, and 36,000 broken ones with the sanitizers on |
| `engine` | The same numbers as `runtime.js`, after the same long script |
| `player` | Every control and event |
| `pixels` | The same picture as the web's SVG |
| `gpu` | Metal and OpenGL draw what CoreGraphics does. Only on a Mac |
| `api`, `codegen` | TypeScript and C++ mean the same; React Native's codegen can read the view |

`gpu` draws with the real shaders and the real Android renderer, on the Mac's own GPU. It cannot find a fault in one phone's driver.

## The example apps

Both install the **packed** package, as anybody would, so a file missing from `files` in `package.json` shows here first.

```sh
cd packages/native && pnpm pack:here

cd example && npm install && npm install --no-save ../blooby-native.tgz
npm run pods && npm run ios
npm run android

cd ../example-nitro && bun install       # Bun 1.5 or newer
bun run nitro-ui prepare && bun run nitro-ui run ios
```

NitroUI's Android project asks for NDK 29.0.14206865.

After a change to the characters: `pnpm --filter blooby-native characters` writes `example/characters` again.

## A release

npm takes a version once: without a new `version` nothing can be published by accident.

1. Every test, on a Mac, and both apps on a real iPhone and a real Android phone
2. The new numbers in [BENCHMARKS](BENCHMARKS.md)
3. `version` in `package.json`. The podspec reads it from there
4. `pnpm pack:here`, and a look into it: `tar tzf blooby-native.tgz`
5. `npm publish`, and a tag `native-v<version>`
6. `npm view blooby-native version`. npm can hold a release for review: it answers 202, and shows a placeholder `0.0.0-stage` with two files until it lets it through
7. **Then** the site, whose docs tell people to install it

A new field in the file that must not be ignored is a minor version at least, and the player goes out **before** the Studio and the command line write such files. If a release is bad, `npm deprecate` it and publish the one before as a new patch: files do not have to change, since every player reads the older ones.

## When it does not build

| You see | It is |
|---|---|
| `schema.gen.hpp` test fails | The table in `binary.ts` changed: run that test with `-u` |
| iOS: `BloobyCanvas.h` not found | `pod install` again |
| Android: `BloobyViewManagerDelegate` not found | Codegen has not run: build from the app, not from this folder |
| NitroUI: a blank page | `ScrollView` wants a `ScrollViewContent` in it |
| The numbers differ in the last digits | `-ffp-contract=off` is missing |
