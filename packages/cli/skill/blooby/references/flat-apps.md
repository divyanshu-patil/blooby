# Putting it in the app

Install only what the export's `next:` line asks for: it reads the app's `package.json` and prints the lines that fit.

**One animation that plays:** `npx @divyanshu-patil/blooby export mascot.blooby.json --format lottie -o assets/mascot.json`, and any Lottie player.

**States:** `--format dotlottie -o public/mascot.lottie`, and a dotLottie player. Change state by setting an input, never with `play()`: `player.stateMachineSetNumericInput('mood', 1)`.

```html
<canvas id="mascot" width="400" height="400" style="width:200px;height:200px" role="img" aria-label="Our mascot, waving"></canvas>
<script type="module">
  import { DotLottie } from 'https://esm.sh/@lottiefiles/dotlottie-web';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  new DotLottie({ canvas: document.getElementById('mascot'), src: 'mascot.lottie', loop: true, autoplay: !still });
</script>
```

## Always

Give it a label for screen readers, and hold still for people who asked for reduced motion.
