import { noteName, NOTE_COUNT } from './notes.js';

// Canvas drawing for the flute: a silver flute held at your mouth, its holes
// opening as you raise fingers, and the strip of notes along the top.

const SILVER = '195, 202, 210'; // the flute's silver
const INK = '241, 236, 226';
const GOLD = '255, 214, 120';
const AIR = '150, 220, 255';

// The flute's eight holes, as positions along it (0 = mouthpiece, 1 = end):
// four for the left hand nearer your mouth, four for the right.
const HOLES = [0.36, 0.42, 0.48, 0.54, 0.64, 0.7, 0.76, 0.82];
const RADIUS = 0.02; // the tube's radius, in flute lengths

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Where the flute is: its mouthpiece at your lips, pointing to your right
// (the right of the screen, since you see yourself mirrored) and slightly
// down, tilting with your head. Without a face it rests in the middle.
// `previous` smooths the movement: the face is tracked 30 times a second but
// drawn up to 144.
export function placeFlute(view, face, previous, dt) {
  const target = face
    ? {
        x: face.mouth.x,
        y: face.mouth.y + face.mouth.gap * 0.5,
        length: clamp(face.size * 6.5, view.width * 0.28, view.width * 0.62),
        angle: face.tilt + 0.14,
      }
    : { x: view.width * 0.3, y: view.height * 0.5, length: Math.min(view.width * 0.5, 640), angle: 0.14 };
  if (!previous) return target;
  const k = 1 - Math.exp(-dt / 0.06);
  const blend = (key) => previous[key] + (target[key] - previous[key]) * k;
  return { x: blend('x'), y: blend('y'), length: blend('length'), angle: blend('angle') };
}

