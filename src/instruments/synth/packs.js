// The synth's sounds ("packs") and scales.
//
// Ported from Neo Theremin by Santiago Alonso (MIT licence, included in
// NEO-THEREMIN-LICENSE.txt): https://github.com/madebysan/neo-theremin
//
// Every pack is the same small recipe with different settings: two
// oscillators (basic wave shapes) playing the same note, the second one
// detuned and mixed in quieter, through one filter.
//
//   osc1, osc2   wave shapes: sine (pure), triangle (soft), square (hollow,
//                like old video games), sawtooth (bright and buzzy)
//   osc2Detune   how far the second oscillator is tuned away, in cents
//                (100 = a semitone, 1200 = an octave). A few cents makes
//                the two beat against each other: a thick, moving sound.
//   osc2Gain     how loud the second oscillator is
//   filter       lowpass keeps the lows (darker), bandpass only a band
//                around its frequency (nasal, vocal); Q is how sharp the
//                filter's edge is (high Q rings, like the "acid" sound)

export const SYNTH_PACKS = {
  // Original
  ethereal: { label: 'Ethereal', osc1: 'sine', osc2: 'triangle', osc2Detune: 7, osc2Gain: 0.3, filterFreq: 2000, filterQ: 1, filterType: 'lowpass' },
  analog: { label: 'Analog', osc1: 'sawtooth', osc2: 'sawtooth', osc2Detune: -12, osc2Gain: 0.25, filterFreq: 1200, filterQ: 3, filterType: 'lowpass' },
  digital: { label: 'Digital', osc1: 'square', osc2: 'square', osc2Detune: 0, osc2Gain: 0, filterFreq: 3000, filterQ: 0.5, filterType: 'lowpass' },
  warm: { label: 'Warm', osc1: 'triangle', osc2: 'sine', osc2Detune: 5, osc2Gain: 0.4, filterFreq: 1500, filterQ: 0.7, filterType: 'lowpass' },
  harsh: { label: 'Harsh', osc1: 'sawtooth', osc2: 'square', osc2Detune: -5, osc2Gain: 0.35, filterFreq: 4000, filterQ: 2, filterType: 'lowpass' },
  glass: { label: 'Glass', osc1: 'sine', osc2: 'triangle', osc2Detune: 1200, osc2Gain: 0.25, filterFreq: 3000, filterQ: 2, filterType: 'bandpass' },
  // Melodic
  choir: { label: 'Choir', osc1: 'sawtooth', osc2: 'sawtooth', osc2Detune: 3, osc2Gain: 0.5, filterFreq: 900, filterQ: 5, filterType: 'bandpass' },
  strings: { label: 'Strings', osc1: 'sawtooth', osc2: 'sawtooth', osc2Detune: 8, osc2Gain: 0.45, filterFreq: 1800, filterQ: 0.8, filterType: 'lowpass' },
  flute: { label: 'Flute', osc1: 'sine', osc2: 'sine', osc2Detune: 1200, osc2Gain: 0.08, filterFreq: 2500, filterQ: 0.5, filterType: 'lowpass' },
  organ: { label: 'Organ', osc1: 'sine', osc2: 'sine', osc2Detune: 1200, osc2Gain: 0.35, filterFreq: 4000, filterQ: 0.3, filterType: 'lowpass' },
  cello: { label: 'Cello', osc1: 'sawtooth', osc2: 'triangle', osc2Detune: -1200, osc2Gain: 0.3, filterFreq: 800, filterQ: 1.5, filterType: 'lowpass' },
  // Bass and low
  bass: { label: 'Bass', osc1: 'sawtooth', osc2: 'sine', osc2Detune: -1200, osc2Gain: 0.5, filterFreq: 600, filterQ: 4, filterType: 'lowpass' },
  subbass: { label: 'Sub bass', osc1: 'sine', osc2: 'sine', osc2Detune: -1200, osc2Gain: 0.6, filterFreq: 300, filterQ: 1, filterType: 'lowpass' },
  // Electronic
  chiptune: { label: '8-bit', osc1: 'square', osc2: 'square', osc2Detune: 1200, osc2Gain: 0.2, filterFreq: 6000, filterQ: 0.3, filterType: 'lowpass' },
  lead: { label: 'Lead', osc1: 'sawtooth', osc2: 'square', osc2Detune: 7, osc2Gain: 0.3, filterFreq: 2500, filterQ: 4, filterType: 'lowpass' },
  pad: { label: 'Pad', osc1: 'triangle', osc2: 'triangle', osc2Detune: 15, osc2Gain: 0.5, filterFreq: 1200, filterQ: 0.5, filterType: 'lowpass' },
  acid: { label: 'Acid', osc1: 'sawtooth', osc2: 'sawtooth', osc2Detune: 0, osc2Gain: 0, filterFreq: 800, filterQ: 12, filterType: 'lowpass' },
  wobble: { label: 'Wobble', osc1: 'sawtooth', osc2: 'square', osc2Detune: -1200, osc2Gain: 0.4, filterFreq: 600, filterQ: 8, filterType: 'lowpass' },
  // Experimental
  scifi: { label: 'Sci-fi', osc1: 'sawtooth', osc2: 'square', osc2Detune: 500, osc2Gain: 0.3, filterFreq: 3500, filterQ: 6, filterType: 'bandpass' },
  metallic: { label: 'Metallic', osc1: 'square', osc2: 'sawtooth', osc2Detune: 710, osc2Gain: 0.4, filterFreq: 2000, filterQ: 8, filterType: 'bandpass' },
  ghost: { label: 'Ghost', osc1: 'sine', osc2: 'sine', osc2Detune: 3, osc2Gain: 0.8, filterFreq: 600, filterQ: 2, filterType: 'lowpass' },
  siren: { label: 'Siren', osc1: 'sawtooth', osc2: 'triangle', osc2Detune: 1207, osc2Gain: 0.35, filterFreq: 3000, filterQ: 5, filterType: 'bandpass' },
  drone: { label: 'Drone', osc1: 'sawtooth', osc2: 'sawtooth', osc2Detune: 2, osc2Gain: 0.5, filterFreq: 500, filterQ: 1, filterType: 'lowpass' },
};

// Intervals from the root, in semitones
export const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};

const BASE_NOTE = 48; // C3
const OCTAVES = 3;
const LOWEST_HZ = 130.81; // C3

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Every note of the scale over the three octaves, as MIDI numbers
export function scaleMidis(scale) {
  const steps = SCALES[scale];
  return Array.from({ length: steps.length * OCTAVES }, (_, i) => BASE_NOTE + 12 * Math.floor(i / steps.length) + steps[i % steps.length]);
}

// A pitch value from 0 (lowest) to 1 (highest) as a frequency. Snapped:
// the nearest note of the scale. Free: any pitch, like a real theremin.
export function pitchToHz(value, scale, snap) {
  const v = Math.min(1, Math.max(0, value));
  if (!snap) return LOWEST_HZ * 2 ** (OCTAVES * v);
  const notes = scaleMidis(scale);
  return midiToHz(notes[Math.round(v * (notes.length - 1))]);
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteNameOf(hz) {
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
