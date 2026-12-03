import { INSTRUMENTS } from '../data/instruments.js';
import Pedal from './Pedal.jsx';
import './Pedalboard.css';

export default function Pedalboard({ onPick }) {
  return (
    <div className="board-page">
      <header className="masthead">
        <span className="wordmark">LivePlay</span>
        <p className="masthead-note">
          Hand tracking runs on your device. Your video never leaves the browser.
        </p>
      </header>

      <section className="intro">
        <h1 className="intro-title">Play the air.</h1>
        <p className="intro-copy">
          Pick an instrument from the board, hold your hands up to the webcam, and play. No
          install, no controller.
        </p>
      </section>

      <section className="board" aria-label="Instruments">
        <div className="board-surface">
          {INSTRUMENTS.map((instrument) => (
            <Pedal key={instrument.id} instrument={instrument} onPick={onPick} />
          ))}
        </div>
      </section>

      <p className="board-foot">
        Works best in Chrome or Edge on a laptop, in a well-lit room with your hands in view.
      </p>
    </div>
  );
}
