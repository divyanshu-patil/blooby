# States, and into your app

It breathes, hops when somebody taps it, and goes back to breathing. Then you download it.

[[film]]

## The idea

- A **state** is what it is doing: `idle`, `hops`, `asleep`. Each plays a clip.
- An **input** is what your app tells it. It is the only thing your app ever sees.
- A **move** is a line from one state to another, with the reason for it.

So your app never says "play the hop". It says `poke`, and the character decides what that means.

| Input | For | In your app |
|---|---|---|
| **Trigger** | Something happened | `pico.set('poke')` |
| **On / off** | Something is so | `pico.set('awake', true)` |
| **Number** | How much | `pico.set('progress', 40)` |
| **Choice** | One of a few | `pico.set('mood', 'sad')` |
| **Stick** | A direction | `pico.set('lean', [0.5, -1])` |

## The keys in this one

| Key | Does |
|---|---|
| [[⌘ 4]] | The States page |
| [[⌘ 2]] | Rig, for the **Tap** rule |
| [[⌘ 5]] | Deliver |
| [[⌫ Backspace]] | Delete the picked state or line |

## In your app

```html
<div id="pico" style="width: 240px"></div>
<button id="hello">Say hello</button>
<script type="module">
  import mascot from './pico.js';
  const pico = mascot(document.querySelector('#pico'));
  document.querySelector('#hello').onclick = () => pico.set('poke');
</script>
```

Other platforms, and what a Lottie file can and cannot do: [In your app](/docs/app).

## Good to know

- **A reaction needs a way back.** Set **Goes to**, or it stays at its last moment.
- **From anywhere.** A line from **Any** works in every state. Good for `asleep` or `error`.
- **Do not hide the state in a click.** If something is *so*, like loading, use **On / off**. A trigger is over at once.
