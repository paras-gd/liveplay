import { inGuitarSpace, drawStrumZone } from '../guitar/draw.js';

// The acoustic guitar's body: a dreadnought-style shape with a spruce top, a
// sound hole and a wooden bridge. Neck, strings and labels come from the
// shared guitar drawing in ../guitar/draw.js.

// Body outline in guitar lengths (u along the neck, v across), symmetric
// about the strings: wide lower bout, narrow waist, smaller upper bout.
function bodyPath(ctx, L) {
  const p = (u, v) => [u * L, v * L];
  ctx.beginPath();
  ctx.moveTo(...p(-0.29, 0));
  for (const side of [1, -1]) {
    const s = (u, v) => p(u, v * side);
    if (side === -1) ctx.lineTo(...s(0.175, 0.04));
    const curves =
      side === 1
        ? [
            [[-0.29, 0.12], [-0.25, 0.2], [-0.17, 0.2]],
            [[-0.09, 0.2], [-0.05, 0.14], [0, 0.135]],
            [[0.04, 0.13], [0.06, 0.158], [0.1, 0.155]],
            [[0.15, 0.152], [0.175, 0.1], [0.175, 0.04]],
          ]
        : [
            [[0.175, 0.1], [0.15, 0.152], [0.1, 0.155]],
            [[0.06, 0.158], [0.04, 0.13], [0, 0.135]],
            [[-0.05, 0.14], [-0.09, 0.2], [-0.17, 0.2]],
            [[-0.25, 0.2], [-0.29, 0.12], [-0.29, 0]],
          ];
    for (const [c1, c2, end] of curves) ctx.bezierCurveTo(...s(...c1), ...s(...c2), ...s(...end));
  }
  ctx.closePath();
}

const SOUND_HOLE = { u: 0.035, r: 0.048 };

export function drawAcousticBody(ctx, g, strumGlow) {
  inGuitarSpace(ctx, g, (L) => {
    // Spruce top, darker toward the edge like a sunburst finish
    bodyPath(ctx, L);
    const top = ctx.createRadialGradient(-0.06 * L, -0.03 * L, 0.03 * L, -0.04 * L, 0, 0.3 * L);
    top.addColorStop(0, '#f4dca8');
    top.addColorStop(0.55, '#e3b472');
    top.addColorStop(0.85, '#a8662c');
    top.addColorStop(1, '#5a3213');
    ctx.fillStyle = top;
    ctx.fill();
    ctx.lineWidth = 0.007 * L;
    ctx.strokeStyle = '#2a1a10'; // binding
    ctx.stroke();

    // Pickguard: a tortoiseshell teardrop below the sound hole
    ctx.fillStyle = 'rgba(58, 31, 18, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0.075 * L, 0.03 * L);
    ctx.bezierCurveTo(0.08 * L, 0.11 * L, -0.02 * L, 0.15 * L, -0.07 * L, 0.12 * L);
    ctx.bezierCurveTo(-0.04 * L, 0.09 * L, -0.02 * L, 0.06 * L, 0 * L, 0.04 * L);
    ctx.closePath();
    ctx.fill();

    // Sound hole with rosette rings
    const hole = SOUND_HOLE.u * L;
    for (const [r, colour, width] of [
      [0.064, '#3a2416', 0.006],
      [0.058, '#efe3c8', 0.003],
      [0.054, '#3a2416', 0.003],
    ]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * L;
      ctx.beginPath();
      ctx.arc(hole, 0, r * L, 0, Math.PI * 2);
      ctx.stroke();
    }
    const dark = ctx.createRadialGradient(hole, 0, 0, hole, 0, SOUND_HOLE.r * L);
    dark.addColorStop(0, '#0b0705');
    dark.addColorStop(1, '#22140b');
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(hole, 0, SOUND_HOLE.r * L, 0, Math.PI * 2);
    ctx.fill();

    // Rosewood bridge with a bone saddle and six bridge pins
    ctx.fillStyle = '#2f1b10';
    ctx.beginPath();
    ctx.roundRect(g.bridgeU - 0.02 * L, -0.085 * L, 0.04 * L, 0.17 * L, 0.012 * L);
    ctx.fill();
    ctx.fillStyle = '#efe7d4';
    ctx.fillRect(g.bridgeU + 0.006 * L, -0.045 * L, 0.004 * L, 0.09 * L);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(g.bridgeU - 0.008 * L, g.stringV(i, g.bridgeU), 0.005 * L, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  drawStrumZone(ctx, g, strumGlow);
}
