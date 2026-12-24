# Limbs, tails and faces of your own

Only when `buddy`'s arms, legs and tail are not what you need: more joints, a robot, a tail that bends with its stripes, eyes you draw yourself.

## 1. Joints
- **A pivot is where the limb meets the body, just inside it.** Turn a limb there with `rot`. Do not slide it with x and y: it comes off. If a wing or an arm looks detached in some pose, the pivot is wrong, not the angle.
- **Which kind of limb?** Animals, people, toys: a soft one, `armL hose reach=handL length=124 thick=40,30 elbow=.5 side=2 at=<shoulder> fill=dark`. Robots, tools, anything hard: two bones and `ik`, and let the joint show. Wings, flippers and ears: one shape that turns.
- **A soft limb:** `thick` is its width at the shoulder and at the wrist, `elbow` how much it turns in the middle (0 rubber, 1 an arm), `side` which way it bends. `side=2` is an arm on the left of the picture, `-2` on the right: the elbow is out while it hangs and drops when the hand comes up. A leg takes `1` or `-1`, the way its knee points; a `twin` turns it round. Move only the hand or the foot. Two rects laid end to end on an animal look broken at the elbow: do not.
- **Length:** at rest the hand is 85 to 95% of the length away, so the limb is nearly straight: length = that distance / .9. Arms end at the hip. Keep that length in every pose: a hand that does not get there comes nearer, the arm does not get longer and the shoulder stays where it is. In a wave the hand comes up beside the head and the elbow stays low, near the ribs. An upper arm that points sideways looks like a robot.
- **Proportions:** the wrist is a fifth to a quarter of the length. The hand is at most 1.2 times as wide as the wrist, the same colour or a clear glove. Short legs are fine, but they are hoses too: from inside the body down to a foot of its own, so they bend when it crouches and trail when it hops. Lower the body, never the feet.
- **Bones:** `armL bone 52 at=<shoulder> rot=117` with `foreL bone 52 rot=-55 ik=handL` a step deeper: it starts at the tip of the first. Plates hang from them, drawn along x: `rect 82x30 r=15 at=26,0`. `handL` is beside `armL`, never under it, and the clips move only that. At rest the hand sits at 85 to 95% of the full length. `critique` says when it is too short.
- **Which way it bends:** the way it is drawn, so give the second bone the turn the elbow has when it is bent most. `ik=handL,-1` is the other way. A `twin` mirrors it.
- **Reach:** `ik=foot,soft:8` keeps a knee from snapping straight, `stretch` makes it rubber, `bones:3` takes a tail or a neck along. In a clip `foreL.ik=0` lets go: then its bones turn by their own `rot` (a wave, a throw), and `1` takes hold again.
- **One soft shape on bones:** `sleeve rect 34x170 r=17 at=.. skin=armL,foreL`, beside the bones. `skin=a,b,blend:.4` for a sharper elbow. For a trunk, a tail or a cable, three or four bones, each with `swing`.
- **Knees** bend the way it walks, so both the same way: write each leg out, not as a `twin`.
- **Depth:** the far leg is darker and `z` further back. Cover a hard joint with a cap (`ellipse` as wide as the plate, on the second bone).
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

## 2. Fur, cheeks and faces
- **Marks stay inside the head.** Cheeks, a muzzle and a blaze go under the head with `mask=^`, drawn past its edge so the head cuts them. A light patch that hangs over the outline looks torn off, and disappears on a light page.
- **Cheeks are round.** Two or three smooth points and a corner or two out of sight: for a head 240 wide, `cheekL pen -150,10 -98,14~18,0 -70,56~4,22 -40,120 -150,120 fill=cream mask=^ twin=cheekR`. A fur edge is one or two big soft points in the outline of the head (`126,34~4,14`), never a row of small corners.
- **A fox** is one shape that dips to the nose: `--from streak` has it.
- **Eyes shut as one shape.** The lid comes down and the eye itself becomes the curve. Never squash an eye flat, and never fade it out over a separate line: both show. `use dots` and `use eyes` do it. For an eye of your own, give it the two shapes, about 1.4 times as wide as it is, and let the glint go: `eyeL ellipse 26x32 at=-49,0 fill=ink blink=shut twin=eyeR`, on the next lines `eyeL/happy arc 36x-17 thick=7` and `eyeL/shut arc 36x13 thick=7`, under them `glintL ellipse 9 at=-4,-7 fill=#fff blink=o,0`. Then `eye*.shape=happy glint*.o=0` in a pose or a clip. A white eye also needs its colour: `blink=shut,ink` and `eye*.fill=ink`.
- **A handle points the way the line goes on.** Going up the left side, `-44,-6~0,-22`. The other way round it makes a spike; `critique` finds those.
- **Light on light:** if the character and the page are nearly the same colour, darken the patch a little or put it against its own fur.
- **From a picture:** measure first. Head, body, limbs and tail as parts of the whole height, where the eyes sit, how wide the limbs are. Then draw, look at both at the same size, and fix the biggest difference. Repeat until there is none you would point at.
