import * as Tone from 'tone';
import { createSustainPlayer, createVibrato } from '../../audio/sustain.js';

// The flute's sound: recordings of a real flautist, played for as long as
// you blow.
//
// The recordings (scripts/make-flute-samples.mjs explains how they were
// made) are long notes with the player's own vibrato, one every three to
// five semitones from middle C up. The sustain player (audio/sustain.js,
// shared with the violin) keeps one running while you blow, loops long notes
// and moves between notes.
//
//   recording → breath volume → tone → vibrato → reverb
//   air noise ───────────────↗
//
//   breath    how hard you blow sets the volume and how bright the note is:
//             a soft flute is pure and round, a loud one edgy
//   air       the hiss of breath across the mouthpiece. Your AIR knob.
//   tone      darker or brighter overall. Your TONE knob.
//   vibrato   added on top of the player's own. Your VIBRATO knob.
//
// A flautist starts each note with the tongue ("tu"), so blowing after a
// pause starts from the recording's attack. Changing note while blowing is a
// slur: the note changes in a few milliseconds, no slide.

export const FLUTE_KNOBS = [
  { id: 'breath', label: 'Breath' },
  { id: 'air', label: 'Air' },
  { id: 'tone', label: 'Tone' },
  { id: 'vibrato', label: 'Vibrato' },
  { id: 'reverb', label: 'Reverb' },
];

export const FLUTE_PRESETS = [
  { id: 'concert', label: 'Concert', values: { breath: 5, air: 3, tone: 5, vibrato: 2, reverb: 5 } },
  { id: 'breathy', label: 'Breathy', values: { breath: 6, air: 8, tone: 3.5, vibrato: 1, reverb: 3 } },
  { id: 'cathedral', label: 'Cathedral', values: { breath: 5, air: 2, tone: 6, vibrato: 4, reverb: 9.5 } },
];

// The recorded notes, as MIDI note: name in public/sounds/flute
const RECORDINGS = {
  60: 'C4', 64: 'E4', 69: 'A4', 72: 'C5', 76: 'E5',
  81: 'A5', 84: 'C6', 88: 'E6', 93: 'A6', 96: 'C7',
};

const VOLUME = 0.35; // at full breath
const STOP_AFTER = 0.12; // seconds without breath before the note stops

export function createFluteSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  const breathVolume = add(new Tone.Gain(0));
  const brightness = add(new Tone.Filter({ type: 'lowpass', frequency: 3000, Q: 0.5, rolloff: -24 }));
  const tone = add(new Tone.Filter({ type: 'highshelf', frequency: 2500, gain: 0 }));
  const vibrato = createVibrato();
  add(vibrato.node);
  const reverb = add(new Tone.Reverb({ decay: 3, preDelay: 0.02, wet: 0.3 }));
  breathVolume.chain(brightness, tone, vibrato.node, reverb, destination);
  const keys = add(new Tone.Gain(1)).connect(tone);

  // Air: filtered noise that follows your breath
  const noise = add(new Tone.Noise('pink'));
  const noiseBand = add(new Tone.Filter({ type: 'bandpass', frequency: 4000, Q: 0.6 }));
  const airLevel = add(new Tone.Gain(0));
  noise.chain(noiseBand, airLevel, tone);
  noise.start();

  const player = createSustainPlayer({ folder: 'flute', recordings: RECORDINGS, output: breathVolume });

  const settings = { air: 3 };
  let midi = null;
  let quietSince = null;

  function setControl(id, value) {
    if (id === 'reverb') reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    else if (id === 'vibrato') vibrato.set(value * 5);
    else if (id === 'tone') tone.gain.rampTo((value - 5) * 1.8, 0.05); // -9 to +9 dB
    else if (id === 'air') settings.air = value;
    // 'breath' (how hard you must blow), 'scale' and 'octave' are used by
    // the instrument
  }

  // How hard you're blowing, 0 to 1. Called every camera frame.
  function setBreath(level) {
    const now = breathVolume.now();
    breathVolume.gain.rampTo(VOLUME * level ** 0.8, 0.03, now);
    // A soft flute is almost a pure tone; a strong breath adds its overtones
    brightness.frequency.rampTo(1200 + 8000 * level ** 2, 0.03, now);
    airLevel.gain.rampTo(level * (settings.air / 10) * 0.05, 0.03, now);
    if (!player.loaded || midi === null) return;

    if (level > 0.03) {
      quietSince = null;
      // A new breath: the tongue starts the note
      if (!player.playing) player.start(midi, null, now, 0.01);
    } else if (player.playing) {
      quietSince ??= now;
      if (now - quietSince > STOP_AFTER) {
        player.stop(now, 0.06);
        return;
      }
    }
    player.keepGoing(now);
  }

  // Stop at once (Space let go, or the mouse released)
  function release() {
    const now = breathVolume.now();
    breathVolume.gain.rampTo(0, 0.05, now);
    airLevel.gain.rampTo(0, 0.05, now);
    player.stop(now, 0.08);
    quietSince = null;
  }

  // Change note: a quick slur, not a slide
  function setNote(next) {
    if (next === midi) return;
    const previous = midi;
    midi = next;
    const now = breathVolume.now();
    vibrato.swell(now, 0.6);
    if (previous !== null) player.move(previous, next, now, 0.012, 0.04);
  }

  // Keyboard play: one note that swells and fades on its own.
  function playNote(next) {
    setNote(next);
    if (player.loaded) {
      player.playOnce(next, null, breathVolume.now(), keys, { peak: VOLUME * 0.85, rise: 0.05 });
    }
  }

  return {
    setBreath,
    release,
    setNote,
    playNote,
    setControl,
    ready: player.ready,
    dispose() {
      player.dispose(breathVolume.now());
      nodes.forEach((node) => node.dispose());
    },
  };
}
