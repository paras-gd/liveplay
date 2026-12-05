// Chords, and reading them from the chord hand. Shared by both guitars.
//
// Raise 1 to 4 fingers (not counting the thumb) to pick one of four chords.
// A fist mutes: strums become short, percussive "chugs".

// Standard tuning, low E to high E, as MIDI note numbers
export const TUNING = [40, 45, 50, 55, 59, 64];

// Four-chord sets. Frets per string, low E to high E; null = not played.
//   open   Em C G D: the chords behind hundreds of pop and rock songs
//   pop    C G Am F: the other famous four-chord progression
//   power  root and fifth only (E5, C5, G5, D5): the sound of rock and metal,
//          because distortion turns full chords into mush
export const CHORDS = {
  open: [
    { name: 'Em', frets: [0, 2, 2, 0, 0, 0] },
    { name: 'C', frets: [null, 3, 2, 0, 1, 0] },
    { name: 'G', frets: [3, 2, 0, 0, 0, 3] },
    { name: 'D', frets: [null, null, 0, 2, 3, 2] },
  ],
  pop: [
    { name: 'C', frets: [null, 3, 2, 0, 1, 0] },
    { name: 'G', frets: [3, 2, 0, 0, 0, 3] },
    { name: 'Am', frets: [null, 0, 2, 2, 1, 0] },
    { name: 'F', frets: [1, 3, 3, 2, 1, 1] },
  ],
  power: [
    { name: 'E5', frets: [0, 2, 2, null, null, null] },
    { name: 'C5', frets: [null, 3, 5, 5, null, null] },
    { name: 'G5', frets: [3, 5, 5, null, null, null] },
    { name: 'D5', frets: [null, 5, 7, 7, null, null] },
  ],
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// A capo clamps across the neck at a fret, raising every string by that many
// semitones. The same finger shape then makes a higher chord: an Em shape
// with a capo on fret 2 sounds as F#m.
export function withCapo(chord, capo) {
  if (!capo) return chord;
  const [, root, rest] = chord.name.match(/^([A-G]#?)(.*)$/);
  const name = NOTE_NAMES[(NOTE_NAMES.indexOf(root) + capo) % 12] + rest;
  return { name, frets: chord.frets.map((fret) => (fret === null ? null : fret + capo)) };
}

// Landmark numbers: [knuckle, middle joint, tip] for index, middle, ring, pinky
const FINGERS = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
];
const WRIST = 0;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Which fingers are raised? A straight finger's tip is well past its middle
// joint, measured from the wrist; a curled finger's tip folds back toward the
// palm. Comparing distances (not positions) works whichever way the hand is
// turned.
export function raisedFingers(points) {
  const wrist = points[WRIST];
  return FINGERS.map(([, joint, tip]) => distance(wrist, points[tip]) > distance(wrist, points[joint]) * 1.15);
}

// Turns the chord hand into a steady chord choice. A new finger count has to
// be seen on two camera frames in a row before it counts, so a finger that's
// halfway up doesn't make the chord flicker.
export function createChordReader({ confirmFrames = 2 } = {}) {
  let chord = 0; // index into the chord list: Em / E5 to start
  let muted = false;
  let candidate = null;
  let seen = 0;

  return {
    update(points) {
      const count = raisedFingers(points).filter(Boolean).length;
      if (count === candidate) seen++;
      else {
        candidate = count;
        seen = 1;
      }
      if (seen < confirmFrames) return;
      if (count === 0) muted = true;
      else {
        muted = false;
        chord = count - 1;
      }
    },
    select(index) {
      chord = index;
      muted = false;
    },
    setMuted(value) {
      muted = value;
    },
    get chord() {
      return chord;
    },
    get muted() {
      return muted;
    },
  };
}
