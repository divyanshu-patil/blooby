# Putting it in the app

Install only what the export's `next:` line asks for.

## Expo and React Native

**An animation that plays:** `npx @divyanshu-patil/blooby export mascot.blooby.json --format lottie -o assets/mascot.json`, then `npx expo install lottie-react-native`.

```tsx
import LottieView from 'lottie-react-native';

<LottieView source={require('./assets/mascot.json')} autoPlay loop style={{ width: 200, height: 200 }} />
```

**States:** `--format react-native -o components/mascot/` writes the component, the `.lottie` and a README. It needs `@lottiefiles/dotlottie-react-native`, `config.resolver.assetExts.push('lottie')` in `metro.config.js`, and a development build: it does not run in Expo Go.

**Follows a finger, blinks, reacts to a tap:** `--format live`. The whole screen is in `references/flat-interactive.md`.

## React on the web

**An animation that plays:** `--format dotlottie -o public/mascot.lottie`, then `npm install @lottiefiles/dotlottie-react`.

```tsx
import { useState } from 'react';
import { DotLottieReact, type DotLottie } from '@lottiefiles/dotlottie-react';

export function Mascot() {
  const [player, setPlayer] = useState<DotLottie | null>(null);
  return (
    <div onPointerEnter={() => player?.stateMachineSetNumericInput('mood', 1)} style={{ width: 200, height: 200 }}>
      <DotLottieReact src="/mascot.lottie" autoplay stateMachineId="mascot" dotLottieRefCallback={setPlayer} />
    </div>
  );
}
```

**Follows the pointer, blinks, reacts to a click:** `--format live`, in `references/flat-interactive.md`.

## Plain HTML

`--format dotlottie -o mascot.lottie`, served beside the page:

```html
<canvas id="mascot" width="400" height="400" style="width:200px;height:200px" role="img" aria-label="Our mascot, waving"></canvas>
<script type="module">
  import { DotLottie } from 'https://esm.sh/@lottiefiles/dotlottie-web';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  new DotLottie({ canvas: document.getElementById('mascot'), src: 'mascot.lottie', loop: true, autoplay: !still });
</script>
```

## Always

Give it a label for screen readers, and hold still for people who asked for reduced motion. The `live` component does both.
