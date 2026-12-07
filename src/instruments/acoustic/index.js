import { createGuitarInstrument } from '../guitar/instrument.js';
import { createAcousticSound, ACOUSTIC_KNOBS, ACOUSTIC_PRESETS } from './sound.js';
import { drawAcousticBody } from './draw.js';

// The acoustic guitar: the shared guitar (../guitar) with a big hollow body,
// a capo, and two sets of four chords.

export function create() {
  return createGuitarInstrument({
    geometry: {
      bridge: -0.13,
      strumStart: -0.09, // strum zone: over and around the sound hole
      strumEnd: 0.13,
      neckJoint: 0.15, // the bigger body meets the neck sooner
      nut: 0.78,
      headEnd: 0.93,
      nutSpread: 0.04,
      bridgeSpread: 0.056,
    },
    createSound: createAcousticSound,
    drawBody: drawAcousticBody,
    style: {
      neck: '#8a4b26', // mahogany
      head: '#3b2416',
      tuners: 'rgba(218, 222, 228, 0.95)',
      woundStrings: 4, // phosphor-bronze wound strings
      woundString: 'rgba(214, 176, 120, 0.95)',
      accent: 'rgb(47, 138, 94)', // the acoustic guitar's green
    },
    controls: {
      knobs: ACOUSTIC_KNOBS,
      switches: [
        {
          id: 'chords',
          label: 'Chords',
          options: [
            ['open', 'Em C G D'],
            ['pop', 'C G Am F'],
          ],
        },
      ],
      presets: ACOUSTIC_PRESETS,
    },
    startValues: { body: 6, bright: 5.5, reverb: 3.5, capo: 0, chords: 'open' },
  });
}
