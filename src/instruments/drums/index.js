import { createStrikeDetector } from '../../vision/strikeDetector.js';
import { createPads, layoutPads, findPad } from './layout.js';
import { createDrumSounds } from './sounds.js';
import { drawPads, drawSticks, drawMisses } from './draw.js';

// The drum kit instrument.
//
// Every instrument exposes the same small interface, which the Stage calls:
//   update(hands, now, view)   new hand positions arrived: react to them
//   draw(ctx, now, view)       draw the instrument under the hands
//   drawOverlay(ctx, now)      draw anything that goes over the hands
//   pointerDown(x, y, now)     mouse or touch on the canvas
//   keyDown(key, now)          keyboard; return true if the key was used
//   dispose()                  free audio nodes when leaving

const INDEX_TIP = 8; // landmark number of the index fingertip (0 = wrist)
const TRAIL_LENGTH = 8;

export function create() {
  const pads = createPads();
  const sounds = createDrumSounds();
  const strikes = createStrikeDetector();
  const trails = new Map(); // hand key -> recent fingertip positions
  const misses = [];
  let laidOutFor = '';

  // Recompute pad positions whenever the screen size changes.
  function fit(view) {
    const size = `${view.width}x${view.height}`;
    if (size === laidOutFor) return;
    layoutPads(pads, view);
    laidOutFor = size;
  }

  function hit(pad, strength, now) {
    pad.hitAt = now;
    pad.hitStrength = strength;
    sounds.play(pad.id, strength);
  }

  return {
    update(hands, now, view) {
      fit(view);
      const seen = [];
      for (const hand of hands) {
        const tip = hand.points[INDEX_TIP];
        seen.push(hand.key);

        const trail = trails.get(hand.key) ?? [];
        trail.push({ x: tip.x, y: tip.y, time: now });
        if (trail.length > TRAIL_LENGTH) trail.shift();
        trails.set(hand.key, trail);

        const strike = strikes.update(hand.key, tip.x, tip.y, now, view.height);
        if (!strike) continue;
        const pad = findPad(pads, strike.x, strike.y);
        if (pad) hit(pad, strike.strength, now);
        else misses.push({ x: strike.x, y: strike.y, time: now });
      }
      strikes.forgetExcept(seen);
      for (const [key, trail] of trails) {
        if (!seen.includes(key) && now - trail[trail.length - 1].time > 300) trails.delete(key);
      }
    },

    draw(ctx, now, view) {
      fit(view);
      drawPads(ctx, pads, now);
    },

    drawOverlay(ctx, now) {
      drawMisses(ctx, misses, now);
      drawSticks(ctx, trails, now);
    },

    pointerDown(x, y, now, view) {
      fit(view);
      const pad = findPad(pads, x, y);
      if (pad) hit(pad, 0.8, now);
    },

    keyDown(key, now) {
      const pad = pads.find((p) => p.key === (key === ' ' ? '8' : key));
      if (!pad) return false;
      hit(pad, 0.8, now);
      return true;
    },

    dispose() {
      sounds.dispose();
    },
  };
}
