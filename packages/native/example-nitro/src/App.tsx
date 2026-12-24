import { useEffect, useRef, useState, type ReactNode } from 'react';
import { List as Rows, ListDataSource, ScrollView, ScrollViewContent, TapGestureRecognizer, Text, View, type ListRenderers } from 'nitro-ui-renderer';
import { Blooby, type BloobyInfo, type BloobyProps, type BloobyRef, type InputValue } from 'blooby-native';
import { CHARACTERS, NAMES } from './characters';

function Chip({ on = false, press, children }: { on?: boolean; press: () => void; children: string }) {
  const [tap] = useState(() => new TapGestureRecognizer());
  useEffect(() => { tap.onTap = press; }, [tap, press]);
  return (
    <View layout={{ height: 44, justifyContent: 'center', paddingHorizontal: 14, marginRight: 8 }} style={{ cornerRadius: 22, background: on ? '#fbbf79' : '#f1e6dc' }} gestureRecognizers={[tap]}>
      <Text color="#2d1f12" fontSize={15}>{children}</Text>
    </View>
  );
}
const Row = ({ title, children }: { title: string; children: ReactNode }) => (
  <View layout={{ marginBottom: 12 }}>
    <Text color="#6b5b4e" fontSize={12} layout={{ marginLeft: 16, marginBottom: 6 }}>{title}</Text>
    <ScrollView showsHorizontalScrollIndicator={false} layout={{ flex: 0, height: 44, flexDirection: 'row' }}><ScrollViewContent layout={{ flexDirection: 'row', paddingLeft: 16 }}>{children}</ScrollViewContent></ScrollView>
  </View>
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
    <ScrollView><ScrollViewContent layout={{ paddingBottom: 48 }}>
      <Blooby
        ref={it} layout={{ width: 300, height: 300, alignSelf: 'center' }} source={CHARACTERS[name]!} inputs={inputs} speed={speed} playing={playing} {...how}
        onLoad={(i) => { setInfo(i); setState(i.states[0]?.name ?? ''); hear(`load ${i.name}`); }} onError={(e) => hear(`error ${e.code}: ${e.message}`)}
        onState={(n, l) => { if (l === 'main') setState(n); hear(`state ${n}`); }} onEvent={(e) => hear(`event ${e}`)} onTap={(p) => hear(`tap ${p}`)} onComplete={(n) => hear(`complete ${n}`)}
        onLoop={(n, k) => hear(`loop ${n} ${k}`)} onInterrupt={(n) => hear(`interrupt ${n}`)} onPlay={() => hear('play')} onPause={() => hear('pause')} onStop={() => hear('stop')}
        onProgress={where === undefined ? undefined : (at) => setWhere(at.progress)}
      />
      <Text color="#6b5b4e" fontSize={12} layout={{ height: 68, marginHorizontal: 16, marginVertical: 12 }}>{heard.join('\n')}</Text>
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
    </ScrollViewContent></ScrollView>
  );
}

/** Many at once */
function Crowd() {
  const [n, setN] = useState(10);
  const side = n === 1 ? 300 : n === 10 ? 112 : 68;
  return (
    <View layout={{ flex: 1 }}>
      <Row title="How many">{[1, 10, 30].map((x) => <Chip key={x} on={x === n} press={() => setN(x)}>{String(x)}</Chip>)}</Row>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>{Array.from({ length: n }, (_, k) => <Blooby key={`${n}-${k}`} source={CHARACTERS[NAMES[k % NAMES.length]!]!} layout={{ width: side, height: side }} />)}</View>
    </View>
  );
}

/** Coming and going in a list, whose cells are used again */
type Items = { row: number };
const renderers: ListRenderers<Items> = {
  row: ({ item }) => {
    const name = NAMES[item.data % NAMES.length]!;
    return (
      <View layout={{ height: 96, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
        <Blooby source={CHARACTERS[name]!} layout={{ width: 88, height: 88, marginRight: 16 }} /><Text color="#2d1f12" fontSize={15}>{`${item.data + 1}. ${name}`}</Text>
      </View>
    );
  },
};
function List() {
  const [data] = useState(() => {
    const all = new ListDataSource<Items>({ isContentEqualByType: { row: (a, b) => a.data === b.data } });
    all.replaceData(Array.from({ length: 300 }, (_, k) => ({ type: 'row', key: String(k), data: k })));
    return all;
  });
  return <Rows dataSource={data} renderers={renderers} layout={{ flex: 1 }} />;
}

const TABS = { One, Crowd, List };
export function App() {
  const [tab, setTab] = useState<keyof typeof TABS>('One');
  const Tab = TABS[tab];
  return (
    <View layout={{ flex: 1, paddingTop: 64 }} style={{ background: '#fff8f3' }}>
      <View layout={{ flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8 }}>{(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => <Chip key={t} on={t === tab} press={() => setTab(t)}>{t}</Chip>)}</View>
      <Tab />
    </View>
  );
}
