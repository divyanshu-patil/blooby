/**
 * Ready-made parts: `use eyes size=60` writes these lines out where it stands.
 *
 * `{name}` is one of the values in `with`, `{size*.5}` a sum with them. Once the Studio saves a
 * puppet they are ordinary parts; in a file they stay one line.
 */
export interface Kit { help: string; with: Record<string, string>; text: string }

export const KITS: Record<string, Kit> = {
  eyes: {
    help: 'two tall white eyes; a dark pupil in each slides across and leans with the gaze, cut off by the eye. They curve shut, for a blink too: eye*.shape=happy or shut, with eye*.fill=ink glint*.o=0',
    with: { x: '0', y: '0', size: '56', gap: '58', tall: '1.45', white: '#fff', ink: '#24100a', pupil: '.62', look: '.24' },
    text: `
eyeL ellipse {size}x{size*tall} at={x-gap/2},{y} fill={white} blink=shut,{ink} look={size*.06},{size*.05} twin=eyeR
eyeL/happy arc {size*.98}x{size*-.44} thick={size*.17}
eyeL/shut arc {size*.98}x{size*.34} thick={size*.17}
  pupilL ellipse {size*pupil}x{size*tall*.86} at={size*.03},{size*.05} fill={ink} mask=^ look={size*look},{size*look*.8},14
    glintL ellipse {size*.17} at={size*-.08},{size*tall*-.24} fill={white} blink=o,0 look={size*-.05},{size*-.04}`,
  },
  dots: {
    help: 'two plain round eyes that blink and look. They curve shut: eye*.shape=happy for arches, eye*.shape=shut for sleep',
    with: { x: '0', y: '0', size: '22', gap: '60', tall: '1.3', ink: '#24100a' },
    text: `
eyeL ellipse {size}x{size*tall} at={x-gap/2},{y} fill={ink} blink=shut look={size*.5},{size*.35} twin=eyeR
eyeL/happy arc {size*1.5}x{size*-.62} thick={size*.32}
eyeL/shut arc {size*1.5}x{size*.42} thick={size*.32}`,
  },
  beads: {
    help: 'two shiny dark eyes with a light in each, for animals and toys. eye*.shape=happy or shut, with glint*.o=0',
    with: { x: '0', y: '0', size: '26', gap: '92', tall: '1.25', ink: '#24100a' },
    text: `
eyeL ellipse {size}x{size*tall} at={x-gap/2},{y} fill={ink} blink=shut look={size*.22},{size*.16} twin=eyeR
eyeL/happy arc {size*1.4}x{size*-.6} thick={size*.27}
eyeL/shut arc {size*1.4}x{size*.45} thick={size*.27}
eyeL/wide ellipse {size*1.16}x{size*tall*1.16}
  glintL ellipse {size*.36} at={size*-.15},{size*tall*-.2} fill=#fff mask=^ blink=o,0 look={size*-.05},{size*-.04}
  glint2L ellipse {size*.17} at={size*.17},{size*tall*.2} fill=#fff mask=^ blink=o,0`,
  },
  gems: {
    help: 'two big shining eyes, as in a picture book: a coloured iris, a pupil and two lights. They curve shut, for a blink too: eye*.shape=happy or shut, with eye*.fill=ink iris*.o=0',
    with: { x: '0', y: '-14', size: '46', gap: '110', tall: '1.12', white: '#fffdf6', iris: '#3f9a86', ink: '#24100a' },
    text: `
eyeL ellipse {size}x{size*tall} at={x-gap/2},{y} fill={white} line={ink},{size*.09} blink=shut,{ink} look={size*.12},{size*.1} twin=eyeR
eyeL/happy arc {size}x{size*-.46} thick={size*.1}
eyeL/shut arc {size}x{size*.34} thick={size*.1}
eyeL/wide ellipse {size*1.12}x{size*tall*1.12}
  irisL ellipse {size*.76}x{size*tall*.8} at=0,{size*.04} fill=linear(180,{ink},{iris},{iris}) line=none mask=^ blink=o,0 look={size*.12},{size*.09}
    pupilL ellipse {size*.44}x{size*tall*.46} at=0,{size*-.02} fill={ink}
    glintL ellipse {size*.3} at={size*-.15},{size*tall*-.2} fill=#fff look={size*-.05},{size*-.04}
    glint2L ellipse {size*.14} at={size*.18},{size*.2} fill=#fff`,
  },
  shut: {
    help: 'two happy arches by themselves, hidden until a pose shows them: shut*.o=1. The eyes and dots kits do not need them, they curve shut themselves',
    with: { x: '0', y: '0', size: '46', gap: '58', width: '7', ink: '#24100a' },
    text: `
shutL arc {size}x{size*-.42} at={x-gap/2},{y} line={ink},{width} o=0 look=3,2 twin=shutR`,
  },
  smile: {
    help: 'a smile line; smile/big opens it further',
    with: { x: '0', y: '40', w: '70', h: '20', width: '7', ink: '#24100a' },
    text: `
smile arc {w}x{h} at={x},{y} line={ink},{width} look=6,4
smile/big arc {w*1.2}x{h*1.7}
smile/flat arc {w*.6}x{h*.15}`,
  },
  grin: {
    help: 'an open laughing mouth with teeth and a tongue inside it',
    with: { x: '0', y: '40', w: '76', h: '44', inside: '#7d1420', teeth: '#fff', tongue: '#f0567a' },
    text: `
mouth pen {-w/2},{-h/2}:9 {w/2},{-h/2}:9 {w*.42},{h*.05}~{-w*.03},{h*.24} 0,{h/2}~{-w*.22},0 {-w*.42},{h*.05}~{-w*.03},{-h*.24} at={x},{y} fill={inside} look=6,4
mouth/wide pen {-w*.6},{-h/2}:9 {w*.6},{-h/2}:9 {w*.5},{h*.15}~{-w*.03},{h*.3} 0,{h*.72}~{-w*.26},0 {-w*.5},{h*.15}~{-w*.03},{-h*.3}
mouth/small pen {-w*.2},{-h*.25}:9 {w*.2},{-h*.25}:9 {w*.2},{h*.05}~0,{h*.12} 0,{h*.3}~{-w*.12},0 {-w*.2},{h*.05}~0,{-h*.12}
  teeth rect {w*1.3}x{h*.5} at=0,{-h*.42} r={h*.12} fill={teeth} mask=^
  tongue ellipse {w*.6}x{h*.6} at=0,{h*.42} fill={tongue} mask=^ look=2,1 lag=120,11,8`,
  },
  cheeks: {
    help: 'a blush on each side',
    with: { x: '0', y: '20', gap: '130', size: '34', color: '#ff7f9f' },
    text: `
cheekL ellipse {size}x{size*.72} at={x-gap/2},{y} fill={color} line=none look=7,4 twin=cheekR`,
  },
  brows: {
    help: 'two brows that lift with the gaze',
    with: { x: '0', y: '-50', gap: '64', w: '40', h: '12', color: '#24100a', tilt: '-8' },
    text: `
browL rect {w}x{h} r={h/2} bend={h*.5} at={x-gap/2},{y} rot={tilt} fill={color} look=5,7 twin=browR`,
  },
  badge: {
    help: 'a sticker to put a character on: a shape, a white border and a row of stitches. shape is any shape with its settings',
    with: { shape: 'flower', w: '320', h: '320', n: '14', depth: '.09', color: '#ffb92e', thread: '#ffe7a6', border: '12' },
    text: `
badge {shape} {w}x{h} n={n} depth={depth} fill={color} sticker={border},#fff,#0002
  stitch {shape} {w*.87}x{h*.87} n={n} depth={depth} line={thread},5 dash=15,12 lift=2`,
  },
  antennae: {
    help: 'two springy antennae with a ball on each',
    with: { x: '0', y: '-70', gap: '70', h: '54', color: '#3fae49', ball: '#ffb92e', size: '26' },
    text: `
antennaL pen 0,0~0,{-h*.3} {-gap*.18},{-h}~{-gap*.1},{-h*.25} open at={x-gap/2},{y} line={color},8 swing=150,6,40 z=-1 twin=antennaR
  ballL ellipse {size} at={-gap*.18},{-h} fill={ball}`,
  },
};

