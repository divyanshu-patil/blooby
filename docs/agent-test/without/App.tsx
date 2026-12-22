import { useState } from 'react';
import { Panda } from './panda/Panda';
import './app.css';

export default function App() {
  const [asleep, setAsleep] = useState(false);
  return (
    <main>
      <Panda asleep={asleep} onWake={() => setAsleep(false)} />
      <button id="sleep" type="button" onClick={() => setAsleep((a) => !a)}>
        {asleep ? 'Wake him up' : 'Put him to sleep'}
      </button>
    </main>
  );
}
