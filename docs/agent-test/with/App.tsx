import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Panda, type PandaRef } from './panda/Panda';
import './App.css';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const onCalm = (tell: () => void) => { calm.addEventListener('change', tell); return () => calm.removeEventListener('change', tell); };

export default function App() {
  const panda = useRef<PandaRef>(null);
  const held = useRef(0);
  const [asleep, setAsleep] = useState(false);
  const still = useSyncExternalStore(onCalm, () => calm.matches);

  useEffect(() => () => clearTimeout(held.current), []);

  const wave = () => {
    if (asleep) return;
    if (!still) return panda.current?.fire('poke');
    // Reduced motion: he holds the wave for a moment, nothing travels.
    clearTimeout(held.current);
    panda.current?.go('greet');
    held.current = window.setTimeout(() => panda.current?.go('rest'), 2000);
  };
  const toggleSleep = () => {
    clearTimeout(held.current);
    if (still) panda.current?.go(asleep ? 'rest' : 'sleep');
    setAsleep(!asleep);
  };

  return (
    <main>
      <div
        id="panda"
        role="button"
        tabIndex={0}
        aria-label={asleep ? 'Red panda, asleep' : 'Red panda. Press to make him wave'}
        aria-disabled={asleep}
        onClick={wave}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); wave(); } }}
      >
        <Panda key={String(still)} ref={panda} className="figure" label="Red panda" asleep={asleep} pointer={{ follow: !asleep && !still }} />
      </div>
      <button id="sleep" type="button" onClick={toggleSleep}>{asleep ? 'Wake him up' : 'Put him to sleep'}</button>
    </main>
  );
}