/**
 * Ready-made motion: `use wave hand=handR` writes a clip. The timing in them is what the guides
 * teach (get ready, go, pass the mark, settle), so an agent names the action and not forty keys.
 * Written for a character about 480 px tall with the parts of `--from buddy`; every name and size can be said.
 */
export const MOTIONS: Record<string, Kit> = {
  breathe: {
    help: 'a loop: alive while nothing happens',
    with: { name: 'breathe', of: 'me', ms: '2600', much: '.018' },
    text: `
clip {name} {ms} loop
  {of}.q=1@0,{1+much}@{ms*.48},1@{ms}`,
  },
  wave: {
    help: 'a hand comes up beside the head and waves three times. up, out: how far; a left hand takes out=-50',
    with: { name: 'wave', hand: 'handR', head: 'head', of: 'me', up: '164', out: '50' },
    text: `
clip {name} 1700
  {hand}.x=0@0,{out*-.12}@90,{out*1.25}@240/out,{out*.75}@410/out,{out*1.35}@580,{out*.7}@750,{out*1.35}@920,{out*.75}@1090,{out*1.2}@1270,0@1600
  {hand}.y=0@0,10@90,{up*-.55}@240/out,{-up}@410/out,{up*-.94}@580,{-up}@750,{up*-.94}@920,{-up}@1090,{up*-.5}@1290,0@1600/back
  {hand}.rot=0@0,14@410,-14@580,14@750,-14@920,12@1090,0@1500
  {head}.rot=0@0,3@110,-5@420/back,-5@1150,0@1600
  {of}.q=1@0,.97@100/out,1.02@380,1@700`,
  },
  hop: {
    help: 'one happy jump. The hands trail, the shadow shrinks',
    with: { name: 'hop', of: 'me', hands: 'hand*', shadow: 'shadow', high: '64' },
    text: `
clip {name} 950
  {of}.y=0@0,0@130,{-high}@390/out,0@600/in,0@950
  {of}.q=1@0,.88@130/out,1.09@270/out,1.03@400,.9@640/out,1.03@780,1@950
  {hands}.y=0@0,6@130,{high*-.62}@330/out,{high*-.75}@470,{high*.16}@640/out,0@900/back
  {hands}.x=0@0,{high*-.36}@380/out,{high*-.42}@480,0@800
  {shadow}.s=1@0,1@150,.76@390/out,1@600/in`,
  },
  cheer: {
    help: 'arms up and two hops, for a win',
    with: { name: 'cheer', of: 'me', hands: 'hand*', shadow: 'shadow', up: '158', out: '46', high: '56' },
    text: `
clip {name} 1700
  {of}.y=0@0,0@120,{-high}@370/out,0@570/in,0@640,{high*-.72}@850/out,0@1040/in,0@1700
  {of}.q=1@0,.88@120/out,1.08@260/out,1.02@380,.91@610/out,1.06@740/out,1.01@850,.93@1080/out,1.02@1220,1@1400
  {hands}.y=0@0,12@120,{up*-.6}@250/out,{-up}@400/back,{up*-.88}@600,{-up}@820,{up*-.9}@1060,{up*-.96}@1200,0@1640
  {hands}.x=0@0,{out*.1}@120,{out*-1.3}@250/out,{-out}@400,{out*-1.2}@600,{-out}@820,{out*-1.15}@1200,0@1640
  {shadow}.s=1@0,1@140,.78@370/out,1@570/in,1@650,.84@850/out,1@1040/in`,
  },
  nod: {
    help: 'yes',
    with: { name: 'nod', head: 'head', deep: '12' },
    text: `
clip {name} 900
  {head}.y=0@0,{deep*-.4}@110,{deep}@280/out,0@440,{deep*.7}@600,0@820
  look.y=0@0,-.2@110,.6@280/out,0@440,.45@600,0@820`,
  },
  no: {
    help: 'shakes its head: the eyes lead',
    with: { name: 'no', head: 'head' },
    text: `
clip {name} 1050
  look.x=0@0,-.9@150/out,.9@400,-.6@630,.3@820,0@980
  {head}.rot=0@0,-4@190,4@440,-2.5@670,1@860,0@1020`,
  },
  shake: {
    help: 'an error: a quick shudder sideways that dies away',
    with: { name: 'shake', of: 'me', far: '14' },
    text: `
clip {name} 560
  {of}.x=0@0,{-far}@60/out,{far}@150,{far*-.7}@240,{far*.45}@330,{far*-.2}@420,0@520
  {of}.q=1@0,.97@60,1@400`,
  },
  groove: {
    help: 'a loop: dances on the spot, a hand up on each side in turn',
    with: { name: 'groove', of: 'me', left: 'handL', right: 'handR', ms: '1000', lean: '5' },
    text: `
clip {name} {ms} loop
  {of}.rot={-lean}@0,{lean}@{ms*.5},{-lean}@{ms}
  {of}.q=1@0,.95@{ms*.14}/out,1.02@{ms*.36},1@{ms*.5},.95@{ms*.64}/out,1.02@{ms*.86},1@{ms}
  {left}.y=0@0,-74@{ms*.5},0@{ms}
  {left}.x=0@0,-34@{ms*.42},0@{ms}
  {right}.y=-74@0,0@{ms*.5},-74@{ms}
  {right}.x=30@0,34@{ms*.08},0@{ms*.5},30@{ms}`,
  },
  march: {
    help: 'a loop: walks on the spot, seen from the front',
    with: { name: 'march', hips: 'hips', left: 'footL', right: 'footR', lift: '24', ms: '860' },
    text: `
clip {name} {ms} loop
  {left}.y=0@0,{-lift}@{ms*.24}/out,0@{ms*.46}/in,0@{ms}
  {right}.y=0@0,0@{ms*.5},{-lift}@{ms*.74}/out,0@{ms*.96}/in,0@{ms}
  {hips}.y=4@0,{lift*-.3}@{ms*.24}/out,4@{ms*.5}/in,{lift*-.3}@{ms*.74}/out,4@{ms}/in
  {hips}.rot=0@0,2.5@{ms*.24},0@{ms*.5},-2.5@{ms*.74},0@{ms}
  handL.y=0@0,8@{ms*.24},0@{ms*.5},-26@{ms*.74},0@{ms}
  handR.y=0@0,-26@{ms*.24},0@{ms*.5},8@{ms*.74},0@{ms}`,
  },
  appear: {
    help: 'pops in from nothing, for its first state',
    with: { name: 'appear', of: 'me' },
    text: `
clip {name} 620
  {of}.s=0@0,1.07@260/out,.98@400,1@540
  {of}.q=1@0,1.08@200,.95@340,1@560`,
  },
  zzz: {
    help: 'a loop with its own parts: three z that rise from x,y one after another. Play it beside another clip: play=doze,zzz',
    with: { name: 'zzz', x: '110', y: '-150', size: '30', color: '#7a8bb5' },
    text: `
{name}1 pen {size*-.4},{size*-.4} {size*.4},{size*-.4} {size*-.4},{size*.4} {size*.4},{size*.4} open at={x},{y} line={color},{size*.2} o=0
{name}2 pen {size*-.4},{size*-.4} {size*.4},{size*-.4} {size*-.4},{size*.4} {size*.4},{size*.4} open at={x},{y} line={color},{size*.2} o=0
{name}3 pen {size*-.4},{size*-.4} {size*.4},{size*-.4} {size*-.4},{size*.4} {size*.4},{size*.4} open at={x},{y} line={color},{size*.2} o=0
clip {name} 3600 loop
  {name}1.o=0@0,1@300,1@1400,0@2000,0@3600
  {name}1.x=0@0,14@500,2@1100,24@2000,0@2010/hold,0@3600
  {name}1.y=0@0,{size*-3}@2000/out,0@2010/hold,0@3600
  {name}1.s=.4@0,1.1@2000/out,.4@2010/hold,.4@3600
  {name}2.o=0@0,0@1200,1@1500,1@2600,0@3200,0@3600
  {name}2.x=0@0,0@1200,14@1700,2@2300,24@3200,0@3600
  {name}2.y=0@0,0@1200,{size*-3}@3200/out,0@3210/hold,0@3600
  {name}2.s=.4@0,.4@1200,1.1@3200/out,.4@3210/hold,.4@3600
  {name}3.o=.8@0,0@500,0@2400,1@2700,.8@3600
  {name}3.x=10@0,24@500,0@510/hold,0@2400,14@2900,10@3600
  {name}3.y={size*-2.3}@0,{size*-3}@500,0@510/hold,0@2400,{size*-2.3}@3600/out
  {name}3.s=.95@0,1.1@500,.4@510/hold,.4@2400,.95@3600/out`,
  },
  burst: {
    help: 'eight small shapes fly out from x,y and fall: confetti, hearts, stars. shape is any shape, a b c its colours',
    with: { name: 'burst', x: '0', y: '-120', shape: 'heart 24', wide: '150', high: '110', a: '#ff6b8a', b: '#ffc83d', c: '#5b8def' },
    text: `
{name}s group at={x},{y}
  {name}1 {shape} fill={a} o=0
  {name}2 {shape} fill={b} o=0
  {name}3 {shape} fill={c} o=0
  {name}4 {shape} fill={a} o=0
  {name}5 {shape} fill={b} o=0
  {name}6 {shape} fill={c} o=0
  {name}7 {shape} fill={a} o=0
  {name}8 {shape} fill={b} o=0
clip {name} 1500
  {name}1+{name}2+{name}3+{name}4.o=0@0,1@60,1@900,0@1300
  {name}5+{name}6+{name}7+{name}8.o=0@0,0@90,1@150,1@1000,0@1450
  {name}1.x=0@0,{-wide}@1300/out
  {name}1.y=0@0,{high*-.7}@380/out,{high*.3}@1300/in
  {name}1.rot=0@0,-150@1300
  {name}2.x=0@0,{wide*-.55}@1300/out
  {name}2.y=0@0,{-high}@440/out,{high*.1}@1300/in
  {name}2.rot=0@0,90@1300
  {name}3.x=0@0,{wide*.2}@1300/out
  {name}3.y=0@0,{high*-1.15}@460/out,0@1300/in
  {name}3.rot=0@0,-70@1300
  {name}4.x=0@0,{wide*.95}@1300/out
  {name}4.y=0@0,{high*-.8}@400/out,{high*.25}@1300/in
  {name}4.rot=0@0,140@1300
  {name}5.x=0@90,{wide*-.8}@1450/out
  {name}5.y=0@90,{high*-.45}@430/out,{high*.55}@1450/in
  {name}5.s=.8@0
  {name}6.x=0@90,{wide*-.2}@1450/out
  {name}6.y=0@90,{high*-.8}@520/out,{high*.3}@1450/in
  {name}6.s=.7@0
  {name}7.x=0@90,{wide*.55}@1450/out
  {name}7.y=0@90,{high*-.95}@540/out,{high*.2}@1450/in
  {name}7.rot=0@90,100@1450
  {name}8.x=0@90,{wide*.7}@1450/out
  {name}8.y=0@90,{high*-.35}@420/out,{high*.6}@1450/in
  {name}8.s=.75@0`,
  },
};