// Draws the flute. `open` is how many holes are open (0 to 8), counted from
// the far end, the way you lift fingers from the bottom of a tin whistle.
export function drawFlute(ctx, flute, { open, level }) {
  const L = flute.length;
  ctx.save();
  ctx.translate(flute.x, flute.y);
  ctx.rotate(flute.angle);
  ctx.scale(L, L);

  // The tube: polished silver, light along the top
  const metal = ctx.createLinearGradient(0, -RADIUS, 0, RADIUS);
  metal.addColorStop(0, '#f4f7fa');
  metal.addColorStop(0.35, '#c9d0d7');
  metal.addColorStop(0.7, '#8d969f');
  metal.addColorStop(1, '#5b636b');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(-0.09, -RADIUS, 1.09, RADIUS * 2, RADIUS);
  ctx.fill();

  // Joints between the head, body and foot
  ctx.fillStyle = 'rgba(70, 76, 84, 0.55)';
  for (const u of [0.26, 0.9]) ctx.fillRect(u, -RADIUS, 0.006, RADIUS * 2);
  // Crown at the closed end
  ctx.fillStyle = '#e6eaee';
  ctx.beginPath();
  ctx.roundRect(-0.105, -RADIUS * 1.15, 0.025, RADIUS * 2.3, 0.006);
  ctx.fill();

  // The rod that links the keys
  ctx.strokeStyle = 'rgba(90, 96, 104, 0.9)';
  ctx.lineWidth = 0.004;
  ctx.beginPath();
  ctx.moveTo(HOLES[0] - 0.03, RADIUS * 0.75);
  ctx.lineTo(HOLES[7] + 0.05, RADIUS * 0.75);
  ctx.stroke();

  // Holes: open ones dark with a gold rim, covered ones under a key cap
  HOLES.forEach((u, i) => {
    const isOpen = i >= HOLES.length - open;
    if (isOpen) {
      ctx.fillStyle = '#1b1d21';
      ctx.beginPath();
      ctx.arc(u, 0, RADIUS * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${GOLD}, 0.95)`;
      ctx.lineWidth = 0.004;
      ctx.stroke();
    } else {
      const cap = ctx.createRadialGradient(u - 0.004, -0.004, 0.001, u, 0, RADIUS * 0.8);
      cap.addColorStop(0, '#ffffff');
      cap.addColorStop(1, '#9aa3ac');
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.arc(u, 0, RADIUS * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Lip plate and the mouth hole you blow across
  ctx.fillStyle = '#dfe4e9';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.034, RADIUS * 1.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#202328';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.012, RADIUS * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Your breath: a glow over the mouth hole, and air streaming across it
  if (level > 0.02) {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.07);
    glow.addColorStop(0, `rgba(${AIR}, ${0.55 * level})`);
    glow.addColorStop(1, `rgba(${AIR}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Air leaving your lips: short dashes flowing across the mouthpiece
export function drawAir(ctx, flute, level, now) {
  if (level < 0.05) return;
  ctx.save();
  ctx.translate(flute.x, flute.y);
  ctx.rotate(flute.angle);
  ctx.strokeStyle = `rgba(${AIR}, ${0.25 + 0.5 * level})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  const reach = flute.length * 0.08;
  for (let i = 0; i < 4; i++) {
    const phase = ((now / 400) * (0.6 + level) + i / 4) % 1;
    const x = -reach * 0.4 + phase * reach;
    const y = -flute.length * RADIUS * (1.6 + i * 0.5);
    ctx.globalAlpha = Math.sin(phase * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + reach * 0.3, y);
    ctx.stroke();
  }
  ctx.restore();
}

// The strip of notes along the top: what each number of raised fingers
// plays. The mouse picks from it too, so picking and drawing share it.
export function stripBounds(view) {
  // On a narrow (phone) screen the strip runs nearly edge to edge
  const margin = view.width < 600 ? 0.03 : 0.1;
  const left = view.width * margin;
  const right = view.width * (1 - margin);
  return { left, right, top: Math.max(72, view.height * 0.11), height: 52, cell: (right - left) / NOTE_COUNT };
}

export function stripIndexAt(x, view) {
  const { left, cell } = stripBounds(view);
  return clamp(Math.floor((x - left) / cell), 0, NOTE_COUNT - 1);
}

export function drawNoteStrip(ctx, view, notes, current) {
  const { left, top, height, cell } = stripBounds(view);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  notes.forEach((midi, i) => {
    const x = left + i * cell;
    const lit = i === current;
    ctx.fillStyle = lit ? `rgb(${SILVER})` : i % 2 ? 'rgba(28, 30, 36, 0.55)' : 'rgba(28, 30, 36, 0.72)';
    ctx.fillRect(x + 1, top, cell - 2, height);
    ctx.fillStyle = lit ? '#15171b' : `rgba(${INK}, 0.85)`;
    ctx.font = `${lit ? 800 : 650} ${Math.min(18, Math.round(cell * 0.26))}px "Hanken Grotesk", system-ui, sans-serif`;
    ctx.fillText(noteName(midi), x + cell / 2, top + height * 0.38);
    ctx.fillStyle = lit ? 'rgba(21, 23, 27, 0.75)' : `rgba(${INK}, 0.55)`;
    ctx.font = `500 ${Math.min(12, Math.round(cell * 0.18))}px "Hanken Grotesk", system-ui, sans-serif`;
    ctx.fillText(i === 0 ? 'fist' : `${i} up`, x + cell / 2, top + height * 0.74);
  });
  ctx.restore();
}

// A thin ring around your mouth that fills as you blow harder, so you can
// see the flute hearing you. With no face, a hint instead.
export function drawBreathMeter(ctx, view, face, level, hint) {
  ctx.save();
  if (face) {
    const r = Math.max(18, face.mouth.width * 0.9);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.arc(face.mouth.x, face.mouth.y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (level > 0.01) {
      ctx.strokeStyle = `rgb(${AIR})`;
      ctx.beginPath();
      ctx.arc(face.mouth.x, face.mouth.y, r, -Math.PI / 2, -Math.PI / 2 + level * Math.PI * 2);
      ctx.stroke();
    }
  }
  if (hint) {
    const { top, height } = stripBounds(view);
    ctx.font = '600 15px "Hanken Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.strokeText(hint, view.width / 2, top + height + 12);
    ctx.fillStyle = `rgb(${INK})`;
    ctx.fillText(hint, view.width / 2, top + height + 12);
  }
  ctx.restore();
}

// Gold dots on raised fingertips: the holes you've uncovered
export function drawRaisedTips(ctx, tips) {
  ctx.save();
  ctx.fillStyle = `rgba(${GOLD}, 0.95)`;
  for (const tip of tips) {
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
