# Stilt: one thing turns, the rest follow

A stork who delivers by bike. Two feet on two pedals, two wings on the bar, and a head that stays level: eleven bones, and two keys make him ride. Turn the sound on.

[[film]]

## Why he needs IK

A leg on a pedal is the case IK was made for. The foot goes round, so at every moment the hip and the knee have to be at just the right angles. Set them by hand at four moments, and the foot slides off the pedal between them. With IK you say where the foot is, and the leg is worked out at every frame.

| Must reach | Where the target is | Bones |
|---|---|---|
| The feet | On the pedals, which hang from the crank | 2 in each leg |
| The wings | On the handlebar | 2 in each arm |
| The neck | The head, which is **not** on the body | 3 |

## Do it yourself

Open **Examples**, then **Stilt**. What you open is a copy of your own, so nothing can go wrong.

1. **The leg.** On **Rig** ([[⌘ 2]]), press [[B]] and click the hip, the knee and the ankle. [[Esc]], then [[V]]. Select the drawing of the leg, **Bind to bones**. In **Layers**, drag the feathers onto the thigh.
2. **IK.** Select the last bone and click **IK**. The shoe is right at its tip, so that becomes the target.
3. **Two keys.** On **Animate** ([[⌘ 3]]), make a clip `pedal` of 1000 ms that goes round. Select `crank` and keep a key of **Rotate** at 0 with the diamond beside it. At the end, type 360. Click the last key and choose **Even**, or he slows down at the top of every turn.
4. **Copy.** Select a wheel, **Copy**, **Of** `crank`, **Amount** 2: two turns of the wheel for one of the pedals. The pedals copy it too, with −1, and so stay flat.
5. **The neck.** Select `neck3`, **IK**, and set **Bones** to 3. Now pull the body up and down. The head stays where it is.
6. **Let go.** To wave, one wing has to leave the bar. In a clip `wave`, key **IK** of `fore` from 1 to 0, turn `arm` and `fore` as you like, and key it back to 1. The wing finds the bar again by itself.

## The states

On **States** ([[⌘ 4]]), drag from the dot of one card to another card. Then say when.

| State | Looks like | Does | When |
|---|---|---|---|
| `waiting` | | `balance` | `progress` is 0 |
| `riding` | `riding` | `pedal`, `bob`, `road` | more than 0 |
| `sprinting` | `riding`, `fast` | `sprint`, `rush` | 80 or more |
| `arriving` | | `deliver`, once | 100 |
| `delivered` | `glad` | `proud`, `burst` | `deliver` is over |

**Waving is on a layer of its own**, `greeting`. That is why he can wave and keep pedalling: the first layer moves the crank, the second one a wing. **+ Layer** makes one.

## In your app

One number, and what a finger does by itself:

```js
import mascot from './stilt.js';
const stilt = mascot(document.querySelector('#here'), {
  onEvent: (name) => name === 'delivered' && showReceipt(),
});
stilt.set('progress', 42);
```

He waves when he is tapped. To make him wave from code, `stilt.set('hello')`.

## What to take from it

- **Look for the one thing that moves.** Animate that. Let the rest reach for it or copy it.
- **What must stay still does not belong to what moves.** The head is not a child of the body. Neither are the shoes.
- **IK is a number like any other.** Key it, and a hand can hold on, let go and hold on again.

The screens in the film are the real Studio, used by hand; the plain parts are speeded up. For the same ideas slowly, key by key: [an arm that waves](/docs/tutorial-rig) and [the robot](/docs/tutorial-volt-bones).
