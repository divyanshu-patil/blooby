/** Everything that can go wrong in one another: blends, masks, cuts, stickers, gradients, see-through groups */
export const MIXED = `puppet mixed 300 bg=#fbe
state a
  back o=1
state b
  back o=.5
  in fill=linear(90,#f00,#00f8)
back rect 200 at=0,0 fill=linear(30,#fc0,#f0a,#0af) line=#123,6 sticker=8,#fff,#0004
in ellipse 120 at=0,0 on=back fill=radial(#fff,#08f) mask=back
dark rect 90,40 at=20,10 on=in fill=#f80 blend=multiply
lit rect 40,90 at=-20,0 on=in fill=#46c8 blend=screen o=.7
bite circle 60 at=60,-60 on=back fill=#0a4 cut=in`;
