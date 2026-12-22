import { useMemo } from 'react';
import { CHARACTERS } from './characters';
import { compile } from './compile';
import { parse } from './doc';
import { markup, start, tick } from './runtime';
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

/** The characters to start from, for a dialog outside the Studio as well. */
export function CharacterGrid({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  return <div className="px-pick">{CHARACTERS.map((c) => <button key={c.id} type="button" aria-pressed={value === c.id} title={c.tagline} onClick={() => onChange(c.id)}><Picture text={c.text} size={96} /><span>{c.name}</span></button>)}</div>;
}
