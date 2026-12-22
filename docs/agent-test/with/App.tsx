import { useRef, useState } from 'react';
import { Panda, type PandaRef } from './panda/Panda';
import './app.css';

export default function App() {
  const panda = useRef<PandaRef>(null);
  const [asleep, setAsleep] = useState(false);

  // A click wakes him if he sleeps; otherwise he hops and waves.
  const greet = () => (asleep ? setAsleep(false) : panda.current?.fire('poke'));

  return (
    <main className="stage">
      <div
        id="panda"
        className="panda"
        role="button"
        tabIndex={0}
        aria-label={asleep ? 'Red panda, asleep. Wake him' : 'Red panda. Say hello'}
        onClick={greet}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) greet();
        }}
      >
        <Panda ref={panda} mood={asleep ? 'asleep' : 'awake'} pointer={!asleep} className="panda-art" />
      </div>
      <button id="sleep" type="button" onClick={() => setAsleep(!asleep)}>
        {asleep ? 'Wake him up' : 'Put him to sleep'}
      </button>
    </main>
  );
}
