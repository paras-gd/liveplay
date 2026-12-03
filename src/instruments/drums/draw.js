// Canvas drawing for the drum kit: a natural-wood kit with chrome hardware
// and bronze cymbals, drawn back to front like a real kit seen from the front.

const GOLD = '255, 214, 120';
const FLASH_SECONDS = 0.3;

const WOOD = [
  [0, '#5c3210'],
  [0.16, '#a3642a'],
  [0.4, '#e3ac66'],
  [0.55, '#cf9149'],
  [0.84, '#8c501d'],
  [1, '#4f2a0d'],
];
const STEEL = [
  [0, '#45484e'],
  [0.18, '#8d939b'],
  [0.42, '#eef1f4'],
  [0.56, '#b9bec5'],
  [0.85, '#6b7078'],
  [1, '#3c3f44'],
];
const CHROME = 'rgba(214, 219, 226, 0.95)';
const CHROME_DARK = 'rgba(70, 74, 82, 0.9)';

export function drawKit(ctx, pads, kit, now, touched) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const kick = pads.find((p) => p.type === 'kick');

  for (const pad of pads) {
    const age = (now - pad.hitAt) / 1000;
    const flash =
      age >= 0 && age < FLASH_SECONDS
        ? (1 - age / FLASH_SECONDS) ** 2 * (0.4 + 0.6 * pad.hitStrength)
        : 0;

    if (pad.type === 'cymbal') drawCymbal(ctx, pad, kit, flash, age);
    else if (pad.type === 'hihat') drawHiHat(ctx, pad, kit, flash);
    else if (pad.type === 'kick') drawKick(ctx, pad, kit, flash);
    else drawDrum(ctx, pad, kit, kick, flash);

    if (touched.has(pad)) drawTouched(ctx, pad);
    if (flash > 0) drawShockwave(ctx, pad, age);
  }
  for (const pad of pads) drawKeyCap(ctx, pad);
  ctx.restore();
}

// ── Hardware ────────────────────────────────────────────────────────────────

function chromeLine(ctx, width, draw) {
  ctx.lineWidth = width + 1.5;
  ctx.strokeStyle = CHROME_DARK;
  ctx.beginPath();
  draw();
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = CHROME;
  ctx.beginPath();
  draw();
  ctx.stroke();
}

// A stand: a pole down to a tripod on the floor.
function drawStand(ctx, x, top, floor, size) {
  const width = Math.max(2, size * 0.035);
  const legHeight = Math.min(floor - top, size * 0.45);
  const spread = size * 0.55;
  const foot = floor - legHeight;
  chromeLine(ctx, width, () => {
    ctx.moveTo(x, top);
    ctx.lineTo(x, foot);
    ctx.moveTo(x, foot);
    ctx.lineTo(x - spread, floor);
    ctx.moveTo(x, foot);
    ctx.lineTo(x + spread, floor);
    ctx.moveTo(x, foot);
    ctx.lineTo(x + spread * 0.15, floor);
  });
}

// ── Cymbals ─────────────────────────────────────────────────────────────────

