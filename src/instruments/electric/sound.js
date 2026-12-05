import * as Tone from 'tone';
import { TUNING } from '../guitar/chords.js';

// The electric guitar's sound: six plucked strings into an amp simulator.
//
// Strings: Tone's PluckSynth is the Karplus-Strong algorithm. A short burst of
// noise circulates in a delay line as long as one cycle of the note; a
// low-pass filter in the loop softens it a little each time round. That's
// what a real string does: bright at the pick, mellowing as it rings.
//
// Amp: the same stages as a real guitar amp, in the same order.
//
//   strings → tighten → preamp → drive (waveshaper) → tone stack → cabinet → reverb
//
//   tighten     removes deep bass before the drive, so distortion stays tight
//   preamp      boosts the quiet string signal up to where the drive can bite
//   drive       squashes the wave's peaks. A little rounds it off (warm); a
//               lot turns it almost square (metal). Your GAIN knob.
//   tone stack  BASS, MID and TREBLE: boosts or cuts three bands after the drive
//   cabinet     a speaker can't reproduce very high frequencies; cutting them
//               turns harsh fizz into the familiar amp sound
//   reverb      the room. Your REVERB knob.

export const AMP_KNOBS = [
  { id: 'gain', label: 'Gain' },
  { id: 'bass', label: 'Bass' },
  { id: 'mid', label: 'Mid' },
  { id: 'treble', label: 'Treble' },
  { id: 'reverb', label: 'Reverb' },
];

export const AMP_PRESETS = [
  { id: 'clean', label: 'Clean', values: { gain: 1, bass: 5, mid: 5, treble: 6, reverb: 4, chords: 'open' } },
  { id: 'crunch', label: 'Crunch', values: { gain: 5, bass: 6, mid: 6.5, treble: 6, reverb: 3, chords: 'open' } },
  { id: 'metal', label: 'Metal', values: { gain: 9.5, bass: 7, mid: 3, treble: 7, reverb: 2, chords: 'power' } },
];

const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Soft clipping curve. `drive` sets how hard the wave is squashed; the small
// offset makes it lopsided like a valve, which adds warmer even harmonics.
// It's scaled so the output never goes past ±1, at any drive.
function clipCurve(drive) {
  const bias = 0.15;
  const shape = (x) => Math.tanh(drive * x + bias) - Math.tanh(bias);
  const peak = Math.max(Math.abs(shape(1)), Math.abs(shape(-1)));
  return (x) => shape(x) / peak;
}

export function createGuitarSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  // ── Amp ────────────────────────────────────────────────────────────────
  const input = add(new Tone.Gain(1));
  const tighten = add(new Tone.Filter({ type: 'highpass', frequency: 90, rolloff: -12 }));
  // A guitar pickup's signal is much quieter than what an amp's drive stage
  // can squash, so the amp boosts it first (a "preamp").
  const preamp = add(new Tone.Gain(6));
  const clipper = add(new Tone.WaveShaper(clipCurve(1), 4096));
  clipper.oversample = '4x'; // avoids harsh aliasing when the wave is squashed hard
  const toneStack = add(new Tone.EQ3({ lowFrequency: 250, highFrequency: 2200 }));
  const cabinetLow = add(new Tone.Filter({ type: 'highpass', frequency: 75 })); // also removes the DC offset from clipping
  const cabinetHigh = add(new Tone.Filter({ type: 'lowpass', frequency: 4800, Q: 0.9, rolloff: -24 }));
  const level = add(new Tone.Gain(1));
  const reverb = add(new Tone.Reverb({ decay: 2.4, preDelay: 0.02, wet: 0.2 }));
  input.chain(tighten, preamp, clipper, toneStack, cabinetLow, cabinetHigh, level, reverb, destination);

  // ── Strings ────────────────────────────────────────────────────────────
  const strings = TUNING.map(() => {
    const volume = add(new Tone.Gain(0)).connect(input);
    const pluck = add(
      new Tone.PluckSynth({ attackNoise: 1.4, dampening: 4200, resonance: 0.985, release: 0.08 }),
    ).connect(volume);
    return { pluck, volume, pluckedAt: -Infinity, muted: false };
  });

  const values = {};
  function setControl(id, value) {
    values[id] = value;
    const knob = (name) => values[name] ?? 5;
    if (id === 'gain') {
      const drive = 0.7 * 1.5 ** value; // 0.7 (clean) to about 40 (metal)
      clipper.setMap(clipCurve(drive));
      // Squashed waves are louder (measured: about 0.85 dB per step of the
      // knob); turn the output down to match, so Gain changes the tone and
      // the sustain rather than the volume.
      level.gain.rampTo(0.48 * 10 ** (-(0.85 * value) / 20), 0.05);
      // More gain also means a tighter low end, like a metal player's amp.
      tighten.frequency.rampTo(90 + value * 12, 0.05);
    } else if (id === 'bass') toneStack.low.rampTo((knob('bass') - 5) * 2.6, 0.05);
    else if (id === 'mid') toneStack.mid.rampTo((knob('mid') - 5) * 2.6, 0.05);
    else if (id === 'treble') toneStack.high.rampTo((knob('treble') - 5) * 2.6, 0.05);
    else if (id === 'reverb') reverb.wet.rampTo((value / 10) * 0.55, 0.05);
  }

  // Strum a chord. `frets` lists one fret per string (null = not played).
  // Strings sound one after another, low to high on a down strum, and the
  // faster the strum, the tighter together they are.
  function strum(frets, { direction = 'down', velocity = 0.8, muted = false } = {}) {
    const start = input.now(); // this sound's own audio clock
    const gap = 0.022 - 0.014 * velocity; // seconds between strings
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    let step = 0;
    for (const i of order) {
      const string = strings[i];
      const fret = frets[i];
      if (fret === null) {
        // Not in this chord: the fretting hand stops it ringing.
        string.pluck.triggerRelease(start);
        continue;
      }
      const time = start + step * gap;
      step++;
      // Palm muting: a duller, much shorter note.
      string.pluck.dampening = muted ? 1100 : 4200;
      string.volume.gain.setValueAtTime(0.36 * velocity * (direction === 'up' ? 0.85 : 1), time);
      string.pluck.triggerAttack(midiToHz(TUNING[i] + fret), time);
      if (muted) string.pluck.triggerRelease(time + 0.09);
      string.pluckedAt = performance.now() + step * gap * 1000;
      string.muted = muted;
    }
  }

  return {
    strings, // read by the drawing code to make plucked strings vibrate
    strum,
    setControl,
    dispose() {
      nodes.forEach((node) => node.dispose());
    },
  };
}
