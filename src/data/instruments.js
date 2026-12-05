// The instrument catalog. The pedalboard renders one pedal per entry, and the
// stage uses `load` to fetch the instrument's code only when you open it
// (a dynamic import, so the board loads fast).
//
// To add an instrument later: build it in src/instruments/<id>/index.js with a
// `create()` function, then set `playable: true` and add a `load` here.

export const INSTRUMENTS = [
  {
    id: 'drums',
    name: 'Drum kit',
    ink: 'dark',
    blurb: 'Touch a drum with a fingertip to play it',
    knobs: [
      ['kit', -35],
      ['room', 40],
    ],
    howTo:
      'Move a fingertip onto a drum to play it. Move faster for a harder hit. To repeat a drum, lift your finger and tap down again.',
    noCamera: 'Click the pads or press keys 1 to 8.',
    playable: true,
    load: () => import('../instruments/drums/index.js'),
  },
  {
    id: 'electric',
    name: 'Electric guitar',
    ink: 'light',
    blurb: 'Chord hand, strum hand, amp with real gain',
    knobs: [
      ['gain', 125],
      ['bass', -20],
      ['treble', 45],
    ],
    howTo:
      'Left hand: raise 1 to 4 fingers to pick a chord, or make a fist to mute. Right hand: sweep your index finger across the strings over the body to strum.',
    noCamera: 'Drag across the strings over the body, press 1 to 4 for chords and Space to strum.',
    playable: true,
    load: () => import('../instruments/electric/index.js'),
  },
  {
    id: 'acoustic',
    name: 'Acoustic guitar',
    ink: 'light',
    blurb: 'Raised fingers pick the chord',
    knobs: [
      ['body', 10],
      ['bright', -40],
    ],
    howTo:
      'Left hand: raise 1 to 4 fingers to pick a chord, or make a fist to mute. Right hand: sweep your index finger across the strings over the sound hole to strum.',
    noCamera: 'Drag across the strings over the sound hole, press 1 to 4 for chords and Space to strum.',
    playable: true,
    load: () => import('../instruments/acoustic/index.js'),
  },
  {
    id: 'violin',
    name: 'Violin',
    ink: 'light',
    blurb: 'Bow side to side, hand height sets the note',
    knobs: [
      ['bow', -60],
      ['vibrato', 25],
    ],
    howTo:
      'Left hand: its height picks the note on the ladder. Right hand: move it sideways to bow; bow faster to play louder. One hand alone can do both.',
    noCamera: 'Hold the mouse and move sideways to bow; its height picks the note. Or press 1 to 8.',
    playable: true,
    load: () => import('../instruments/violin/index.js'),
  },
  {
    id: 'flute',
    name: 'Flute',
    ink: 'dark',
    blurb: 'Blow to play, raised fingers pick the note',
    knobs: [
      ['air', 55],
      ['tone', -15],
    ],
    howTo:
      'Purse your lips to blow (or hold Space). A fist plays the lowest note; each finger you raise plays one step higher.',
    noCamera: 'Hold the mouse on the strip of notes at the top and slide along it. Or press 1 to 9.',
    face: true,
    playable: true,
    load: () => import('../instruments/flute/index.js'),
  },
  {
    id: 'synth',
    name: 'Synth',
    ink: 'light',
    blurb: 'Pinch for pitch, raise your hand for volume',
    knobs: [
      ['glide', -40],
      ['siren', 70],
    ],
    howTo:
      'Each hand is a voice: pinch thumb and index for pitch (closer is higher), raise your hand for volume. Horns hold, point adds vibrato, peace sweeps the filter, a fist mutes. Open your mouth for a siren.',
    noCamera: 'Hold the mouse and move it: left to right is low to high, up is louder. Or press 1 to 8.',
    face: true,
    playable: true,
    load: () => import('../instruments/synth/index.js'),
  },
];

export function getInstrument(id) {
  return INSTRUMENTS.find((instrument) => instrument.id === id);
}
