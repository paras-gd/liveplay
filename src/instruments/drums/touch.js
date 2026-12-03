import { findPad, padContains } from './layout.js';

// Turns fingertip positions into drum hits.
//
// A pad plays the moment a fingertip moves onto it: no need to strike. Staying
// on a pad doesn't repeat it. To play the same pad again, either move off and
// back on, or lift your finger a little and tap down while still on the pad.
//
// Why not detect real strikes? We tried: a fast swing that stops dead. At 30
// camera frames a second a quick strike is only 2 or 3 frames long, so most
// strikes were missed. Touching is something the camera can see reliably.
//
// Speeds are in screen-heights per second, so the feel is the same on any screen.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createTouchTracker({
  exitScale = 1.2, // to leave a pad, move 20% past its edge (stops edge jitter replaying it)
  rearmMs = 90, // ignore re-entering the same pad sooner than this
  liftHeight = 0.035, // lift this far (fraction of screen height) before a tap counts
  tapSpeed = 0.7, // downward speed that counts as a tap
  softSpeed = 0.3, // moving onto a pad at this speed or slower plays softly...
  fullSpeed = 2.5, // ...and at this speed or faster plays at full volume
  lostAfterMs = 250, // a longer gap means the hand left the camera's view
} = {}) {
  const fingers = new Map(); // finger key -> its state

  const strengthFor = (speed) =>
    0.4 + 0.6 * clamp((speed - softSpeed) / (fullSpeed - softSpeed), 0, 1);

  function play(finger, pad, speed, now) {
    if (now - (finger.lastHit.get(pad.id) ?? -Infinity) < rearmMs) return null;
    finger.lastHit.set(pad.id, now);
    return { pad, strength: strengthFor(speed) };
  }

  function resetTap(finger, y) {
    finger.low = y;
    finger.lifted = false;
    finger.peak = 0;
  }

  // Returns { pad, strength } when this finger should play a pad, else null.
  function update(key, x, y, now, pads, viewHeight) {
    const under = findPad(pads, x, y);
    const finger = fingers.get(key);

    if (!finger || now - finger.time > lostAfterMs) {
      // A hand just came into view. Note what it's over but don't play it,
      // or every hand appearing over a drum would hit it.
      const fresh = { x, y, time: now, pad: under, lastHit: finger?.lastHit ?? new Map() };
      resetTap(fresh, y);
      fingers.set(key, fresh);
      return null;
    }

    const dt = (now - finger.time) / 1000;
    if (dt <= 0) return null;
    const speed = Math.hypot(x - finger.x, y - finger.y) / viewHeight / dt;
    const speedDown = (y - finger.y) / viewHeight / dt;
    finger.x = x;
    finger.y = y;
    finger.time = now;

    // Which pad is the finger on now? Where pads overlap, stay on the current
    // one until the finger is clearly off it.
    let next = finger.pad;
    if (under && under !== finger.pad && !(finger.pad && padContains(finger.pad, x, y))) {
      next = under;
    } else if (!under && finger.pad && !padContains(finger.pad, x, y, exitScale)) {
      next = null;
    }

    // Moved onto a different pad: play it.
    if (next !== finger.pad) {
      finger.pad = next;
      resetTap(finger, y);
      return next ? play(finger, next, speed, now) : null;
    }
    if (!next) return null;

    // Still on the same pad: a lift followed by a quick tap down plays it again.
    finger.low = Math.max(finger.low, y);
    if (!finger.lifted && (finger.low - y) / viewHeight > liftHeight) finger.lifted = true;
    if (finger.lifted && speedDown > tapSpeed) {
      finger.peak = Math.max(finger.peak, speedDown);
    } else if (finger.peak > 0 && speedDown < finger.peak * 0.4) {
      const peak = finger.peak;
      resetTap(finger, y);
      return play(finger, next, peak, now);
    }
    return null;
  }

  // The pads fingers are on right now, so they can be highlighted.
  function touchedPads() {
    const pads = new Set();
    for (const finger of fingers.values()) if (finger.pad) pads.add(finger.pad);
    return pads;
  }

  function forgetExcept(activeKeys) {
    for (const key of fingers.keys()) if (!activeKeys.includes(key)) fingers.delete(key);
  }

  return { update, touchedPads, forgetExcept };
}
