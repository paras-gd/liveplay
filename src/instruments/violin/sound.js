import * as Tone from 'tone';
import { createSustainPlayer, createVibrato } from '../../audio/sustain.js';

// The violin's sound: recordings of a real violinist, played continuously.
//
// The recordings (scripts/make-violin-samples.mjs explains how they were
// made) are long bowed notes, one every three or four semitones, each played
// twice: softly and loudly. Notes in between play the nearest recording a
// little faster or slower, which raises or lowers its pitch.
//
// Unlike a guitar, a violin note lasts as long as you bow. The sustain
// player (audio/sustain.js, shared with the flute) keeps one recording
// running while you bow, looping long notes and sliding between notes:
//
//   - Volume and brightness follow the bow, every camera frame.
//   - Bow harder and it crossfades to the loud recording, which has the bite
//     of a real forte, not just more volume.
//   - Change note and it slides there (Glide).
//   - Stop bowing for 0.4 s and the note stops, so the next stroke starts
//     with the sound of the bow biting the string.
//
//   voices → bow volume → brightness → vibrato → reverb
//   keyboard notes ────────────────↗

export const VIOLIN_KNOBS = [
  { id: 'bow', label: 'Bow' },
  { id: 'vibrato', label: 'Vibrato' },
  { id: 'glide', label: 'Glide' },
  { id: 'reverb', label: 'Reverb' },
];

export const VIOLIN_PRESETS = [
  { id: 'solo', label: 'Solo', values: { bow: 5, vibrato: 3, glide: 3, reverb: 5 } },
  { id: 'folk', label: 'Folk', values: { bow: 6, vibrato: 0, glide: 1, reverb: 2 } },
  { id: 'film', label: 'Film', values: { bow: 4, vibrato: 7, glide: 7, reverb: 9 } },
];

// The recorded notes, as MIDI note: name in public/sounds/violin
const RECORDINGS = {
  55: 'G3', 57: 'A3', 60: 'C4', 64: 'E4', 67: 'G4', 69: 'A4',
  72: 'C5', 76: 'E5', 79: 'G5', 81: 'A5', 84: 'C6', 88: 'E6',
};

const VOLUME = 0.55; // at full bow
const LAYER_CROSSFADE = 0.12;
const LIFT_AFTER = 0.4; // seconds without bowing before the bow lifts off
// Bow level where the loud recording takes over, and where the soft one
// comes back. The gap stops it flipping back and forth.
const TO_LOUD = 0.55;
const TO_SOFT = 0.25;

export function createViolinSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  const bowVolume = add(new Tone.Gain(0));
  const brightness = add(new Tone.Filter({ type: 'lowpass', frequency: 3000, Q: 0.5 }));
  // The recordings have the player's own vibrato; the knob adds up to 50
  // cents more on top.
  const vibrato = createVibrato();
  add(vibrato.node);
  const reverb = add(new Tone.Reverb({ decay: 3.2, preDelay: 0.025, wet: 0.3 }));
  bowVolume.chain(brightness, vibrato.node, reverb, destination);
  const keys = add(new Tone.Gain(1)).connect(vibrato.node);

  const player = createSustainPlayer({
    folder: 'violin',
    recordings: RECORDINGS,
    layers: ['soft', 'loud'],
    output: bowVolume,
  });

  const settings = { glide: 3 };
  let midi = null; // the note being played
  let quietSince = null;
  let layerSince = 0;

  function setControl(id, value) {
    if (id === 'reverb') reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    else if (id === 'vibrato') vibrato.set(value * 5);
    else if (id === 'glide') settings.glide = value;
    // 'bow' (how fast you must bow) and 'scale' are used by the instrument
  }

  // How hard the bow is playing, 0 to 1. Called every camera frame.
  function setBow(level) {
    const now = bowVolume.now();
    bowVolume.gain.rampTo(VOLUME * level ** 0.8, 0.04, now);
    brightness.frequency.rampTo(2500 + 9500 * level, 0.04, now);
    if (!player.loaded || midi === null) return;

    if (level > 0.02) {
      quietSince = null;
      if (!player.playing) {
        // A new stroke: start from the bow biting the string
        player.start(midi, level > 0.35 ? 'loud' : 'soft', now);
        layerSince = now;
        return;
      }
      const current = player.layer;
      const layer =
        current === 'soft' && level > TO_LOUD ? 'loud'
        : current === 'loud' && level < TO_SOFT ? 'soft'
        : current;
      if (layer !== current && now - layerSince > 0.15) {
        player.switchLayer(midi, layer, now, LAYER_CROSSFADE);
        layerSince = now;
        return;
      }
    } else if (player.playing) {
      quietSince ??= now;
      if (now - quietSince > LIFT_AFTER) {
        player.stop(now, 0.05);
        return;
      }
    }
    player.keepGoing(now);
  }

  // The bow leaves the string (mouse button released): the note stops at
  // once, without waiting for the bow to have been still for a while.
  function release() {
    const now = bowVolume.now();
    bowVolume.gain.rampTo(0, 0.08, now);
    player.stop(now, 0.15);
    quietSince = null;
  }

  // Move to a note. Sliding takes 10 to 260 ms depending on the Glide knob.
  function setNote(next) {
    if (next === midi) return;
    const previous = midi;
    midi = next;
    const now = bowVolume.now();
    vibrato.swell(now);
    if (previous !== null) player.move(previous, next, now, 0.01 + settings.glide * 0.025);
  }

  // Keyboard play: one bowed note that swells and fades on its own.
  function playNote(next) {
    setNote(next);
    if (player.loaded) player.playOnce(next, 'loud', bowVolume.now(), keys, { peak: VOLUME * 0.85 });
  }

  return {
    setBow,
    release,
    setNote,
    playNote,
    setControl,
    ready: player.ready,
    dispose() {
      player.dispose(bowVolume.now());
      nodes.forEach((node) => node.dispose());
    },
  };
}
