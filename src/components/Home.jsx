import { useState } from 'react';
import { INSTRUMENTS } from '../data/instruments.js';
import { INSTRUMENT_ART } from './InstrumentArt.jsx';
// The LivePlay logo, in white. Its black background was turned into
// transparency (each pixel is white, as opaque as it was bright), so its
// soft edges sit on the page exactly as they did on black.
import logo from '../assets/liveplay-logo.webp';
import './Home.css';

// The home page: a headline, then the six instruments standing in a row on
// one stage floor, like a band. Point at one and a spotlight comes on while
// it plays itself; click it and it gets struck, then a ripple from where it
// makes its sound grows into its play screen (App.jsx runs that part).

export default function Home({ onPlay, onPrefetch, returnedFrom }) {
  const [hit, setHit] = useState(null);

  function play(id, button) {
    if (hit) return;
    setHit(id);
    const point = button.querySelector('.act-sound').getBoundingClientRect();
    onPlay(id, { x: point.left, y: point.top });
  }

  return (
    <div className="home">
      <header className="home-bar">
        <p className="home-note">Hand tracking runs on your device. Your video never leaves the browser.</p>
        <img className="home-logo" src={logo} alt="LivePlay" width="379" height="313" />
        <p className="home-note home-note-end">Best in Chrome or Edge, in a well-lit room</p>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <p className="hero-copy">
          Pick an instrument, hold your hands up to the webcam and play. No install, no controller.
        </p>
        <h1 id="hero-title" className="hero-title">
          <span>Play the</span> <span className="hero-indent">air.</span>
        </h1>
      </section>

      <div className="lineup-area">
        <section className="lineup" aria-label="Instruments" data-hit={hit ?? undefined}>
          {INSTRUMENTS.map((instrument, i) => {
            const { id, name, blurb } = instrument;
            const { Art, width, sound } = INSTRUMENT_ART[id];
            return (
              <button
                key={id}
                type="button"
                className="act"
                data-instrument={id}
                data-hit={hit === id || undefined}
                data-returned={returnedFrom === id || undefined}
                style={{
                  '--light': `var(--light-${id})`,
                  '--w': width,
                  '--i': i,
                  '--sx': `${(sound[0] / width) * 100}%`,
                  '--sy': `${(sound[1] / 300) * 100}%`,
                }}
                aria-label={`Play ${name}`}
                aria-describedby={`blurb-${id}`}
                onPointerEnter={() => onPrefetch(id)}
                onFocus={() => onPrefetch(id)}
                onClick={(e) => play(id, e.currentTarget)}
              >
                <span className="act-stage">
                  <span className="act-art">
                    <Art />
                    <span className="act-sound" />
                  </span>
                </span>
                <span className="act-name">{name}</span>
                <span className="act-blurb" id={`blurb-${id}`}>
                  {blurb}
                </span>
              </button>
            );
          })}
        </section>
      </div>

      <footer className="home-foot">
        <p>
          Built with MediaPipe hand and face tracking, Tone.js, and public-domain recordings of real
          instruments.
        </p>
      </footer>
    </div>
  );
}
