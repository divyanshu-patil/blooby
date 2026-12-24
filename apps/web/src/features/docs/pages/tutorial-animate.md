# Animate it

A hop, made of six moments. After this you can make any other movement, because they all work this way.

[[film]]

## The idea

A **clip** is one movement: a hop, a wave, a breath. It keeps **keys**, and a key is one value at one moment. Between two keys Blooby works out the rest, and the **easing** of the second key says how it gets there.

| Moment | Move Y | Squash | What it is |
|---|---|---|---|
| 0 | 0 | 1 | At rest |
| 200 | 0 | 0.84 | Down before the jump |
| 500 | -90, slows down | 1.08 | The top, a little longer |
| 700 | 0, speeds up | 0.84 | It lands |
| 900 | | 1 | At rest again |

**Squash** gives in width what it takes in height, so the body keeps its size.

## The keys in this one

| Key | Does |
|---|---|
| [[⌘ 3]] | The Animate page |
| [[←]] / [[→]] | 10 milliseconds back / on. With [[⇧]], 100 |
| [[J]] / [[K]] | To the key before / after |
| [[⌘ C]] / [[⌘ V]] | Copy the picked keys / paste them where the playhead is |
| [[⌥ ←]] / [[⌥ →]] | Move the picked keys |
| [[⌫ Backspace]] | Delete them |
| [[Space]] | Play and stop |
| [[G]] | Keys or curves |

## What makes it look good

- **First the other way.** Down before up, back before forward. Without it, a jump looks like a lift.
- **Never even.** Things slow down at the top and speed up on the way to the ground.
- **Leave the soft parts alone.** Ears and tails swing by their rule. Do not give them keys.
- **Short.** A reaction takes 0.6 to 1 second. Longer than that, and people wait for it.

In a hurry? In the file, `use hop` is this whole clip. There are eleven more, such as `use wave` and `use nod`: `npx blooby help puppet` lists them.

Next: [when it does what](/docs/tutorial-states).
