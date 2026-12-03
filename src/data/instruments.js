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
    playable: false,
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
    playable: false,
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
    playable: false,
  },
  {
    id: 'flute',
    name: 'Flute',
    ink: 'dark',
    blurb: 'Open your mouth to blow, fingers pick the note',
    knobs: [
      ['air', 55],
      ['tone', -15],
    ],
    playable: false,
  },
];

export function getInstrument(id) {
  return INSTRUMENTS.find((instrument) => instrument.id === id);
}
