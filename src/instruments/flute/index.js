import { getMasterBus } from '../../audio/engine.js';
import { raisedFingers } from '../../vision/fingers.js';
import { createFingerCounter, fluteNotes } from './notes.js';
import { createBreathTracker, mouthBlow } from './breath.js';
import { createFluteSound, FLUTE_KNOBS, FLUTE_PRESETS } from './sound.js';
import {
  drawAir, drawBreathMeter, drawFlute, drawNoteStrip, drawRaisedTips, placeFlute, stripIndexAt,
} from './draw.js';

// The flute. See drums/index.js for the interface every instrument shares.
//
// Blow by pursing your lips or opening your mouth (the face tracker reads
// your expression), and raise fingers to pick the note: a fist is the
// lowest, every raised finger one step higher, up to eight. No face
// tracking? Hold Space to blow.

const TIPS = [8, 12, 16, 20]; // index, middle, ring, pinky fingertips
const START = FLUTE_PRESETS.find((p) => p.id === 'concert').values;
const MANUAL_BREATH = 0.8; // Space or the mouse
const KEY_HINT = 'Show your face to the camera, or hold Space, to blow';
const TOUCH_HINT = 'Show your face, or hold a note, to blow';
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function create() {
  const sound = createFluteSound(getMasterBus());
  const counter = createFingerCounter();
  const breath = createBreathTracker();
  const values = { ...START, scale: 'major', octave: 'high' };
  for (const [id, value] of Object.entries(values)) sound.setControl(id, value);

  let notes = fluteNotes(values.scale, values.octave);
  let current = 0; // index into notes: a fist until we see your fingers
  let face = null;
  let level = 0; // breath, 0 to 1
  let spaceHeld = false;
  let mouse = false;
  let lastFeed = 0;
  let flute = null;
  let lastDraw = 0;

  sound.setNote(notes[current]);

  function pick(index) {
    current = index;
    sound.setNote(notes[current]);
  }

  // The Breath knob sets how much you must blow for full volume
  const fullBlow = () => 0.75 - values.breath * 0.045;

  function blow(next, now) {
    level = next;
    lastFeed = now;
    sound.setBreath(level);
  }

  return {
    controls: {
      knobs: FLUTE_KNOBS,
      switches: [
        {
          id: 'scale',
          label: 'Scale',
          options: [
            ['major', 'D major'],
            ['minor', 'A minor'],
            ['pentatonic', 'Pentatonic'],
          ],
        },
        {
          id: 'octave',
          label: 'Octave',
          options: [
            ['low', 'Low'],
            ['high', 'High'],
          ],
        },
      ],
      presets: FLUTE_PRESETS,
    },
    getControlValues: () => ({ ...values }),
    setControl(id, value) {
      values[id] = value;
      sound.setControl(id, value);
      if (id === 'scale' || id === 'octave') {
        notes = fluteNotes(values.scale, values.octave);
        pick(current);
      }
    },

    update(hands, now, view, faceNow = null) {
      face = faceNow;
      if (mouse) return; // the mouse is playing
      if (hands.length > 0) {
        const raised = hands
          .slice(0, 2)
          .reduce((sum, hand) => sum + raisedFingers(hand.points).filter(Boolean).length, 0);
        const count = counter.update(raised);
        if (count !== current) pick(count);
      }
      let next = 0;
      if (face) next = breath.update(mouthBlow(face.scores), now, fullBlow());
      else breath.release();
      if (spaceHeld) next = Math.max(next, MANUAL_BREATH);
      blow(next, now);
    },

    draw(ctx, now, view) {
      // Space or the mouse blow without a camera, so keep the breath going
      // (and long notes looping) even when no camera frames arrive.
      if ((spaceHeld || mouse) && now - lastFeed > 33) blow(MANUAL_BREATH, now);
      flute = placeFlute(view, face, flute, (now - lastDraw) / 1000);
      lastDraw = now;
      drawNoteStrip(ctx, view, notes, current);
      drawFlute(ctx, flute, { open: current, level });
      drawAir(ctx, flute, level, now);
      const hint = face || spaceHeld || mouse ? null : TOUCH ? TOUCH_HINT : KEY_HINT;
      drawBreathMeter(ctx, view, face, level, hint);
    },

    drawOverlay(ctx, now, view, shownHands = []) {
      const tips = shownHands.flatMap((hand) => {
        const up = raisedFingers(hand.points);
        return TIPS.filter((_, i) => up[i]).map((t) => hand.points[t]);
      });
      drawRaisedTips(ctx, tips);
    },

    // Mouse: hold to blow, move along the strip of notes to pick one.
    pointerDown(x, y, now, view) {
      mouse = true;
      pick(stripIndexAt(x, view));
      blow(MANUAL_BREATH, now);
    },
    pointerMove(x, y, now, view) {
      if (!mouse) return;
      const index = stripIndexAt(x, view);
      if (index !== current) pick(index);
    },
    pointerUp() {
      mouse = false;
      level = 0;
      sound.release();
    },

    // Keys: hold Space to blow (fingers still pick the note); 1 to 9 play
    // the nine notes, each with a breath of its own.
    keyDown(key, now) {
      if (key === ' ') {
        spaceHeld = true;
        blow(MANUAL_BREATH, now);
        return true;
      }
      const index = Number(key) - 1;
      if (!(index >= 0 && index < notes.length)) return false;
      current = index;
      sound.playNote(notes[index]);
      return true;
    },
    keyUp(key) {
      if (key !== ' ' && key !== null) return;
      if (!spaceHeld) return;
      spaceHeld = false;
      level = 0;
      sound.release();
    },

    dispose() {
      sound.dispose();
    },
  };
}
