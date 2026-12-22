# Interactive mascots

It looks at the finger, blinks, and changes when it is touched or when the app has news. Two ways to make one:

| | `live` | `react-native` or `dotlottie` |
|---|---|---|
| Follows a finger, a pointer or live data | yes | no |
| Reacts to a tap or to app state | blends to another mood | plays another animation |
| Hands, legs, props, text | no | yes |
| Needs | two libraries every Expo app can have; nothing on the web | the dotLottie player, and a development build on phones |

If it has to look at something, use `live`. If it has to wave, dance or hold something when tapped, use states with an `Event` input: `references/states.md`.

## 1. Give it moods

With `live`, each state is one pose, so set the pose itself. No keyframes are needed.

```bash
npx blooby new buddy.blooby.json
npx blooby batch buddy.blooby.json '[
  { "capability": "set_svg_fill", "args": { "nodeId": "body", "color": "#ff8a5c" } },
  { "capability": "add_svg", "args": { "name": "Mouth", "x": 0, "y": 46, "attach": "mascot", "markup": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 60 34\" width=\"60\" height=\"34\"><path d=\"M4 2 Q30 12 56 2 Q60 2 59 7 C55 24 44 33 30 33 C16 33 5 24 1 7 Q0 2 4 2 Z\" fill=\"#2b1700\"/></svg>" } },
  { "capability": "set_layer_attachment", "args": { "nodeId": "Mouth", "mode": "mascot", "anchor": "face" } },
  { "capability": "set_property", "args": { "nodeId": "Mouth", "property": "transform.scale.x", "value": 0.3 } },
  { "capability": "set_property", "args": { "nodeId": "Mouth", "property": "transform.scale.y", "value": 0.2 } },
  { "capability": "add_timeline", "args": { "name": "Happy" } },
  { "capability": "set_property", "args": { "nodeId": "Mouth", "property": "transform.scale.x", "value": 0.55 } },
  { "capability": "set_property", "args": { "nodeId": "Mouth", "property": "transform.scale.y", "value": 0.6 } },
  { "capability": "set_property", "args": { "nodeId": "eyeL", "property": "eye.openness", "value": 0.38 } },
  { "capability": "set_property", "args": { "nodeId": "eyeR", "property": "eye.openness", "value": 0.38 } },
  { "capability": "set_property", "args": { "nodeId": "eyeL", "property": "transform.scale.x", "value": 1.2 } },
  { "capability": "set_property", "args": { "nodeId": "eyeR", "property": "transform.scale.x", "value": 1.2 } },
  { "capability": "set_property", "args": { "nodeId": "face", "property": "transform.rotation", "value": 6 } },
  { "capability": "set_property", "args": { "nodeId": "body", "property": "squish.y", "value": 1.06 } },
  { "capability": "set_property", "args": { "nodeId": "body", "property": "squish.x", "value": 0.96 } },
  { "capability": "set_state", "args": { "state": "Idle" } },
  { "capability": "add_timeline", "args": { "name": "Surprised" } },
  { "capability": "set_property", "args": { "nodeId": "eyeL", "property": "transform.length", "value": 2.1 } },
  { "capability": "set_property", "args": { "nodeId": "eyeL", "property": "transform.scale.x", "value": 1.2 } },
  { "capability": "set_property", "args": { "nodeId": "eyeR", "property": "transform.length", "value": 2.1 } },
  { "capability": "set_property", "args": { "nodeId": "eyeR", "property": "transform.scale.x", "value": 1.2 } },
  { "capability": "set_property", "args": { "nodeId": "face", "property": "surface.pitch", "value": -8 } }
]'
npx blooby render buddy.blooby.json --state Happy -o happy.png
npx blooby render buddy.blooby.json --state Surprised -o surprised.png
npx blooby export buddy.blooby.json --format live -o components/Mascot.tsx
```

A new state starts as a copy of the one the file is on. So draw everything the mascot has in `Idle` first, and go back to `Idle` before adding the next mood. A mouth, cheeks or a nose must be attached to `face`, as here, or `live` leaves them out. Look at every mood before you export. For an eye of another shape, `set_shape` with `heart` or `star` blends too. The eye at rest has a `transform.length` of 1.55 and everything else at 1 or 0.

## 2. Expo and React Native

