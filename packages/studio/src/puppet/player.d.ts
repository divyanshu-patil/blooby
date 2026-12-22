import type { Doc, InputValue, Pointer, St } from './runtime';
export interface MountOptions {
  state?: string; inputs?: Record<string, InputValue>; background?: string | null; label?: string;
  /** false: takes no notice of the pointer. Or some of its settings, over its own */ pointer?: boolean | Partial<Pointer>;
  /** move even for someone who asked their system for less motion */ always?: boolean;
  onState?(state: string, layer: string): void; onEvent?(name: string): void; onTap?(part: string): void;
}
export interface Mounted { set(name: string, value?: InputValue): boolean; go(state: string): boolean; color(name: string, value: string): boolean; pointer(how: boolean | Partial<Pointer>): void; speed(times: number): void; stop(): void; doc: Doc; now: St; element: SVGSVGElement }
export function mount(el: Element, d: Doc, o?: MountOptions): Mounted;
