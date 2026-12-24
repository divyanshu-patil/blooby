import { EASES, expandKit, PART_KEYS, PROPS } from './doc';
import { KITS, MOTIONS } from './kits';
import { SHAPES } from './shape';

/** The whole format on one page, its lists taken from the code that reads it. */
const rows = (o: [string, string][]) => o.map(([k, v]) => `  ${k.padEnd(9)} ${v}`).join('\n');
export const PUPPET_GUIDE = `A .bloobypuppet file: one line a part, back to front; two spaces deeper = attached to the part above.
px everywhere, +y down, 0,0 is the parent's middle (the canvas's for the first). # needs a space after it to be a comment: "# like this" or "// like this".

puppet "Pip" 480 bg=#fff3df          name, canvas WxH, background
colors skin=#f7b98b ink=#2a130b      names to use as colours; an app can change them

name shape WxH key=value …           a part. "group" draws nothing: a joint
name pin at=x,y                      under a shape: a point of its outline. It moves by the same rules, keys and poses as a part, and the outline stretches
                                     after it. on=head keeps it still on another part: hold the edges, let the middle lag. Pin a shape at three points or more
name bone 80 at=x,y rot=90           a bone 80 px long that draws nothing: it points right, 90 is down, and turns about where it starts. One a step deeper starts at its tip
                                     (at=0,0 is there; rot 0 goes straight on). What is hard hangs from it, drawn along x: a plate is rect 80x24 at=40,0.
                                     What is soft is one shape beside the bones with skin=upper,lower: it bends at the joint. ik= on the last bone reaches
name/other shape WxH …               another shape the same part can turn into (part.shape=other)
use kit key=value …                  ready-made parts and motion, below. in=head on any part attaches it there, wherever the line stands: how something goes onto a part a kit made

SHAPES (any of them also takes taper, bend, lean, flip)
${rows(Object.entries(SHAPES).map(([k, s]) => [k, s.help]))}
KEYS
${rows(Object.entries(PART_KEYS))}
KITS
${rows(Object.entries(KITS).map(([k, x]) => [k, `${x.help}  (${Object.entries(x.with).map(([a, b]) => `${a}=${b}`).join(' ')})`]))}
READY-MADE MOTION (each writes a clip of that name; name= gives another)
${rows(Object.entries(MOTIONS).map(([k, x]) => [k, `${x.help}  (${Object.entries(x.with).map(([a, b]) => `${a}=${b}`).join(' ')})`]))}

MOTION  part.property=value. eye* is every part that starts so; a twin reached with * mirrors x and rot. a+b.y is both.
        look.x look.y turn.x turn.y too, on top of what the pointer does: look.x=0@0,1@400,1@900,0@1200 glances aside; turn.x=0@0,4@1200/linear goes round once.
        A turn of 1 is a quarter. For a card with a back, loop turn.x=-1@0,3@2400/linear: the front has show=turn.x<1, the back show=turn.x>1 and s=-1,1
${rows(Object.entries(PROPS).map(([k, x]) => [k, x.help]))}
pose happy brow*.y=-8 mouth.shape=big
clip nod 900 loop                    then deeper lines, value@ms, /ease is how it gets there
  head.rot=0@0,-6@300/back,0@900
  a clip adds to the pose of its state, it does not replace it: x, y and rot are added, s, sx, sy, q and o multiplied. What is at 0 stays at 0.
eases: ${EASES.join(' ')} b(x1,y1,x2,y2). Default io. Start and end a loop on the same value.

INTERACTION
input poke trigger | input mood calm|happy | input awake on | input progress 0..100 | input aim xy    spring=stiffness,damping
  always there: look (xy, the gaze; players point it at the pointer or finger) and turn (xy, the whole thing as a card),
  and hover, press (true while the pointer is on it, and is down on it; a finger is both): drive=hover,s,1,1.1 or on press -> squashed
blink every=2.5..5 close=70 open=130
pointer sensitivity=1.5 amount=.8 smooth=.6            how it minds the mouse or finger: follow=off no gaze, touch=off no taps or drags, "pointer off" neither
                                     sensitivity 2 looks round at half the distance; amount is how far, 0..1; smooth 0 at once, 1 lazily.
                                     It looks at the pointer wherever it is; near=2 only within two of its own widths
state idle play=breathe              the first is where it starts. pose=a,b play=c,d for=900 then=idle mix=300,back emit=name
                                     mix.head=600,io,80 beside it: that part (and tail* …) takes its own time, 80 ms later
                                     without for=, then= waits for its longest clip that is not a loop
on poke -> laugh mix=120             conditions join with &: progress>=100 & !awake in idle|sad -> proud
  also: done (its clip has played), after>800 (ms in the state)
layer hat                            a second machine beside the first: its own state and on lines
// fine: earL                        at the top: critique says nothing more about notes with these words. For what is meant
`;

