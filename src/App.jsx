import { lazy, Suspense, useEffect, useState } from 'react';
import Pedalboard from './components/Pedalboard.jsx';
import { getInstrument } from './data/instruments.js';
import { unlockAudio } from './audio/engine.js';

// The stage pulls in MediaPipe, so load its code only when you open an
// instrument. The board appears faster.
const Stage = lazy(() => import('./components/Stage.jsx'));

// Tiny hash router: "#/play/drums" opens the drum stage, anything else shows
// the pedalboard. Using the URL means reload and the browser's back button
// both work without a routing library.
function readRoute() {
  const match = window.location.hash.match(/^#\/play\/([\w-]+)/);
  const instrument = match && getInstrument(match[1]);
  return instrument?.playable ? { view: 'stage', id: instrument.id } : { view: 'board' };
}

export default function App() {
  const [route, setRoute] = useState(readRoute);

  useEffect(() => {
    const sync = () => setRoute(readRoute());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const openInstrument = (id) => {
    // Browsers only allow sound to start inside a click or key press,
    // so we unlock audio here, while we are still inside the click.
    unlockAudio();
    window.location.hash = `#/play/${id}`;
  };

  const backToBoard = () => {
    window.location.hash = '#/';
  };

  if (route.view === 'stage') {
    return (
      <Suspense fallback={null}>
        <Stage key={route.id} instrumentId={route.id} onExit={backToBoard} />
      </Suspense>
    );
  }
  return <Pedalboard onPick={openInstrument} />;
}
