import * as Tone from 'tone';
import { TUNING } from '../guitar/chords.js';
import { findOnset, loadSamples, nearestRoot } from '../../audio/samples.js';

// The acoustic guitar's sound: recordings of a real steel-string guitar.
//
// A synthesized string (like the electric's) can't fool your ear here: an
// acoustic's sound is mostly its wooden body, and that is very hard to fake.
// So we play recordings of a real one, a Martin HD28, one note every three
// semitones (scripts/make-guitar-samples.mjs explains how the files were
// made). Notes in between play the nearest recording slightly faster or
// slower, which raises or lowers its pitch.
//
// Each string plays at most one note at a time, like a real string: plucking
// it again stops the note before, and strings left out of a chord are damped.
//
//   strings → body → bright → reverb
//
//   body     boosts or cuts the low boom (110 Hz) and warmth (230 Hz) of the
//            hollow body. Your BODY knob.
//   bright   boosts or cuts the pick attack and string shimmer above 2.5 kHz.
//            Your BRIGHT knob.
//   reverb   the room. Your REVERB knob.
//
// Strum harder and it's louder and brighter, as on a real guitar: each
// string has its own filter that opens wider the faster you strum.

export const ACOUSTIC_KNOBS = [
  { id: 'body', label: 'Body' },
  { id: 'bright', label: 'Bright' },
  { id: 'reverb', label: 'Reverb' },
  {
    id: 'capo',
    label: 'Capo',
    min: 0,
    max: 7,
    step: 1,
    format: (fret) => (fret === 0 ? 'Off' : `Fret ${fret}`),
  },
];

export const ACOUSTIC_PRESETS = [
  { id: 'warm', label: 'Warm', values: { body: 7.5, bright: 3.5, reverb: 3 } },
  { id: 'bright', label: 'Bright', values: { body: 4, bright: 8, reverb: 3 } },
  { id: 'hall', label: 'Hall', values: { body: 6, bright: 5.5, reverb: 8.5 } },
];

// The recorded notes, named as in public/sounds/acoustic
const RECORDINGS = {
  40: 'E2', 43: 'G2', 46: 'Bb2', 49: 'Db3', 52: 'E3', 55: 'G3', 58: 'Bb3',
  61: 'Db4', 64: 'E4', 68: 'Ab4', 71: 'B4', 74: 'D5', 77: 'F5',
};
const ROOTS = Object.keys(RECORDINGS).map(Number);

export function createAcousticSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  // ── Body and room ──────────────────────────────────────────────────────
  const input = add(new Tone.Gain(1));
  const lowCut = add(new Tone.Filter({ type: 'highpass', frequency: 60 }));
  const boom = add(new Tone.Filter({ type: 'peaking', frequency: 110, Q: 1.1, gain: 0 }));
  const warmth = add(new Tone.Filter({ type: 'peaking', frequency: 230, Q: 1, gain: 0 }));
  const attack = add(new Tone.Filter({ type: 'highshelf', frequency: 2500, gain: 0 }));
  const shimmer = add(new Tone.Filter({ type: 'highshelf', frequency: 9000, gain: 0 }));
  const reverb = add(new Tone.Reverb({ decay: 2.6, preDelay: 0.02, wet: 0.2 }));
  input.chain(lowCut, boom, warmth, attack, shimmer, reverb, destination);

  // ── Strings ────────────────────────────────────────────────────────────
  const strings = TUNING.map(() => ({
    tone: add(new Tone.Filter({ type: 'lowpass', frequency: 12000, Q: 0.5 })).connect(input),
    source: null, // the note this string is playing
    pluckedAt: -Infinity,
    muted: false,
  }));

  const recordings = loadSamples('acoustic', Object.values(RECORDINGS));
  const onsets = new Map();
  recordings.ready.then(() => {
    for (const name of Object.values(RECORDINGS)) onsets.set(name, findOnset(recordings.get(name)));
  });

  function setControl(id, value) {
    if (id === 'body') {
      boom.gain.rampTo((value - 5) * 1.3, 0.05); // -6.5 to +6.5 dB
      warmth.gain.rampTo((value - 5) * 0.8, 0.05);
    } else if (id === 'bright') {
      attack.gain.rampTo((value - 5) * 1.8, 0.05); // -9 to +9 dB
      shimmer.gain.rampTo((value - 5) * 1.2, 0.05);
    } else if (id === 'reverb') {
      reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    }
    // 'capo' and 'chords' change which notes are played, not the sound:
    // the guitar code handles them before calling strum().
  }

  // Stop whatever a string is playing, as a fingertip or the pick would.
  // (Each note fades out over 40 ms when stopped, so it doesn't click.)
  function damp(string, time) {
    if (!string.source) return;
    string.source.stop(time);
    string.source = null;
  }

  function pluck(string, midi, time, velocity, muted) {
    const root = nearestRoot(ROOTS, midi);
    const name = RECORDINGS[root];
    // A real player never tunes every string perfectly: a cent or three off
    // keeps chords from sounding machine-made.
    const detune = (Math.random() - 0.5) * 5;
    const source = new Tone.ToneBufferSource({
      context: input.context, // this sound's own audio context
      url: recordings.get(name),
      playbackRate: 2 ** ((midi - root + detune / 100) / 12),
      fadeIn: 0.002,
      fadeOut: muted ? 0.05 : 0.04,
    }).connect(string.tone);
    source.onended = () => {}; // with any callback set, Tone frees the source once it ends
    string.tone.frequency.setValueAtTime(muted ? 700 : 1800 + 14000 * velocity ** 2, time);
    source.start(time, onsets.get(name) ?? 0, undefined, muted ? 0.3 * velocity : 0.4 * velocity ** 0.9);
    if (muted) {
      // A palm-muted string: a short, dull "chk"
      source.stop(time + 0.04);
    } else {
      string.source = source;
    }
  }

  // Strum a chord. `frets` lists one fret per string (null = not played).
  function strum(frets, { direction = 'down', velocity = 0.8, muted = false } = {}) {
    if (!recordings.loaded) return;
    const start = input.now(); // this sound's own audio clock
    const gap = 0.026 - 0.016 * velocity; // seconds between strings: 10 to 26 ms
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    // Up strums catch the thin strings harder and the thick ones lightly
    const strength = direction === 'up' ? velocity * 0.85 : velocity;
    let step = 0;
    for (const i of order) {
      const string = strings[i];
      const fret = frets[i];
      if (fret === null) {
        damp(string, start);
        continue;
      }
      const time = start + step * gap;
      step++;
      damp(string, time);
      pluck(string, TUNING[i] + fret, time, strength, muted);
      string.pluckedAt = performance.now() + step * gap * 1000;
      string.muted = muted;
    }
  }

  return {
    strings,
    strum,
    setControl,
    ready: recordings.ready,
    dispose() {
      for (const string of strings) damp(string, input.now());
      nodes.forEach((node) => node.dispose());
      recordings.ready.then(() => recordings.dispose(), () => {});
    },
  };
}
