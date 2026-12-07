import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Home from './components/Home.jsx';
import { getInstrument } from './data/instruments.js';
import { pageTransition, prefersReducedMotion } from './transitions.js';

// The stage pulls in MediaPipe, so its code loads only when you're about to
// play: when you point at an instrument, or open one. It's kept in a plain
// variable (not React.lazy) so that it's ready before a page transition takes
// its picture of the new page; with lazy, that picture could catch an empty
// screen while the code loads.
let Stage = null;
let stageLoading = null;
function loadStage() {
  stageLoading ??= import('./components/Stage.jsx').then((module) => {
    Stage = module.default;
  });
  return stageLoading;
}

// The audio engine (Tone.js, the biggest library here) loads with the
// instrument page, not with the home page: it starts loading as soon as you
// point at (or touch) an instrument. By the time you click, it's usually
// ready, and sound is unlocked inside the click itself, which iPhones
// require. If it isn't ready yet, Chrome still allows it a moment later; if
// a browser refuses, the stage shows a "Sound is off" button.
let engine = null;
const loadAudio = () =>
  import('./audio/engine.js').then((module) => {
    engine = module;
    return module;
  });
const unlockAudio = () => (engine ? engine.unlockAudio() : loadAudio().then((m) => m.unlockAudio()));

// How long the struck instrument rings before the page changes
const HIT_MS = 280;

// Tiny hash router: "#/play/drums" opens the drum stage, anything else shows
// the home page. Using the URL means reload and the browser's back button
// both work without a routing library.
function readRoute() {
  const match = window.location.hash.match(/^#\/play\/([\w-]+)/);
  const instrument = match && getInstrument(match[1]);
  return instrument?.playable ? { view: 'stage', id: instrument.id } : { view: 'home' };
}

// Where an instrument on the home page makes its sound, in the window
function soundPointOf(id) {
  const rect = document.querySelector(`[data-instrument="${id}"] .act-sound`)?.getBoundingClientRect();
  return rect ? { x: rect.left, y: rect.top } : null;
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [, setStageReady] = useState(Boolean(Stage));
  const routeRef = useRef(route);
  const lastPlayed = useRef(null);
  const homeScroll = useRef(0);

  // Change page, with a transition from (or back into) the instrument
  const show = useCallback((next, origin) => {
    const previous = routeRef.current;
    if (previous.view === next.view && previous.id === next.id) return;
    routeRef.current = next;
    const opening = next.view === 'stage';
    if (opening) {
      homeScroll.current = window.scrollY;
      lastPlayed.current = next.id;
    }
    pageTransition(
      () => {
        flushSync(() => setRoute(next));
        if (!opening) window.scrollTo(0, homeScroll.current);
      },
      {
        direction: opening ? 'open' : 'back',
        origin: opening ? origin : () => soundPointOf(previous.id),
      },
    );
  }, []);

  // The browser's back and forward buttons
  useEffect(() => {
    const sync = () => {
      const next = readRoute();
      if (next.view === 'stage') loadStage().then(() => show(next));
      else show(next);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [show]);

  // Opened straight from a link to an instrument
  useEffect(() => {
    if (route.view === 'stage' && !Stage) loadStage().then(() => setStageReady(true));
  }, [route]);

  const prefetch = useCallback((id) => {
    loadStage();
    loadAudio();
    getInstrument(id)?.load();
  }, []);

  const openInstrument = useCallback(
    (id, origin) => {
      // Browsers only allow sound to start after a click or key press,
      // so we unlock audio here, on the click.
      unlockAudio();
      const ring = new Promise((resolve) => setTimeout(resolve, prefersReducedMotion() ? 0 : HIT_MS));
      Promise.all([loadStage(), ring]).then(() => {
        window.history.pushState({ fromHome: true }, '', `#/play/${id}`);
        show({ view: 'stage', id }, origin);
      });
    },
    [show],
  );

  const backToHome = useCallback(() => {
    // Came from the home page: step back in history, so the back and forward
    // buttons keep making sense (the hashchange listener does the rest)
    if (window.history.state?.fromHome) {
      window.history.back();
    } else {
      window.history.pushState(null, '', '#/');
      show({ view: 'home' });
    }
  }, [show]);

  if (route.view === 'stage') {
    return Stage ? <Stage key={route.id} instrumentId={route.id} onExit={backToHome} /> : null;
  }
  return <Home onPlay={openInstrument} onPrefetch={prefetch} returnedFrom={lastPlayed.current} />;
}
