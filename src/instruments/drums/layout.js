// Where each drum and cymbal sits.
//
// The kit is laid out like a real one seen from the front: cymbals at the
// back, toms mounted on the kick, snare and floor tom in front. Positions are
// fractions of one kit-sized box (u across, v down) and sizes are fractions
// of the box's width, so the whole kit scales as one compact block.
//
// The array is in drawing order, back to front. Hit-testing goes the other
// way, so where two pieces overlap, the one in front gets played.

const KIT_ASPECT = 1.6; // kit box width / height

const PIECES = [
  { id: 'crash', label: 'Crash', key: '2', type: 'cymbal', u: 0.21, v: 0.13, r: 0.115, tilt: -0.12 },
  { id: 'ride', label: 'Ride', key: '7', type: 'cymbal', u: 0.79, v: 0.15, r: 0.13, tilt: 0.1 },
  { id: 'kick', label: 'Kick', key: '8', type: 'kick', u: 0.5, v: 0.67, r: 0.15 },
  { id: 'tom1', label: 'Tom 1', key: '4', type: 'tom', u: 0.395, v: 0.3, r: 0.072 },
  { id: 'tom2', label: 'Tom 2', key: '5', type: 'tom', u: 0.605, v: 0.3, r: 0.072 },
  { id: 'hihat', label: 'Hi-hat', key: '1', type: 'hihat', u: 0.085, v: 0.4, r: 0.088 },
  { id: 'snare', label: 'Snare', key: '3', type: 'snare', u: 0.29, v: 0.52, r: 0.085 },
  { id: 'floor', label: 'Floor tom', key: '6', type: 'floor', u: 0.76, v: 0.5, r: 0.1 },
];

// How tall each drum's shell is, relative to its radius
const SHELL_DEPTH = { tom: 0.9, snare: 0.55, floor: 1.25 };

export function createPads() {
  return PIECES.map((piece) => ({ ...piece, hitAt: -Infinity, hitStrength: 0 }));
}

// Converts the kit's fractions to pixels for the current screen size and
// returns the kit's box. The kit takes about 60% of a wide screen and sits
// low, so your hands reach it at chest height. On an upright phone the
// picture is tall and your hands are in its middle, so the kit sits higher.
export function layoutKit(pads, { width, height }) {
  const widthShare = width < 760 ? 0.94 : 0.62;
  const boxWidth = Math.min(width * widthShare, height * 0.64 * KIT_ASPECT);
  const boxHeight = boxWidth / KIT_ASPECT;
  const floor = height > width ? height * 0.74 : height - Math.min(100, height * 0.12); // clear of the hint at the bottom
  const kit = {
    left: (width - boxWidth) / 2,
    top: floor - boxHeight,
    width: boxWidth,
    height: boxHeight,
    floor,
  };

  for (const pad of pads) {
    pad.cx = kit.left + pad.u * boxWidth;
    pad.cy = kit.top + pad.v * boxHeight;
    pad.rx = pad.r * boxWidth;

    if (pad.type === 'kick') {
      // Seen face-on: a circle, with no visible top.
      pad.ry = pad.rx;
      pad.depth = 0;
      setHitArea(pad, pad.cx, pad.cy, pad.rx, pad.rx);
    } else if (pad.type === 'cymbal' || pad.type === 'hihat') {
      // Thin ellipses. The hit area is much taller than the drawing, because
      // judging height in mid-air is the hard part.
      pad.ry = pad.rx * (pad.type === 'hihat' ? 0.22 : 0.27);
      pad.depth = 0;
      setHitArea(pad, pad.cx, pad.cy, pad.rx * 1.05, Math.max(pad.ry * 1.9, pad.rx * 0.5));
    } else {
      // Drums seen slightly from above: an elliptical head on a shell.
      pad.ry = pad.rx * 0.42;
      pad.depth = pad.rx * SHELL_DEPTH[pad.type];
      setHitArea(
        pad,
        pad.cx,
        pad.cy + pad.depth * 0.45,
        pad.rx * 1.05,
        pad.ry * 1.25 + pad.depth * 0.55,
      );
    }
  }
  return kit;
}

function setHitArea(pad, x, y, rx, ry) {
  pad.hit = { x, y, rx, ry };
}

// Is (x, y) inside this pad's hit area? `scale` grows the area, which is how
// a finger has to move a little further to leave a pad than to enter it.
export function padContains(pad, x, y, scale = 1) {
  const { hit } = pad;
  const dx = (x - hit.x) / (hit.rx * scale);
  const dy = (y - hit.y) / (hit.ry * scale);
  return dx * dx + dy * dy <= 1;
}

// The front-most pad at (x, y), or null.
export function findPad(pads, x, y) {
  for (let i = pads.length - 1; i >= 0; i--) {
    if (padContains(pads[i], x, y)) return pads[i];
  }
  return null;
}
