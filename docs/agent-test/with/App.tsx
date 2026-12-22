import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { Panda, type PandaRef } from './panda/Panda';
import './App.css';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const onReduced = (changed: () => void) => {
  reduced.addEventListener('change', changed);
  return () => reduced.removeEventListener('change', changed);
};

export default function App() {
  const panda = useRef<PandaRef>(null);
  const [asleep, setAsleep] = useState(false);
  const still = useSyncExternalStore(onReduced, () => reduced.matches);

  // Someone who prefers reduced motion gets a picture of him, awake or asleep, and no hop.
  const wave = () => { if (!still) panda.current?.fire('poke'); };
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    wave();
  };

  return (
    <main>
      <div id="panda" {...(still ? {} : { role: 'button', tabIndex: 0, 'aria-label': 'Say hello to the red panda' })} onClick={wave} onKeyDown={onKey}>
        {/* The player reads the motion preference when it mounts, so a change of it mounts him again. */}
        <Panda key={String(still)} ref={panda} className="panda-art" label="Red panda" asleep={asleep} pointer={{ follow: !asleep }} />
      </div>
      <button id="sleep" type="button" onClick={() => setAsleep((was) => !was)}>
        {asleep ? 'Wake him up' : 'Put him to sleep'}
      </button>
    </main>
  );
}
