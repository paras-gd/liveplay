import { noteName } from '../violin/notes.js';

// Which note your fingers are asking for.
//
// Your eight fingers (not thumbs) are the flute's holes. A fist covers every
// hole: the lowest note. Each finger you raise uncovers one more hole and
// plays one step higher, up to all eight raised: nine notes in all. That's
// how a tin whistle works too: lift fingers from the bottom to go up the
// scale.
//
// With one hand in view you get the first five notes.

export { noteName };

// Intervals from the root, in semitones
const STEPS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9], // major pentatonic: no wrong notes
};

// Roots for the low octave; the high one is 12 semitones up
const ROOTS = { major: 62, minor: 69, pentatonic: 62 }; // D4, A4, D4

export const NOTE_COUNT = 9;

// The nine notes for 0 to 8 raised fingers, low to high, as MIDI numbers
export function fluteNotes(scale, octave = 'high') {
  const steps = STEPS[scale];
  const root = ROOTS[scale] + (octave === 'high' ? 12 : 0);
  return Array.from(
    { length: NOTE_COUNT },
    (_, i) => root + 12 * Math.floor(i / steps.length) + steps[i % steps.length],
  );
}

// Turns a finger count that wobbles from frame to frame into a steady one:
// a new count must be seen on two camera frames in a row, so a finger that's
// halfway up doesn't make the note flicker.
export function createFingerCounter({ confirmFrames = 2 } = {}) {
  let count = null;
  let candidate = null;
  let seen = 0;
  return {
    update(next) {
      if (next === candidate) seen++;
      else {
        candidate = next;
        seen = 1;
      }
      if (seen >= confirmFrames || count === null) count = candidate;
      return count;
    },
    reset() {
      count = null;
      candidate = null;
      seen = 0;
    },
  };
}
