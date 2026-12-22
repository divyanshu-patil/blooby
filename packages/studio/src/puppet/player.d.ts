import type { Doc, InputValue, St } from './runtime';
export interface MountOptions {
  state?: string; inputs?: Record<string, InputValue>; background?: string | null; label?: string;
  /** false: its eyes do not follow the pointer */ follow?: boolean;
  /** move even for someone who asked their system for less motion */ always?: boolean;
  onState?(state: string, layer: string): void; onEvent?(name: string): void; onTap?(part: string): void;
}
export interface Mounted { set(name: string, value?: InputValue): boolean; go(state: string): boolean; color(name: string, value: string): boolean; speed(times: number): void; stop(): void; doc: Doc; now: St; element: SVGSVGElement }
export function mount(el: Element, d: Doc, o?: MountOptions): Mounted;
