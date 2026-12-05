import { inGuitarSpace, drawStrumZone, CHROME } from '../guitar/draw.js';

// The electric guitar's body. Everything else (neck, strings, chord labels)
// is drawn by the shared guitar code in ../guitar/draw.js.

// An original offset double-cutaway body, in guitar lengths (u, v).
function bodyPath(ctx, L) {
  const p = (u, v) => [u * L, v * L];
  ctx.beginPath();
  ctx.moveTo(...p(-0.215, 0));
  ctx.bezierCurveTo(...p(-0.215, 0.1), ...p(-0.17, 0.16), ...p(-0.09, 0.158));
  ctx.bezierCurveTo(...p(-0.02, 0.156), ...p(0.01, 0.12), ...p(0.06, 0.112));
  ctx.bezierCurveTo(...p(0.11, 0.105), ...p(0.17, 0.12), ...p(0.19, 0.095));
  ctx.bezierCurveTo(...p(0.205, 0.075), ...p(0.17, 0.045), ...p(0.14, 0.04));
  ctx.lineTo(...p(0.14, -0.04));
  ctx.bezierCurveTo(...p(0.15, -0.045), ...p(0.2, -0.06), ...p(0.225, -0.09));
  ctx.bezierCurveTo(...p(0.24, -0.115), ...p(0.17, -0.13), ...p(0.08, -0.118));
  ctx.bezierCurveTo(...p(0.02, -0.11), ...p(-0.02, -0.155), ...p(-0.09, -0.16));
  ctx.bezierCurveTo(...p(-0.17, -0.165), ...p(-0.215, -0.1), ...p(-0.215, 0));
  ctx.closePath();
}

export function drawElectricBody(ctx, g, strumGlow) {
  inGuitarSpace(ctx, g, (L) => {
    bodyPath(ctx, L);
    const paint = ctx.createRadialGradient(-0.06 * L, -0.06 * L, 0.02 * L, 0, 0, 0.3 * L);
    paint.addColorStop(0, '#ec4a5f');
    paint.addColorStop(0.5, '#b81d33');
    paint.addColorStop(1, '#5c0b17');
    ctx.fillStyle = paint;
    ctx.fill();
    ctx.lineWidth = 0.005 * L;
    ctx.strokeStyle = 'rgba(245, 232, 210, 0.9)'; // binding
    ctx.stroke();

    // Two pickups
    for (const u of [-0.035, 0.085]) {
      ctx.fillStyle = '#17181b';
      ctx.beginPath();
      ctx.roundRect((u - 0.02) * L, -0.04 * L, 0.04 * L, 0.08 * L, 0.006 * L);
      ctx.fill();
      ctx.fillStyle = 'rgba(200, 205, 212, 0.8)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc((u - 0.007) * L, (-0.03 + i * 0.012) * L, 0.0035 * L, 0, Math.PI * 2);
        ctx.arc((u + 0.007) * L, (-0.03 + i * 0.012) * L, 0.0035 * L, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bridge
    ctx.fillStyle = CHROME;
    ctx.beginPath();
    ctx.roundRect(g.bridgeU - 0.012 * L, -0.04 * L, 0.024 * L, 0.08 * L, 0.005 * L);
    ctx.fill();

    // Volume and tone knobs
    for (const [u, v] of [
      [-0.16, 0.085],
      [-0.12, 0.115],
      [-0.075, 0.13],
    ]) {
      const knob = ctx.createRadialGradient(u * L, (v - 0.004) * L, 0, u * L, v * L, 0.014 * L);
      knob.addColorStop(0, '#f6efe2');
      knob.addColorStop(1, '#b9ad98');
      ctx.fillStyle = knob;
      ctx.beginPath();
      ctx.arc(u * L, v * L, 0.014 * L, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  drawStrumZone(ctx, g, strumGlow);
}
