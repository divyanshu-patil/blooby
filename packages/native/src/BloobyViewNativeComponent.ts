import type * as React from 'react';
import { codegenNativeCommands, codegenNativeComponent, type CodegenTypes, type HostComponent, type ViewProps } from 'react-native';

export interface NativeProps extends ViewProps {
  source?: string;
  setup?: string;
  onTold?: CodegenTypes.DirectEventHandler<Readonly<{ type: string; name: string; detail: string }>>;
}

interface NativeCommands {
  // written out: React Native's codegen reads this file, and knows the first argument by this name only
  call: (view: React.ComponentRef<HostComponent<NativeProps>>, op: string, name: string, text: string, x: CodegenTypes.Double, y: CodegenTypes.Double) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({ supportedCommands: ['call'] });

export default codegenNativeComponent<NativeProps>('BloobyView') as HostComponent<NativeProps>;
