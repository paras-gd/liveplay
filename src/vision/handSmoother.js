// Smooth hand motion on screen, even though the camera only sends 30 frames
// a second.
//
// Two problems, two fixes:
//
// 1. Jitter. Tracked points wobble by a few pixels even when your hand is
//    still. A "1€ filter" (Casiez et al., 2012) smooths each point: strongly
//    when it moves slowly (hiding the wobble), hardly at all when it moves
//    fast (so it doesn't lag behind your hand).
//
// 2. Choppiness. The screen redraws 60 to 144 times a second but new hand
//    positions arrive only 30 times. Between camera frames we predict where
//    each point is now from how fast it was moving, a little way ahead.
//
// This only affects what's drawn. Instruments still react to the raw tracked
// positions, so a prediction can never play a drum you didn't touch.

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// How much of the gap to the new value a low-pass filter closes, for a given
// cutoff frequency (Hz) and time step (seconds).
const blend = (cutoff, dt) => 1 / (1 + 1 / (TAU * cutoff * dt));

function createOneEuroFilter({ minCutoff, beta, speedCutoff }) {
  let value = null;
  let speed = 0;
  return (next, dt) => {
    if (value === null || dt <= 0) {
      value = next;
      speed = 0;
      return value;
    }
    speed += blend(speedCutoff, dt) * ((next - value) / dt - speed);
    value += blend(minCutoff + beta * Math.abs(speed), dt) * (next - value);
    return value;
  };
}

export function createHandSmoother({
  minCutoff = 1.5, // Hz: smoothing for a still hand (lower = steadier)
  beta = 0.02, // how quickly smoothing relaxes as the hand speeds up
  speedCutoff = 1, // Hz: smoothing of the speed estimate itself
  maxLeadMs = 40, // never predict further ahead than about one camera frame
  fullPredictSpeed = 300, // pixels per second; slower points are predicted less
  resetAfterMs = 200, // a hand gone longer than this starts fresh
} = {}) {
  const tracks = new Map(); // hand key -> filters, smoothed points, velocities
  let visible = [];

  function newTrack(count) {
    const make = () => createOneEuroFilter({ minCutoff, beta, speedCutoff });
    return {
      time: null,
      filters: Array.from({ length: count }, () => ({ x: make(), y: make() })),
      points: [],
      velocity: [],
    };
  }

  // Call with each new set of tracked hands (screen pixels).
  function update(hands, timeMs) {
    visible = hands.map((hand) => hand.key);
    for (const hand of hands) {
      let track = tracks.get(hand.key);
      if (!track || timeMs - track.time > resetAfterMs) {
        track = newTrack(hand.points.length);
        tracks.set(hand.key, track);
      }
      const dt = track.time === null ? 0 : (timeMs - track.time) / 1000;
      hand.points.forEach((point, i) => {
        const x = track.filters[i].x(point.x, dt);
        const y = track.filters[i].y(point.y, dt);
        const before = track.points[i];
        track.velocity[i] =
          before && dt > 0 ? { x: (x - before.x) / dt, y: (y - before.y) / dt } : { x: 0, y: 0 };
        track.points[i] = { x, y, z: point.z };
      });
      track.time = timeMs;
      track.label = hand.label;
    }
    for (const [key, track] of tracks) {
      if (timeMs - track.time > resetAfterMs) tracks.delete(key);
    }
  }

  // The hands as they should be drawn at `timeMs`: smoothed, and moved ahead
  // along their recent motion since the last camera frame.
  function predict(timeMs) {
    return visible.map((key) => {
      const track = tracks.get(key);
      const lead = clamp(timeMs - track.time, 0, maxLeadMs) / 1000;
      return {
        key,
        label: track.label,
        points: track.points.map((p, i) => {
          const v = track.velocity[i];
          // A still hand's "velocity" is just leftover wobble; predicting
          // along it would add the wobble back. So predict less the slower
          // a point moves, and fully from fullPredictSpeed up.
          const trust = Math.min(1, Math.hypot(v.x, v.y) / fullPredictSpeed);
          return { x: p.x + v.x * lead * trust, y: p.y + v.y * lead * trust, z: p.z };
        }),
      };
    });
  }

  return { update, predict };
}
