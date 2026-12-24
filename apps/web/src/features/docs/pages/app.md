# Put it in your app

```sh
npx blooby export nori.bloobypuppet --format live -o src/mascot/
```

`live` looks at your `package.json` and picks: a React Native component, a React component, or plain JavaScript. In the Studio, the same files are on the **Deliver** page.

| Format | You get | Needs | Reacts to people |
|---|---|---|---|
| `react` | A component, TypeScript included | Nothing | Yes |
| `react-native` | A component, for Expo too | `react-native-svg`, `react-native-reanimated` | Yes |
| `web` | One JavaScript module | Nothing | Yes |
| `script` | The same, for a plain `<script>` tag, also from a file on disk | Nothing | Yes |
| `html` | A page that opens by itself, with a button for everything | Nothing | Yes |
| `dotlottie` | `.lottie`, with its states and triggers | A dotLottie player | Not to the pointer |
| `lottie` | One state, as `.json` | Any Lottie player | No |
| `mp4` `webm` `gif` | A film | ffmpeg, to make it | No |
| `png` `svg` | One moment | Nothing | No |

`export` prints the character's inputs, triggers and states, and the line to paste. You never need to read the file it makes.

## React

Every input is a prop. A ref fires triggers.

```tsx
import { useRef } from 'react';
import { Nori, type NoriRef } from './mascot/Nori';

export function EmptyState({ late }: { late: boolean }) {
  const nori = useRef<NoriRef>(null);
  return (
    <>
      <Nori ref={nori} mood={late ? 'sad' : 'calm'} style={{ width: 240 }} />
      <button onClick={() => nori.current?.fire('wave')}>Say hello</button>
    </>
  );
}
```

| Prop | What it does |
|---|---|
| each input, by name | `mood="happy"`, `progress={40}`, `awake` |
| `look={[x, y]}` | Points its eyes yourself, each from -1 to 1. Handy for following a text field |
| `pointer={false}` | Takes no notice of the mouse |
| `onState={(name) => …}` | Called when it goes to another state |
| `style`, `className` | On the element around it. Give it a width |

## React Native and Expo

```sh
npx expo install react-native-svg react-native-reanimated
```

```tsx
<Nori ref={nori} mood="calm" size={240} />
```

It runs on the UI thread, so a busy screen does not make it stutter. Pass `playing={false}` when it is off screen.

## Any web page

```html
<div id="nori" style="width: 240px"></div>
<script type="module">
  import nori from './nori.js';
  const m = nori(document.querySelector('#nori'), { onState: (name) => console.log(name) });
  m.set('mood', 'happy');   // an input
  m.set('wave');            // a trigger
  m.go('asleep');           // straight to a state
  m.state;                  // 'asleep', at once
</script>
```

`m.pause()`, `m.play()` and `m.seek(400, 'waves')` stop it, start it and show one exact moment, which is useful in tests. `m.stop()` removes it.

Page opened from disk, or no modules? `--format script` and `<script src="nori.script.js"></script>`.

## Lottie and dotLottie

```sh
npx blooby export nori.bloobypuppet --format dotlottie -o assets/
npx blooby export nori.bloobypuppet --format lottie --state waves -o assets/
```

A `.lottie` keeps the states: set an input and the player changes state. Following the pointer, springs and dragging cannot be written in Lottie. The command says what it left out, and `--strict` makes that an error.

## Good manners

- It holds still for people who asked their system for less motion. You do not need to do anything.
- It rests when it is scrolled off screen (React and web).
- It is decoration to a screen reader. If it is a button, put it in a `<button>` with a label.
