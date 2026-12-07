// The instrument catalog. The home page shows one drawing per entry, and the
// stage uses `load` to fetch the instrument's code only when you open it
// (a dynamic import, so the home page loads fast).
//
// howTo is a list of [who, what] steps, shown big on the play screen until
// your hands are in view. A third entry, if there is one, replaces `what` on
// touch screens (which have no Space bar). noCamera says how to play with a mouse and keys,
// noCameraTouch with a finger on a touch screen.
//
// To add an instrument later: build it in src/instruments/<id>/index.js with a
// `create()` function, add an entry here, a drawing in
// components/InstrumentArt.jsx and a --light-<id> colour in styles/tokens.css.

export const INSTRUMENTS = [
  {
    id: 'drums',
    name: 'Drum kit',
    blurb: 'Tap the drums with a fingertip',
    howTo: [
      ['Fingertip', 'Touch a drum to hit it. Move faster to hit harder.'],
      ['Again', 'Lift your finger off, then tap down to play it again.'],
    ],
    noCamera: 'Click the pads or press keys 1 to 8.',
    noCameraTouch: 'Tap the drums, with as many fingers as you like.',
    playable: true,
    load: () => import('../instruments/drums/index.js'),
  },
  {
    id: 'electric',
    name: 'Electric guitar',
    blurb: 'Fingers pick the chord, strum the air',
    howTo: [
      ['Left hand', 'Raise one to four fingers to pick a chord. A fist mutes.'],
      ['Right hand', 'Sweep your index finger across the strings over the body.'],
    ],
    noCamera: 'Drag across the strings over the body, press 1 to 4 for chords and Space to strum.',
    noCameraTouch: 'Drag a finger across the strings over the body to strum.',
    playable: true,
    load: () => import('../instruments/electric/index.js'),
  },
  {
    id: 'acoustic',
    name: 'Acoustic guitar',
    blurb: 'Real recordings, a capo, six strings',
    howTo: [
      ['Left hand', 'Raise one to four fingers to pick a chord. A fist mutes.'],
      ['Right hand', 'Sweep your index finger across the strings over the sound hole.'],
    ],
    noCamera: 'Drag across the strings over the sound hole, press 1 to 4 for chords and Space to strum.',
    noCameraTouch: 'Drag a finger across the strings over the sound hole to strum.',
    playable: true,
    load: () => import('../instruments/acoustic/index.js'),
  },
  {
    id: 'violin',
    name: 'Violin',
    blurb: 'Height picks the note, sway to bow',
    howTo: [
      ['Left hand', 'Raise or lower it to pick a note on the ladder.'],
      ['Right hand', 'Move it side to side to bow. Bow faster to play louder.'],
      ['One hand', 'Can do both at once.'],
    ],
    noCamera: 'Hold the mouse and move sideways to bow; its height picks the note. Or press 1 to 8.',
    noCameraTouch: 'Hold a finger down and move it sideways to bow; its height picks the note.',
    playable: true,
    load: () => import('../instruments/violin/index.js'),
  },
  {
    id: 'flute',
    name: 'Flute',
    blurb: 'Blow to play, fingers pick the note',
    howTo: [
      ['Lips', 'Purse them to blow, or hold Space.', 'Purse them to blow.'],
      ['Fingers', 'A fist plays the lowest note. Each finger you raise goes one step higher.'],
    ],
    noCamera: 'Hold the mouse on the strip of notes at the top and slide along it. Or press 1 to 9.',
    noCameraTouch: 'Hold a finger on the strip of notes at the top and slide along it.',
    face: true,
    playable: true,
    load: () => import('../instruments/flute/index.js'),
  },
  {
    id: 'synth',
    name: 'Synth',
    blurb: 'Pinch for pitch, lift for volume',
    howTo: [
      ['Each hand', 'Pinch thumb and index: closer is higher. Raise your hand to play louder.'],
      ['Gestures', 'Horns hold the note, point adds vibrato, peace sweeps the filter, a fist mutes.'],
      ['Mouth', 'Open it for a siren.'],
    ],
    noCamera: 'Hold the mouse and move it: left to right is low to high, up is louder. Or press 1 to 8.',
    noCameraTouch: 'Hold a finger down and move it: left to right is low to high, up is louder.',
    face: true,
    playable: true,
    load: () => import('../instruments/synth/index.js'),
  },
];

export function getInstrument(id) {
  return INSTRUMENTS.find((instrument) => instrument.id === id);
}
