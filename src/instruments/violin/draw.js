import { ladderBounds, noteName } from './notes.js';

// Canvas drawing for the violin: the instrument, the bow, and the ladder of
// notes on the left that the note hand reaches for.

const GOLD = '255, 214, 120';
const INK = '241, 236, 226';
const ACCENT = 'rgb(108, 75, 166)'; // the violin's purple
const TILT = (25 * Math.PI) / 180; // scroll leans 25° to the left

// Open strings G3, D4, A4, E5 as MIDI notes
export const STRINGS = [55, 62, 69, 76];

// The violin's own axes, like the guitars': u along the strings toward the
// scroll, v across them. Lengths are in violin lengths.
export function layoutViolin({ width, height }) {
  // On an upright phone the violin can use the height
  const reach = height > width * 1.1 ? Math.min(height * 0.88, width * 1.5) : Math.min(height, width / 1.6);
  const length = reach * 0.62;
  const origin = { x: width * 0.6, y: height * 0.6 };
  const du = { x: -Math.sin(TILT), y: -Math.cos(TILT) };
  const dv = { x: Math.cos(TILT), y: -Math.sin(TILT) };
  return {
    length,
    origin,
    du,
    dv,
    toScreen(u, v) {
      return {
        x: origin.x + (du.x * u + dv.x * v) * length,
        y: origin.y + (du.y * u + dv.y * v) * length,
      };
    },
  };
}

function inViolinSpace(ctx, violin, draw) {
  ctx.save();
  ctx.translate(violin.origin.x, violin.origin.y);
  ctx.transform(violin.du.x, violin.du.y, violin.dv.x, violin.dv.y, 0, 0);
  ctx.scale(violin.length, violin.length);
  draw();
  ctx.restore();
}

// Hourglass body with the C-shaped waist and pointed corners of a violin
function bodyPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-0.3, 0);
  for (const side of [1, -1]) {
    const c = (u, v) => [u, v * side];
    const segments =
      side === 1
        ? [
            [[-0.3, 0.08], [-0.25, 0.135], [-0.17, 0.135]],
            [[-0.11, 0.135], [-0.08, 0.125], [-0.075, 0.105]],
            [[-0.06, 0.07], [0.05, 0.065], [0.075, 0.095]],
            [[0.1, 0.112], [0.17, 0.115], [0.22, 0.09]],
            [[0.26, 0.07], [0.28, 0.04], [0.28, 0]],
          ]
        : [
            [[0.28, 0.04], [0.26, 0.07], [0.22, 0.09]],
            [[0.17, 0.115], [0.1, 0.112], [0.075, 0.095]],
            [[0.05, 0.065], [-0.06, 0.07], [-0.075, 0.105]],
            [[-0.08, 0.125], [-0.11, 0.135], [-0.17, 0.135]],
            [[-0.25, 0.135], [-0.3, 0.08], [-0.3, 0]],
          ];
    for (const [a, b, end] of segments) ctx.bezierCurveTo(...c(...a), ...c(...b), ...c(...end));
  }
  ctx.closePath();
}

const BRIDGE_U = -0.06;
const TAIL_END_U = -0.13;
const NUT_U = 0.52;
const stringV = (i, u) => {
  // Strings fan out from the nut (narrow) to the bridge (wide)
  const t = (u - BRIDGE_U) / (NUT_U - BRIDGE_U);
  const spread = 0.03 + (0.016 - 0.03) * Math.min(1, Math.max(0, t));
  return spread * (i / 1.5 - 1);
};

