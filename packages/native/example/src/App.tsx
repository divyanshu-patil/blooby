import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Blooby, type BloobyInfo, type BloobyProps, type BloobyRef, type InputValue } from 'blooby-native';
import { CHARACTERS, NAMES } from './characters';

const Chip = ({ on = false, press, children }: { on?: boolean; press: () => void; children: ReactNode }) => (
  <Pressable onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.on]}><Text style={s.text}>{children}</Text></Pressable>
);
const Row = ({ title, children }: { title: string; children: ReactNode }) => (
  <View><Text style={s.title}>{title}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>{children}</ScrollView></View>
);

/** One, with everything there is to ask of it */
function One() {
  const it = useRef<BloobyRef>(null);
  const [name, setName] = useState('buddy');
  const [info, setInfo] = useState<BloobyInfo>();
  const [state, setState] = useState('');
  const [inputs, setInputs] = useState<Record<string, InputValue>>({});
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [how, setHow] = useState<Pick<BloobyProps, 'loop' | 'mode' | 'segment' | 'mix'>>({});
  const [where, setWhere] = useState<number>();
  const [heard, setHeard] = useState<string[]>([]);
  const hear = (x: string) => setHeard((l) => [x, ...l].slice(0, 4));
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Blooby
        ref={it} testID="character" style={s.one} source={CHARACTERS[name]} inputs={inputs} speed={speed} playing={playing} {...how}
        onLoad={(i) => { setInfo(i); setState(i.states[0]?.name ?? ''); hear(`load ${i.name}`); }} onError={(e) => hear(`error ${e.code}: ${e.message}`)}
        onState={(n, l) => { if (l === 'main') setState(n); hear(`state ${n}`); }} onEvent={(e) => hear(`event ${e}`)} onTap={(p) => hear(`tap ${p}`)} onComplete={(n) => hear(`complete ${n}`)}
        onLoop={(n, k) => hear(`loop ${n} ${k}`)} onInterrupt={(n) => hear(`interrupt ${n}`)} onPlay={() => hear('play')} onPause={() => hear('pause')} onStop={() => hear('stop')}
        onProgress={where === undefined ? undefined : (at) => setWhere(at.progress)}
      />
      <Text testID="heard" style={s.heard}>{heard.join('\n')}</Text>
      <Row title="Character">{NAMES.map((n) => <Chip key={n} on={n === name} press={() => { setInputs({}); setName(n); }}>{n}</Chip>)}</Row>
      <Row title="State">{info?.states.map((x) => <Chip key={x.layer + x.name} on={x.name === state} press={() => it.current?.go(x.name)}>{x.name}</Chip>)}</Row>
      <Row title="Inputs">{info?.inputs.map((i) =>
        i.type === 'trigger' ? <Chip key={i.name} press={() => it.current?.set(i.name)}>{`${i.name}!`}</Chip>
        : i.type === 'boolean' ? <Chip key={i.name} on={!!inputs[i.name]} press={() => setInputs((v) => ({ ...v, [i.name]: !v[i.name] }))}>{i.name}</Chip>
        : i.type === 'choice' ? i.options.map((o) => <Chip key={i.name + o} on={inputs[i.name] === o} press={() => setInputs((v) => ({ ...v, [i.name]: o }))}>{`${i.name}: ${o}`}</Chip>)
        : i.name.includes('.') ? null : [i.min, (i.min + i.max) / 2, i.max].map((n) => <Chip key={`${i.name}${n}`} on={inputs[i.name] === n} press={() => setInputs((v) => ({ ...v, [i.name]: n }))}>{`${i.name} ${n}`}</Chip>))}</Row>
      <Row title="Time">
        <Chip on={playing} press={() => setPlaying((p) => !p)}>{playing ? 'playing' : 'held'}</Chip>
        {[0.25, 1, 2].map((n) => <Chip key={n} on={speed === n} press={() => setSpeed(n)}>{`${n}×`}</Chip>)}
        {[0, 0.5, 1].map((n) => <Chip key={`at${n}`} press={() => it.current?.progress(n, state)}>{`at ${n * 100}%`}</Chip>)}
        <Chip press={() => it.current?.stop()}>stop</Chip><Chip press={() => it.current?.play()}>play</Chip>
      </Row>
      <Row title="Rounds">
        {([undefined, true, false, 3] as const).map((loop) => <Chip key={String(loop)} on={how.loop === loop} press={() => setHow((h) => ({ ...h, loop }))}>{loop === undefined ? 'as made' : loop === true ? 'on and on' : loop ? `${loop} times` : 'once'}</Chip>)}
      </Row>
      <Row title="Way">
        {(['forward', 'reverse', 'bounce', 'reverse-bounce'] as const).map((mode) => <Chip key={mode} on={(how.mode ?? 'forward') === mode} press={() => setHow((h) => ({ ...h, mode }))}>{mode}</Chip>)}
      </Row>
      <Row title="Part, mix and where it is">
        {([undefined, [0, 400], [400, 900]] as const).map((segment) => <Chip key={String(segment)} on={String(how.segment) === String(segment)} press={() => setHow((h) => ({ ...h, segment }))}>{segment ? `${segment[0]}–${segment[1]} ms` : 'all of it'}</Chip>)}
        {([undefined, 0, 1500] as const).map((mix) => <Chip key={`mix${mix}`} on={how.mix === mix} press={() => setHow((h) => ({ ...h, mix }))}>{mix === undefined ? 'mix as made' : `mix ${mix}`}</Chip>)}
        <Chip on={where !== undefined} press={() => setWhere((w) => (w === undefined ? 0 : undefined))}>{where === undefined ? 'follow' : `${Math.round(where * 100)}%`}</Chip>
      </Row>
    </ScrollView>
  );
}

