# Characters: a `.bloobypuppet` file

A character is layers, back to front. Each is attached to the one above it and has rules: where it sits, what it turns about, how far it goes with the gaze, what it trails on a spring. Poses, clips and states only say what is different. This page is enough to make one. For words of the format, or all that a kit writes: `npx @divyanshu-patil/blooby help puppet <word> <word>`.

## 1. Start from a body, not from nothing

```bash
npx @divyanshu-patil/blooby new nori.bloobypuppet --from buddy
npx @divyanshu-patil/blooby look nori.bloobypuppet 0 --state waves
```

`buddy` is a whole animal, 70 lines, that waves, hops, cheers, sulks and sleeps. **Any animal, monster or toy: take it and redraw it until nobody sees where it came from.** Read the file, then change its colours, the outline of the head, ears, tail and muzzle, the proportions, and give it clothes, a prop and marks of its own. Keep the names `me head handL handR footL footR shadow eye* mouth`: the ready-made motion moves those. Others: `juno`, `bram`, `otis` (people, heads), `mika`, `dex`, `suki` (people with hands, props and a story), `volt` (a robot that walks), `hoot` (an owl, wings), `pip`, `lotl`, `streak` (badges, a coin). `--from drawing.svg` turns a drawing into parts. An object, a badge or a logo: write it from nothing, as in 2.

## 2. The format, in one file

One line a part. Two spaces deeper is attached to the part above. Px, +y down, `at=0,0` is the parent's middle.

```bash
cat > cup.bloobypuppet <<'EOF'
// A cup of tea with a face. Tapped, it hops and splashes; asleep, it dims.
puppet Cup 480x580 bg=#f3efe6
colors clay=#e4572e deep=#b93f1c cream=#fff4e0 tea=#8a4b20 ink=#2a1508

shadow ellipse 230x24 at=0,226 fill=radial(#00000040,#00000000)
me group at=0,80 pivot=0,144 look=3,0,.8 tap=poke drive=hover,q,1,1.03
  handle ellipse 96x104 at=124,16 line=deep,24 z=-1 look=-3,0
  body rect 236x250 r=26,26,96,96 at=0,20 fill=soft(clay,.7)
    band rect 260x26 at=0,74 fill=cream mask=^ look=2,0
  rim ellipse 236x52 at=0,-104 fill=deep
    tea ellipse 204x36 at=0,3 fill=tea
  face group at=0,-6 look=9,6
    use cheeks y=26 gap=150 size=34 color=#ff9d7a
    use beads y=-12 gap=88 size=26
    use smile y=26 w=36 h=12
  steam pen 0,40~0,-18 -14,8~0,-16 10,-24~0,-14 open at=-24,-170 line=#c9b9a3,10 move=x,5,.4
use zzz x=120 y=-70
use burst shape="drop 14x20" x=0 y=-70 a=#8a4b20 b=#b5703a c=#e0a56a

input poke trigger
input mood awake|asleep
blink every=2.2..5

pose glad eye*.shape=happy glint*.o=0 smile.shape=big
pose doze eye*.shape=shut glint*.o=0 me.rot=4 smile.s=.7 steam.o=0
use breathe
use hop
use breathe name=slow ms=3600 much=.03

state idle play=breathe
state yay pose=glad play=hop,burst then=idle mix=90
state asleep pose=doze play=slow,zzz mix=600
on poke -> yay
on mood=asleep in idle -> asleep
on mood=awake in asleep -> idle
EOF
npx @divyanshu-patil/blooby look cup.bloobypuppet 0 300ms 420ms 700ms 3s 5s --do "poke@50ms mood=asleep@2500ms"
```

