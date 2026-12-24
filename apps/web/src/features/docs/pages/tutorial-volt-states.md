# The robot 6: put it together and export it

Three clips and a number. States say which clip plays when, and then it goes into your app.

[[film]]

## The states

| State | Looks like | Does | Leaves when |
|---|---|---|---|
| `walking` | | `walk` | `progress >= 100` |
| `tossing` | `watch` | `toss` | the clip is over |
| `cheering` | `joy` | `cheer`, `burst` | `progress < 100` |

## What to take from it

- **Your app only sets the number.** It never says "play the toss".
- **A pose and a clip are two things.** `joy` changes the eyes and the mouth, `cheer` moves the body, and a state can have both.
- **Tells the app** goes the other way: the character says `celebrate`, and your app plays the sound.

```js
const m = mascot(document.querySelector('#here'), {
  onEvent: (name) => name === 'celebrate' && sound.play(),
});
m.set('progress', 100);
```

## What to download

| Under **Deliver** | For |
|---|---|
| **JavaScript** | Any web page. Alive: inputs, states, taps, the pointer |
| **Web page** | To look at it, or send it to somebody |
| **dotLottie** | An app that has a Lottie player. States and inputs, without the pointer |
| **Lottie** | One state, played as it is |
| **MP4**, **GIF**, **PNG**, **SVG** | A film or a picture |

[In your app](/docs/app) has the rest.
