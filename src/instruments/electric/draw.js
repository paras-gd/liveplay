// Canvas drawing for the electric guitar.
//
// Wood and hardware are drawn in the guitar's own u/v coordinates (see
// layout.js) by giving the canvas the guitar's axes as its transform. Strings,
// text and anything that must stay crisp are drawn in screen pixels.

const GOLD = '255, 214, 120';
const INK = '241, 236, 226';
const CHROME = 'rgba(218, 222, 228, 0.95)';

function inGuitarSpace(ctx, g, draw) {
  ctx.save();
  ctx.translate(g.origin.x, g.origin.y);
  ctx.transform(g.du.x, g.du.y, g.dv.x, g.dv.y, 0, 0);
  draw(g.length);
  ctx.restore();
}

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

function drawBody(ctx, g, strumGlow) {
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

    // Strum zone: a faint band over the strings that glows when you strum
    const half = 0.045 * L;
    ctx.fillStyle = `rgba(${GOLD}, ${0.07 + strumGlow * 0.3})`;
    ctx.fillRect(g.strumStartU, -half, g.strumEndU - g.strumStartU, half * 2);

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
}

function drawNeck(ctx, g) {
  inGuitarSpace(ctx, g, (L) => {
    const jointHalf = 0.031 * L;
    const nutHalf = 0.025 * L;
    const start = g.neckJointU - 0.04 * L; // the neck runs a little into the body

    // Maple neck edge, then the darker fretboard on top
    ctx.fillStyle = '#d6ae73';
    ctx.beginPath();
    ctx.moveTo(start, -jointHalf);
    ctx.lineTo(g.nutU, -nutHalf);
    ctx.lineTo(g.nutU, nutHalf);
    ctx.lineTo(start, jointHalf);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2316';
    ctx.beginPath();
    ctx.moveTo(start, -jointHalf * 0.9);
    ctx.lineTo(g.nutU, -nutHalf * 0.9);
    ctx.lineTo(g.nutU, nutHalf * 0.9);
    ctx.lineTo(start, jointHalf * 0.9);
    ctx.closePath();
    ctx.fill();

    // Frets
    const halfAt = (u) => nutHalf + ((jointHalf - nutHalf) * (g.nutU - u)) / (g.nutU - start);
    ctx.strokeStyle = 'rgba(205, 209, 215, 0.9)';
    ctx.lineWidth = Math.max(1, 0.0025 * L);
    for (const n of g.frets) {
      const u = g.fretU(n);
      ctx.beginPath();
      ctx.moveTo(u, -halfAt(u) * 0.9);
      ctx.lineTo(u, halfAt(u) * 0.9);
      ctx.stroke();
    }

    // Pearl position dots (two at the 12th fret)
    ctx.fillStyle = 'rgba(240, 236, 226, 0.85)';
    for (const n of [3, 5, 7, 9, 12, 15, 17, 19, 21]) {
      if (n > g.frets.length) continue;
      const u = (g.fretU(n - 1) + g.fretU(n)) / 2;
      const r = 0.006 * L;
      for (const v of n === 12 ? [-0.012 * L, 0.012 * L] : [0]) {
        ctx.beginPath();
        ctx.arc(u, v, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nut
    ctx.fillStyle = '#efe7d4';
    ctx.fillRect(g.nutU - 0.004 * L, -nutHalf, 0.007 * L, nutHalf * 2);

    // Headstock with three tuners each side
    ctx.fillStyle = '#17181b';
    ctx.beginPath();
    ctx.moveTo(g.nutU + 0.003 * L, -nutHalf);
    ctx.lineTo(g.headEndU, -0.043 * L);
    ctx.quadraticCurveTo(g.headEndU + 0.012 * L, 0, g.headEndU, 0.043 * L);
    ctx.lineTo(g.nutU + 0.003 * L, nutHalf);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CHROME;
    for (let i = 0; i < 3; i++) {
      const u = g.nutU + (0.04 + i * 0.035) * L;
      for (const v of [-0.047, 0.047]) {
        ctx.beginPath();
        ctx.arc(u, v * L, 0.008 * L, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

// Strings, in screen pixels. A plucked string shakes, then settles.
function drawStrings(ctx, g, strings, now) {
  const span = g.nutU - g.bridgeU;
  ctx.lineCap = 'round';
  strings.forEach((string, i) => {
    const age = (now - string.pluckedAt) / 1000;
    const amplitude =
      age >= 0 && age < 1.5 ? 0.006 * g.length * Math.exp(-age / (string.muted ? 0.08 : 0.45)) : 0;
    ctx.strokeStyle = i < 3 ? 'rgba(226, 214, 190, 0.95)' : CHROME; // wound strings look warmer
    ctx.lineWidth = Math.max(0.8, (2.4 - i * 0.3) * (g.length / 1000));
    ctx.beginPath();
    const segments = amplitude > 0 ? 28 : 1;
    // (A never-plucked string has an age of Infinity, and 0 × sin(Infinity)
    // is NaN, not 0, which would make the whole string vanish.)
    const wobble = amplitude > 0 ? amplitude * Math.sin(age * (90 + i * 14)) : 0;
    for (let s = 0; s <= segments; s++) {
      const u = g.bridgeU + (span * s) / segments;
      const shake = wobble * Math.sin((Math.PI * s) / segments);
      const { x, y } = g.toScreen(u, g.stringV(i, u) + shake);
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
}

// Where to put your fingers for the current chord: dots on the fretboard,
// a ring for an open string, a cross for a string you don't play.
function drawChordShape(ctx, g, frets) {
  const size = Math.max(4, 0.008 * g.length);
  frets.forEach((fret, i) => {
    const u = fret > 0 ? (g.fretU(fret - 1) + g.fretU(fret)) / 2 : g.nutU + 0.014 * g.length;
    const { x, y } = g.toScreen(u, g.stringV(i, u));
    ctx.lineWidth = 2;
    if (fret === null) {
      ctx.strokeStyle = `rgba(${INK}, 0.6)`;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.6, y - size * 0.6);
      ctx.lineTo(x + size * 0.6, y + size * 0.6);
      ctx.moveTo(x + size * 0.6, y - size * 0.6);
      ctx.lineTo(x - size * 0.6, y + size * 0.6);
      ctx.stroke();
    } else if (fret === 0) {
      ctx.strokeStyle = `rgba(${GOLD}, 0.95)`;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgb(${GOLD})`;
      ctx.strokeStyle = 'rgba(40, 24, 8, 0.8)';
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  });
}

// The chord you're on, big, above the neck; and the finger-count legend
// underneath it, with the current chord lit.
function drawChordInfo(ctx, g, chordSet, current, muted) {
  const L = g.length;
  ctx.save();
  ctx.textBaseline = 'middle';

  const label = g.toScreen(g.nutU - 0.1 * L, -0.085 * L);
  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(0.07 * L)}px "Big Shoulders Display", system-ui, sans-serif`;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  const name = muted ? `${chordSet[current].name} muted` : chordSet[current].name;
  ctx.strokeText(name, label.x, label.y);
  ctx.fillStyle = `rgb(${INK})`;
  ctx.fillText(name, label.x, label.y);

  const chips = [...chordSet.map((chord, i) => [`${i + 1}`, chord.name, !muted && i === current]), ['Fist', 'mute', muted]];
  // Chips sit just under the neck and step down with its slope.
  ctx.font = '600 13px "Instrument Sans", system-ui, sans-serif';
  const stepU = (px) => px / Math.abs(g.du.x); // how far along u moves the chip px to the right
  let left = g.nutU - 0.01 * L;
  for (const [key, chordName, active] of chips) {
    const text = `${key} ${chordName}`;
    const width = ctx.measureText(text).width + 18;
    const centre = g.toScreen(left - stepU(width / 2), 0.075 * L);
    const x = centre.x - width / 2;
    ctx.fillStyle = active ? 'rgb(201, 37, 59)' : 'rgba(28, 30, 36, 0.78)';
    ctx.strokeStyle = active ? 'rgba(255, 220, 220, 0.6)' : `rgba(${INK}, 0.25)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, centre.y - 12, width, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = `rgb(${INK})`;
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 9, centre.y + 0.5);
    left -= stepU(width + 8);
  }
  ctx.restore();
}

export function drawGuitar(ctx, g, state, now) {
  const strumAge = (now - state.strumAt) / 1000;
  const strumGlow = strumAge >= 0 && strumAge < 0.25 ? 1 - strumAge / 0.25 : 0;
  drawBody(ctx, g, strumGlow);
  drawNeck(ctx, g);
  drawChordShape(ctx, g, state.chordSet[state.chord].frets);
  drawStrings(ctx, g, state.strings, now);
  drawChordInfo(ctx, g, state.chordSet, state.chord, state.muted);
}

// The strum hand's fingertip (your pick) and the chord hand's raised fingers.
export function drawHandsFeedback(ctx, pick, raisedTips) {
  ctx.save();
  for (const tip of raisedTips) {
    ctx.fillStyle = `rgba(${GOLD}, 0.95)`;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pick) {
    const glow = ctx.createRadialGradient(pick.x, pick.y, 0, pick.x, pick.y, 24);
    glow.addColorStop(0, 'rgba(255, 190, 70, 0.6)');
    glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pick.x, pick.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath();
    ctx.arc(pick.x, pick.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
