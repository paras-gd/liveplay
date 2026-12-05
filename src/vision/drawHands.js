import { HandLandmarker } from '@mediapipe/tasks-vision';

// Pairs of landmark indexes that form the bones of the hand, e.g. {start: 0, end: 1}
const BONES = HandLandmarker.HAND_CONNECTIONS;

const STYLES = {
  // Over the camera: a faint skeleton, so the instrument stays the focus
  plain: { bones: 'rgba(241, 236, 226, 0.32)', joints: 'rgba(241, 236, 226, 0.65)', glow: null },
  // Blackout, with no camera picture: brighter lines with a soft glow, so
  // your hands are all you see
  glow: { bones: 'rgba(150, 225, 255, 0.85)', joints: 'rgba(225, 248, 255, 0.95)', glow: 'rgba(80, 195, 255, 0.9)' },
};

// Draws a skeleton over each tracked hand so you can see what the camera
// sees. All bones go in one path and all joints in another, so a glow (a
// canvas shadow, which costs time per drawing call) is paid twice per hand,
// not once per bone.
export function drawHands(ctx, hands, glow = false) {
  if (!hands.length) return;
  const style = glow ? STYLES.glow : STYLES.plain;
  ctx.save();
  ctx.lineCap = 'round';
  if (style.glow) {
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 14;
  }
  for (const hand of hands) {
    const p = hand.points;
    ctx.strokeStyle = style.bones;
    ctx.lineWidth = glow ? 2.5 : 2;
    ctx.beginPath();
    for (const { start, end } of BONES) {
      ctx.moveTo(p[start].x, p[start].y);
      ctx.lineTo(p[end].x, p[end].y);
    }
    ctx.stroke();

    ctx.fillStyle = style.joints;
    ctx.beginPath();
    for (const point of p) {
      ctx.moveTo(point.x + 2.5, point.y);
      ctx.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
}

// Blackout only: the outline of your lips, glowing, for instruments that
// track your face (the flute and the synth)
export function drawMouth(ctx, face) {
  if (!face?.lips) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 150, 200, 0.9)';
  ctx.shadowColor = 'rgba(255, 90, 170, 0.9)';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const loop of [face.lips.outer, face.lips.inner]) {
    loop.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();
}
