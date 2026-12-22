import { useState } from 'react';
import { Panda } from './panda/Panda';
import './App.css';

export default function App() {
  const [asleep, setAsleep] = useState(false);
  return (
    <main>
      <Panda asleep={asleep} />
      <button id="sleep" type="button" onClick={() => setAsleep(!asleep)}>{asleep ? 'Wake him up' : 'Put him to sleep'}</button>
    </main>
  );
}