- **Shapes:** `ellipse rect squircle poly star flower drop arc pen path text group hose pin`. `rect` takes `r=` for each corner and `smooth=`. `pen` is points: `x,y` a corner, `x,y:12` a round one, `x,y~hx,hy` a smooth one with its handle, `x,y~` smooth by itself; `open` leaves it a line. A smooth handle points the way the line goes on.
- **Rules:** `at pivot rot z o fill line=colour,width mask=^` (cut by its parent) `twin=earR` (a mirrored copy: draw the left one) `look=x,y,lean` `lag` `swing` `move=rot,4,.3` `drive=input,prop,a,b` `show=mood=happy` `tap=` `grab=` `sticker=` `ik=`.
- **Paint:** a colour, `soft(fur,.7)` shaded as if round, `linear(90,a,b)`, `radial(a,b)`.
- **Parts from kits:** `beads` (shiny dark eyes), `gems` (big ones with an iris; shut them with `eye*.fill=ink iris*.o=0` too), `eyes` (white with pupils), `dots`, `smile`, `grin`, `cheeks`, `brows`, `badge`, `antennae`. Each takes `x y size gap color`. Eyes from a kit shut and smile as one shape: `eye*.shape=happy` or `shut`, and `glint*.o=0`.
- **Motion from kits:** `breathe wave hop cheer nod no shake groove march appear`, and with parts of their own `zzz` and `burst`. `use wave hand=handL out=-50`. Never key by hand what one of these does; key what only this character does.
- **Attach to a part a kit made:** `scar rect 4x12 in=eyeL`.
- **`part.shape=x`** turns a shape into another; `mouth/open …` on a line of its own is that other shape.
- **States:** `play=a,b` plays both, `then=idle` when they are done, `mix=90` for reactions, `300` to `500` for moods, `mix.tail=700` for one part. `on poke -> yay`, `on progress>=100 & !awake -> proud`, `on after>800 in wait -> go`.

## 3. Draw it well
What makes one look made by hand, in order of how much it does:

1. **A silhouette you know in black.** One big thing about it: huge ears, a pear body, a scarf that trails. Heads are 40 to 50% of a cute figure's height. Ears, tail and hat may leave the outline; nothing else may by accident.
2. **Colour with a plan.** Three hues at most and a darker one of each. Ears, hands and feet, and what is behind are darker. `soft()` on the head and the body only: on everything it looks plastic. No pure black, no pure grey: tint them. Light patches get lighter where they face up.
3. **Marks stay inside.** Cheeks, a muzzle, a belly, stripes and a blaze go under their shape with `mask=^`, drawn past its edge so it cuts them.
4. **A face low and wide.** Eyes below the middle of the head, 40 to 45% of its width apart, a small nose close under them. Round cheeks inside the head. The smaller the features, the cuter.
5. **Three sizes of detail.** Big shapes, middle ones (belly, scarf, hat), and 10 to 20 small ones (stitches, a button, spots, leaf veins, a shine): `twin` halves the work. A figure with only big shapes looks unfinished. Give it two things that tell who it is: one held, one worn that repeats (vines with berries, patches, badges), each with its own `swing`.
6. **What overlaps, casts.** A darker ellipse under the chin (`mask=^` in the body), `shadow` on the ground.
7. **Depth.** Nearer things `look` further: head `9,6,5`, a `face` group on it `12,8`, muzzle `3,2` more, ears `-4,-3`, body `3,0,.8`. This is what makes it turn its head. No `lag` on the head for it.
8. **Weight.** `swing=150,9,12` on ears, `80,7,16` on a tail, `90,6,24` on a scarf's end or an earring, `lag=180,13,18` on hair. Never key what trails.
9. **Limbs are soft:** `hose reach=handL length=100 thick=42,34 elbow=.4 side=2 at=<shoulder>`, hands no wider than 1.2 wrists, arms that end at the hip. Two rects laid end to end look broken. Clips move `handL`, never the arm.
10. **One finish.** Flat and soft (`soft()`, small `beads` or `dots`), or inked like a picture book: `outline=ink,6` on `me` draws round every part of it, and `use gems` gives big eyes with an iris. Inked is richer: take it for children, games, plants, food, and whenever nobody asked for flat. `ink` is a very dark shade of its main colour.

## 4. Look, then fix the worst thing
- `npx @divyanshu-patil/blooby look <file> 0 300ms 600ms --state happy` is one small picture, and prints what critique has to say with it. **Open it.** Ask what a stranger would point at first, fix that, look again. Three or four rounds; stop when there is nothing.
- `--do "poke@300ms look=1,0@800ms"` plays with it on the way. `--part head` goes close: do it once for the face and once for each hand. `--onion` shows an arc, `--values handR,eyeL` prints places with no picture.
- `npx @divyanshu-patil/blooby sheet <file>` is every state, a row each: the last look before you export.
- **There is a picture or a video of what they want?** `look <file> 0 500ms 1s --against ref.mp4` puts yours under it, says how much of the outline and the colour agree and where they differ most. `ref.png#x,y,w,h` takes a part of it. Measure first: head, body and limbs as shares of the height.
- `critique: nothing to fix` means every state and every change was played at 60 frames a second: nothing jumps, nothing is cut off, loops close. Exports hold still for reduced motion by themselves. Do not write a checker of your own: on the page, one picture of each state is enough.
- A note that is meant stays quiet with `// fine: tail` at the top of the file.

