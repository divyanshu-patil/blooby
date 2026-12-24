# The robot 2: feet and hands he reaches with

The legs hang from the hips, but the feet belong to the ground. IK joins the two.

[[film]]

## What to take from it

- **Keep feet out of the legs.** `footF` is a group beside the torso, not on the shin. So when the body moves, the foot does not.
- **Click IK on the last bone.** If something is right at its tip already, that becomes the target. If not, you get a new one.
- **Flip bend** is the other way to bend: elbows back, knees forward.
- **A crouch is one number.** Lower the torso, and both knees bend.
- **Two hands on one thing** are two targets in one group. Move the group, `carry`, and both arms follow.

## More of IK

| Control | Does |
|---|---|
| **Bones** | How many bones bend to get there. 2 for an arm, more for a tail or a tentacle |
| **Strength** | 1 reaches, 0 is as if there were no target. You can key it: a hand that holds on, then lets go |
| **Softness** | It slows down a little before the limb is straight, so that a knee does not snap |
| **Stretch** | Longer when the target is too far, instead of falling short |

Next: [make him walk](/docs/tutorial-volt-walk).
