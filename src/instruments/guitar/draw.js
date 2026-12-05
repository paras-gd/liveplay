// Canvas drawing shared by both guitars: neck, strings, chord shapes and
// labels. Each guitar draws its own body and passes its own colours.
//
// Wood and hardware are drawn in the guitar's own u/v coordinates (see
// layout.js) by giving the canvas the guitar's axes as its transform. Strings,
// text and anything that must stay crisp are drawn in screen pixels.

export const GOLD = '255, 214, 120';
const INK = '241, 236, 226';
export const CHROME = 'rgba(218, 222, 228, 0.95)';

export function inGuitarSpace(ctx, g, draw) {
  ctx.save();
  ctx.translate(g.origin.x, g.origin.y);
  ctx.transform(g.du.x, g.du.y, g.dv.x, g.dv.y, 0, 0);
  draw(g.length);
  ctx.restore();
}

// A faint band over the strings where you strum; it glows when you do.
export function drawStrumZone(ctx, g, glow) {
  inGuitarSpace(ctx, g, (L) => {
    const half = 0.045 * L;
    ctx.fillStyle = `rgba(${GOLD}, ${0.07 + glow * 0.3})`;
    ctx.fillRect(g.strumStartU, -half, g.strumEndU - g.strumStartU, half * 2);
  });
}

function drawNeck(ctx, g, style) {
  inGuitarSpace(ctx, g, (L) => {
    const jointHalf = 0.031 * L;
    const nutHalf = 0.025 * L;
    const start = g.neckJointU - 0.04 * L; // the neck runs a little into the body

    // Neck wood showing at the edges, then the darker fretboard on top
    ctx.fillStyle = style.neck;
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
      for (const v of n === 12 ? [-0.012 * L, 0.012 * L] : [0]) {
        ctx.beginPath();
        ctx.arc(u, v, 0.006 * L, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nut
    ctx.fillStyle = '#efe7d4';
    ctx.fillRect(g.nutU - 0.004 * L, -nutHalf, 0.007 * L, nutHalf * 2);

    // Headstock with three tuners each side
    ctx.fillStyle = style.head;
    ctx.beginPath();
    ctx.moveTo(g.nutU + 0.003 * L, -nutHalf);
    ctx.lineTo(g.headEndU, -0.043 * L);
    ctx.quadraticCurveTo(g.headEndU + 0.012 * L, 0, g.headEndU, 0.043 * L);
    ctx.lineTo(g.nutU + 0.003 * L, nutHalf);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = style.tuners;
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

// A capo: a clamp across the neck just behind a fret.
function drawCapo(ctx, g, capo) {
  if (!capo) return;
  inGuitarSpace(ctx, g, (L) => {
    const u = g.fretU(capo) + 0.012 * L;
    ctx.fillStyle = '#1d1e22';
    ctx.beginPath();
    ctx.roundRect(u - 0.008 * L, -0.036 * L, 0.016 * L, 0.072 * L, 0.006 * L);
    ctx.fill();
    ctx.fillStyle = `rgba(${GOLD}, 0.9)`;
    ctx.fillRect(u - 0.002 * L, -0.03 * L, 0.004 * L, 0.06 * L);
  });
}

// Strings, in screen pixels. A plucked string shakes, then settles.
function drawStrings(ctx, g, strings, now, style) {
  const span = g.nutU - g.bridgeU;
  ctx.lineCap = 'round';
  strings.forEach((string, i) => {
    const age = (now - string.pluckedAt) / 1000;
    const amplitude =
      age >= 0 && age < 1.5 ? 0.006 * g.length * Math.exp(-age / (string.muted ? 0.08 : 0.45)) : 0;
    ctx.strokeStyle = i < style.woundStrings ? style.woundString : CHROME;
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
// a ring for an open string, a cross for a string you don't play. With a
// capo, "open" means open from the capo.
function drawChordShape(ctx, g, frets, capo) {
  const size = Math.max(4, 0.008 * g.length);
  const openU = (capo ? g.fretU(capo) : g.nutU) + 0.014 * g.length;
  frets.forEach((fret, i) => {
    const u = fret > capo ? (g.fretU(fret - 1) + g.fretU(fret)) / 2 : openU;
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
    } else if (fret === capo) {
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
function drawChordInfo(ctx, g, chords, current, muted, accent) {
  const L = g.length;
  ctx.save();
  ctx.textBaseline = 'middle';

  const label = g.toScreen(g.nutU - 0.1 * L, -0.085 * L);
  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(0.07 * L)}px "Big Shoulders Display", system-ui, sans-serif`;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  const name = muted ? `${chords[current].name} muted` : chords[current].name;
  ctx.strokeText(name, label.x, label.y);
  ctx.fillStyle = `rgb(${INK})`;
  ctx.fillText(name, label.x, label.y);

  // Chips sit just under the neck and step down with its slope.
  const chips = [
    ...chords.map((chord, i) => [`${i + 1}`, chord.name, !muted && i === current]),
    ['Fist', 'mute', muted],
  ];
  ctx.font = '600 13px "Instrument Sans", system-ui, sans-serif';
  const stepU = (px) => px / Math.abs(g.du.x); // how far along u moves the chip px to the right
  let left = g.nutU - 0.01 * L;
  for (const [key, chordName, active] of chips) {
    const text = `${key} ${chordName}`;
    const width = ctx.measureText(text).width + 18;
    const centre = g.toScreen(left - stepU(width / 2), 0.075 * L);
    const x = centre.x - width / 2;
    ctx.fillStyle = active ? accent : 'rgba(28, 30, 36, 0.78)';
    ctx.strokeStyle = active ? 'rgba(255, 230, 220, 0.6)' : `rgba(${INK}, 0.25)`;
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

// Draws a whole guitar. `drawBody` draws this guitar's body; `style` holds
// its colours.
export function drawGuitar(ctx, g, state, now, drawBody, style) {
  const strumAge = (now - state.strumAt) / 1000;
  const strumGlow = strumAge >= 0 && strumAge < 0.25 ? 1 - strumAge / 0.25 : 0;
  drawBody(ctx, g, strumGlow);
  drawNeck(ctx, g, style);
  drawCapo(ctx, g, state.capo);
  drawChordShape(ctx, g, state.chords[state.chord].frets, state.capo);
  drawStrings(ctx, g, state.strings, now, style);
  drawChordInfo(ctx, g, state.chords, state.chord, state.muted, style.accent);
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