/** What makes one look made by hand. In the skill too (characters.md), and a test keeps them the same. */
export const DRAW_WELL = `1. **A silhouette you know in black.** One big thing about it: huge ears, a pear body, a scarf that trails. Heads are 40 to 50% of a cute figure's height. Ears, tail and hat may leave the outline; nothing else may by accident.
2. **Colour with a plan.** Three hues at most and a darker one of each. Ears, hands and feet, and what is behind are darker. \`soft()\` on the head and the body only: on everything it looks plastic. No pure black, no pure grey: tint them. Light patches get lighter where they face up.
3. **Marks stay inside.** Cheeks, a muzzle, a belly, stripes and a blaze go under their shape with \`mask=^\`, drawn past its edge so it cuts them.
4. **A face low and wide.** Eyes below the middle of the head, 40 to 45% of its width apart, a small nose close under them. Round cheeks inside the head. The smaller the features, the cuter.
5. **Three sizes of detail.** Big shapes, middle ones (belly, scarf, hat), and 10 to 20 small ones (stitches, a button, spots, leaf veins, a shine): \`twin\` halves the work. A figure with only big shapes looks unfinished. Give it two things that tell who it is: one held, one worn that repeats (vines with berries, patches, badges), each with its own \`swing\`.
6. **What overlaps, casts.** A darker ellipse under the chin (\`mask=^\` in the body), \`shadow\` on the ground.
7. **Depth.** Nearer things \`look\` further: head \`9,6,5\`, a \`face\` group on it \`12,8\`, muzzle \`3,2\` more, ears \`-4,-3\`, body \`3,0,.8\`. This is what makes it turn its head. No \`lag\` on the head for it.
8. **Weight.** \`swing=150,9,12\` on ears, \`80,7,16\` on a tail, \`90,6,24\` on a scarf's end or an earring, \`lag=180,13,18\` on hair. Never key what trails.
9. **Limbs are soft:** \`hose reach=handL length=100 thick=42,34 elbow=.4 side=2 at=<shoulder>\`, hands no wider than 1.2 wrists, arms that end at the hip. Two rects laid end to end look broken. Clips move \`handL\`, never the arm.
10. **One finish.** Flat and soft (\`soft()\`, small \`beads\` or \`dots\`), or inked like a picture book: \`outline=ink,6\` on \`me\` draws round every part of it, and \`use gems\` gives big eyes with an iris. Inked is richer: take it for children, games, plants, food, and whenever nobody asked for flat. \`ink\` is a very dark shade of its main colour.`;

/** What there is, by name: enough to know what to ask for. The whole page is read again on every later step of an agent's work. */
export const PUPPET_WORDS = `blooby help puppet <word…> explains one or more of these. "all" prints the whole format, about 3,000 tokens: references/characters.md is shorter, and enough.

lines     puppet colors bone pose clip input state on layer blink pointer pin use
shapes    ${Object.keys(SHAPES).join(' ')}
keys      ${Object.keys(PART_KEYS).join(' ')}
parts     use ${Object.keys(KITS).join(' ')}
motion    use ${Object.keys(MOTIONS).join(' ')}
animated  ${Object.keys(PROPS).join(' ')}
eases     ${EASES.join(' ')} b(x1,y1,x2,y2)
`;

/** One thing out of the page: a key, a shape, a property, a kit with all it writes. Null when nothing is called so. */
export function puppetHelp(word: string): string | null {
  const kit = KITS[word] ?? MOTIONS[word];
  if (kit) return `use ${word}  ${kit.help}\n${Object.entries(kit.with).map(([k, v]) => `${k}=${v}`).join(' ')}\n\nIt writes, with these:\n${expandKit(['use', word]).join('\n')}`;
  const near = PUPPET_GUIDE.split('\n').filter((l) => new RegExp(`(^|[^\\w-])${word.replace(/[^\w-]/g, '')}(?![\\w-])`).test(l));
  return word && near.length ? near.slice(0, 14).join('\n') : null;
}

