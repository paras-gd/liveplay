import { HandLandmarker } from '@mediapipe/tasks-vision';

// Pairs of landmark indexes that form the bones of the hand, e.g. {start: 0, end: 1}
const BONES = HandLandmarker.HAND_CONNECTIONS;

// Draws a faint skeleton over each tracked hand so you can see what the
// camera sees. Kept subtle so the instrument stays the focus.
export function drawHands(ctx, hands) {
  if (!hands.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const hand of hands) {
    const p = hand.points;
    ctx.strokeStyle = 'rgba(241, 236, 226, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const { start, end } of BONES) {
      ctx.moveTo(p[start].x, p[start].y);
      ctx.lineTo(p[end].x, p[end].y);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(241, 236, 226, 0.65)';
    for (const point of p) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
