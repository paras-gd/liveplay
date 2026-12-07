// How hard you're blowing, from 0 (not at all) to 1 (full), read from your
// mouth.
//
// We can't hear your breath, but the face tracker scores your expression,
// and blowing changes it: you push your lips forward (mouthPucker), round
// them into an "O" (mouthFunnel) or open your mouth (jawOpen). Whichever is
// strongest is how hard you're blowing.
//
// Faces differ: some lips look a little puckered even at rest. So the
// tracker learns your resting mouth and only counts what's above it. Its
// "rest" follows your lowest scores: it drops quickly (within a quarter of
// a second) when your mouth relaxes further, and creeps up slowly while
// you're not blowing. A single glitchy frame barely moves it.
//
// A gentle blow and a resting mouth that reads a little high look the same
// in one frame. Time tells them apart: nobody blows one note for ten
// seconds, but a resting mouth stays put. So "rest" leaves a gentle blow
// alone for ten seconds, and only then starts creeping up to it. (It used to
// creep straight away, which faded gentle notes out within a few seconds.)

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// The strongest blowing-like expression, 0 to 1
export function mouthBlow(scores) {
  return Math.max(scores.mouthPucker ?? 0, scores.mouthFunnel ?? 0, scores.jawOpen ?? 0);
}

export function createBreathTracker({
  margin = 0.06, // ignore this much above your resting mouth
  restCreep = 0.03, // how fast "rest" may rise, per second
  restDrop = 0.25, // seconds: how quickly "rest" follows a more relaxed mouth
  rise = 0.04, // seconds: how quickly the breath swells
  fall = 0.07, // seconds: how quickly it dies away
  lostAfterMs = 300,
  gentleMs = 10000, // a gentle "blow" held this long is taken as your resting mouth
} = {}) {
  let rest = null;
  let level = 0;
  let time = 0;
  let gentleSince = null; // when a gentle blow began

  return {
    // blow: mouthBlow() of this frame. full: the blow score for full breath
    // (the Breath knob lowers it, so a smaller mouth movement is enough).
    update(blow, now, full) {
      if (rest === null || now - time > lostAfterMs) {
        // First sight of the face, or back after losing it
        rest = rest === null ? blow : Math.min(rest, blow);
        time = now;
        level = 0;
        return level;
      }
      const dt = (now - time) / 1000;
      time = now;
      if (dt <= 0) return level;
      const above = blow - rest;
      if (above < margin * 2 && above >= margin) gentleSince ??= now;
      else gentleSince = null;
      if (above < 0) rest += above * (1 - Math.exp(-dt / restDrop));
      // Not blowing: rest may creep up to your mouth
      else if (above < margin) rest += restCreep * dt;
      // Blowing gently: only after ten seconds
      else if (gentleSince !== null && now - gentleSince > gentleMs) rest += restCreep * dt;
      const start = rest + margin;
      const target = clamp((blow - start) / Math.max(0.05, full - start), 0, 1);
      const seconds = target > level ? rise : fall;
      level += (target - level) * (1 - Math.exp(-dt / seconds));
      return level;
    },
    // No face: stop blowing (but remember the resting mouth)
    release() {
      level = 0;
    },
    get level() {
      return level;
    },
    get rest() {
      return rest;
    },
  };
}
