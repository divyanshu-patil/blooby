import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { activeTimeline, compOf, type Project } from '@blooby/studio/engine';

const n = (v: number) => String(Math.round(v * 100) / 100);
const value = (v: unknown) => (typeof v === 'number' ? n(v) : typeof v === 'string' ? (v.length > 24 ? `${v.slice(0, 21)}…` : v) : v && typeof v === 'object' && 'r' in v
  ? `#${['r', 'g', 'b'].map((c) => Math.round((v as Record<string, number>)[c]).toString(16).padStart(2, '0')).join('')}` : JSON.stringify(v));

/** The project as an agent wants to read it: every id it needs for the next call, one line each. */
export function describeProject(p: Project): { summary: string; text: string } {
  const tl = activeTimeline(p), c = compOf(p);
  const layers = Object.values(p.rig.nodes).sort((a, b) => b.zIndex - a.zIndex).map((l) => {
    const o = l.surface.flatOffset;
    const where = l.surface.mapped ? `yaw ${n(l.surface.yaw)} pitch ${n(l.surface.pitch)}${l.eye ? ` distance ${n(l.eye.distanceFromCenter)}` : ''}` : `x ${n(o?.x ?? 0)} y ${n(o?.y ?? 0)}`;
    return `  ${l.id}${l.name !== l.id ? ` “${l.name}”` : ''} ${l.kind}${l.parentId ? ` on ${l.parentId}` : ''}, ${where}, ${n(l.size.x)}×${n(l.size.y)}, ${value(l.color)}${l.visible ? '' : ', hidden'}`;
  });
  let at = 0;
  const clips = tl.blocks.map((b) => { const start = at; at += b.durationMs; return `  ${b.name} (${b.id}) ${Math.round(start)}–${Math.round(at)}ms`; });
  const tracks = tl.tracks.map((t) => {
    const keys = t.keyframes.slice(0, 10).map((k) => `${Math.round(k.time)}:${value(k.value)}`).join(' ');
    return `  ${t.nodeId} ${t.property}  ${keys}${t.keyframes.length > 10 ? ` … ${t.keyframes.length} keys` : ''}`;
  });
  const machine = p.stateMachine, name = (id: string) => p.timelines.find((t) => t.id === id)?.name ?? 'any state';
  const rules = (machine?.transitions ?? []).map((t) => `  ${name(t.from)} → ${name(t.to)} when ${t.conditions.map((x) => `${x.input} ${x.operator} ${x.value}`).join(` ${t.logic ?? 'AND'} `)}`);
  const block = (title: string, rows: string[], most = 60) => (rows.length ? `${title}\n${rows.slice(0, most).join('\n')}\n${rows.length > most ? `  … and ${rows.length - most} more (blooby call <file> timeline_get)\n` : ''}` : '');
  return {
    summary: `${p.name} · ${c.width}×${c.height} · ${p.fps}fps`,
    text: [
      block('States (* is the one shown below)', p.timelines.map((t) => `  ${t.id === tl.id ? '*' : ' '} ${t.name} ${Math.round(t.timelineDurationMs)}ms${t.loop ? ' loop' : ''}`)),
      block('Layers, front to back', layers),
      block('Clips', clips),
      block('Keyframes, ms:value', tracks),
      block('Motion', [...tl.modifiers.map((m) => `  ${m.kind} on ${m.nodeId}`), ...(tl.emitters ?? []).map((e) => `  particles ${e.name}`)]),
      block('Inputs', (machine?.inputs ?? []).map((i) => `  ${i.name} ${i.type}${i.type === 'Event' ? '' : ` = ${i.value}`}`)),
      block('Rules', rules),
    ].join(''),
  };
}

// ---------------------------------------------------------------------------
// into the app

const camel = (s: string) => s.replace(/\.script$/, '').replace(/[-_ ]+(\w)/g, (_, c: string) => c.toUpperCase());
/** The nearest package.json above a file, if there is one. */
export function appOf(file: string): { dir: string; deps: Record<string, string> } | null {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const path = join(dir, 'package.json');
    if (existsSync(path)) {
      try { const p = JSON.parse(readFileSync(path, 'utf8')); return { dir, deps: { ...p.devDependencies, ...p.dependencies } }; } catch { return null; }
    }
    if (dir === dirname(dir)) return null;
  }
}

/** What is left to do in the app after an export: the packages it lacks, and the lines that show it. */
/** An export is the last thing an agent does here, so it is where it is reminded. */
const DOCS_NATIVE = 'https://blooby-editor.vercel.app/docs/native';
const REMIND = 'did anything fail, or need a way round? blooby report "<the problem>" --goal "…" --description "…"';
export const nextSteps = (format: string, file: string, info: Record<string, unknown> = {}) => [...steps(format, file, info), ...(process.env.BLOOBY_NO_REPORTS ? [] : [REMIND])];

/** what an app sets, fires and hears: said here, so the generated file need not be opened */
const apiLine = (i: Record<string, unknown>) => { const inputs = Object.entries((i.inputs ?? {}) as Record<string, string>).map(([k, v]) => `${k} (${v})`), fire = (i.triggers ?? []) as string[], states = (i.states ?? []) as string[]; return `inputs: ${inputs.join(', ') || 'none'} · triggers: ${fire.join(', ') || 'none'} · states: ${states.join(', ') || 'none'} · its box is ${i.canvas}`; };

