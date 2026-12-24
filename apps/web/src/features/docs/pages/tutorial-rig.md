# Rig an arm and make it wave

One long shape, two bones, one hand to hold it by. From an empty shoulder to a file for your app.

[[film]]

## What a rig is for

Without bones an arm is a row of pieces. To raise it you turn the upper arm, then move the lower arm to where the elbow went, then the hand, at every key. With bones:

- **One movement carries the rest.** Turn the upper arm, and everything on it goes along.
- **The drawing stays whole.** It bends at the elbow instead of showing a joint.
- **You place the hand, not the elbow.** That is IK: the bones work out how to get there.
- **Few keys.** The wave in the film is eight moments of one hand.

## The keys in this one

| Key | Does |
|---|---|
| [[⌘ 2]] | The Rig page |
| [[B]] | The Bone tool. Click where a bone starts, then where it ends, and go on for the next |
| [[⇧]] | While drawing a bone: steps of 15° |
| [[Esc]] | Ends the chain; once more puts the tool down |
| [[V]] | The arrow |
| [[⌘ 3]] | The Animate page |
| [[⇧ →]] | A tenth of a second on |
| [[⌘ C]] / [[⌘ V]] | Copy keys / paste them at the playhead, onto the part that is selected |
| [[⌘ 5]] | Deliver: everything it can be saved as |

## Bones, in short

| What you do | How |
|---|---|
| Branch off, for fingers or a second leg | Select a bone and press [[B]]: the next one starts at its tip |
| Make a bone longer, or turn it | Drag its tip. [[⌥]] leaves what is on it where it is |
| Move the whole limb | Drag the round joint where it starts |
| Bend a shape | Select it, **Bind to bones**. [More about weights](/docs/tutorial-weights) |
| Carry a hard part | Drag it onto the bone in **Layers** |
| Reach | Select the last bone, **IK**. **Bones** is how many of them bend, **Strength** how much |
| Let go of the target for a while | On the Animate page, key **IK** from 1 to 0 |
| The other arm | Select the first bone, **Mirror** |

## If you know Rive, Spine or After Effects

It is the same idea with the same words, so what you know works here.

| There | Here |
|---|---|
| Bone tool, chains, a root bone | [[B]], the same way |
| Parent a layer to a bone | Drag it onto the bone in **Layers** |
| Bind and weights (Rive, Spine), Puppet pins (After Effects) | **Bind to bones** and **Weights**, or pins with [[N]] |
| IK with bend direction, mix, softness, stretch | **IK**: **Flip bend**, **Strength**, **Softness**, **Stretch** |
| Transform constraint, or an expression on another layer | **Copy**: goes along with another part, as much as you say |
| Rotation limits | **Limit** |

What is different: a part here can also have rules that run by themselves, such as **Look**, **Swing** and **Lag**, on top of what you animate. There is no path constraint and no distance constraint.

Next: [how it bends](/docs/tutorial-weights), or the big one: [a robot, piece by piece](/docs/tutorial-volt-bones).