function cymbalDisc(ctx, rx, flash) {
  const body = ctx.createRadialGradient(-rx * 0.25, -rx * 0.35, rx * 0.05, 0, 0, rx);
  body.addColorStop(0, '#f7dc9c');
  body.addColorStop(0.45, '#d9a552');
  body.addColorStop(0.82, '#ae7629');
  body.addColorStop(1, '#7e4f16');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();

  // Lathe grooves
  ctx.lineWidth = Math.max(1, rx * 0.012);
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(255, 236, 190, 0.18)' : 'rgba(92, 56, 14, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, rx * (0.28 + i * 0.08), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bell and the felt-and-nut on top
  const bell = ctx.createRadialGradient(-rx * 0.05, -rx * 0.08, 0, 0, 0, rx * 0.2);
  bell.addColorStop(0, '#fff0c8');
  bell.addColorStop(1, '#c8913f');
  ctx.fillStyle = bell;
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2b2f';
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = Math.max(1, rx * 0.015);
  ctx.strokeStyle = 'rgba(70, 40, 8, 0.7)';
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.stroke();

  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 250, 230, ${flash * 0.5})`;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCymbal(ctx, p, kit, flash, age) {
  drawStand(ctx, p.cx, p.cy, kit.floor, p.rx);
  // Cymbals swing after a hit.
  const swing = flash > 0 ? Math.sin(age * 32) * flash * 0.14 : 0;
  ctx.save();
  ctx.translate(p.cx, p.cy);
  ctx.rotate(p.tilt + swing);
  ctx.scale(1, p.ry / p.rx);
  cymbalDisc(ctx, p.rx, flash);
  ctx.restore();
}

function drawHiHat(ctx, p, kit, flash) {
  drawStand(ctx, p.cx, p.cy, kit.floor, p.rx);
  // Pedal at the foot of the stand
  ctx.fillStyle = 'rgba(40, 42, 48, 0.95)';
  ctx.beginPath();
  ctx.roundRect(p.cx - p.rx * 0.14, kit.floor - p.rx * 0.32, p.rx * 0.28, p.rx * 0.34, 3);
  ctx.fill();

  // Two cymbals; the top one closes onto the bottom one when hit.
  const gap = p.ry * 0.9;
  for (const [offset, shade] of [
    [gap, 0],
    [flash * gap * 0.7, flash],
  ]) {
    ctx.save();
    ctx.translate(p.cx, p.cy + offset);
    ctx.scale(1, p.ry / p.rx);
    cymbalDisc(ctx, p.rx, shade);
    ctx.restore();
  }
}

// ── Drums ───────────────────────────────────────────────────────────────────

function shellGradient(ctx, p, stops) {
  const gradient = ctx.createLinearGradient(p.cx - p.rx, 0, p.cx + p.rx, 0);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

function drawHead(ctx, cx, cy, rx, ry, flash) {
  const head = ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.3, rx * 0.05, cx, cy, rx);
  head.addColorStop(0, '#fbf8f2');
  head.addColorStop(1, '#d4ccbf');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 236, 190, ${flash * 0.7})`;
    ctx.fill();
  }
  // Chrome hoop
  ctx.lineWidth = Math.max(2, rx * 0.05);
  ctx.strokeStyle = CHROME;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = CHROME_DARK;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + Math.max(1, rx * 0.025), ry + Math.max(1, rx * 0.025), 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawDrum(ctx, p, kit, kick, flash) {
  const { cx, cy, rx, ry, depth } = p;

  if (p.type === 'tom' && kick) {
    // Mounting arm from the top of the kick drum
    chromeLine(ctx, Math.max(2, rx * 0.06), () => {
      ctx.moveTo(kick.cx, kick.cy - kick.rx * 0.92);
      ctx.lineTo(cx + (kick.cx - cx) * 0.25, cy + depth + ry * 0.6);
    });
  }
  if (p.type === 'snare') drawStand(ctx, cx, cy + depth + ry * 0.5, kit.floor, rx * 1.1);

  // Shell: down the left side, along the bottom, up the right side, then back
  // along the front edge of the head.
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy);
  ctx.lineTo(cx - rx, cy + depth);
  ctx.ellipse(cx, cy + depth, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx + rx, cy);
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = shellGradient(ctx, p, p.type === 'snare' ? STEEL : WOOD);
  ctx.fill();

  // Bottom hoop
  ctx.lineWidth = Math.max(2, rx * 0.04);
  ctx.strokeStyle = CHROME;
  ctx.beginPath();
  ctx.ellipse(cx, cy + depth, rx, ry, 0, 0, Math.PI);
  ctx.stroke();

  // Lugs: little chrome blocks around the visible front of the shell
  const lugs = p.type === 'floor' ? 6 : 5;
  const lugHeight = depth * (p.type === 'snare' ? 0.5 : 0.34);
  const lugWidth = Math.max(3, rx * 0.06);
  for (let i = 0; i < lugs; i++) {
    const angle = Math.PI * (0.12 + (0.76 * i) / (lugs - 1));
    const x = cx - Math.cos(angle) * rx * 0.97;
    const y = cy + depth * 0.5 + Math.sin(angle) * ry - lugHeight / 2;
    ctx.fillStyle = CHROME;
    ctx.beginPath();
    ctx.roundRect(x - lugWidth / 2, y, lugWidth, lugHeight, lugWidth / 2);
    ctx.fill();
  }

  if (p.type === 'floor') {
    // Three legs to the floor
    chromeLine(ctx, Math.max(2, rx * 0.04), () => {
      ctx.moveTo(cx - rx * 0.98, cy + depth * 0.25);
      ctx.lineTo(cx - rx * 1.12, kit.floor);
      ctx.moveTo(cx + rx * 0.98, cy + depth * 0.25);
      ctx.lineTo(cx + rx * 1.12, kit.floor);
      ctx.moveTo(cx + rx * 0.3, cy + depth + ry * 0.95);
      ctx.lineTo(cx + rx * 0.34, kit.floor);
    });
  }

  // Head dips slightly when hit
  drawHead(ctx, cx, cy + flash * ry * 0.1, rx, ry, flash);
}

