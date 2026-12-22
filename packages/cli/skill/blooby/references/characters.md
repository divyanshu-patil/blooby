# Characters: a `.bloobypuppet` file

A character is layers, back to front. Each is attached to the one above it and has rules of its own: where it sits, what it turns about, how far it goes with the gaze, what it trails behind on a spring. Poses, clips and states then only say what is different. The file is short text: write it whole, and change it with your own editing tools.

`npx @divyanshu-patil/blooby help puppet` is the whole format on one page. Read it once before writing.

## 1. A whole one

```bash
cat > miso.bloobypuppet <<'END'
// A cat. It looks at the pointer, flicks its tail, perks up under the mouse and jumps when tapped.
puppet Miso 480 bg=#eef3ff
colors fur=#ffb35c dark=#e8893a cream=#fff3e0 ink=#2a1508 pink=#ff8fa0

cat group at=0,30 pivot=0,150 look=3,0,1 tap=poke drive=hover,q,1,1.04
  tail pen 0,0~30,0 70,-30~4,-40 40,-90~-24,-10 line=fur,34 open at=92,130 pivot=-36,40 z=-2 swing=70,6,24 move=rot,7,.35
  body rect 210x180 r=96,96,60,60 at=0,100 fill=fur z=-1
    belly ellipse 120x130 at=0,30 fill=cream mask=^
  pawL ellipse 62x40 at=-44,182 fill=cream twin=pawR
  head group at=0,-20 pivot=0,70 lag=220,15,14
    earL poly 96x110 n=3 r=18 at=-80,-104 rot=-18 pivot=8,44 fill=fur z=-1 look=-5,-2 lag=160,9,10 twin=earR
      inL poly 50x58 n=3 r=8 at=0,8 fill=pink
    face rect 250x196 r=98 smooth=.5 fill=fur
      stripe rect 18x54 r=9 at=0,-86 fill=dark mask=^ look=5,2
      stripeL rect 16x44 r=8 at=-34,-88 rot=-8 fill=dark mask=^ look=5,2 twin=stripeR
      muzzle ellipse 112x74 at=0,42 fill=cream look=8,5
        nose ellipse 24x16 at=0,-18 fill=pink look=3,2
        mouth pen -22,0~10,12 0,-4 22,0~10,-12 at=0,2 line=ink,6 open look=2,1
        mouth/open drop 36x34 taper=-.2
      use dots y=-10 gap=104 size=30

input poke trigger
input mood calm|sleepy
blink every=2..5

pose glad eye*.shape=happy ear*.rot=-8
pose dozing eye*.shape=shut head.rot=6 head.y=10 ear*.rot=14
clip breathe 2400 loop
  cat.q=1@0,1.02@1200,1@2400
clip jump 900
  cat.y=0@0,10@110/out,-70@380/out,0@620/in,0@900
  cat.q=1@0,.88@110,1.1@300,.9@640,1@820/back
clip snore 3200 loop
  cat.q=1@0,1.05@1500,1@3200

state calm play=breathe
state happy pose=glad play=jump then=calm mix=90
state sleepy pose=dozing play=snore mix=500
on poke -> happy
on mood=sleepy -> sleepy
on mood=calm in sleepy -> calm
END
npx @divyanshu-patil/blooby critique miso.bloobypuppet
npx @divyanshu-patil/blooby look miso.bloobypuppet 0s 1.2s 1.4s 5s --do "look=1,.4@300ms poke@1100ms mood=sleepy@2500ms" -o miso.png
npx @divyanshu-patil/blooby export miso.bloobypuppet --format web -o public/
```

`npx @divyanshu-patil/blooby new x.bloobypuppet --from bram` copies a finished one to learn from (also `juno`, `lotl`, `otis`, `pip`, `volt`, `hoot`, `streak`; `mika`, `dex` and `suki` have hands, props and a six-second scene, see `motion.md`). `--from drawing.svg` turns a drawing into parts, ready for rules.

