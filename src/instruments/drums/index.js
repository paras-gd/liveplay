import { createPads, layoutKit, findPad } from './layout.js';
import { createTouchTracker } from './touch.js';
import { createDrumSounds } from './sounds.js';
import { drawKit, drawFingertips } from './draw.js';

// The drum kit instrument.
//
// Every instrument exposes the same small interface, which the Stage calls:
//   update(hands, now, view, face)
//                              new hand positions arrived: react to them.
//                              face is only tracked for instruments marked
//                              `face: true` in data/instruments.js (the flute)
//   draw(ctx, now, view)       draw the instrument under the hands
//   drawOverlay(ctx, now, view, shownHands)
//                              draw over the hands; shownHands are smoothed
//                              for drawing at the screen's frame rate
//   pointerDown(x, y, now)     mouse or touch on the canvas (pointerMove and
//                              pointerUp are optional)
//   keyDown(key, now)          keyboard; return true if the key was used
//   keyUp(key, now)            optional: a key was let go (null: all keys)
//   dispose()                  free audio nodes when leaving

const INDEX_TIP = 8; // landmark number of the index fingertip (0 = wrist)
const TRAIL_MS = 150; // how much of the fingertip's recent path to draw

export function create() {
  const pads = createPads();
  const sounds = createDrumSounds();
  const touch = createTouchTracker();
  const trails = new Map(); // hand key -> recent fingertip positions
  let kit = null;
  let laidOutFor = '';

  // Recompute positions whenever the screen size changes.
  function fit(view) {
    const size = `${view.width}x${view.height}`;
    if (size === laidOutFor) return;
    kit = layoutKit(pads, view);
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
        const contact = touch.update(hand.key, tip.x, tip.y, now, pads, view.height);
        if (contact) hit(contact.pad, contact.strength, now);
      }
      touch.forgetExcept(seen);
    },

    draw(ctx, now, view) {
      fit(view);
      drawKit(ctx, pads, kit, now, touch.touchedPads());
    },

    // shownHands are the smoothed hands for this screen frame, so the
    // fingertip glow moves at the screen's rate, not the camera's.
    drawOverlay(ctx, now, view, shownHands = []) {
      for (const hand of shownHands) {
        const tip = hand.points[INDEX_TIP];
        const trail = trails.get(hand.key) ?? [];
        trail.push({ x: tip.x, y: tip.y, time: now });
        trails.set(hand.key, trail);
      }
      for (const [key, trail] of trails) {
        while (trail.length && now - trail[0].time > TRAIL_MS) trail.shift();
        if (!trail.length) trails.delete(key);
      }
      drawFingertips(ctx, trails, now);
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
