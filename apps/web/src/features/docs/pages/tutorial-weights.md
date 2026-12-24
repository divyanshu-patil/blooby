# Weights: how it bends

A shape that is bound to bones has to know which bone moves which part of it. That is a weight.

[[film]]

## The idea

Every point of the outline is moved by its bones, each for some part: 100% `upper` near the shoulder, half and half at the elbow, 100% `fore` near the hand. **Bind to bones** works that out from how near they are, and most of the time you can leave it.

| Control | When to use it |
|---|---|
| **Blend** | First. `0` folds, `1` is an arm, `2` is a rubber hose |
| **Weights** | When one place looks wrong: a sleeve that pulls the shirt along, an elbow that gets thin |
| **Pick bones** | When it took a bone it should not have, or missed one |
| **Automatic** | To start again |

## Weights by hand

1. Click **Weights**. Each point is a pie in the colours of its bones.
2. Click a point, [[⇧]] and click for more, or drag a box round them.
3. Move a slider. The others give way, so that it is always 100% together.
4. [[Esc]], and drag the hand to see it.

Too few points to get a good bend? Press [[↵ Enter]] on a drawn shape and click its line to add one. The points that were there keep their weights.

## Bound, or on the bone?

| It is | So |
|---|---|
| Soft: skin, a sleeve, a tail, a trunk | **Bind** it |
| Hard: a watch, a plate, a shoe, a bracelet | Drag it onto the bone in **Layers** |

In the file it is one word: `skin=upper,fore`, and with your own weights `weights=3:1/0;4:.5/.5`. `npx blooby help puppet skin` explains it.

Next: [a robot, piece by piece](/docs/tutorial-volt-bones).
