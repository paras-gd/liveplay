import { getMasterBus } from '../../audio/engine.js';
import { createNotePicker, scaleNotes } from './notes.js';
import { createBowTracker } from './bow.js';
import { createViolinSound, VIOLIN_KNOBS, VIOLIN_PRESETS } from './sound.js';
import { layoutViolin, drawViolin, drawBow, drawLadder, STRINGS } from './draw.js';

// The violin instrument. See drums/index.js for the interface every
// instrument shares.
//
// Hands: the one on the left of the screen picks the note by its height,
// the one on the right bows by moving sideways. With only one hand in view,
// it does both: its height picks the note while you move it sideways to
// bow, like playing a theremin.

const INDEX_TIP = 8;
const PALM = 9; // the knuckle of the middle finger: steadier than a fingertip
const START = VIOLIN_PRESETS.find((p) => p.id === 'solo').values;

export function create() {
  const sound = createViolinSound(getMasterBus());
  const picker = createNotePicker();
  const bow = createBowTracker();
  const values = { ...START, scale: 'major' };
  for (const [id, value] of Object.entries(values)) sound.setControl(id, value);

  let notes = scaleNotes(values.scale);
  let current = null; // index into notes
  let noteHandY = null;
  let bowHand = null;
  let mouse = null; // { x, y, time } while dragging
  let autoBowUntil = -Infinity; // keyboard notes bow themselves until then
  let violin = null;
  let laidOutFor = '';

  function fit(view) {
    const size = `${view.width}x${view.height}`;
    if (size === laidOutFor) return;
    violin = layoutViolin(view);
    laidOutFor = size;
  }

  // The Bow knob sets how fast you must bow for full volume: higher is
  // more sensitive.
  const fullSpeed = () => 1 - values.bow * 0.07;

  function pickNote(y, view) {
    current = picker.update(y, view.height, notes.length);
    sound.setNote(notes[current]);
    noteHandY = y;
  }

  function bowTo(x, now, view) {
    sound.setBow(bow.update(x, now, view.width, fullSpeed()));
  }

  function roles(hands) {
    if (hands.length === 0) return {};
    if (hands.length === 1) return { noteHand: hands[0], bowHand: hands[0] };
    const sorted = [...hands].sort((a, b) => a.points[0].x - b.points[0].x);
    return { noteHand: sorted[0], bowHand: sorted[sorted.length - 1] };
  }

  // The string a violinist would play this note on: the highest one whose
  // open note is at or below it.
  function activeString() {
    if (current === null) return -1;
    const midi = notes[current];
    let string = 0;
    STRINGS.forEach((open, i) => {
      if (open <= midi) string = i;
    });
    return string;
  }

  return {
    controls: {
      knobs: VIOLIN_KNOBS,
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
      ],
      presets: VIOLIN_PRESETS,
    },
    getControlValues: () => ({ ...values }),
    setControl(id, value) {
      values[id] = value;
      sound.setControl(id, value);
      if (id === 'scale') {
        notes = scaleNotes(value);
        picker.reset();
        current = current === null ? null : Math.min(current, notes.length - 1);
      }
    },

    update(hands, now, view) {
      fit(view);
      if (mouse) return; // the mouse is playing
      const roleOf = roles(hands);
      if (roleOf.noteHand) pickNote(roleOf.noteHand.points[INDEX_TIP].y, view);
      else noteHandY = null;
      if (roleOf.bowHand) {
        bowHand = roleOf.bowHand.points[PALM];
        bowTo(bowHand.x, now, view);
      } else {
        bowHand = null;
        bow.release();
        if (now > autoBowUntil) sound.setBow(0);
      }
    },

    draw(ctx, now, view) {
      fit(view);
      // A mouse that stops moving sends no events; keep feeding the bow its
      // last position so the sound fades instead of hanging on.
      if (mouse && now - mouse.time > 50) {
        bowTo(mouse.x, now, view);
        mouse.time = now;
      }
      drawViolin(ctx, violin, { activeString: activeString(), level: bow.level }, now);
      drawBow(ctx, violin, mouse ?? bowHand, bow.level);
      drawLadder(ctx, view, notes, current, noteHandY);
    },

    drawOverlay(ctx, now, view, shownHands = []) {
      const { noteHand, bowHand: shownBow } = roles(shownHands);
      ctx.save();
      if (noteHand && noteHand !== shownBow) {
        const tip = noteHand.points[INDEX_TIP];
        ctx.fillStyle = 'rgba(255, 214, 120, 0.95)';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (shownBow) {
        const palm = shownBow.points[PALM];
        const glow = ctx.createRadialGradient(palm.x, palm.y, 0, palm.x, palm.y, 26);
        glow.addColorStop(0, `rgba(255, 190, 70, ${0.3 + bow.level * 0.5})`);
        glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(palm.x, palm.y, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    // Mouse: hold and move sideways to bow; height picks the note.
    pointerDown(x, y, now, view) {
      fit(view);
      mouse = { x, y, time: now };
      bow.release();
      bowTo(x, now, view);
      pickNote(y, view);
    },
    pointerMove(x, y, now, view) {
      if (!mouse) return;
      mouse = { x, y, time: now };
      bowTo(x, now, view);
      pickNote(y, view);
    },
    pointerUp() {
      mouse = null;
      noteHandY = null;
      bow.release();
      sound.release();
    },

    // Keys 1-8 play the first eight notes of the scale, each bowed by itself.
    keyDown(key, now) {
      const index = Number(key) - 1;
      if (!(index >= 0 && index < 8)) return false;
      current = Math.min(index, notes.length - 1);
      sound.playNote(notes[current]);
      autoBowUntil = now + 1100;
      return true;
    },

    dispose() {
      sound.dispose();
    },
  };
}
