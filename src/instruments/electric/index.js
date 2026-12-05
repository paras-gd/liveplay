import { createGuitarInstrument } from '../guitar/instrument.js';
import { createGuitarSound, AMP_KNOBS, AMP_PRESETS } from './sound.js';
import { drawElectricBody } from './draw.js';

// The electric guitar: the shared guitar (../guitar) with a solid body, an
// amp simulator, and open or power chords.

export function create() {
  return createGuitarInstrument({
    geometry: {
      bridge: -0.11, // where the strings end on the body
      strumStart: -0.08, // strum zone: the strings over the body
      strumEnd: 0.19,
      neckJoint: 0.17, // where the neck meets the body
      nut: 0.8, // where the strings start at the top of the neck
      headEnd: 0.95,
      nutSpread: 0.04, // distance between the outer strings at the nut...
      bridgeSpread: 0.054, // ...and at the bridge
    },
    createSound: createGuitarSound,
    drawBody: drawElectricBody,
    style: {
      neck: '#d6ae73', // maple
      head: '#17181b',
      tuners: 'rgba(218, 222, 228, 0.95)',
      woundStrings: 3,
      woundString: 'rgba(226, 214, 190, 0.95)',
      accent: 'rgb(201, 37, 59)', // the electric pedal's red
    },
    controls: {
      knobs: AMP_KNOBS,
      switches: [
        {
          id: 'chords',
          label: 'Chords',
          options: [
            ['open', 'Open'],
            ['power', 'Power'],
          ],
        },
      ],
      presets: AMP_PRESETS,
    },
    startValues: AMP_PRESETS.find((p) => p.id === 'crunch').values,
  });
}
