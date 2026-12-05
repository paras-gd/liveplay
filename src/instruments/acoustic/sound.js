import * as Tone from 'tone';
import { TUNING } from '../guitar/chords.js';

// The acoustic guitar's sound: six plucked steel strings and a wooden body.
//
// The strings are the same Karplus-Strong synths as the electric (see
// ../electric/sound.js), tuned to ring longer and brighter, like steel
// strings. Harder strums are also brighter, as on a real guitar.
//
// There's no amp. An acoustic's sound comes from its hollow body, which
// resonates at a few frequencies. We copy those with filters:
//
//   strings → air → top → boxy dip → presence → sparkle → reverb
//
//   air       the air inside the body "breathing" through the sound hole,
//             around 100 Hz: the boom. Your BODY knob.
//   top       the wooden top vibrating, around 200 Hz: warmth. Also BODY.
//   boxy dip  a cut around 500 Hz, where cheap guitars sound cardboard-like
//   presence  2.8 kHz, where the pick attack lives. Your BRIGHT knob.
//   sparkle   the shimmer of steel strings above 8 kHz. Also BRIGHT.
//   reverb    the room. Your REVERB knob.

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
  { id: 'warm', label: 'Warm', values: { body: 7.5, bright: 4, reverb: 3 } },
  { id: 'bright', label: 'Bright', values: { body: 4.5, bright: 7.5, reverb: 3 } },
  { id: 'hall', label: 'Hall', values: { body: 6, bright: 5.5, reverb: 8 } },
];

const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function createAcousticSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  // ── Body ───────────────────────────────────────────────────────────────
  const input = add(new Tone.Gain(1));
  const lowCut = add(new Tone.Filter({ type: 'highpass', frequency: 70 }));
  const air = add(new Tone.Filter({ type: 'peaking', frequency: 100, Q: 1.4, gain: 2 }));
  const top = add(new Tone.Filter({ type: 'peaking', frequency: 205, Q: 1.1, gain: 1.5 }));
  const boxy = add(new Tone.Filter({ type: 'peaking', frequency: 500, Q: 0.9, gain: -3 }));
  const presence = add(new Tone.Filter({ type: 'peaking', frequency: 2800, Q: 0.8, gain: 1 }));
  const sparkle = add(new Tone.Filter({ type: 'highshelf', frequency: 8000, gain: 0 }));
  const level = add(new Tone.Gain(1));
  const reverb = add(new Tone.Reverb({ decay: 2.8, preDelay: 0.015, wet: 0.2 }));
  input.chain(lowCut, air, top, boxy, presence, sparkle, level, reverb, destination);

  // ── Strings ────────────────────────────────────────────────────────────
  const strings = TUNING.map(() => {
    const volume = add(new Tone.Gain(0)).connect(input);
    const pluck = add(
      new Tone.PluckSynth({ attackNoise: 2, dampening: 5600, resonance: 0.992, release: 0.12 }),
    ).connect(volume);
    return { pluck, volume, pluckedAt: -Infinity, muted: false };
  });

  function setControl(id, value) {
    if (id === 'body') {
      air.gain.rampTo(2 + (value - 5) * 1.2, 0.05);
      top.gain.rampTo(1.5 + (value - 5) * 0.8, 0.05);
    } else if (id === 'bright') {
      presence.gain.rampTo(1 + (value - 5), 0.05);
      sparkle.gain.rampTo((value - 5) * 1.6, 0.05);
    } else if (id === 'reverb') {
      reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    }
    // 'capo' and 'chords' change which notes are played, not the sound:
    // the guitar code handles them before calling strum().
  }

  // Strum a chord. `frets` lists one fret per string (null = not played).
  function strum(frets, { direction = 'down', velocity = 0.8, muted = false } = {}) {
    const start = Tone.now();
    const gap = 0.026 - 0.016 * velocity; // seconds between strings: 10 to 26 ms
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    let step = 0;
    for (const i of order) {
      const string = strings[i];
      const fret = frets[i];
      if (fret === null) {
        string.pluck.triggerRelease(start);
        continue;
      }
      const time = start + step * gap;
      step++;
      // Muted: a dull, percussive "chk". Otherwise harder strums are brighter.
      string.pluck.dampening = muted ? 900 : 3800 + 2600 * velocity;
      string.volume.gain.setValueAtTime(0.3 * velocity * (direction === 'up' ? 0.85 : 1), time);
      string.pluck.triggerAttack(midiToHz(TUNING[i] + fret), time);
      if (muted) string.pluck.triggerRelease(time + 0.05);
      string.pluckedAt = performance.now() + step * gap * 1000;
      string.muted = muted;
    }
  }

  return {
    strings,
    strum,
    setControl,
    dispose() {
      nodes.forEach((node) => node.dispose());
    },
  };
}
