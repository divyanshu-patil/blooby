import { useRef, useState } from 'react';
import { Juniper, type JuniperRef } from './Juniper';
import './app.css';

// Juniper is drawn and animated in juniper.bloobypuppet. After changing it, export again:
//   npx blooby export src/juniper.bloobypuppet --format react -o src/
export default function App() {
  const juniper = useRef<JuniperRef>(null);
  const [asleep, setAsleep] = useState(false);
  const greet = () => juniper.current?.fire('poke');

  return (
    <main className="stage">
      <div
        id="juniper"
        className="juniper"
        role="button"
        tabIndex={0}
        aria-label={asleep ? 'Juniper the dragon, asleep' : 'Say hello to Juniper the dragon'}
        aria-disabled={asleep}
        onClick={greet}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) greet();
        }}
      >
        <Juniper
          ref={juniper}
          className="juniper-art"
          mood={asleep ? 'asleep' : 'awake'}
          pointer={{ follow: !asleep, touch: false }}
        />
      </div>
      <button id="sleep" className="sleep" type="button" onClick={() => setAsleep(!asleep)}>
        {asleep ? 'Wake her up' : 'Put her to sleep'}
      </button>
    </main>
  );
}
