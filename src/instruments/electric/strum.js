// Turns the strum hand's fingertip into strums.
//
// We only ask one question each camera frame: which side of the strings is
// the fingertip on, above them or below them? A strum is the fingertip
// changing sides. That works however fast you move: even if your finger
// skips across the strings between two frames, it's on the other side in
// the next one.
//
// To count, the finger has to clear all six strings (plus a margin), so
// tracking wobble while you rest on the strings doesn't strum. And it has to
// cross over the body, where you'd really strum, not up on the neck.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createStrumDetector({
  margin = 0.012, // extra clearance past the outer strings, in screen heights
  softSpeed = 0.4, // crossing at this speed (screen heights per second) plays softly...
  fullSpeed = 3, // ...and at this speed or faster, at full volume
  lostAfterMs = 250, // a longer gap means the hand left the camera's view
} = {}) {
  const fingers = new Map();

  // Returns { direction: 'down' | 'up', velocity } when this finger strums.
  // `canLose` is false for a mouse: a pause while dragging isn't a lost hand.
  function update(key, x, y, now, guitar, viewHeight, { canLose = true } = {}) {
    const { u, v } = guitar.toGuitar(x, y);
    const clear = guitar.spreadAt(u) / 2 + margin * viewHeight;
    const side = v < -clear ? -1 : v > clear ? 1 : 0; // -1 above, 1 below, 0 on the strings

    let finger = fingers.get(key);
    if (!finger || (canLose && now - finger.time > lostAfterMs)) {
      // Just appeared: remember the side but don't strum.
      finger = { side, sideU: u, sideV: v, sideTime: now, time: now };
      fingers.set(key, finger);
      return null;
    }
    finger.time = now;
    if (side === 0) return null;

    let strum = null;
    if (finger.side !== 0 && side !== finger.side) {
      // Crossed. Check it was over the body, halfway between the two sides.
      const crossU = (u + finger.sideU) / 2;
      if (crossU >= guitar.strumStartU && crossU <= guitar.strumEndU) {
        const seconds = Math.max(0.001, (now - finger.sideTime) / 1000);
        const speed = Math.abs(v - finger.sideV) / viewHeight / seconds;
        strum = {
          direction: side > 0 ? 'down' : 'up',
          velocity: 0.35 + 0.65 * clamp((speed - softSpeed) / (fullSpeed - softSpeed), 0, 1),
        };
      }
    }
    Object.assign(finger, { side, sideU: u, sideV: v, sideTime: now });
    return strum;
  }

  function forgetExcept(activeKeys) {
    for (const key of fingers.keys()) if (!activeKeys.includes(key)) fingers.delete(key);
  }

  return { update, forgetExcept };
}
