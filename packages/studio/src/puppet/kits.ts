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
cheekL ellipse {size}x{size*.72} at={x-gap/2},{y} fill={color} look=7,4 twin=cheekR`,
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
