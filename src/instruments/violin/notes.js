// Which note the note hand is asking for.
//
// The screen is split into horizontal bands, one per note of a scale, lowest
// at the bottom: raise your hand to go up the scale. Two octaves of a scale
// fit comfortably between your waist and the top of your head.
//
// Snapping to a scale means you're always in tune, even though nobody can
// hold a hand at an exact height in mid-air.

// Intervals from the root, in semitones
const SCALE_STEPS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 3, 5, 7, 10], // minor pentatonic: no wrong notes
};

export const SCALES = {
  major: { label: 'D major', root: 62, steps: SCALE_STEPS.major }, // D4
  minor: { label: 'A minor', root: 57, steps: SCALE_STEPS.minor }, // A3
  pentatonic: { label: 'Pentatonic', root: 57, steps: SCALE_STEPS.pentatonic },
};

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (midi) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

// Two octaves of the scale, plus the top note: low to high, as MIDI numbers.
export function scaleNotes(scale) {
  const { root, steps } = SCALES[scale];
  const notes = [];
  for (let octave = 0; octave < 2; octave++) for (const step of steps) notes.push(root + octave * 12 + step);
  notes.push(root + 24);
  return notes;
}

// The part of the screen the bands cover, in pixels: from just under the top
// bar down to just above the control panel. Picking and drawing both use this,
// so the note you hear is always the band you see. On a short screen (a phone
// held sideways) the bar is one slim row and the control panel folds into a
// button, so the ladder can use nearly all the height.
export function ladderBounds(viewHeight) {
  if (viewHeight < 500) return { top: 58, bottom: viewHeight - 58 };
  return { top: 0.12 * viewHeight, bottom: Math.min(0.84 * viewHeight, viewHeight - 150) };
}

// Picks a band from a hand height, staying on the current band until the
// hand is clearly into the next one. Without this, a hand resting near a
// band edge would flicker between two notes.
export function createNotePicker({ stickiness = 0.3 } = {}) {
  let index = null;
  return {
    // y is the hand's height in pixels; returns an index into the notes
    update(y, viewHeight, count) {
      const { top, bottom } = ladderBounds(viewHeight);
      const band = (bottom - top) / count;
      // Position in bands, counted from the bottom
      const position = Math.min(count - 0.001, Math.max(0, (bottom - y) / band));
      const nearest = Math.floor(position);
      if (index === null || index >= count) index = nearest;
      else if (position > index + 1 + stickiness || position < index - stickiness) index = nearest;
      return index;
    },
    reset() {
      index = null;
    },
  };
}
