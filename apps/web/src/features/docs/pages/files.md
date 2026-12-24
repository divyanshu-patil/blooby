# Files

## What goes where in your project

```text
my-app/
├─ src/
│  ├─ mascot/
│  │  ├─ nori.bloobypuppet     you keep this: it IS the character
│  │  └─ nori.js               made from it by `blooby export`. Never edit it
│  └─ main.js                  nori(element).set('mood', 'happy')
├─ .agents/skills/blooby/      the guide for coding agents, from `blooby init`
├─ .claude/skills/blooby/      the same, for Claude Code
└─ node_modules/.cache/blooby/ pictures made by `look`. Safe to delete

~/.blooby/                     fonts, characters you kept, your login if you made one
```

Commit both files. Git is their undo. When you change the character, export again over the old one.

| File | What it is |
|---|---|
| `.bloobypuppet` | A character, as text. The Studio, the command line and agents all edit this |
| `.blooby.json` | A Blooby Classic project: layers, a timeline, states |
| `.js` / `.html` | What `export` makes. One file, no library needed |
| `.blooby` | The character for phones, compressed: 3 to 10 KB. [React Native and NitroUI](/docs/native) play it |
| `.lottie` / `.json` | dotLottie and Lottie, for their players |

## Inside a `.bloobypuppet`

One line is one part. Two spaces deeper means *attached to the part above*. Later lines are in front.

```text
puppet Dot 400                                  its name and canvas
colors skin=#ffb44f ink=#2a130b                 colours, by name

me group pivot=0,120 look=3,0 tap=poke          a joint: draws nothing, moves all of it
  face squircle 230x220 fill=skin               a shape, 230 wide and 220 high
    use eyes y=-16                              ready-made eyes that blink and smile
    use smile y=44

input poke trigger                              what your app can say to it
blink every=2.5..5

pose glad eye*.shape=happy                      how it looks when …
use breathe                                     ready-made motion …
use hop

state idle play=breathe                         … and when which of it is on
state yay pose=glad play=hop then=idle
on poke -> yay
```

Numbers are pixels, `+y` is down, and `at=0,0` is the middle of the part it is attached to.

### Parts and their rules

A part has a name, a shape, a size, and rules written as `key=value`:

| Rule | What it does |
|---|---|
| `at=x,y` | Where it sits |
| `pivot=x,y` | The point it turns about: the shoulder of an arm, the root of an ear |
| `look=x,y` | How far it goes with the gaze. Nearer parts go further, and that is what makes a head turn |
| `swing=150,9` | It hangs from its pivot, and swings when that moves |
| `lag=180,13` | It follows a little late, on a spring |
| `mask=^` | Cut off at the edge of its parent |
| `twin=earR` | A mirrored copy: draw the left one, get both |
| `tap=poke` | Clicking it fires `poke` |
| `drive=progress,trim,0,1` | A number from your app moves it |

`npx blooby help puppet` lists all of them, and `npx blooby help puppet swing` explains one.

### Poses, clips and states

- A **pose** says what is different: `pose glad eye*.shape=happy brow*.y=-8`. `eye*` is every part whose name starts so.
- A **clip** is a movement, `value@milliseconds`. `/out` slows down as it gets there, `/back` goes a little past.
- A **state** is a pose and some clips. It is what your app switches between.
- An **input** is what your app says: a trigger, one of some words, on or off, or a number.

```text
clip nod 900
  head.y=0@0,12@280/out,0@440,8@600,0@820
input mood calm|happy|sad
on mood=sad -> sulk
```

## Inside a `.blooby.json`

It is one JSON object, written by the editor and the command line. You are not meant to edit it by hand: use the Studio, `blooby call`, or `blooby batch`. `npx blooby state <file>` prints what is in it as short text.
