// How hard the bow hand is bowing, from 0 (still) to 1 (full).
//
// A violin only sounds while the bow moves across the string, and faster
// bowing is louder. So unlike the drums and guitars, which react to single
// events, this turns the bow hand's sideways speed into a level that changes
// smoothly from frame to frame.
//
// Only sideways movement counts: moving your hand up or down (to change
// note in one-hand play) doesn't bow.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createBowTracker({
  positionSmoothing = 0.05, // seconds; steadies the hand before measuring speed
  levelSmoothing = 0.08, // seconds; how quickly the level follows the bow
  restSpeed = 0.05, // slower than this (screen widths per second) is a resting hand
  lostAfterMs = 250,
} = {}) {
  let x = null;
  let time = 0;
  let level = 0;
  let direction = 0; // 1 = bowing right, -1 = left

  return {
    // fullSpeed: bow speed for full volume, in screen widths per second
    update(handX, now, viewWidth, fullSpeed) {
      if (x === null || now - time > lostAfterMs) {
        x = handX;
        time = now;
        level = 0;
        return level;
      }
      const dt = (now - time) / 1000;
      if (dt <= 0) return level;
      // Smooth the position a little, then measure how fast it moves
      const previous = x;
      x += (handX - x) * (1 - Math.exp(-dt / positionSmoothing));
      const velocity = (x - previous) / viewWidth / dt;
      const target = clamp((Math.abs(velocity) - restSpeed) / (fullSpeed - restSpeed), 0, 1);
      level += (target - level) * (1 - Math.exp(-dt / levelSmoothing));
      if (Math.abs(velocity) > restSpeed) direction = Math.sign(velocity);
      time = now;
      return level;
    },
    // No bow hand: let the level fall away
    release() {
      x = null;
      level = 0;
    },
    get level() {
      return level;
    },
    get direction() {
      return direction;
    },
  };
}
