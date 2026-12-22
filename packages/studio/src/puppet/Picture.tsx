import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { BloobyMark } from '../kit';
import { CHARACTERS } from './characters';
import { compile } from './compile';
import { parse } from './doc';
import { mount, type Mounted } from './player';
import { markup, start, tick, type InputValue } from './runtime';
import { apply } from './shape';

/** A little picture of some lines of the format. */
export function Picture({ text, state, size, ms = 900, crop }: { text: string; state?: string; size: number; ms?: number; crop?: boolean }) {
  const svg = useMemo(() => {
    const d = compile(parse(text).puppet), st = start(d, { state });
    for (let t = 0; t < ms; t += 40) tick(d, st, 40);
    let box: number[] | undefined;
    if (crop) for (let i = 0; i < d.parts.length; i++) { const b = d.parts[i].box; if (!b || st.a[i] < 0.05) continue; for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) { const [X, Y] = apply(st.m[i], x, y); box = box ? [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)] : [X, Y, X, Y]; } }
    return markup(d, st, { id: `t${Math.random().toString(36).slice(2, 8)}`, bg: null, width: size, height: size, ...(box ? { box: [box[0] - 8, box[1] - 8, box[2] - box[0] + 16, box[3] - box[1] + 16] } : {}) });
  }, [text, state, size, ms, crop]);
  return <span className="px-pic" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** A character alive on a page: it looks at the pointer, wherever that is, and minds what it is told. */
export function LiveCharacter({ text, label, inputs }: { text: string; label?: string; inputs?: Record<string, InputValue> }) {
  const host = useRef<HTMLDivElement>(null), player = useRef<Mounted | null>(null), said = JSON.stringify(inputs ?? {});
  useEffect(() => { const m = player.current = mount(host.current!, compile(parse(text).puppet), { background: null, label }); return () => m.stop(); }, [text, label]);
  useEffect(() => { for (const [k, v] of Object.entries(JSON.parse(said) as Record<string, InputValue>)) player.current?.set(k, v); }, [said, text, label]);
  return <div className="live-character" ref={host} />;
}

/** The front door, the same for the app and the admin panel: the form, and Bram, who minds what you do in it. */
export function FrontDoor({ brand, mood = 'calm', line, note, children }: { brand: string; mood?: 'calm' | 'happy' | 'cross' | 'sleepy'; line: string; note: string; children: ReactNode }) {
  return (
    <main className="auth door">
      <div className="auth-show" aria-hidden><LiveCharacter text={CHARACTERS[0].text} inputs={{ mood }} /><p>{line}<small>{note}</small></p></div>
      <div className="auth-inner"><div className="auth-brand"><BloobyMark size={30} /><span>{brand}</span></div>{children}</div>
    </main>
  );
}
