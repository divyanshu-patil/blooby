import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { root } from './tool';

/** React Native reads the view's file itself, when an app is built, and takes a type it does not know for no view at all. So it is asked here */
it('is a view React Native can read', () => {
  const { TypeScriptParser } = createRequire(import.meta.url)('@react-native/codegen/lib/parsers/typescript/parser.js') as { TypeScriptParser: new () => { parseFile(path: string): unknown } };
  const schema = new TypeScriptParser().parseFile(join(root, 'src/BloobyViewNativeComponent.ts')) as { modules: { BloobyView: { components: { BloobyView: { props: { name: string }[]; events: { name: string; bubblingType: string }[]; commands: { name: string; typeAnnotation: { params: { name: string; typeAnnotation: { type: string } }[] } }[] } } } } };
  const view = schema.modules.BloobyView.components.BloobyView;
  expect(view.props.map((p) => p.name)).toEqual(['source', 'setup']);
  expect(view.events.map((e) => [e.name, e.bubblingType])).toEqual([['onTold', 'direct']]);
  expect(view.commands.map((c) => [c.name, ...c.typeAnnotation.params.map((p) => `${p.name} ${p.typeAnnotation.type.replace('TypeAnnotation', '')}`)])).toEqual([['call', 'op String', 'name String', 'text String', 'x Double', 'y Double']]);
});