/** Many at once */
function Crowd() {
  const [n, setN] = useState(10);
  const side = n === 1 ? 300 : n === 10 ? 112 : 68;
  return (
    <View style={s.page}>
      <Row title="How many">{[1, 10, 30].map((x) => <Chip key={x} on={x === n} press={() => setN(x)}>{x}</Chip>)}</Row>
      <View style={s.crowd}>{Array.from({ length: n }, (_, k) => <Blooby key={`${n}-${k}`} source={CHARACTERS[NAMES[k % NAMES.length]]} style={{ width: side, height: side }} />)}</View>
    </View>
  );
}

/** Coming and going in a list */
const List = () => (
  <FlatList data={Array.from({ length: 300 }, (_, k) => k)} keyExtractor={String} getItemLayout={(_, index) => ({ length: 96, offset: 96 * index, index })}
    renderItem={({ item }) => <View style={s.item}><Blooby source={CHARACTERS[NAMES[item % NAMES.length]]} style={s.small} /><Text style={s.text}>{`${item + 1}. ${NAMES[item % NAMES.length]}`}</Text></View>} />
);

const TABS = { One, Crowd, List };
export default function App() {
  const [tab, setTab] = useState<keyof typeof TABS>('One');
  const Tab = TABS[tab];
  return (
    <View style={s.app}>
      <StatusBar barStyle="dark-content" />
      <View style={s.tabs}>{(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => <Chip key={t} on={t === tab} press={() => setTab(t)}>{t}</Chip>)}</View>
      <Tab />
    </View>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#fff8f3', paddingTop: 64 },
  page: { gap: 12, paddingBottom: 48 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  one: { width: 300, height: 300, alignSelf: 'center' },
  heard: { height: 68, paddingHorizontal: 16, color: '#6b5b4e', fontSize: 12, lineHeight: 17 },
  title: { paddingHorizontal: 16, paddingBottom: 6, color: '#6b5b4e', fontSize: 12 },
  row: { gap: 8, paddingHorizontal: 16 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#f1e6dc' },
  on: { backgroundColor: '#fbbf79' },
  text: { color: '#2d1f12', fontSize: 15 },
  crowd: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  item: { height: 96, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  small: { width: 88, height: 88 },
});
