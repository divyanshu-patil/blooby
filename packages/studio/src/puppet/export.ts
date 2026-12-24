import { toBinary } from './binary';
import { compile } from './compile';
import type { Puppet } from './doc';
import type { Doc } from './runtime';
import playerSource from './player.js?raw';
import runtimeSource from './runtime.js?raw';

/** The puppet as something an app can own: its document, the runtime beside it, and nothing to install on the web. */

export interface PuppetFile { filename: string; text: string; warnings: string[] }

/** The runtime's own text, without its comments and indents: what goes into someone's app. */
const lean = (js: string) => js.replace(/^import .*$/gm, '').replace(/^\s*\/\*\*[\s\S]*?\*\/\s*$/gm, '').replace(/^\s*\/\/.*$/gm, '').replace(/^export /gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n').trim();
/** the runtime and the web player, for a page that loads its puppet itself */
export const PLAYER = `${lean(runtimeSource)}\n${lean(playerSource)}`;
const word = (name: string) => name.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map((w) => w[0]?.toUpperCase() + w.slice(1)).join('').replace(/^\d/, 'M$&') || 'Mascot';
const slug = (name: string) => name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'mascot';

/** inputs nobody sets: the player does */
const OWN = /^(blink|hover|press)$/;
/** its inputs, as the props of a component */
const props = (d: Doc, pad: string) => {
  const xy = new Set(d.in.filter((i) => i.n.endsWith('.x')).map((i) => i.n.slice(0, -2)));
  return [
    ...d.in.filter((i) => !/\.[xy]$/.test(i.n) && i.t !== 't' && !OWN.test(i.n)).map((i) => `${pad}${JSON.stringify(i.n)}?: ${i.t === 'c' ? i.o!.map((x) => JSON.stringify(x)).join(' | ') : i.t === 'b' ? 'boolean' : 'number'};${i.t === 'n' ? `   // ${i.a} to ${i.b}` : ''}`),
    ...[...xy].map((n) => `${pad}${n}?: [number, number];   // each -1 to 1${n === 'look' ? '; the eyes follow the pointer when this is not given' : n === 'turn' ? ': the whole thing turned like a card' : ''}`),
  ].join('\n');
};
const union = (list: string[]) => list.map((x) => JSON.stringify(x)).join(' | ') || 'never';
const triggers = (d: Doc) => d.in.filter((i) => i.t === 't').map((i) => i.n);
const states = (d: Doc) => [...new Set(d.layers.flatMap((l) => l.states.map((s) => s.n)))];
const names = (d: Doc) => d.in.map((i) => i.n.replace(/\.[xy]$/, '')).filter((n, i, all) => all.indexOf(n) === i && !OWN.test(n));
const about = (d: Doc) => `${d.n.replace(/[*\/\n]/g, '')}, made with Blooby. Edit its .bloobypuppet file and export it again; do not edit this one.`;

/** One ES module, no dependencies: `import mascot from './mascot.js'; const m = mascot(element); m.set('poke')` */
export function toWeb(p: Puppet): PuppetFile {
  const d = compile(p);
  return {
    filename: `${slug(p.name)}.js`, warnings: [],
    text: `/** ${about(d)}
 *   import mascot from './${slug(p.name)}.js';
 *   const m = mascot(document.querySelector('#here'));
 *   ${triggers(d)[0] ? `m.set('${triggers(d)[0]}')` : `m.set('${names(d).find((n) => n !== 'look' && n !== 'turn') ?? 'look'}', …)`}      inputs: ${names(d).join(', ')}
 *   m.go('${states(d)[0] ?? 'state'}')      states: ${states(d).join(', ') || 'none'}      m.state is the one it is in
 *   m.pause()   m.play()   m.seek(1200, '${states(d)[0] ?? 'state'}')      exactly that moment of a state, always the same picture
 *   m.pointer(false)      takes no notice of the mouse; or some of { follow, touch, sensitivity, amount, smooth, near }
 */
${PLAYER}
export const doc = ${JSON.stringify(d)};
export default (element, options) => mount(element, doc, options);
`,
  };
}

/** For iOS and Android: the character as one small file, drawn by the GPU and alive, for packages/native to play */
export const toBlooby = async (p: Puppet): Promise<{ filename: string; bytes: Uint8Array<ArrayBuffer>; warnings: string[] }> => ({ filename: `${slug(p.name)}.blooby`, bytes: await toBinary(compile(p)), warnings: [] });

/** The same as a plain script, for a page opened from disk or one without modules: `<script src="miso.script.js"></script>`, then `miso(element)`. */
export function toScript(p: Puppet): PuppetFile {
  const file = `${slug(p.name)}.script.js`, name = word(p.name).replace(/^./, (c) => c.toLowerCase());
  const js = toWeb(p).text.replace(/^\/\*\*[\s\S]*?\*\/\n/, (a) => a.replace(/import .*;/, `<script src="${file}"></script>   it works from disk too`).replace(/= mascot\(/, `= ${name}(`)).replace(/^export const/m, 'const').replace(/^export default/m, `window[${JSON.stringify(name)}] =`);
  return { filename: file, warnings: [], text: js.replace(/^(\/\*\*[\s\S]*?\*\/\n)([\s\S]*)$/, '$1(() => {\n$2})();\n') };
}

/** The same, as a page that opens by itself, with a button for everything it can do. */
export function toPage(p: Puppet): PuppetFile {
  const js = toWeb(p).text.replace(/<\/script/gi, '<\\/script').replace(/^export (const|default)/gm, (_, k: string) => (k === 'const' ? 'const' : 'const mascot ='));
  return {
    filename: `${slug(p.name)}.html`, warnings: [],
    text: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${p.name.replace(/[<&]/g, '')}</title>
<style>body{margin:0;min-height:100vh;display:grid;grid-template-rows:1fr auto;font:15px system-ui;background:${p.bg && /^#[\da-f]+$/i.test(p.bg) ? p.bg : '#f6f1ea'}}#m{width:min(90vw,70vh);place-self:center}nav{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:16px}button,label{font:inherit;padding:8px 14px;border:0;border-radius:20px;background:#0001}</style>
<div id="m"></div><nav></nav><script type="module">
${js}
const m = mascot(document.querySelector('#m')), nav = document.querySelector('nav');
const button = (text, f) => { const b = document.createElement('button'); b.textContent = text; b.onclick = f; nav.append(b); };
for (const i of doc.in) { if (/^(look|turn)\\./.test(i.n) || /^(blink|hover|press)$/.test(i.n)) continue;
  if (i.t === 't') button(i.n, () => m.set(i.n));
  else if (i.t === 'c') for (const x of i.o) button(i.n + ': ' + x, () => m.set(i.n, x));
  else if (i.t === 'b') { let on = !!i.v; button(i.n, () => m.set(i.n, on = !on)); }
  else { const l = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'range', min: i.a, max: i.b, step: (i.b - i.a) / 200, value: i.v }); r.oninput = () => m.set(i.n, +r.value); l.append(i.n + ' ', r); nav.append(l); } }
</script>
`,
  };
}

/** A React component: props are its inputs, a ref fires its triggers. */
export function toReact(p: Puppet): PuppetFile {
  const d = compile(p), name = word(p.name);
  return {
    filename: `${name}.tsx`, warnings: [],
    text: `// @ts-nocheck — generated: the parts below the component are plain JavaScript. The props are typed.
/** ${about(d)} */
import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';

export interface ${name}Props {
${props(d, '  ')}
  /** where it starts */
  state?: ${union(states(d))};
  /** How it minds the mouse or a finger. false: not at all. Default: as it was made */
  pointer?: boolean | { /** looks at it */ follow?: boolean; /** taps and drags */ touch?: boolean; /** 2 looks round at half the distance */ sensitivity?: number; /** how far it looks, 0 to 1 */ amount?: number; /** 0 at once, 1 lazily */ smooth?: number; /** only this near, in its own widths */ near?: number };
  /** other colours for its palette */
  colors?: Partial<Record<${union(Object.keys(d.names))}, string>>;
  onState?(state: string, layer: string): void;
  onEvent?(name: string): void;
  onTap?(part: string): void;
  label?: string; className?: string; style?: CSSProperties;
}
export interface ${name}Ref {
  /** fires a trigger */
  fire(trigger: ${union(triggers(d))}): void;
  go(state: ${union(states(d))}): void;
}

export const ${name} = forwardRef<${name}Ref, ${name}Props>(function ${name}({ state, pointer, colors, onState, onEvent, onTap, label, className, style, ...inputs }, ref) {
  const box = useRef(null), it = useRef(null), said = useRef({}), minding = () => (inputs.look ? { ...(typeof pointer === 'object' ? pointer : pointer === false ? { touch: false } : {}), follow: false } : pointer);
  said.current = { onState, onEvent, onTap };
  useEffect(() => {
    const m = it.current = mount(box.current, doc, { state, label, pointer: minding(), inputs: Object.fromEntries(Object.entries(inputs).filter(([, v]) => v !== undefined)), onState: (...a) => said.current.onState?.(...a), onEvent: (...a) => said.current.onEvent?.(...a), onTap: (...a) => said.current.onTap?.(...a) });
    return () => m.stop();
  }, []);
  const now = JSON.stringify(inputs), paint = JSON.stringify(colors ?? {}), mind = JSON.stringify(minding() ?? null);
  useEffect(() => { const how = JSON.parse(mind); if (how !== null) it.current?.pointer(how); }, [mind]);
  useEffect(() => { for (const [k, v] of Object.entries(JSON.parse(now))) it.current?.set(k, v); }, [now]);
  useEffect(() => { for (const [k, v] of Object.entries(JSON.parse(paint))) it.current?.color(k, v); }, [paint]);
  useImperativeHandle(ref, () => ({ fire: (t) => it.current?.set(t), go: (s) => it.current?.go(s) }), []);
  return <div ref={box} className={className} style={{ aspectRatio: '${d.w} / ${d.h}', ...style }} />;
});

${PLAYER}
const doc = ${JSON.stringify(d)};
`,
  };
}

const mix = (a: number[], b: number[], f: (x: number, y: number) => number) => `#${[0, 1, 2].map((i) => Math.round(255 * Math.min(1, Math.max(0, a[i] + (f(a[i], b[i]) - a[i]) * b[3]))).toString(16).padStart(2, '0')).join('')}`;
const BLEND: Record<string, (a: number, b: number) => number> = {
  multiply: (a, b) => a * b, screen: (a, b) => a + b - a * b, darken: Math.min, lighten: Math.max, overlay: (a, b) => (a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b)), 'hard-light': (a, b) => (b < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b)), difference: (a, b) => Math.abs(a - b), exclusion: (a, b) => a + b - 2 * a * b,
};
const channels = (c: string) => { const h = c.length < 6 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1); return [0, 2, 4, 6].map((i) => (h.length > i ? parseInt(h.slice(i, i + 2), 16) / 255 : 1)); };

/** Where nothing can blend, a plain colour over a plain colour is worked out here; the rest is drawn as it is, and named. */
export function unblended(d: Doc): { doc: Doc; warnings: string[] } {
  const doc = structuredClone(d), left: string[] = [];
  for (const q of doc.parts) {
    if (!q.blend) continue;
    let on = q.mask ?? q.p;
    while (on >= 0 && !doc.parts[on].f) on = doc.parts[on].p;
    const under = on >= 0 ? doc.cols[doc.parts[on].f![0]] : undefined, over = q.f && doc.cols[q.f[0]], f = BLEND[q.blend];
    if (f && typeof under === 'string' && typeof over === 'string') { doc.cols.push(mix(channels(under), channels(over), f)); q.f = [doc.cols.length - 1, ...q.f!.slice(1)]; } else left.push(`${q.id} (${q.blend})`);
    delete q.blend;
  }
  return { doc, warnings: left.length ? [`Drawn without their blend, which this format cannot do: ${left.join(', ')}.`] : [] };
}

/** A React Native component: react-native-svg draws it, Reanimated runs it on the UI thread, React renders once. */
export function toReactNative(p: Puppet): PuppetFile {
  const { doc: d, warnings } = unblended(compile(p)), name = word(p.name);
  const gradients = d.cols.some((c) => typeof c !== 'string' && c.s);
  return {
    filename: `${name}.tsx`, warnings,
    text: `// @ts-nocheck — generated: the parts below the component are plain JavaScript. The props are typed.
/** ${about(d)}
 *  Needs react-native-svg and react-native-reanimated. */
import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { runOnJS, runOnUI, useAnimatedProps, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path${gradients ? ', LinearGradient, RadialGradient, Stop' : ''} } from 'react-native-svg';

export interface ${name}Props {
${props(d, '  ')}
  size?: number;
  /** where it starts */
  state?: ${union(states(d))};
  /** false: it does not move by itself, and stops costing anything once still */
  playing?: boolean;
  /** How it minds the finger. false: not at all. Default: as it was made */
  pointer?: boolean | { /** looks at it */ follow?: boolean; /** taps and drags */ touch?: boolean; /** 2 looks round at half the distance */ sensitivity?: number; /** how far it looks, 0 to 1 */ amount?: number; /** 0 at once, 1 lazily */ smooth?: number; /** only this near, in its own widths */ near?: number };
  onState?(state: string, layer: string): void;
  onEvent?(name: string): void;
  onTap?(part: string): void;
  label?: string; style?: StyleProp<ViewStyle>;
}
export interface ${name}Ref {
  /** fires a trigger */
  fire(trigger: ${union(triggers(d))}): void;
  go(state: ${union(states(d))}): void;
  /** sets an input without rendering: from a gesture, call it as often as you like */
  set(input: ${union(names(d))}, value: number | boolean | string | [number, number]): void;
}

export const ${name} = forwardRef<${name}Ref, ${name}Props>(function ${name}({ size = 200, state, playing = true, pointer: minds, onState, onEvent, onTap, label = ${JSON.stringify(d.n)}, style, ...inputs }, ref) {
  const still = useReducedMotion(), first = useMemo(() => { const st = start(doc, { state, inputs: given(inputs) }); if (still) settle(doc, st); return st; }, []);
  const live = useSharedValue(null), frame = useSharedValue({ d: first.d, m: first.m, o: first.o, a: first.a, f: first.f, l: first.l, k: first.k, c: cutsOf(doc, first), b: borders(doc, first), t: turns(doc, first) }), [tree, setTree] = useState(first.tree);
  const said = useRef({}), k = ${d.w} / size;
  said.current = { onState, onEvent, onTap };
  const report = (events) => { for (const [kind, a, b] of events) kind === 'state' ? said.current.onState?.(b, a) : kind === 'tap' ? said.current.onTap?.(a) : said.current.onEvent?.(a); };
  const begin = useMemo(() => ({ state, inputs: given(inputs) }), []);
  const alive = () => { 'worklet'; if (!live.value) live.value = start(doc, begin); return live.value; };
  const show = (st) => {
    'worklet';
    if (st.events.length) { runOnJS(report)(st.events); st.events = []; }
    if (doc.zs && st.shown !== st.zkey) { st.shown = st.zkey; runOnJS(setTree)(st.tree); }
    frame.value = { d: st.d, m: st.m, o: st.o, a: st.a, f: st.f, l: st.l, k: st.k, c: cutsOf(doc, st), b: borders(doc, st), t: turns(doc, st) };
  };
  useFrameCallback((t) => { const st = alive(); tick(doc, st, Math.min(50, t.timeSincePreviousFrame ?? 16)); show(st); }, playing && !still);
  // less motion was asked for: it is shown where each thing ends, and not on the way there
  const rest = () => { 'worklet'; if (still) { settle(doc, alive()); show(live.value); } };
  useEffect(() => { if (still) report(first.events); }, []);
  const mind = JSON.stringify(minds ?? null);
  useEffect(() => { const how = JSON.parse(mind); if (how !== null) runOnUI((h) => { 'worklet'; pointer(doc, alive(), h); rest(); })(how); }, [mind]);
  const put = (name, value) => runOnUI((n, v) => { 'worklet'; set(doc, alive(), n, v); rest(); })(name, value);
  const now = JSON.stringify(given(inputs));
  const told = useRef(now);   // what it began with it knows already
  useEffect(() => { if (told.current === now) return; told.current = now; for (const [n, v] of Object.entries(JSON.parse(now))) put(n, v); }, [now]);
  useImperativeHandle(ref, () => ({ fire: (t) => put(t, true), set: put, go: (s) => runOnUI((n) => { 'worklet'; go(doc, alive(), n); rest(); })(s) }), []);
  const finger = (e, how) => runOnUI((x, y, w) => {
    'worklet';
    const st = live.value;
    if (!st) return;
    if (w !== 1) { const on = w === 0 && st.ptr.touch && hit(doc, st, x, y, 'id') >= 0; set(doc, st, 'hover', on); set(doc, st, 'press', on); }
    if (w === 2) { st.drag = null; if (st.ptr.follow) set(doc, st, 'look', [0, 0]); rest(); return; }
    if (w === 0 && st.ptr.touch) {
      const g = hit(doc, st, x, y, 'grab'), t = hit(doc, st, x, y, 'tap');
      if (g >= 0) { st.drag = { p: g, x: 0, y: 0 }; st.held = [x, y]; }
      if (t >= 0) { set(doc, st, doc.parts[t].tap, true); st.events.push(['tap', doc.parts[t].id]); }
    } else if (st.drag) { st.drag = { p: st.drag.p, x: x - st.held[0], y: y - st.held[1] }; rest(); return; }
    point(doc, st, x - doc.w / 2, y - doc.h / 2, doc.w, doc.w * 0.7); rest();
  })(e.nativeEvent.locationX * k, e.nativeEvent.locationY * k, how);
  const hands = minds !== false ? { onStartShouldSetResponder: () => true, onResponderGrant: (e) => finger(e, 0), onResponderMove: (e) => finger(e, 1), onResponderRelease: (e) => finger(e, 2), onResponderTerminate: (e) => finger(e, 2) } : {};
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[{ width: size, height: (size * ${d.h}) / ${d.w} }, style]} {...hands}>
      <View pointerEvents="none"><Drawing frame={frame} first={first} size={size} tree={tree} /></View>
    </View>
  );
});

const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const AnimatedPath = Animated.createAnimatedComponent(Path), AnimatedG = Animated.createAnimatedComponent(G);
/** how much there is of each border, and of what each part is turning into */
const borders = (doc, st) => { 'worklet'; return st.P.map((P) => P[11]); };
const turns = (doc, st) => { 'worklet'; return doc.parts.map((q, i) => (q.ov ? q.ov.map((_, k) => turned(doc, st, i, k)) : null)); };
const Outline = memo(function Outline({ i, frame, first, halo, by, over }) {
  const q = doc.parts[i], moves = !!(q.v || q.hose), late = over !== undefined, to = late ? doc.cols[(q.ov[over][1] ? q.l : q.f)[q.ov[over][0]]] : null, col = late ? (typeof to === 'string' ? to : \`url(#\${(q.ov[over][1] ? q.l : q.f)[q.ov[over][0]]})\`) : null, fills = !late && !halo && q.f && q.f.length > 1, lines = !late && !halo && q.l && q.l.length > 1, dashes = !late && !halo && (q.dash || q.trim);
  const animatedProps = useAnimatedProps(() => {
    const f = frame.value, out = { matrix: f.m[i] };
    if (halo) { out.opacity = f.b[by] < 0.01 ? 0 : f.a[i]; out.strokeWidth = (q.lw || 0) + halo[0] * 2 * f.b[by]; }
    if (late) out.opacity = f.t[i][over];
    if (moves) out.d = f.d[i];
    if (fills) out.fill = f.f[i];
    if (lines) out.stroke = f.l[i];
    if (dashes) { out.strokeDasharray = f.k[i] ? f.k[i][0] : [9999, 0]; out.strokeDashoffset = f.k[i] ? f.k[i][1] : 0; }
    return out;
  });
  const width = (q.lw || 0) + (halo ? halo[0] * 2 : 0);
  if (late) return <AnimatedPath animatedProps={animatedProps} d={first.d[i]} transform={first.m[i]} fill={q.ov[over][1] ? 'none' : col} stroke={q.ov[over][1] ? col : undefined} strokeWidth={q.ov[over][1] ? q.lw : 0} strokeLinecap={q.cap || 'round'} strokeLinejoin="round" />;
  return <AnimatedPath animatedProps={animatedProps} d={first.d[i]} transform={first.m[i]} fill={halo ? (q.f ? halo[1] : 'none') : first.f[i] || 'none'} stroke={width ? (halo ? halo[1] : first.l[i]) : undefined} strokeWidth={width} opacity={halo ? first.a[i] : undefined} strokeLinecap={q.cap || 'round'} strokeLinejoin="round" />;
});
const cutsOf = (doc, st) => { 'worklet'; return doc.cuts.map((i) => outside(doc, st, i)); };
const Cut = memo(function Cut({ i, frame, first }) {
  const n = doc.cuts.indexOf(i), animatedProps = useAnimatedProps(() => ({ d: frame.value.c[n] }));
  return <AnimatedPath animatedProps={animatedProps} d={outside(doc, first, i)} clipRule="evenodd" />;
});
const drawn = (q) => q.d !== undefined || q.v || q.hose;
const under = (n, top) => (doc.parts[n[0]].mask >= 0 && !top ? [] : [...n[1].flatMap((x) => under(x)), ...(drawn(doc.parts[n[0]]) ? [n[0]] : []), ...n[2].flatMap((x) => under(x))]);
const Part = memo(function Part({ n, frame, first }) {
  const i = n[0], q = doc.parts[i], same = { frame, first };
  const animatedProps = useAnimatedProps(() => ({ opacity: frame.value.o[i] }));
  const halo = q.st && under(n, true);
  const inside = (<>
    {halo && q.st[2] ? <G opacity={parseInt(q.st[2].length > 7 ? q.st[2].slice(7) : (q.st[2][4] || 'f') + (q.st[2][4] || 'f'), 16) / 255} y={q.st[0] * 0.55}>{halo.map((j) => <Outline key={j} i={j} by={i} halo={[q.st[0] + 1, q.st[2].length > 7 ? q.st[2].slice(0, 7) : q.st[2].slice(0, 4)]} {...same} />)}</G> : null}
    {halo ? halo.map((j) => <Outline key={j} i={j} by={i} halo={q.st} {...same} />) : null}
    {n[1].map((x) => <Part key={x[0]} n={x} {...same} />)}
    {drawn(q) && (q.f || q.l) ? <Outline key="own" i={i} {...same} /> : null}
    {(q.ov || []).map((_, k) => <Outline key={\`o\${k}\`} i={i} over={k} {...same} />)}
    {n[2].map((x) => <Part key={x[0]} n={x} {...same} />)}
  </>);
  return <AnimatedG animatedProps={animatedProps} opacity={first.o[i]} clipPath={q.mask >= 0 ? \`url(#m\${q.mask})\` : undefined}>{q.cut >= 0 ? <G clipPath={\`url(#c\${q.cut})\`}>{inside}</G> : inside}</AnimatedG>;
});
const Drawing = memo(function Drawing({ frame, first, size, tree }) {
  return (
    <Svg width={size} height={(size * doc.h) / doc.w} viewBox={\`0 0 \${doc.w} \${doc.h}\`}>
      <Defs>
${gradients ? `        {doc.cols.map((c, i) => (typeof c === 'string' || c.none ? null : c.a === undefined
          ? <RadialGradient key={i} id={String(i)}>{c.s.map((s, j) => <Stop key={j} offset={j / Math.max(1, c.s.length - 1)} stopColor={s} />)}</RadialGradient>
          : <LinearGradient key={i} id={String(i)} x1={0.5 - Math.sin((c.a * Math.PI) / 180) / 2} y1={0.5 + Math.cos((c.a * Math.PI) / 180) / 2} x2={0.5 + Math.sin((c.a * Math.PI) / 180) / 2} y2={0.5 - Math.cos((c.a * Math.PI) / 180) / 2}>{c.s.map((s, j) => <Stop key={j} offset={j / Math.max(1, c.s.length - 1)} stopColor={s} />)}</LinearGradient>))}
` : ''}        {doc.masks.map((i) => <ClipPath key={i} id={\`m\${i}\`}><Outline i={i} frame={frame} first={first} /></ClipPath>)}
        {doc.cuts.map((i) => <ClipPath key={i} id={\`c\${i}\`}><Cut i={i} frame={frame} first={first} /></ClipPath>)}
      </Defs>
      {tree.map((n) => <Part key={n[0]} n={n} frame={frame} first={first} />)}
    </Svg>
  );
});

const doc = ${JSON.stringify(d)};
${lean(runtimeSource.slice(0, runtimeSource.indexOf('const num = ')))}
`,
  };
}