`npx expo install react-native-svg react-native-reanimated react-native-worklets react-native-gesture-handler`. Runs in Expo Go.

This one follows the finger anywhere on the screen, blinks, and is happy for a moment when tapped.

```tsx
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Mascot, type Mood } from './components/Mascot';

// how far to turn, in degrees, for a finger that far from the mascot's middle
const turn = (px: number, most: number) => { 'worklet'; return most * Math.tanh(px / 160); };

export default function Screen() {
  const { width, height } = useWindowDimensions();
  const [mood, setMood] = useState<Mood>('Idle');
  const yaw = useSharedValue(0), pitch = useSharedValue(0), openness = useSharedValue(1);

  useEffect(() => {
    openness.set(withRepeat(withSequence(withDelay(2800, withTiming(0, { duration: 70 })), withTiming(1, { duration: 110 })), -1));
  }, [openness]);
  useEffect(() => {
    if (mood === 'Idle') return;
    const back = setTimeout(() => setMood('Idle'), 1400);
    return () => clearTimeout(back);
  }, [mood]);

  // shared values: the head follows on the UI thread and nothing re-renders
  const look = usePanGesture({
    minDistance: 0,
    onBegin: (e) => { 'worklet'; yaw.set(withSpring(turn(e.absoluteX - width / 2, 45))); pitch.set(withSpring(turn(e.absoluteY - height / 2, 30))); },
    onUpdate: (e) => { 'worklet'; yaw.set(turn(e.absoluteX - width / 2, 45)); pitch.set(turn(e.absoluteY - height / 2, 30)); },
    onFinalize: () => { 'worklet'; yaw.set(withSpring(0)); pitch.set(withSpring(0)); },
  });
  const tap = useTapGesture({ onActivate: () => { 'worklet'; scheduleOnRN(setMood, 'Happy'); } });
  const gesture = useSimultaneousGestures(look, tap);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Mascot size={220} mood={mood} yaw={yaw} pitch={pitch} openness={openness} />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
```

These gesture hooks are Gesture Handler 3. In an app that has version 2, the same callbacks go on `Gesture.Pan()` and `Gesture.Tap()`, joined with `Gesture.Simultaneous`.

This mascot is in the middle of the screen. Anywhere else, use its own middle in place of `width / 2` and `height / 2`: get it with `measureInWindow` in the wrapper's `onLayout`. If the screen scrolls or has buttons, put the detector on the mascot's own area and not on the whole screen.

## 3. React on the web

`--format live -o src/Mascot.tsx`. It needs nothing but React.

```tsx
import { useEffect, useRef, useState } from 'react';
import { Mascot, type Mood } from './Mascot';

export function Buddy() {
  const box = useRef<HTMLButtonElement>(null);
  const [look, setLook] = useState({ yaw: 0, pitch: 0 });
  const [mood, setMood] = useState<Mood>('Idle');
  const [open, setOpen] = useState(1);

  useEffect(() => {
    const follow = (e: PointerEvent) => {
      const r = box.current!.getBoundingClientRect();
      setLook({ yaw: 45 * Math.tanh((e.clientX - r.left - r.width / 2) / 200), pitch: 30 * Math.tanh((e.clientY - r.top - r.height / 2) / 200) });
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, []);
  useEffect(() => {
    const next = setTimeout(() => setOpen(open === 1 ? 0 : 1), open === 1 ? 2800 : 110);
    return () => clearTimeout(next);
  }, [open]);
  useEffect(() => {
    if (mood === 'Idle') return;
    const back = setTimeout(() => setMood('Idle'), 1400);
    return () => clearTimeout(back);
  }, [mood]);

  return (
    <button ref={box} onClick={() => setMood('Happy')} style={{ all: 'unset', cursor: 'pointer' }}>
      <Mascot size={200} mood={mood} openness={open} {...look} />
    </button>
  );
}
```

## 4. Live data

`mood`, `yaw`, `pitch`, `openness`, `size` and `colors` are ordinary props. Drive them from anything: `mood={isError ? 'Surprised' : 'Idle'}`, `openness` from battery or volume, `yaw` from the caret's place in a text field so it watches the person type.

## Check it

Run the app and touch it. The eyes go towards the finger, not away from it, and come back when it lifts. A tap changes the mood and it returns by itself.
