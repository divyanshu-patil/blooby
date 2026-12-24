# Your first character in the terminal

You start with a whole animal, make it green, look at it, and export it for your app. You need [Node 22](https://nodejs.org) or newer, a terminal and a browser. No account.

[[film]]

## Try it yourself

In the folder of your app:

```sh
npm install -D @divyanshu-patil/blooby
npx blooby new nori.bloobypuppet --from buddy
npx blooby preview nori.bloobypuppet
```

Open the address it prints. `preview` holds on to the terminal, so work in a second one, or put `&` at the end as in the film. [[⌃ C]] stops it.

## The keys, in nano

| Key | Does |
|---|---|
| [[↑]] [[↓]] [[←]] [[→]] | Move about |
| [[Del]] or [[⌫ Backspace]] | Remove what is after or before the cursor |
| [[⌃ W]] | Find a word, for example `limb` |
| [[⌃ O]], then [[↵ Enter]] | Save |
| [[⌃ X]] | Leave |

Any editor will do. In VS Code it is `code nori.bloobypuppet` and [[⌘ S]].

## What to change next

- **Other colours.** They all have a name in the `colors` line. Change one there, and everything painted with it changes.
- **The ears.** Find `earL` and change `86x92` to `60x130`. The other ear says `twin=`, so it follows.
- **How far it looks round.** `look=9,6,5` on the head is how many pixels it goes sideways and up, and how many degrees it turns.
- **Another start.** `--from bram`, `juno`, `mika`, `dex`, `suki`, `otis`, `pip`, `lotl`, `volt`, `hoot` or `streak`. Or `--from drawing.svg`, with a drawing of your own.

`npx blooby help puppet` prints every word you can use, and `npx blooby help puppet swing` explains one of them.

## If it does not work

| You see | Do this |
|---|---|
| `command not found` | Write `npx` in front: `npx blooby` |
| `line 14: …` | The file has a mistake there. The message says what you can write instead, and the rest is still drawn |
| Nothing changes in the browser | The file is not saved yet: [[⌃ O]], [[↵ Enter]] |

Next: [use it in your app](/docs/app), or [ask an agent for one](/docs/tutorial-agent).