Change the file with small edits. Do not write it again whole, and do not read it back: you wrote it.

An action nobody made yet, or a scene with a story: `motion.md`. A walking or jointed figure, a tail that bends with its stripes: `limbs.md`. Only then: this page has what a mascot that waves, hops and sleeps needs.

## 5. How to get what they asked for

| They want | Use |
|---|---|
| follows the mouse or a finger | `look=` on the layers: about `9,6,5` on the head and `12,8` on the face in it, or nobody sees it. `pointer sensitivity= amount= smooth=` tunes it, `pointer follow=off` stops it |
| glances about by itself | `look.x=0@0,1@400,1@900,0@1200` in a clip |
| tilts like a card; a coin that spins | `lift=6` to `20` on the layers, `turn.x` in a clip; the front `show=turn.x<1`, the back `show=turn.x>1 s=-1,1` (`--from streak`) |
| hover and press | `drive=hover,s,1,1.06`, `drive=press,q,1,.88`, or `on press -> squashed` |
| progress, a level, a rating | `input progress 0..100`, then `drive=progress,trim,0,1` on a line, or `sy` with its `pivot` at the bottom |
| talks | `input talk 0..1`, `drive=talk,sy,.2,1.2` on the mouth |
| watches typing, covers its eyes for a password | an `xy` input that drives the pupils, a state with the hands up (`--from hoot`) |
| confetti, hearts, sparks; zzz | `use burst`, `use zzz` |
| rain, stars, bubbles that never stop | a few parts with `move=y,8,.8,.15`: the last number starts each later |
| words, a speech bubble | `text "…"` in any Google font. A number that changes all the time belongs in the app |
| two things at once | a second `layer`: it wears a hat or waves while the first walks |
| the app hears about it | `emit=landed` on a state, `onEvent` in the app |

If something really cannot be made, make the closest thing, say so, and report it (SKILL.md).

## 6. Into the app
`npx @divyanshu-patil/blooby export <file> --format web -o src/` prints its inputs, triggers and states with the line that shows it. Do not open the file it writes. It is one file the app owns.

| Format | You get | Needs |
|---|---|---|
| `web`, `script` | alive: one ES module; the same for a plain `<script>`, also from disk | nothing |
| `html` | a page that opens by itself, with a button for each thing | nothing |
| `blooby` | alive in React Native and NitroUI, a few KB | `blooby-native` |
| `dotlottie`, `lottie` | states and triggers without the gaze; one state or `--clip` | a player |
| `mp4` `webm` `gif` | a film; `--do` plays with it on the way | ffmpeg |

`import nori from './nori.js'; const m = nori(element, { onState: (name) => … })`, `m.set('mood', 'asleep')`, `m.set('wave')`, `m.go('happy')`, `m.state`, `m.set('look', [x, y])` with each -1 to 1 aims its eyes, `m.pointer(false)` takes no notice of the mouse, `m.seek(ms, 'idle')`, `m.pause()`, `m.play()`. In a framework, call it once the element is on the page and `m.stop()` when it goes. Another app that is not a web page plays the `.lottie` or the `.json`.

**React Native, NitroUI**: `--format blooby`, then `import { Blooby } from 'blooby-native'` and `<Blooby ref={it} source={nori} inputs={{ mood: 'asleep' }} onState={(name) => …} style={{ width: 240, height: 240 }} />`; it needs a width and a height. `it.current` has `set`, `go`, `play(from, to)`, `pause`, `stop`, `seek(ms)`. Props as a Lottie view has them: `autoPlay loop speed progress segment mode`, and `state mix colors pointer fit`. Events: `onLoad onError onState onEvent onTap onLoop onComplete`. States mix by themselves: do not stack two views or fade between them.