function steps(format: string, file: string, info: Record<string, unknown> = {}): string[] {
  const app = appOf(file), native = !!app?.deps['react-native'], react = native || !!app?.deps.react;
  const install = (...names: string[]) => {
    const lacks = names.filter((x) => !app?.deps[x]);
    return lacks.length ? [`install in the app: ${app?.deps.expo ? 'npx expo install' : 'npm install'} ${lacks.join(' ')}`] : [];
  };
  const src = `./${relative(app?.dir ?? process.cwd(), file)}`.replaceAll('\\', '/');
  const name = src.split('/').at(-1)!.replace(/\.\w+$/, '');
  const own = /export const (\w+) = forwardRef/.exec(existsSync(file) && /^puppet:react/.test(format) ? readFileSync(file, 'utf8') : '')?.[1] ?? name;
  switch (format) {
    case 'puppet:react-native': return [apiLine(info), ...install('react-native-svg', 'react-native-reanimated'), `import { ${own} } from '${src.replace(/\.tsx$/, '')}'   (path from the app root); <${own} size={240} />`, `inputs are props; ref.current.fire('<trigger>'); pointer={false} ignores the finger; off screen pass playing={false}. Do not read the file, it is long and generated`];
    case 'puppet:react': return [apiLine(info), `import { ${own} } from '${src.replace(/\.tsx$/, '')}'   (path from the app root); <${own} style={{ width: 240 }} />`, `inputs are props; ref.current.fire('<trigger>'); pointer={false} ignores the mouse; reduced motion and resting off screen are handled. Do not read the file, it is long and generated`];
    case 'puppet:web': return [apiLine(info), ...(native ? ['this file is for web pages. In React Native use --format blooby instead'] : react ? [`in a component: call it in an effect with the element of a ref, and m.stop() in the cleanup. Do not call the component's file ${name[0].toUpperCase()}${name.slice(1)}: on a Mac an import of it finds ${name}.js`] : []), `import mascot from '${src}'; const m = mascot(element, { onState: (name) => {} }); m.set('<input>', value); m.set('<trigger>'); m.go('<state>'); m.pointer(false); m.state; m.pause(); m.seek(ms); m.play(); m.stop()`];
    case 'puppet:script': return [apiLine(info), `<script src="${src}"></script> then const m = ${camel(name)}(element); the same calls as --format web. It works from a page opened from disk`];
    case 'puppet:blooby': {
      const nitro = !!app?.deps['nitro-ui-renderer'], fire = (info.triggers as string[] | undefined)?.[0];
      return [
        apiLine(info), ...install('blooby-native'),
        nitro ? 'app.json: "bundler": { "plugins": ["blooby-native/nitro-ui-bundler"] }' : "metro.config.js: config.resolver.assetExts.push('blooby')",
        `import { Blooby } from 'blooby-native'; <Blooby ref={it} source={${nitro ? camel(name) : `require('${src}')`}} inputs={{ … }} onState={(name) => {}} style={{ width: 240, height: 240 }} />   (${nitro ? `import ${camel(name)} from '${src}', ` : ''}path from the app root)`,
        `it.current.set('${fire ?? '<input>'}'${fire ? '' : ', value'}); it.current.go('<state>'); also loop, speed, segment, progress, play(), pause(), seek(ms), onComplete: ${DOCS_NATIVE}`,
      ];
    }
    case 'puppet:html': return ['open it in a browser: it is the whole thing in one file'];
    case 'lottie': return native
      ? [...install('lottie-react-native'), `<LottieView source={require('${src}')} autoPlay loop style={{ width: 200, height: 200 }} />   (path from the app root)`]
      : [...install('lottie-web'), "lottie.loadAnimation({ container, path: '<url of the file>', loop: true, autoplay: true })"];
    case 'dotlottie': return native
      ? [...install('@lottiefiles/dotlottie-react-native'), "metro.config.js: config.resolver.assetExts.push('lottie')", `<DotLottie source={require('${src}')} autoplay stateMachineId="${info.stateMachineId}" />; change state by setting an input, never play()`]
      : [
        ...install(react ? '@lottiefiles/dotlottie-react' : '@lottiefiles/dotlottie-web'),
        react ? `<DotLottieReact src="<url of the file>" autoplay stateMachineId="${info.stateMachineId}" dotLottieRefCallback={setPlayer} />` : `const player = new DotLottie({ canvas, src: '<url of the file>', autoplay: true, stateMachineId: '${info.stateMachineId}' })`,
        "change state by setting an input, never play(): player.stateMachineSetNumericInput('<input>', 1)",
      ];
    case 'react-native': return [...install('@lottiefiles/dotlottie-react-native'), "metro.config.js: config.resolver.assetExts.push('lottie')", 'README.md beside the component has a usage example; set inputs, never play()'];
    case 'live': return [
      ...(native ? install('react-native-svg', 'react-native-reanimated') : []),
      `import { Mascot } from '${src.replace(/\.tsx$/, '')}'   (path from the app root); then <Mascot mood="…" yaw={0} pitch={0} openness={1} size={200} />`,
      native ? 'to follow a finger, pass yaw and pitch as shared values set in a gesture handler: nothing re-renders' : 'to follow a pointer, set yaw and pitch from its distance to the middle of the mascot',
    ];
    default: return [];
  }
}
