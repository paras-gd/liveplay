import { getMasterBus } from '../../audio/engine.js';
import { layoutGuitar } from './layout.js';
import { CHORDS, createChordReader, raisedFingers, withCapo } from './chords.js';
import { createStrumDetector } from './strum.js';
import { drawGuitar, drawHandsFeedback } from './draw.js';

// Everything the electric and acoustic guitars share: who does what with
// which hand, reading chords, strumming, mouse and keyboard play. Each guitar
// passes a config with what makes it different:
//
//   geometry      measurements along the guitar (see layout.js)
//   createSound   (destination) => { strings, strum, setControl, dispose }
//   drawBody      draws the body; style: colours for the neck and labels
//   controls      knobs, switches and presets for the panel
//   startValues   where the knobs start
//
// The instrument interface itself is described in drums/index.js.
//
// Hands: the one on the right of the screen strums over the body, the one on
// the left picks chords on the neck. (You see yourself mirrored, so that's
// your right and left hand.)

const INDEX_TIP = 8;
const TIPS = [8, 12, 16, 20];

export function createGuitarInstrument(config) {
  const sound = config.createSound(getMasterBus());
  const chords = createChordReader();
  const strums = createStrumDetector();
  const values = { ...config.startValues };
  for (const [id, value] of Object.entries(values)) sound.setControl(id, value);

  let guitar = null;
  let laidOutFor = '';
  let strumAt = -Infinity;
  let pointerDown = false;

  function fit(view) {
    const size = `${view.width}x${view.height}`;
    if (size === laidOutFor) return;
    guitar = layoutGuitar(view, config.geometry);
    laidOutFor = size;
  }

  // The four chords as they sound right now, with any capo applied
  const currentChords = () => CHORDS[values.chords].map((chord) => withCapo(chord, values.capo ?? 0));

  function strum(direction, velocity, now) {
    strumAt = now;
    sound.strum(currentChords()[chords.chord].frets, { direction, velocity, muted: chords.muted });
  }

  // Which hand does what. With two hands, the right one strums. With one,
  // it strums if it's over the body side of the guitar.
  function roles(hands) {
    if (hands.length === 0) return {};
    const sorted = [...hands].sort((a, b) => a.points[0].x - b.points[0].x);
    if (sorted.length >= 2) return { chordHand: sorted[0], strumHand: sorted[sorted.length - 1] };
    const joint = guitar.toScreen(guitar.neckJointU, 0);
    return sorted[0].points[INDEX_TIP].x > joint.x
      ? { strumHand: sorted[0] }
      : { chordHand: sorted[0] };
  }

  return {
    controls: config.controls,
    getControlValues: () => ({ ...values }),
    setControl(id, value) {
      values[id] = value;
      sound.setControl(id, value);
    },

    update(hands, now, view) {
      fit(view);
      const { chordHand, strumHand } = roles(hands);
      if (chordHand) chords.update(chordHand.points);
      if (strumHand) {
        const tip = strumHand.points[INDEX_TIP];
        const hit = strums.update(strumHand.key, tip.x, tip.y, now, guitar, view.height);
        if (hit) strum(hit.direction, hit.velocity, now);
      }
      strums.forgetExcept([strumHand?.key, pointerDown ? 'mouse' : null]);
    },

    draw(ctx, now, view) {
      fit(view);
      const state = {
        strings: sound.strings,
        chords: currentChords(),
        chord: chords.chord,
        muted: chords.muted,
        capo: values.capo ?? 0,
        strumAt,
      };
      drawGuitar(ctx, guitar, state, now, config.drawBody, config.style);
    },

    drawOverlay(ctx, now, view, shownHands = []) {
      const { chordHand, strumHand } = roles(shownHands);
      const raised = chordHand
        ? TIPS.filter((_, i) => raisedFingers(chordHand.points)[i]).map((t) => chordHand.points[t])
        : [];
      drawHandsFeedback(ctx, strumHand?.points[INDEX_TIP], raised);
    },

    // Mouse or touch: drag across the strings to strum.
    pointerDown(x, y, now, view) {
      fit(view);
      pointerDown = true;
      strums.forgetExcept([]); // start each drag fresh
      strums.update('mouse', x, y, now, guitar, view.height, { canLose: false });
    },
    pointerMove(x, y, now, view) {
      if (!pointerDown) return;
      const hit = strums.update('mouse', x, y, now, guitar, view.height, { canLose: false });
      if (hit) strum(hit.direction, hit.velocity, now);
    },
    pointerUp() {
      pointerDown = false;
    },

    // Keys: 1-4 pick a chord, 0 mutes, Space or Down strums down, Up strums up.
    keyDown(key, now) {
      if (['1', '2', '3', '4'].includes(key)) chords.select(Number(key) - 1);
      else if (key === '0') chords.setMuted(true);
      else if (key === ' ' || key === 'ArrowDown') strum('down', 0.8, now);
      else if (key === 'ArrowUp') strum('up', 0.7, now);
      else return false;
      return true;
    },

    dispose() {
      sound.dispose();
    },
  };
}
