import { Android, iOS } from 'nitro-core';
import type { View } from 'nitro-ui-renderer/hybrids';

export * from '#nitro/BloobyNode';

/** The native view, as React Native's has it: what it shows, one setup, one call and one thing it tells */
@iOS({ language: 'swift', implementation: { className: 'HybridBloobyNode' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridBloobyNode' } })
export declare class BloobyNode extends View {
  public constructor();
  source: string;
  setup: string;
  /** What a screen reader says, and without it the character's name */
  label?: string;
  onTold?: (type: string, name: string, detail: string) => void;
  call(op: string, name: string, text: string, x: number, y: number): void;
}
