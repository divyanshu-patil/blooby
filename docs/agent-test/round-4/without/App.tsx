import { useState } from 'react';
import Juniper from './Juniper';
import './app.css';

export default function App() {
  const [asleep, setAsleep] = useState(false);
  return (
    <main>
      <Juniper asleep={asleep} />
      <button id="sleep" type="button" onClick={() => setAsleep(!asleep)}>
        {asleep ? 'Wake Juniper' : 'Put Juniper to sleep'}
      </button>
    </main>
  );
}