## 2. Build it in this order
1. **Silhouette.** One group for the whole character, its `pivot` on the ground, so it squashes from its feet. Then body, head, limbs. Look at it.
2. **Attach.** What sits on the head goes under the head. Set `pivot` where a joint would be: the root of an ear, the shoulder, the top of an earring.
3. **Face.** The `eyes`, `dots`, `grin`, `smile`, `brows` and `cheeks` kits save most of the work. Eyes from a kit curve shut: `eye*.shape=happy` or `shut`. `mask=^` keeps a detail inside its parent.
4. **Depth.** `look=` on every layer: nearer goes further. This is what makes it turn its head instead of sliding its eyes. The third number leans it, and the head needs that: `head look=5,4,4`, a `face` group on it `look=9,6` with the eyes `look=4,3`, muzzle `3,2`, nose `4,2` in it, ears on the head `-3,-2`, the whole body `3,0,1`. The eyes go first and the head follows by itself, so do not put `lag` on the head for it.
5. **Weight.** `lag=` on what trails, `swing=` on what hangs, pins on a soft edge (a beard, a skirt, a flag).
6. **Life.** `blink`, and a slow `breathe` loop. Nothing alive is ever still.
7. **Feeling.** A pose for each mood: eyes, brows, mouth shape, tilt of the head.
8. **Action.** A clip for each thing it does, then states and what takes it from one to another.

Look after every step, not at the end.

## 3. How to get what they asked for

| They want | Use |
|---|---|
| follows the mouse or a finger | `look=` on the layers. `pointer sensitivity= amount= smooth= near=` tunes it, `pointer follow=off` stops it |
| glances about by itself | `look.x` and `look.y` in a clip or a pose, as if they were a part: `look.x=0@0,1@400,1@900,0@1200` |
| tilts like a card, in 3D | `lift=6` to `20` on the layers, and `turn.x`, `turn.y` in a clip, a pose, or from code: 1 is a quarter turn |
| a coin or card that spins | loop `turn.x=-1@0,3@2400/linear`; the front has `show=turn.x<1`, the back `show=turn.x>1 s=-1,1` |
| hover and press | `drive=hover,s,1,1.06`, `drive=press,q,1,.88`, or `on press -> squashed` and `on !press in squashed -> idle` |
| a tap on one part does its own thing | `tap=` on that part, with a trigger of its own |
| can be dragged and springs back | `grab=60` |
| moods from the app | `input mood calm\|happy\|sad`, a state for each |
| progress, a level, a volume, a temperature | `input progress 0..100`, then `drive=progress,trim,0,1` on a line, or `drive=progress,sy,0,1` with its `pivot` at the bottom |
| talks | `input talk 0..1`, `drive=talk,sy,.2,1.2` on the mouth, fed by the sound's loudness. Or a loop that steps through mouth shapes with `/hold` |
| watches typing, covers its eyes for a password | an `xy` or `0..1` input that drives the pupils; a state with the hands over the eyes |
| walks or runs | a leg is `legL hose reach=footL length=90 thick=40,32 elbow=.6 at=-30,60 fill=fur`, and the foot a part of its own beside it; the clip moves the feet: down and back while on the ground, up and forward in the air, the other foot half a loop later; the body dips when a foot lands |
| soft arms and legs, on anything alive | `armL hose reach=handL length=120 thick=38,30 elbow=.5 side=2 at=<shoulder> fill=fur twin=armR`: one smooth outline, however it bends. Clips only move `handL` |
| hard arms and legs, with joints that show | two bones and a hand that leads them: `arm rect 26x80 pivot=0,-27`, under it `fore rect 24x80 at=0,54 pivot=0,-27 ik=hand`, and `hand` a part of its own beside the arm, not under it. Clips only move `hand`, or `foot`; the elbow or knee follows. `ik=hand,-1` bends the other way. The hand on what it holds keeps the grip. `new x.bloobypuppet --from volt` is a robot rigged so |
| wings, flippers, stubby arms | one shape with its `pivot` at the shoulder, just inside the body. Turn it there with `rot`; never move it with x and y, or it comes off. `--from hoot` |
| turns into something else | `name/other shape …` and `part.shape=other` in a pose or a clip. Any outline becomes any other |
| draws itself | `trim` 0 → 1 on a line |
| confetti, sparks, zzz, hearts, rain | 6 to 12 small parts under one group; one clip moves, turns and fades them, each starting at its own time. For ones that never stop, `move=` with different speeds and phases |
| a crowd, a leaderboard, a row | a group for each, `move=y,8,.8,0`, `y,8,.8,.15`, `y,8,.8,.3` …: the last number starts each later, so they are never in step |
| words, a number, a speech bubble | `text "…"` in any Google font. `show=mood=happy` shows it only then. A number that changes all the time belongs in the app, over the character |
| one thing, then another | `state in play=arrive then=idle`, or `on after>800 in wait -> go` |
| two things at once | a second `layer`: it blinks, wears a hat or waves while the first one walks |
| the app has to know when something happens | `emit=landed` on a state: `onEvent` hears it |

