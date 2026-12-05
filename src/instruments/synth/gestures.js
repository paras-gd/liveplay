import { raisedFingers } from '../../vision/fingers.js';

// Reading one hand for the synth: how far apart the thumb and index tips are
// (the pitch), how high the palm is (the volume), and which gesture it makes.
// The gestures are Neo Theremin's (see packs.js):
//
//   open hand                 play
//   horns: index + pinky up   sustain: the volume holds while you move
//   point: index only         vibrato
//   peace: index + middle     filter sweep: index tip height opens it
//   fist                      mute
//
// Neo Theremin measures the pinch in fractions of the camera image, so it
// changes when you lean in or back. We measure it in hand sizes (the wrist
// to the middle knuckle), so the same pinch plays the same note at any
// distance from the camera.

const THUMB_TIP = 4;
const INDEX_TIP = 8;
const WRIST = 0;
const MIDDLE_KNUCKLE = 9;
const PALM = [0, 5, 17]; // wrist and two knuckles: the middle of the palm

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = (value) => Math.min(1, Math.max(0, value));

// Pinch, in hand sizes: about 0.2 touching, 1.3 spread wide
const PINCH_CLOSED = 0.2;
const PINCH_OPEN = 1.3;

export function readHand(points, viewHeight) {
  const size = Math.max(1, distance(points[WRIST], points[MIDDLE_KNUCKLE]));
  const pinch = distance(points[THUMB_TIP], points[INDEX_TIP]) / size;
  const palm = {
    x: PALM.reduce((sum, i) => sum + points[i].x, 0) / PALM.length,
    y: PALM.reduce((sum, i) => sum + points[i].y, 0) / PALM.length,
  };
  const [index, middle, ring, pinky] = raisedFingers(points);
  let gesture = 'open';
  if (!index && !middle && !ring && !pinky && pinch < 0.6) gesture = 'fist';
  else if (index && pinky && !middle && !ring) gesture = 'horns';
  else if (index && !middle && !ring && !pinky) gesture = 'point';
  else if (index && middle && !ring && !pinky) gesture = 'peace';
  return {
    // Close together = high, spread apart = low, as on Neo Theremin
    pitch: 1 - clamp01((pinch - PINCH_CLOSED) / (PINCH_OPEN - PINCH_CLOSED)),
    // Raise your hand for louder
    volume: clamp01(1 - palm.y / viewHeight),
    // How far up the index tip is, for the filter sweep
    sweep: clamp01(1 - points[INDEX_TIP].y / viewHeight),
    gesture,
    palm,
    thumb: points[THUMB_TIP],
    index: points[INDEX_TIP],
  };
}

// A gesture has to be seen on two camera frames in a row before it counts,
// so a hand passing through a shape on its way to another doesn't trigger it.
export function createGestureReader({ confirmFrames = 2 } = {}) {
  let gesture = 'open';
  let candidate = null;
  let seen = 0;
  return {
    update(next) {
      if (next === candidate) seen++;
      else {
        candidate = next;
        seen = 1;
      }
      if (seen >= confirmFrames) gesture = candidate;
      return gesture;
    },
  };
}
