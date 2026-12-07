import * as Tone from 'tone';
import { TUNING } from '../guitar/chords.js';
import { findOnset, loadSamples, nearestRoot } from '../../audio/samples.js';

// The electric guitar's sound: recordings of a real electric guitar, played
// into an amp simulator.
//
// Strings: an Epiphone electric recorded "direct", straight from its pickups
// with no amp, one note every three semitones, picked softly and hard
// (scripts/make-electric-samples.mjs explains how the files were made).
// Notes in between play the nearest recording slightly faster or slower,
// which raises or lowers its pitch. A gentle strum plays the softly picked
// recordings, a hard one the hard ones, with their sharper attack.
//
// Each string plays at most one note at a time, like a real string: plucking
// it again stops the note before, and strings left out of a chord are damped.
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
//
// Because the recordings are of the guitar alone, the amp is ours to shape:
// an amp's sound recorded into the files couldn't be taken out again.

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

// The recorded notes, named as in public/sounds/electric (each comes in a
// -soft and a -hard version)
const RECORDINGS = {
  40: 'E2', 42: 'Gb2', 45: 'A2', 48: 'C3', 51: 'Eb3', 54: 'Gb3', 57: 'A3',
  60: 'C4', 63: 'Eb4', 66: 'Gb4', 69: 'A4', 72: 'C5', 75: 'Eb5', 78: 'Gb5',
};
const ROOTS = Object.keys(RECORDINGS).map(Number);
const FILES = Object.values(RECORDINGS).flatMap((name) => [`${name}-soft`, `${name}-hard`]);
// Strums at least this hard (0.35 to 1) play the hard-picked recordings
const HARD_FROM = 0.65;
// How loud a string goes into the amp at full strength. Matched to the
// synthesized strings this replaced, so the GAIN knob drives the amp just
// as hard as before (measured with Tone.Offline).
const STRING_LEVEL = 0.6;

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
  // Each string has its own filter, which opens wider the harder you strum:
  // a pick hitting hard makes a brighter sound, not just a louder one.
  const strings = TUNING.map(() => ({
    tone: add(new Tone.Filter({ type: 'lowpass', frequency: 12000, Q: 0.5 })).connect(input),
    source: null, // the note this string is playing
    pluckedAt: -Infinity,
    muted: false,
  }));

  const recordings = loadSamples('electric', FILES);
  const onsets = new Map();
  recordings.ready.then(() => {
    for (const name of FILES) onsets.set(name, findOnset(recordings.get(name)));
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

  // Stop whatever a string is playing, as a fingertip or the pick would.
  // (Each note fades out over 40 ms when stopped, so it doesn't click.)
  function damp(string, time) {
    if (!string.source) return;
    string.source.stop(time);
    string.source = null;
  }

  function pluck(string, midi, time, velocity, muted) {
    const root = nearestRoot(ROOTS, midi);
    const name = `${RECORDINGS[root]}-${velocity >= HARD_FROM ? 'hard' : 'soft'}`;
    // A real player never tunes every string perfectly: a cent or two off
    // keeps chords from sounding machine-made.
    const detune = (Math.random() - 0.5) * 4;
    const source = new Tone.ToneBufferSource({
      context: input.context, // this sound's own audio context
      url: recordings.get(name),
      playbackRate: 2 ** ((midi - root + detune / 100) / 12),
      fadeIn: 0.002,
      fadeOut: muted ? 0.06 : 0.04,
    }).connect(string.tone);
    source.onended = () => {}; // with any callback set, Tone frees the source once it ends
    string.tone.frequency.setValueAtTime(muted ? 650 : 2500 + 10000 * velocity ** 2, time);
    source.start(time, onsets.get(name) ?? 0, undefined, STRING_LEVEL * velocity ** 0.8);
    if (muted) {
      // Palm muting: the side of your hand rests on the strings by the
      // bridge, so each note is a short, dull "chug"
      source.stop(time + 0.12);
    } else {
      string.source = source;
    }
  }

  // Strum a chord. `frets` lists one fret per string (null = not played).
  // Strings sound one after another, low to high on a down strum, and the
  // faster the strum, the tighter together they are.
  function strum(frets, { direction = 'down', velocity = 0.8, muted = false } = {}) {
    if (!recordings.loaded) return;
    const start = input.now(); // this sound's own audio clock
    const gap = 0.022 - 0.014 * velocity; // seconds between strings
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    // Up strums catch the thin strings harder and the thick ones lightly
    const strength = direction === 'up' ? velocity * 0.85 : velocity;
    let step = 0;
    for (const i of order) {
      const string = strings[i];
      const fret = frets[i];
      if (fret === null) {
        // Not in this chord: the fretting hand stops it ringing.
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
    strings, // read by the drawing code to make plucked strings vibrate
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
