// Where the guitar sits on screen, and the maths to move between screen
// pixels and the guitar's own coordinates.
//
// The guitar has its own axes:
//   u  along the strings, from the body (u = 0) toward the headstock
//   v  across the strings; negative is the low E side (top of the neck)
// Both are in pixels. Working in u/v makes questions like "is the finger
// over the strings, and on which side?" a simple comparison.
//
// You see yourself mirrored, so a right-handed player's body sits on the
// right of the screen and the neck points up and to the left, toward the
// hand that holds the chords.

const NECK_TILT = (12 * Math.PI) / 180; // neck rises 12° toward the headstock

// Positions along the guitar, in guitar lengths (L)
export const GEOMETRY = {
  bridge: -0.11, // where the strings end on the body
  strumStart: -0.08, // strum zone: the strings over the body
  strumEnd: 0.19,
  neckJoint: 0.17, // where the neck meets the body
  nut: 0.8, // where the strings start at the top of the neck
  headEnd: 0.95,
  nutSpread: 0.04, // distance between the outer strings at the nut...
  bridgeSpread: 0.054, // ...and at the bridge
};

export function layoutGuitar({ width, height }) {
  const length = Math.min(width, height * 1.7) * 0.6;
  const origin = { x: width * 0.66, y: height * 0.58 };
  // Unit vectors of the guitar's axes on screen
  const du = { x: -Math.cos(NECK_TILT), y: -Math.sin(NECK_TILT) };
  const dv = { x: -Math.sin(NECK_TILT), y: Math.cos(NECK_TILT) };
  const g = GEOMETRY;
  const at = (fraction) => fraction * length;

  const guitar = {
    length,
    origin,
    du,
    dv,
    // u positions in pixels
    bridgeU: at(g.bridge),
    nutU: at(g.nut),
    neckJointU: at(g.neckJoint),
    strumStartU: at(g.strumStart),
    strumEndU: at(g.strumEnd),
    headEndU: at(g.headEnd),

    toScreen(u, v) {
      return { x: origin.x + du.x * u + dv.x * v, y: origin.y + du.y * u + dv.y * v };
    },
    toGuitar(x, y) {
      const rx = x - origin.x;
      const ry = y - origin.y;
      return { u: rx * du.x + ry * du.y, v: rx * dv.x + ry * dv.y };
    },
    // Distance between the outer strings at position u (they fan out slightly)
    spreadAt(u) {
      const t = (u - guitar.bridgeU) / (guitar.nutU - guitar.bridgeU);
      return at(g.bridgeSpread + (g.nutSpread - g.bridgeSpread) * Math.min(1, Math.max(0, t)));
    },
    // v of string i (0 = low E, on top) at position u
    stringV(i, u) {
      return guitar.spreadAt(u) * (i / 5 - 0.5);
    },
    // u of fret n. Frets get closer together up the neck: each one shortens
    // the vibrating string by 1/12 of an octave (a factor of 2^(1/12)).
    fretU(n) {
      const scale = guitar.nutU - guitar.bridgeU;
      return guitar.nutU - scale * (1 - 2 ** (-n / 12));
    },
  };

  guitar.frets = [];
  for (let n = 1; guitar.fretU(n) > guitar.neckJointU; n++) guitar.frets.push(n);
  return guitar;
}
