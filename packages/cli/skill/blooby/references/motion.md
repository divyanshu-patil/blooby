# Motion: making it move like something alive

`characters.md` says how a file is written. This page is what to write in it. Copy the numbers first, then change them by looking.

## 1. A figure with elbows and knees

Two arms, two legs, and a wave, a jump and a walk that already work. The limbs are soft: one smooth outline from the shoulder to the hand, however it bends. Copy it, then dress it: change the shapes, keep the limbs.

```bash
cat > bo.bloobypuppet <<'END'
// A figure to dress: hips, knees, elbows. Clips move the hands, the feet and the hips; ik= does the rest.
puppet Bo 480x600
colors coat=#5b8def dark=#3f6fd1 skin=#ffd9b8 ink=#2a1508 shoe=#2b2b3d

shadow ellipse 200x18 at=0,262 fill=#000000 o=.12
bo group pivot=0,250
  footB group at=-34,232 z=1
    shoeB rect 64x32 r=18,18,8,8 at=8,8 fill=shoe
  footF group at=34,232 z=2
    shoeF rect 64x32 r=18,18,8,8 at=8,8 fill=shoe
  hips group at=0,64
    legB hose reach=footB length=127 thick=46,36 elbow=.6 side=-1 at=-32,40 fill=dark z=-2
    legF hose reach=footF length=127 thick=46,36 elbow=.6 side=-1 at=32,40 fill=coat z=-1
    armL hose reach=handL length=124 thick=40,30 elbow=.5 side=2 at=-66,-58 fill=dark z=-1 twin=armR
    handL ellipse 36 at=-96,56 fill=skin z=-1 twin=handR
    body rect 168x196 r=78,78,60,60 fill=coat
    head group at=0,-150 pivot=0,70 look=5,4,4 lag=220,15,12
      skull ellipse 190x176 fill=skin
      use dots y=4 gap=72 size=22
      use smile y=40 w=40 h=12

input wave trigger
input jump trigger
input walking off
blink every=2..5

pose glad eye*.shape=happy
clip breathe 2600 loop
  hips.y=0@0,3@1300,0@2600
  hand*.y=0@0,4@1400,0@2600
clip wave 1800
  handR.x=0@0,-6@90,66@260/out,28@420/out,62@600,24@780,62@960,24@1140,56@1300,0@1640
  handR.y=0@0,10@90,-120@260/out,-196@420/out,-184@600,-196@780,-184@960,-196@1140,-120@1320,0@1640
  handR.rot=0@0,16@420,-14@780,16@960,-14@1140,0@1500
  hips.y=0@0,6@110/out,-3@380,0@900,0@1800
  head.rot=0@0,3@110,-6@420/back,-6@1200,0@1600
clip jump 1050
  bo.y=0@0,0@160,-96@430/out,0@680/in,0@1050
  hips.y=0@0,40@160/out,-6@330/out,-6@560,42@750/out,0@980/back
  foot*.rot=0@0,0@170,34@330/out,20@560,0@680
  footB.y=0@0,0@200,-26@440/out,0@680/in
  hand*.x=0@0,-16@160/out,-46@400/out,-60@560,-8@760/out,0@1000/back
  hand*.y=0@0,-6@160/out,-120@400/out,-130@560,-4@760/out,0@1000/back
  shadow.s=1@0,1@170,.72@430/out,1@680/in
clip walk 800 loop
  footF.x=2@0,-64@400/linear,2@800/io
  footF.y=0@0,0@400,-42@590/out,0@800/in
  footF.rot=-16@0,0@70/out,0@330,28@430,14@600,-16@800
  footB.x=4@0,70@400/io,4@800/linear
  footB.y=0@0,-42@190/out,0@400/in,0@800
  footB.rot=20@0,28@30,14@200,-16@400,0@470/out,0@730,20@800
  hips.y=12@0,19@80/out,4@280/io,12@400/in,19@480/out,4@680/io,12@800/in
  hips.rot=2@0,-2@400,2@800
  handL.x=52@0,-28@400,52@800
  handL.y=-16@0,-4@200,-8@400,-4@600,-16@800
  handR.x=28@0,-52@400,28@800
  handR.y=-8@0,-4@200,-16@400,-4@600,-8@800

state idle play=breathe
state waves pose=glad play=wave then=idle mix=90
state jumps pose=glad play=jump then=idle mix=80
state walks play=walk mix=240
on wave -> waves
on jump -> jumps
on walking -> walks
on !walking in walks -> idle
END
npx @divyanshu-patil/blooby critique bo.bloobypuppet
npx @divyanshu-patil/blooby look bo.bloobypuppet 0..1.8s/200ms --do "wave@10ms" -o wave.png
```

