import { useImperativeHandle, useState, type ComponentRef, type ReactElement, type Ref } from 'react';
import { Image, type ViewProps } from 'react-native';
import { Controller, others, setupOf, type BloobyProps as SharedProps, type BloobyRef } from './api';
import NativeView, { Commands } from './BloobyViewNativeComponent';

export type { BloobyError, BloobyInfo, BloobyRef, InputValue, Pointer, Progress } from './api';

/** `require('./buddy.blooby')`, or where to get one */
export type BloobySource = number | { uri: string };

export interface BloobyProps extends SharedProps, Omit<ViewProps, 'children'> {
  source: BloobySource;
  ref?: Ref<BloobyRef>;
}

function begin() {
  let view: ComponentRef<typeof NativeView> | null = null;
  return { controller: new Controller((...ask) => { if (view) Commands.call(view, ...ask); }), attach: (v: typeof view) => { view = v; } };
}

/** A Blooby character, alive: it runs, is drawn and is touched without any JavaScript in between. */
export function Blooby({ source, ref, ...props }: BloobyProps): ReactElement {
  const [{ controller, attach }] = useState(begin);
  const [name, setName] = useState<string>();
  useImperativeHandle(ref, () => controller, [controller]);
  return (
    <NativeView
      accessible
      accessibilityRole="image"
      accessibilityLabel={props.label ?? name}
      {...others(props)}
      ref={attach}
      source={typeof source === 'number' ? Image.resolveAssetSource(source)?.uri : source.uri}
      setup={setupOf(props)}
      onTold={({ nativeEvent: e }) => { if (e.type === 'load') setName(e.name); controller.told(e.type, e.name, e.detail, props); }}
    />
  );
}

export default Blooby;
