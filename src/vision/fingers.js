// Which fingers of a hand are raised, from its 21 tracked points. Used by
// the guitars (finger count picks the chord) and the flute (raised fingers
// uncover holes).

// Landmark numbers: [knuckle, middle joint, tip] for index, middle, ring, pinky
const FINGERS = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
];
const WRIST = 0;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A straight finger's tip is well past its middle joint, measured from the
// wrist; a curled finger's tip folds back toward the palm. Comparing
// distances (not positions) works whichever way the hand is turned.
// Returns [index, middle, ring, pinky], true for each raised finger.
export function raisedFingers(points) {
  const wrist = points[WRIST];
  return FINGERS.map(([, joint, tip]) => distance(wrist, points[tip]) > distance(wrist, points[joint]) * 1.15);
}