## 2. Joints
- **A pivot is where the limb meets the body, just inside it.** Turn a limb there with `rot`. Do not slide it with x and y: it comes off. If a wing or an arm looks detached in some pose, the pivot is wrong, not the angle.
- **Which kind of limb?** Animals, people, toys: a soft one, `armL hose reach=handL length=124 thick=40,30 elbow=.5 side=2 at=<shoulder> fill=dark`. Robots, tools, anything hard: two bones and `ik`, and let the joint show. Wings, flippers and ears: one shape that turns.
- **A soft limb:** `thick` is its width at the shoulder and at the wrist, `elbow` how much it turns in the middle (0 rubber, 1 an arm), `side` which way it bends. `side=2` is an arm on the left of the picture, `-2` on the right: the elbow is out while it hangs and drops when the hand comes up. A leg takes `1` or `-1`, the way its knee points; a `twin` turns it round. Move only the hand or the foot. Two rects laid end to end on an animal look broken at the elbow: do not.
- **Length:** at rest the hand is 85 to 95% of the length away, so the limb is nearly straight: length = that distance / .9. Arms end at the hip. Keep that length in every pose: a hand that does not get there comes nearer, the arm does not get longer and the shoulder stays where it is. In a wave the hand comes up beside the head and the elbow stays low, near the ribs. An upper arm that points sideways looks like a robot.
- **Proportions:** the wrist is a fifth to a quarter of the length. The hand is at most 1.2 times as wide as the wrist, the same colour or a clear glove. Short legs are fine, but they are hoses too: from inside the body down to a foot of its own, so they bend when it crouches and trail when it hops. Lower the body, never the feet.
- **Two bones:** upper `rect 36x92 pivot=0,-30`, lower one step deeper `at=0,59 pivot=0,-29 ik=hand`, and `hand` beside the upper bone, never under it. At rest the hand sits at 85 to 95% of the full length, so the bend has a side. `critique` says when it is too short.
- **Which way it bends:** `ik=hand` bends to the right of the screen while the limb hangs. Choose it for the moment it is bent most: `ik=handL` for a left arm that will wave, `ik=handL,-1` for one that holds something in front. A `twin` mirrors it.
- **Knees** bend the way it walks, so both the same way: write each leg out, not as a `twin`.
- **Depth:** the far leg is darker and `z` further back. Cover a joint with a cap (`ellipse` as wide as the bone) if the seam shows.
- **What sits on a head** (ears, hair, a hat) has its base behind or inside the skull. Give it `look` of about 3 and a firm `swing=150,9,14`. More, and it comes loose.

### A thick tail that bends, stripes and all
A chain of empty bones swings; the outline is pinned to them on both edges, so it bends as one shape. Stripes are masked by it and go along.

```bash
cat > tail.bloobypuppet <<'END'
puppet Tail 420x420
colors fur=#c8553d deep=#a5402c tip=#4a2a22
cat group at=120,60 move=x,14,.4
  b1 group at=0,60 pivot=0,0 swing=80,9,9 move=rot,2,.3
    b2 group at=-80,10 pivot=0,0 swing=80,8,8 move=rot,3,.3,.85
      b3 group at=-60,-60 pivot=0,0 swing=70,7,9 move=rot,4,.3,.7
  tail pen -10,30~ -80,40~ -120,0~ -120,-70~ -160,-130~ -210,-60~ -190,60~ -110,110~ -10,95~ fill=fur
    in1 pin at=-80,40 on=b1
    in2 pin at=-120,0 on=b2
    in3 pin at=-120,-70 on=b3
    end pin at=-160,-130 on=b3
    out3 pin at=-210,-60 on=b3
    out2 pin at=-190,60 on=b2
    out1 pin at=-110,110 on=b1
    root pin at=-10,62
    s1 rect 130x18 at=-95,78 rot=75 fill=deep mask=^
    s2 rect 130x20 at=-155,32 rot=-40 fill=deep mask=^
    s3 rect 130x50 at=-160,-110 rot=12 fill=tip mask=^
state idle
END
npx @divyanshu-patil/blooby critique tail.bloobypuppet
npx @divyanshu-patil/blooby look tail.bloobypuppet 0..1.5s/300ms -o tail.png
```

