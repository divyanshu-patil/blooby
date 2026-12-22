# Motion: making it move like something alive

`characters.md` says how a file is written. This page is what to write in it. Copy the numbers first, then change them by looking.

## 1. A figure with elbows and knees

Two arms, two legs, and a wave, a jump and a walk that already work. Copy it, then dress it: change the shapes, keep the joints.

```bash
cat > bo.bloobypuppet <<'END'
// A figure to dress: hips, knees, elbows. Clips move the hands, the feet and the hips; ik= does the rest.
puppet Bo 480x600
colors coat=#5b8def dark=#3f6fd1 skin=#ffd9b8 ink=#2a1508 shoe=#2b2b3d

shadow ellipse 200x18 at=0,262 fill=#000000 o=.12
bo group pivot=0,250
  footB group at=-34,232 z=-2
    shoeB rect 64x32 r=18,18,8,8 at=8,8 fill=shoe
  footF group at=34,232 z=-1
    shoeF rect 64x32 r=18,18,8,8 at=8,8 fill=shoe
  hips group at=0,64
    thighB rect 38x98 r=19 at=-32,74 pivot=0,-32 fill=dark z=-2
      shinB rect 34x90 r=17 at=0,62 pivot=0,-30 fill=dark ik=footB
    thighF rect 38x98 r=19 at=32,74 pivot=0,-32 fill=coat z=-1
      shinF rect 34x90 r=17 at=0,62 pivot=0,-30 fill=coat ik=footF
    armL rect 36x92 r=18 at=-76,-28 pivot=0,-30 fill=dark z=-1 twin=armR
      foreL rect 32x90 r=16 at=0,59 pivot=0,-29 fill=dark ik=handL
    handL ellipse 40 at=-96,56 fill=skin z=-1 twin=handR
    body rect 168x196 r=78,78,60,60 fill=coat
    head group at=0,-150 pivot=0,70 look=4,3 lag=220,15,12
      skull ellipse 190x176 fill=skin
      use dots y=4 gap=72 size=22
      use shut y=4 gap=72 size=32
      use smile y=40 w=40 h=12

input wave trigger
input jump trigger
input walking off
blink every=2..5

pose glad shut*.o=1 eye*.o=0
clip breathe 2600 loop
  hips.y=0@0,3@1300,0@2600
  hand*.y=0@0,4@1400,0@2600
clip wave 1800
  handR.x=0@0,-6@90,66@260/out,34@420/out,82@600,30@780,82@960,30@1140,60@1300,0@1640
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
npx blooby critique bo.bloobypuppet
npx blooby look bo.bloobypuppet 0..1.8s/200ms --do "wave@10ms" -o wave.png
```

## 2. Joints
- **A pivot is where the limb meets the body, just inside it.** Turn a limb there with `rot`. Do not slide it with x and y: it comes off. If a wing or an arm looks detached in some pose, the pivot is wrong, not the angle.
- **One piece or two?** Wings, flippers, ears and stubby arms are one shape that turns. An arm that waves or holds, a leg that walks: two bones and `ik`. A `hose` is for soft limbs; on a robot it reads as a tube.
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
npx blooby critique tail.bloobypuppet
npx blooby look tail.bloobypuppet 0..1.5s/300ms -o tail.png
```

## 3. The numbers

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
| Fall asleep | lids half, then shut over 500 ms, the head sinks in two steps, breathing slows to 3400 ms |
| Sad | everything 20% slower and 10 px lower, the head forward, ears down |
| Pop in | 0 to 1.1 to 1 in 250 to 450 ms; what is on it 60 to 80 ms after it. Leaving is quicker, with a swell of 1.05 first |

## 4. What makes it look alive
- **Everything overlaps.** The hips lead, then chest, head, hands, then what hangs. Move their keys 40 to 80 ms apart: if all stop on the same frame, it is a machine.
- **Paths are curves.** A hand gets from A to B on an arc: put x and y keys at different times, or give one a key in the middle.
- **Still is never still.** Keep the breathing in every state, also under a pose.
- **Hold what matters.** A pose people should read stays 0.6 to 1 s. Fast in, hold, slower out.
- **One idea at a time.** Do not blink on a wave's first beat. Blinks belong on head turns.
- **Several characters** are never in step. Start each 100 to 300 ms after the last and give the loops different lengths (2400, 2800, 3100). One leads, the others react to it.
- **Loops:** end on the picture you began with. For a film of 5 s, use loops of 1000, 1250, 2500 or 5000 ms.

## 5. Check it like an animator
1. The silhouette of the biggest pose reads with no face on it.
2. `look` at 8 to 10 moments of one action in one picture, close together where it is fast: `0ms 90ms 160ms 240ms 330ms`. A bad path hides between two good poses.
3. Watch the joints in each of them: nothing comes off, no arm crosses the face by accident, no foot slides while it stands.
4. `--onion` shows the arc. `--values handR,footF` prints it.
5. Then the change from one state to another, not only the states: `--do "poke@300ms"` with a frame every 60 ms after it.
