// Turns a stream of fingertip positions into drum hits ("strikes").
//
// A real drumstick swings down fast and then stops dead when it lands on the
// drum. We look for exactly that: downward speed above `swingSpeed`
// (the hand is "armed"), followed by a sudden drop in speed (it "landed").
// The hit happens where the motion stopped, and the fastest speed reached
// during the swing sets how loud it is.
//
// Speeds are measured in screen-heights per second, so the feel is the same
// on a small laptop screen and a big monitor.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createStrikeDetector({
  swingSpeed = 1.2, // downward speed that counts as a swing
  landRatio = 0.4, // landed once speed falls below 40% of the swing's peak...
  landSpeed = 0.35, // ...or below this absolute speed
  fullSpeed = 4.5, // swing speed that plays at full volume
  cooldownMs = 90, // ignore bounces right after a hit
  smoothing = 0.2, // 0 = raw positions, higher = steadier but laggier
  lostAfterMs = 250, // treat longer gaps as the hand leaving and coming back
} = {}) {
  const tracks = new Map();

  function update(key, x, y, timeMs, viewHeight) {
    const track = tracks.get(key);
    if (!track || timeMs - track.time > lostAfterMs) {
      tracks.set(key, {
        x,
        y,
        time: timeMs,
        armed: false,
        peak: 0,
        lastHit: track?.lastHit ?? -Infinity,
      });
      return null;
    }

    const dt = (timeMs - track.time) / 1000;
    if (dt <= 0) return null;

    // Smooth out the small jitter in tracked positions.
    const sx = track.x + (x - track.x) * (1 - smoothing);
    const sy = track.y + (y - track.y) * (1 - smoothing);
    const speedDown = (sy - track.y) / viewHeight / dt; // positive = moving down
    track.x = sx;
    track.y = sy;
    track.time = timeMs;

    if (speedDown > swingSpeed) {
      track.armed = true;
      track.peak = Math.max(track.peak, speedDown);
      return null;
    }

    const landed = speedDown < Math.max(landSpeed, track.peak * landRatio);
    if (!track.armed || !landed) return null;

    const peak = track.peak;
    track.armed = false;
    track.peak = 0;
    if (timeMs - track.lastHit < cooldownMs) return null;
    track.lastHit = timeMs;

    const strength = 0.35 + 0.65 * clamp((peak - swingSpeed) / (fullSpeed - swingSpeed), 0, 1);
    return { x: sx, y: sy, strength, speed: peak };
  }

  // Forget hands that are no longer in view.
  function forgetExcept(activeKeys) {
    for (const key of tracks.keys()) if (!activeKeys.includes(key)) tracks.delete(key);
  }

  return { update, forgetExcept };
}
