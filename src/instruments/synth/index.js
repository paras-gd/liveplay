import { getMasterBus } from '../../audio/engine.js';
import { SYNTH_PACKS, midiToHz, scaleMidis, SCALES } from './packs.js';
import { createGestureReader, readHand } from './gestures.js';
import { createSynthSound, SYNTH_KNOBS } from './sound.js';
import {
  createSparks, drawHandVoice, drawPitchRail, drawSiren, drawVolumeRail,
} from './draw.js';

// The synth: a two-voice theremin you play in the air, after Neo Theremin by
// Santiago Alonso (MIT licence, https://github.com/madebysan/neo-theremin).
// See drums/index.js for the interface every instrument shares.
//
// Each hand plays its own voice. Pinch thumb and index together for a high
// note, spread them for a low one; raise your hand to play louder. Gestures
// add effects (see gestures.js), and opening your mouth sounds a siren.

// MediaPipe labels hands as if the camera image were mirrored, and ours
// isn't, so its "Left" is the hand you see on the right of the screen.
const SIDE = { Left: 'right', Right: 'left' };

const START = { glide: 2, vibrato: 5, siren: 5, reverb: 5, pack: 'ethereal', scale: 'major', snap: 'on' };

// How far your mouth is open, 0 to 1, from the face tracker's jawOpen score
const mouthOpenness = (face) =>
  face ? Math.min(1, Math.max(0, ((face.scores.jawOpen ?? 0) - 0.05) / 0.45)) : null;

export function create() {
  const sound = createSynthSound(getMasterBus());
  const values = { ...START };
  const apply = (id, value) => sound.setControl(id, id === 'snap' ? value === 'on' : value);
  for (const [id, value] of Object.entries(values)) apply(id, value);

  const readers = { left: createGestureReader(), right: createGestureReader() };
  const sparks = createSparks();
  let face = null;
  let mouse = null; // { pitch, volume } while the mouse is held

  // The hands from the last camera frame, read for the synth, by side
  function readHands(hands, view) {
    const read = {};
    for (const hand of hands) {
      const side = SIDE[hand.label] ?? 'left';
      if (read[side]) continue; // two hands with the same label: keep one
      read[side] = { ...readHand(hand.points, view.height), points: hand.points };
    }
    return read;
  }

  return {
    controls: {
      knobs: SYNTH_KNOBS,
      selects: [
        {
          id: 'pack',
          label: 'Sound',
          options: Object.entries(SYNTH_PACKS).map(([id, pack]) => [id, pack.label]),
        },
      ],
      switches: [
        {
          id: 'scale',
          label: 'Scale',
          options: Object.keys(SCALES).map((id) => [id, id[0].toUpperCase() + id.slice(1)]),
        },
        {
          id: 'snap',
          label: 'Snap to notes',
          options: [
            ['on', 'On'],
            ['off', 'Off'],
          ],
        },
      ],
    },
    getControlValues: () => ({ ...values }),
    setControl(id, value) {
      values[id] = value;
      apply(id, value);
    },

    update(hands, now, view, faceNow = null) {
      face = faceNow;
      const read = readHands(hands, view);
      for (const side of ['left', 'right']) {
        if (read[side]) read[side].gesture = readers[side].update(read[side].gesture);
      }
      sound.update({ left: read.left ?? null, right: read.right ?? null, mouth: mouthOpenness(face) });
    },

    draw(ctx, now, view) {
      drawPitchRail(ctx, view, sound.settings, sound.voices);
      drawVolumeRail(ctx, view, sound.voices);
      drawSiren(ctx, face, mouthOpenness(face) ?? 0);
      sparks.draw(ctx);
    },

    // Drawn from the smoothed hands, so the pinch line follows your fingers
    // at the screen's frame rate
    drawOverlay(ctx, now, view, shownHands = []) {
      const seen = new Set();
      for (const hand of shownHands) {
        const side = SIDE[hand.label] ?? 'left';
        if (seen.has(side)) continue;
        seen.add(side);
        const voice = sound.voices[side];
        drawHandVoice(ctx, readHand(hand.points, view.height), voice, side);
        const { state } = voice;
        if (state.frequency && (state.volume > 0.05 || state.sustain)) sparks.emit(hand.points, side, state.volume);
      }
    },

    // Mouse: hold and move. Left to right is low to high, up is louder.
    pointerDown(x, y, now, view) {
      mouse = true;
      sound.playManual(x / view.width, 1 - y / view.height);
    },
    pointerMove(x, y, now, view) {
      if (mouse) sound.playManual(x / view.width, 1 - y / view.height);
    },
    pointerUp() {
      mouse = null;
      sound.playManual(null);
    },

    // Keys 1 to 8 play the scale upward from middle C
    keyDown(key) {
      const index = Number(key) - 1;
      if (!(index >= 0 && index < 8)) return false;
      const notes = scaleMidis(values.scale);
      const middleC = notes.indexOf(60);
      sound.playKey(midiToHz(notes[Math.min(notes.length - 1, middleC + index)]));
      return true;
    },

    dispose() {
      sound.dispose();
    },
  };
}