function drawKick(ctx, p, kit, flash) {
  const { cx, cy } = p;
  const r = p.rx * (1 + flash * 0.015);

  // Spurs holding it up
  chromeLine(ctx, Math.max(2, r * 0.03), () => {
    ctx.moveTo(cx - r * 0.82, cy + r * 0.52);
    ctx.lineTo(cx - r * 1.12, kit.floor);
    ctx.moveTo(cx + r * 0.82, cy + r * 0.52);
    ctx.lineTo(cx + r * 1.12, kit.floor);
  });

  // Wooden hoop
  const hoop = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.6, cx, cy, r);
  hoop.addColorStop(0, '#e0a862');
  hoop.addColorStop(1, '#7a4416');
  ctx.fillStyle = hoop;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Front head
  const inner = r * 0.87;
  const head = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.05, cx, cy, inner);
  head.addColorStop(0, '#f7f3ec');
  head.addColorStop(1, '#cfc6b8');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fill();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 236, 190, ${flash * 0.6})`;
    ctx.fill();
  }

  // Tension rods around the hoop
  ctx.lineWidth = Math.max(2, r * 0.035);
  ctx.strokeStyle = CHROME;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    ctx.moveTo(cx + Math.cos(a) * inner * 0.98, cy + Math.sin(a) * inner * 0.98);
    ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02);
  }
  ctx.stroke();

  // Our name on the front head, like a band's logo
  ctx.fillStyle = 'rgba(28, 30, 36, 0.82)';
  ctx.font = `900 ${Math.round(r * 0.3)}px "Big Shoulders Display", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LivePlay', cx, cy - r * 0.06);

  // Pedal and beater in front
  const beaterY = cy + r * 0.42 - flash * r * 0.12;
  chromeLine(ctx, Math.max(2, r * 0.03), () => {
    ctx.moveTo(cx, beaterY);
    ctx.lineTo(cx, kit.floor - r * 0.2);
  });
  ctx.fillStyle = '#f2ede4';
  ctx.beginPath();
  ctx.arc(cx, beaterY, Math.max(4, r * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(40, 42, 48, 0.95)';
  ctx.beginPath();
  ctx.roundRect(cx - r * 0.12, kit.floor - r * 0.24, r * 0.24, r * 0.26, 3);
  ctx.fill();
}

// ── Feedback ────────────────────────────────────────────────────────────────

// Outline the pad a fingertip is on, so you can see what you're touching.
function drawTouched(ctx, p) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = `rgba(${GOLD}, 0.9)`;
  ctx.beginPath();
  if (p.type === 'kick') ctx.arc(p.cx, p.cy, p.rx + 4, 0, Math.PI * 2);
  else ctx.ellipse(p.cx, p.cy, p.rx + 4, p.ry + 4, p.tilt ?? 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShockwave(ctx, p, age) {
  const t = age / FLASH_SECONDS;
  const grow = 1 + t * 0.5;
  ctx.lineWidth = 3;
  ctx.strokeStyle = `rgba(${GOLD}, ${(1 - t) * 0.8})`;
  ctx.beginPath();
  if (p.type === 'kick') ctx.arc(p.cx, p.cy, p.rx * grow, 0, Math.PI * 2);
  else ctx.ellipse(p.cx, p.cy, p.rx * grow, p.ry * grow, p.tilt ?? 0, 0, Math.PI * 2);
  ctx.stroke();
}

// The keyboard key that also plays each piece
function drawKeyCap(ctx, p) {
  const x = p.cx;
  let y;
  if (p.type === 'kick') y = p.cy + p.rx * 0.3;
  else if (p.type === 'cymbal') y = p.cy + p.ry + 14;
  else if (p.type === 'hihat') y = p.cy + p.ry * 2 + 16;
  else y = p.cy + p.ry + p.depth * 0.5;

  const size = 18;
  ctx.fillStyle = 'rgba(28, 30, 36, 0.78)';
  ctx.strokeStyle = 'rgba(241, 236, 226, 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - size / 2, y - size / 2, size, size, 4);
  ctx.fill();
  ctx.stroke();
  ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(241, 236, 226)';
  ctx.fillText(p.key, x, y + 0.5);
}

// A glowing tip and short trail on each index finger: your drumsticks.
export function drawFingertips(ctx, trails, now) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const trail of trails.values()) {
    const points = trail.filter((point) => now - point.time < 140);
    for (let i = 1; i < points.length; i++) {
      const a = i / points.length;
      ctx.strokeStyle = `rgba(${GOLD}, ${a * 0.8})`;
      ctx.lineWidth = 2 + a * 6;
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    const tip = trail[trail.length - 1];
    if (tip && now - tip.time < 250) {
      // Glow from a soft radial gradient rather than shadowBlur (much cheaper).
      const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 22);
      glow.addColorStop(0, 'rgba(255, 190, 70, 0.6)');
      glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe3a3';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
