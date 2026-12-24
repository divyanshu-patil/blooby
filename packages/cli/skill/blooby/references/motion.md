# An action nobody made yet

Only when none of `use wave hop cheer nod no shake groove march appear breathe` is it. `npx @divyanshu-patil/blooby help puppet wave` prints the keys one writes, to start your own from.

## 1. The numbers

| | How |
|---|---|
| Wave | dip 90 ms, up beside the head by 420 going outwards on the way, three swings of 180 ms each, down with `/back`. The head tilts away. Only the hand is keyed |
| Jump | crouch 160 ms by lowering `hips` (feet stay), off by 200 `/out`, top at 430, down `/in` at 680, crouch again at 750, settle `/back` by 1000. Toes point down in the air, hands trail up, the shadow shrinks to .7 |
| Walk, 800 ms | each foot goes back along the ground in a straight line for half, then up 40 px and forward; the other half a loop later. Hips lowest 80 ms after each step, highest as the legs pass. Toes up as it lands, down as it leaves. Arms opposite the legs. What it carries follows 50 ms late |
| Run | the same in 480 ms, leaning 8 degrees, both feet off the ground for a third of it |
| Look round | the eyes go first, the head 60 to 100 ms later, the body last and least |
| Cover its eyes | hands or wings come in across the chest, not out and over the head. Lids shut 80 ms before they arrive. A peek: one hand 20 px lower |
| Throw and catch | eyes lead, hands open before it leaves, it passes clear of the face, a crouch on the catch |
| No | `look.x` leads, the head follows 40 ms later, three turns that get smaller |
| Laugh | shoulders and head bob 8 px at 6 a second, dying away, head back 6 degrees |
| Fall asleep | `eye*.shape=rest@0,shut@500`, slow, the head sinks in two steps, breathing slows to 3400 ms |
| Sad | everything 20% slower and 10 px lower, the head forward, ears down |
| Pop in | 0 to 1.1 to 1 in 250 to 450 ms; what is on it 60 to 80 ms after it. Leaving is quicker, with a swell of 1.05 first |

## 2. A scene
Five or six seconds with a story, in one clip on one trigger: `state trick play=trick,breathe then=idle`. `--from mika` (a rabbit in a hat), `dex` (a drop) and `suki` (ramen) are three to read.

- **Write the beats first,** a line each with its time: looks at the hat 0.2, taps 0.56 and 0.83, the lid pops 1.1, ears 1.5, eyes 2.2, looks round 2.5 to 3.4, ta-da 3.75, gone 4.6, at rest 5.2. One thing happens at a time, and the face answers it 80 to 150 ms later.
- **Quiet before loud.** Make everything smaller, slower or lower for a second, hold still for a tenth, then let go. Dex's lights shrink to nothing before the drop.
- **Keep a rhythm for the high point:** three or four equal pumps, not one. Then a slower way down than up.
- **What comes out must be hidden well:** draw it behind the front of the hat, small enough to fit, ears folded with `sy=.14`. It comes in stages: a bit, a wait, the rest.
- **Two parts that touch** share one parent or the same keys. The noodles hang from the hand that holds the sticks, their `sy` ends them in the soup, and the head comes down to them: the arm does not get longer.
- **A jump takes the shoulders along.** Hands in a group of their own need the body's `y` too, or the arms stretch.
- **A hidden colour change** comes late, in the last 50 ms of a shape getting thin: `eye*.shape=rest@3600,happy@3740`, `eye*.fill=rest@3690,ink@3740`.
- **End on the first picture,** every track, so it can be started again at once.
- `critique` watches the clip to its end, and `look file 0..6s/300ms --do "trick@5ms"` shows the story in one picture: it must read without words.

## 3. What makes it look alive
- **Everything overlaps.** The hips lead, then chest, head, hands, then what hangs. Move their keys 40 to 80 ms apart: if all stop on the same frame, it is a machine.
- **Paths are curves.** A hand gets from A to B on an arc: put x and y keys at different times, or give one a key in the middle.
- **Still is never still.** Keep the breathing in every state, also under a pose.
- **Hold what matters.** A pose people should read stays 0.6 to 1 s. Fast in, hold, slower out.
- **One idea at a time.** Do not blink on a wave's first beat. Blinks belong on head turns.
- **Several characters** are never in step. Start each 100 to 300 ms after the last and give the loops different lengths (2400, 2800, 3100). One leads, the others react to it.
- **Loops:** end on the picture you began with. For a film of 5 s, use loops of 1000, 1250, 2500 or 5000 ms.

## 4. Check it like an animator
1. The silhouette of the biggest pose reads with no face on it.
2. `look` at 8 to 10 moments of one action in one picture, close together where it is fast: `0ms 90ms 160ms 240ms 330ms`. A bad path hides between two good poses.
3. Go close to every limb at rest and in its biggest pose: `--part armR`, `--part legF`. No corner at the elbow, no ball at the wrist, nothing comes off, no arm crosses the face by accident, no foot slides while it stands.
4. `--onion` shows the arc. `--values handR,footF` prints it.
5. Then the change from one state to another, not only the states: `--do "poke@300ms"` with a frame every 60 ms after it.