export function drawViolin(ctx, violin, { activeString, level }, now) {
  inViolinSpace(ctx, violin, () => {
    // Varnished body
    bodyPath(ctx);
    const varnish = ctx.createRadialGradient(-0.04, -0.03, 0.01, 0, 0, 0.3);
    varnish.addColorStop(0, '#e08a35');
    varnish.addColorStop(0.55, '#a8501a');
    varnish.addColorStop(1, '#4f1f08');
    ctx.fillStyle = varnish;
    ctx.fill();
    ctx.lineWidth = 0.004;
    ctx.strokeStyle = '#2a1206';
    ctx.stroke();

    // f-holes
    ctx.strokeStyle = '#1a0b04';
    ctx.lineWidth = 0.007;
    ctx.lineCap = 'round';
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(-0.1, 0.06 * side);
      ctx.bezierCurveTo(-0.07, 0.035 * side, -0.02, 0.075 * side, 0.02, 0.05 * side);
      ctx.stroke();
    }

    // Chinrest and tailpiece (ebony)
    ctx.fillStyle = '#16110d';
    ctx.beginPath();
    ctx.ellipse(-0.25, -0.075, 0.035, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.28, -0.022);
    ctx.lineTo(TAIL_END_U, -0.034);
    ctx.lineTo(TAIL_END_U, 0.034);
    ctx.lineTo(-0.28, 0.022);
    ctx.closePath();
    ctx.fill();

    // Neck, fingerboard, pegbox and scroll
    ctx.fillStyle = '#7a3c14';
    ctx.fillRect(0.26, -0.018, NUT_U + 0.02 - 0.26, 0.036);
    ctx.fillStyle = '#121010';
    ctx.beginPath();
    ctx.moveTo(0.03, -0.032);
    ctx.lineTo(NUT_U, -0.021);
    ctx.lineTo(NUT_U, 0.021);
    ctx.lineTo(0.03, 0.032);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a4418';
    ctx.fillRect(NUT_U + 0.01, -0.02, 0.13, 0.04);
    ctx.beginPath();
    ctx.arc(NUT_U + 0.15, 0, 0.032, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a1f08';
    ctx.lineWidth = 0.005;
    ctx.beginPath();
    ctx.arc(NUT_U + 0.15, 0, 0.018, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.fillStyle = '#16110d'; // pegs
    for (const [u, v] of [
      [NUT_U + 0.04, -0.04],
      [NUT_U + 0.09, -0.04],
      [NUT_U + 0.06, 0.04],
      [NUT_U + 0.11, 0.04],
    ]) {
      ctx.beginPath();
      ctx.ellipse(u, v, 0.012, 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bridge (pale maple)
    ctx.fillStyle = '#e8cf9f';
    ctx.fillRect(BRIDGE_U - 0.006, -0.048, 0.012, 0.096);
  });

  // Strings in screen pixels; the one being bowed shakes with the bow
  ctx.lineCap = 'round';
  STRINGS.forEach((_, i) => {
    const shake = i === activeString && level > 0.02 ? level * 0.004 : 0;
    const wobble = shake ? shake * Math.sin(now * 0.09 + i) : 0;
    ctx.strokeStyle = i < 2 ? 'rgba(214, 190, 150, 0.95)' : 'rgba(225, 228, 232, 0.95)';
    ctx.lineWidth = Math.max(0.8, (2 - i * 0.35) * (violin.length / 700));
    ctx.beginPath();
    const segments = shake ? 20 : 1;
    for (let s = 0; s <= segments; s++) {
      const u = TAIL_END_U + ((NUT_U - TAIL_END_U) * s) / segments;
      // Only the part between the bridge and the nut vibrates
      const along = Math.max(0, (u - BRIDGE_U) / (NUT_U - BRIDGE_U));
      const v = stringV(i, u) + wobble * Math.sin(Math.PI * along);
      const { x, y } = violin.toScreen(u, v);
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
}

// The bow rests on the strings just above the bridge and slides along its
// own length, with the frog (the end you hold) following your hand.
export function drawBow(ctx, violin, hand, level) {
  if (!hand) return;
  const L = violin.length;
  const bowLength = L * 1.05;
  const contact = violin.toScreen(BRIDGE_U + 0.035, 0);
  // How far along the bow's line the hand is from the contact point
  const along = (hand.x - contact.x) * violin.dv.x + (hand.y - contact.y) * violin.dv.y;
  const t = Math.min(bowLength * 0.92, Math.max(bowLength * 0.08, along));
  const frog = { x: contact.x + violin.dv.x * t, y: contact.y + violin.dv.y * t };
  const tip = { x: frog.x - violin.dv.x * bowLength, y: frog.y - violin.dv.y * bowLength };
  // The hair sits just on the bridge side of the stick
  const off = { x: -violin.du.x * 6, y: -violin.du.y * 6 };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(245, 238, 222, ${0.55 + level * 0.45})`;
  ctx.lineWidth = 3 + level * 2;
  ctx.beginPath();
  ctx.moveTo(frog.x + off.x, frog.y + off.y);
  ctx.lineTo(tip.x + off.x, tip.y + off.y);
  ctx.stroke();
  ctx.strokeStyle = '#3b2010';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(frog.x, frog.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#16110d';
  ctx.beginPath();
  ctx.arc(frog.x + off.x / 2, frog.y + off.y / 2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The ladder of notes on the left: highest at the top. The band you're on
// is lit, and a gold line shows where your note hand is.
export function drawLadder(ctx, view, notes, current, handY) {
  const x = view.width * 0.035;
  const width = Math.max(96, view.width * 0.09);
  const { top, bottom } = ladderBounds(view.height);
  const band = (bottom - top) / notes.length;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  notes.forEach((midi, i) => {
    const y = top + (notes.length - 1 - i) * band;
    const active = i === current;
    ctx.fillStyle = active ? ACCENT : i % 2 ? 'rgba(28, 30, 36, 0.55)' : 'rgba(28, 30, 36, 0.72)';
    ctx.fillRect(x, y + 1, width, band - 2);
    ctx.fillStyle = active ? `rgb(${INK})` : `rgba(${INK}, 0.7)`;
    ctx.font = `${active ? 700 : 600} ${Math.min(15, Math.round(band * 0.5))}px "Hanken Grotesk", system-ui, sans-serif`;
    ctx.fillText(noteName(midi), x + width / 2, y + band / 2);
  });

  // The note you're playing, big, beside its band
  if (current !== null) {
    const y = top + (notes.length - 1 - current) * band + band / 2;
    ctx.textAlign = 'left';
    ctx.font = `400 ${Math.round(Math.max(22, band * 1.2))}px Fraunces, Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.strokeText(noteName(notes[current]), x + width + 14, y);
    ctx.fillStyle = `rgb(${INK})`;
    ctx.fillText(noteName(notes[current]), x + width + 14, y);
  }

  if (handY !== null) {
    ctx.strokeStyle = `rgb(${GOLD})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 6, handY);
    ctx.lineTo(x + width + 6, handY);
    ctx.stroke();
  }
  ctx.restore();
}
