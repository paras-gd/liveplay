// Where each drum and cymbal sits on screen.
// x and y are fractions of the screen (0 = left/top, 1 = right/bottom), as
// you see yourself in the mirrored video. r is the size, scaled to the screen.

const PADS = [
  { id: 'hihat', label: 'Hi-hat', key: '1', type: 'cymbal', x: 0.11, y: 0.52, r: 0.07 },
  { id: 'crash', label: 'Crash', key: '2', type: 'cymbal', x: 0.17, y: 0.27, r: 0.085 },
  { id: 'snare', label: 'Snare', key: '3', type: 'drum', x: 0.28, y: 0.66, r: 0.078 },
  { id: 'tom1', label: 'Tom 1', key: '4', type: 'drum', x: 0.4, y: 0.42, r: 0.062 },
  { id: 'tom2', label: 'Tom 2', key: '5', type: 'drum', x: 0.6, y: 0.42, r: 0.062 },
  { id: 'floor', label: 'Floor tom', key: '6', type: 'drum', x: 0.74, y: 0.64, r: 0.088 },
  { id: 'ride', label: 'Ride', key: '7', type: 'cymbal', x: 0.83, y: 0.29, r: 0.095 },
  { id: 'kick', label: 'Kick', key: '8', type: 'kick', x: 0.51, y: 0.74, r: 0.075 },
];

export function createPads() {
  return PADS.map((pad) => ({ ...pad, hitAt: -Infinity, hitStrength: 0 }));
}

// Converts fractions to pixels for the current screen size. Pads are drawn
// as flat ellipses, as if you were looking down at a kit in front of you.
export function layoutPads(pads, { width, height }) {
  const scale = Math.min(width, height * 1.6);
  for (const pad of pads) {
    pad.cx = pad.x * width;
    pad.cy = pad.y * height;
    pad.rx = pad.r * scale;
    pad.ry = pad.rx * (pad.type === 'cymbal' ? 0.38 : 0.5);
    pad.depth = pad.type === 'cymbal' ? 0 : pad.ry * (pad.type === 'kick' ? 1.1 : 0.85);
  }
}

// Which pad is at (x, y)? The hit area is a little larger than the drawing,
// and much taller, because judging height in the air is the hard part.
export function findPad(pads, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const pad of pads) {
    const dx = (x - pad.cx) / (pad.rx * 1.15);
    const dy = (y - (pad.cy + pad.depth / 2)) / (pad.ry * 1.9 + pad.depth / 2);
    const distance = dx * dx + dy * dy;
    if (distance <= 1 && distance < bestDistance) {
      best = pad;
      bestDistance = distance;
    }
  }
  return best;
}
