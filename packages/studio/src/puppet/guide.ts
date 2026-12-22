import { EASES, PART_KEYS, PROPS } from './doc';
import { KITS } from './kits';
import { SHAPES } from './shape';

/** The whole format on one page, its lists taken from the code that reads it. */
const rows = (o: [string, string][]) => o.map(([k, v]) => `  ${k.padEnd(9)} ${v}`).join('\n');
export const PUPPET_GUIDE = `A .puppet file: one line a part, back to front; two spaces deeper = attached to the part above.
px everywhere, +y down, 0,0 is the parent's middle (the canvas's for the first). # needs a space after it to be a comment: "# like this" or "// like this".

puppet "Pip" 480 bg=#fff3df          name, canvas WxH, background
colors skin=#f7b98b ink=#2a130b      names to use as colours; an app can change them

name shape WxH key=value …           a part. "group" draws nothing: a joint
name pin at=x,y                      under a shape: a point of its outline. It moves by the same rules, keys and poses as a part, and the outline stretches
                                     after it. on=head keeps it still on another part: hold the edges, let the middle lag. Pin a shape at three points or more
name/other shape WxH …               another shape the same part can turn into (part.shape=other)
use kit key=value …                  ready-made parts, below

SHAPES (any of them also takes taper, bend, lean, flip)
${rows(Object.entries(SHAPES).map(([k, s]) => [k, s.help]))}
KEYS
${rows(Object.entries(PART_KEYS))}
KITS
${rows(Object.entries(KITS).map(([k, x]) => [k, `${x.help}  (${Object.entries(x.with).map(([a, b]) => `${a}=${b}`).join(' ')})`]))}

MOTION  part.property=value. eye* is every part that starts so; a twin reached with * mirrors x and rot. a+b.y is both.
${rows(Object.entries(PROPS).map(([k, x]) => [k, x.help]))}
pose happy brow*.y=-8 mouth.shape=big
clip nod 900 loop                    then deeper lines, value@ms, /ease is how it gets there
  head.rot=0@0,-6@300/back,0@900
eases: ${EASES.join(' ')} b(x1,y1,x2,y2). Default io. Start and end a loop on the same value.

INTERACTION
input poke trigger | input mood calm|happy | input awake on | input progress 0..100 | input aim xy    spring=stiffness,damping
  always there: look (xy, the gaze; players point it at the pointer or finger) and turn (xy, the whole thing as a card)
blink every=2.5..5 close=70 open=130
state idle play=breathe              the first is where it starts. pose=a,b play=c,d for=900 then=idle mix=300,back emit=name
on poke -> laugh mix=120             conditions join with &: progress>=100 & !awake in idle|sad -> proud
  also: done (its clip has played), after>800 (ms in the state)
layer hat                            a second machine beside the first: its own state and on lines
`;
