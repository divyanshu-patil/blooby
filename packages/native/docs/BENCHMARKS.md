# Benchmarks

**No phone has been measured yet.** What follows is from a Mac, and says how much work a frame is, not how it runs on a phone. Nothing here is a comparison with Lottie or Rive.

## Measured

MacBook, Apple silicon, 8 cores, 16 GB, macOS 27.2, release flags. The Studio's 13 characters, at 900 × 900 pixels, over all their states. Ranges are from the simplest to the busiest character.

| | p50 |
|---|---|
| Moving a character on by a frame | 5 to 13 µs |
| Listing what to draw | 2 to 10 µs |
| Allocations | 0.02 a frame |
| Reading a file, unpacking and checks included | 100 to 140 µs |
| Metal, CPU | 0.2 to 1.4 ms |
| Metal, GPU | 0.6 to 5 ms |

120 frames a second leave 8.3 ms for all of it.

| Size | |
|---|---|
| A character | 3.6 to 9.6 KB |
| The player in an Android app, arm64 | 0.66 MB before the store compresses it |

OpenGL times from a Mac mean nothing: they are the time of Apple's old driver.

### The iPhone's view in a window

`BloobyCanvas` with Metal and the display link, as an iPhone has them, by way of Catalyst on the same Mac (M2). Its screen has 60 Hz, so this cannot say anything about 120.

| On the screen | Frames a second | Late, of about 310 | Main thread, a frame | Memory |
|---|---|---|---|---|
| nothing | | | | 25 MB |
| 1 (300 pt) | 59.8 | 0 | 0.6 to 1.5 ms | 40 MB |
| 10 (160 pt) | 59.8 | 0 | 2.8 to 6.5 ms | 65 to 70 MB |
| 30 (100 pt) | 59.2 to 59.8 | 0 to 2 | 5.7 to 7.6 ms | 121 to 130 MB |

Main-thread times are from a Mac that was busy and from one that was idle, whose cores run slower. Three pictures are kept for each character, as big as it is: that is most of its memory, about 1.5 MB at 100 pt. Twelve rounds of 30 coming and going leave 65 MB, then 87 MB, then 81 MB: it levels off, and `leaks` finds none.

## How to measure again

```sh
cd packages/native
npx vitest run test/engine.test.ts        # builds test/tool.cpp, too
"$TMPDIR/blooby-native-test/tool" bench example/characters/*.blooby
sh test/mac.sh paint /tmp/paint && /tmp/paint bench 900 example/characters/*.blooby
```

The iPhone's view without an iPhone, 45 seconds:

```sh
sh test/mac.sh window .build/Window.app
.build/Window.app/Contents/MacOS/Window .build/ten.png $PWD/example/characters/*.blooby
```

On a phone, with a release build of `example`: the **Crowd** page shows 1, 10 or 30 of them, and **List** has 300 that come and go. Use Instruments (Animation Hitches, Metal System Trace, Allocations) or Perfetto and `adb shell dumpsys gfxinfo com.bloobynative.example`.

## Still to be measured

On a real iPhone and a real Android phone, each with its model, system and refresh rate:

1. Frame times, p50, p95 and p99, and dropped frames, with 1, 10 and 30 on the screen
2. The same while scrolling the list
3. Memory with 1, 10 and 30, and whether it comes back after the list has been scrolled through ten times
4. From nothing to the first frame, cold and warm
5. How much an iOS app grows

The aim: 120 frames a second on phones that have them, under 1 ms of CPU for one simple character, under 1 MB for each more of the same beside its pictures.