## 3. Fur, cheeks and faces
- **Marks stay inside the head.** Cheeks, a muzzle and a blaze go under the head with `mask=^`, drawn past its edge so the head cuts them. A light patch that hangs over the outline looks torn off, and disappears on a light page.
- **Cheeks are round.** Two or three smooth points and a corner or two out of sight: for a head 240 wide, `cheekL pen -150,10 -98,14~18,0 -70,56~4,22 -40,120 -150,120 fill=cream mask=^ twin=cheekR`. A fur edge is one or two big soft points in the outline of the head (`126,34~4,14`), never a row of small corners.
- **A fox** is one shape that dips to the nose: `--from streak` has it.
- **Eyes shut as one shape.** The lid comes down and the eye itself becomes the curve. Never squash an eye flat, and never fade it out over a separate line: both show. `use dots` and `use eyes` do it. For an eye of your own, give it the two shapes, about 1.4 times as wide as it is, and let the glint go: `eyeL ellipse 26x32 at=-49,0 fill=ink blink=shut twin=eyeR`, on the next lines `eyeL/happy arc 36x-17 thick=7` and `eyeL/shut arc 36x13 thick=7`, under them `glintL ellipse 9 at=-4,-7 fill=#fff blink=o,0`. Then `eye*.shape=happy glint*.o=0` in a pose or a clip. A white eye also needs its colour: `blink=shut,ink` and `eye*.fill=ink`.
- **A handle points the way the line goes on.** Going up the left side, `-44,-6~0,-22`. The other way round it makes a spike; `critique` finds those.
- **Light on light:** if the character and the page are nearly the same colour, darken the patch a little or put it against its own fur.
- **From a picture:** measure first. Head, body, limbs and tail as parts of the whole height, where the eyes sit, how wide the limbs are. Then draw, look at both at the same size, and fix the biggest difference. Repeat until there is none you would point at.

## 4. The numbers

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

## 5. A scene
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

## 6. What makes it look alive
- **Everything overlaps.** The hips lead, then chest, head, hands, then what hangs. Move their keys 40 to 80 ms apart: if all stop on the same frame, it is a machine.
- **Paths are curves.** A hand gets from A to B on an arc: put x and y keys at different times, or give one a key in the middle.
- **Still is never still.** Keep the breathing in every state, also under a pose.
- **Hold what matters.** A pose people should read stays 0.6 to 1 s. Fast in, hold, slower out.
- **One idea at a time.** Do not blink on a wave's first beat. Blinks belong on head turns.
- **Several characters** are never in step. Start each 100 to 300 ms after the last and give the loops different lengths (2400, 2800, 3100). One leads, the others react to it.
- **Loops:** end on the picture you began with. For a film of 5 s, use loops of 1000, 1250, 2500 or 5000 ms.

## 7. Check it like an animator
1. The silhouette of the biggest pose reads with no face on it.
2. `look` at 8 to 10 moments of one action in one picture, close together where it is fast: `0ms 90ms 160ms 240ms 330ms`. A bad path hides between two good poses.
3. Go close to every limb at rest and in its biggest pose: `--part armR`, `--part legF`. No corner at the elbow, no ball at the wrist, nothing comes off, no arm crosses the face by accident, no foot slides while it stands.
4. `--onion` shows the arc. `--values handR,footF` prints it.
5. Then the change from one state to another, not only the states: `--do "poke@300ms"` with a frame every 60 ms after it.
