# The robot 4: a battery that fills

How full it is, is not an animation. Your app knows it, so your app says it: a number from 0 to 100.

[[film]]

## What to take from it

- **A mask cuts, and changes nothing else.** The amber block is wider than the glass. **Only inside** shows as much of it as is in the glass.
- **An input is a word your app can set.** Here it is `progress`.
- **Drive ties a part to it.** From the lowest to the highest: `-172` to `0`. Add a value in the middle with **+** when the way there is not even.
- **It arrives on a spring**, so you can set it in jumps, and it will still be smooth.

A second block, green, can do the same and fade in at the end: drive its **Opacity** with `0`, `1`, `1`.

## In your app

```js
import mascot from './volt.js';
const m = mascot(document.querySelector('#here'));
m.set('progress', 40);
```

The same three steps make a volume meter, a thermometer, a face that gets happier with a rating, or a tree that grows with a savings goal.

Next: [the throw](/docs/tutorial-volt-toss).
