import { useImperativeHandle, useState, type ReactElement, type Ref } from 'react';
import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer';
import { Controller, others, setupOf, type BloobyProps as SharedProps, type BloobyRef } from './api';
import { BloobyNode } from './specs/BloobyNode.nitro';

export type { BloobyError, BloobyInfo, BloobyRef, InputValue, Pointer, Progress } from './api';

/** `import buddy from './buddy.blooby'` with the bundler plugin, or where to get one */
export type BloobySource = { uri: string };

type ViewProps = Omit<SharedViewProps, 'children'>;
export interface BloobyProps extends SharedProps, ViewProps {
  source: BloobySource;
  ref?: Ref<BloobyRef>;
}

interface NodeProps extends ViewProps { source: string; setup: string; label?: string; onTold: (type: string, name: string, detail: string) => void }
declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap { BloobyNode: { view: BloobyNode; props: NodeProps } }
}
const NativeView = registerView('BloobyNode', () => new BloobyNode(), {
  ...viewPropsSetters,
  // it is told once all of them are here (afterUpdate), in whatever order they come
  onTold: (view, v) => { view.onTold = v; },
  setup: (view, v) => { view.setup = v; },
  source: (view, v) => { view.source = v; },
  label: (view, v) => { view.label = v; },
});

function begin() {
  let view: BloobyNode | null = null;
  return { controller: new Controller((...ask) => view?.call(...ask)), attach: (v: BloobyNode | null) => { view = v; } };
}

/** A Blooby character, alive: it runs, is drawn and is touched without any JavaScript in between. */
export function Blooby({ source, ref, ...props }: BloobyProps): ReactElement {
  const [{ controller, attach }] = useState(begin);
  useImperativeHandle(ref, () => controller, [controller]);
  return <NativeView {...others(props)} ref={attach} source={source.uri} setup={setupOf(props)} label={props.label} onTold={(type, name, detail) => controller.told(type, name, detail, props)} />;
}

export default Blooby;