A combination of these makes nearly everything. If something really cannot be made, make the closest thing, say so, and report it (SKILL.md).

## 4. Movement that feels right
Limbs, or an action people should notice? `motion.md` has a jointed figure to copy and the timing of each action. The short of it:
- Every action: get ready the other way (80 to 120 ms), go fast (150 to 250), pass the mark, settle (200 to 350). Never one straight move.
- Squash with `q`, not `s`: .88 before a jump, 1.08 in the air, .9 on landing.
- Do not key what trails. Hair, hats and ears follow through `lag`. 220,15 is firm, 160,9 is loose, 90,7 is floppy.
- `/back` arrives past the mark, `/out` for leaving the ground, `/in` for falling, `/hold` for a jump cut.
- A loop starts and ends on the same value. Breathing is 2000 to 3000 ms, and small: q 1.02.
- Reactions change at once (`mix=80` to 120), moods slowly (300 to 500).

## 5. Look without spending much
- `npx @divyanshu-patil/blooby look <file> 0s..1.2s/150ms --state happy` is one small picture. `30..60/5` are frames.
- `--do "poke@300ms look=1,0@800ms"` plays with it on the way. `--clip jump` is one clip by itself.
- `--part hat` goes close, `--onion` lays the moments over each other, to see an arc.
- `--values eyeL,hat` prints where they are, with no picture. Use it to line things up.
- `npx @divyanshu-patil/blooby sheet <file>` has every state, a row each: one look at all of it before you export.

## 6. Into the app

`--format live` picks the one that fits the app it is saved in. All of them follow the pointer, blink, take taps and run the states, and each is one file the app owns.

| Format | You get | Needs |
|---|---|---|
| `react` | `<Miso mood="sleepy" />` | nothing |
| `react-native` | the same, for Expo and React Native | `react-native-svg`, `react-native-reanimated` |
| `web` | `miso.js`, one ES module | nothing |
| `html` | a page that opens by itself, with a button for each thing it does | nothing |
| `dotlottie` | `.lottie`, its states and triggers | a dotLottie player. No gaze |
| `lottie` | one state or clip, with `--state` or `--clip` | any Lottie player. Not interactive |
| `mp4` `webm` `gif` | a film; `--do` plays with it on the way | ffmpeg |

React and React Native: each input is a prop, a ref fires triggers.

```tsx
import { useRef } from 'react';
import { Miso, type MisoRef } from './Miso';

export function Card({ asleep }: { asleep: boolean }) {
  const cat = useRef<MisoRef>(null);
  return (
    <div>
      <Miso ref={cat} mood={asleep ? 'sleepy' : 'calm'} pointer={{ sensitivity: 1.5, amount: 0.8 }} onState={(name) => console.log(name)} style={{ width: 240 }} />
      <button onClick={() => cat.current?.fire('poke')}>Jump</button>
    </div>
  );
}
```

`pointer={false}` takes no notice of the mouse or finger. `look={[x, y]}`, each -1 to 1, aims the gaze yourself: at a form field, or at the thing that just changed. On the phone `size` sets how big it is, and `ref.current.set('look', [x, y])` can be called from a gesture as often as you like.

Plain web:

```js
import miso from './miso.js';

const cat = miso(document.querySelector('#here'), { onState: (name) => console.log(name) });
cat.set('mood', 'sleepy');   // an input
cat.set('poke');             // a trigger
cat.go('happy');             // straight to a state
cat.pointer({ sensitivity: 2, near: 1.5 });   // or false
```
